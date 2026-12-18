import test from 'node:test';
import assert from 'node:assert/strict';
import {createPlacesGate,restPlacesReserve,checkPlacesPriority} from '../supabase/functions/_shared/google-places-control.mjs';
const provider='https://places.googleapis.com/v1/places:searchText';
test('normal, conserve, emergency and resume; each provider attempt requires a reservation',async()=>{
 let mode='normal',requests=0,priorityChecks=0,attempts=0;
 const reserve=async priority=>{if(mode==='paused')return 'paused';if(mode==='conserve'&&!priority)return 'conserve';attempts++;return 'allowed';};
 const fetcher=async()=>{requests++;return new Response('{}');};
 const user=()=>createPlacesGate({reserve,fetcher,checkPriority:async()=>{priorityChecks++;return false;}});
 const pro=()=>createPlacesGate({reserve,fetcher,checkPriority:async()=>{priorityChecks++;return true;}});
 assert.equal((await user().fetch(provider)).status,200);
 assert.equal(priorityChecks,0);
 mode='conserve';
 assert.equal((await user().fetch(provider)).status,503);
 assert.equal(requests,1);
 const member=pro();
 assert.equal((await member.fetch(provider)).status,200);
 assert.equal((await member.fetch(provider)).status,200);
 assert.equal(priorityChecks,2);
 mode='paused';
 assert.equal((await member.fetch(provider)).status,503);
 assert.equal((await user().fetch(provider)).status,503);
 assert.equal(requests,3);
 mode='normal';assert.equal((await user().fetch(provider)).status,200);
 assert.equal(attempts,4);assert.equal(requests,4);
});
test('unknown reservation, unavailable database and failed membership checks fail closed',async()=>{
 for(const reserve of [async()=>null,async()=>{throw Error()},async()=>false,async()=> 'conserve']){
  const gate=createPlacesGate({reserve,checkPriority:async()=>{throw Error()},fetcher:async()=>assert.fail('unexpected paid request')});
  assert.equal((await gate.fetch(provider)).status,503);
 }
});
test('backend membership uses caller JWT and reservation uses only the service role',async()=>{
 const fetcher=async(url,opts)=>{
  if(url.endsWith('has_tablerec_pro')){assert.equal(opts.headers.Authorization,'Bearer member-jwt');return new Response('true');}
  assert.ok(url.endsWith('reserve_tr_google_places_request'));assert.equal(opts.headers.Authorization,'Bearer test-service');assert.deepEqual(JSON.parse(opts.body),{p_priority:true});return new Response('"allowed"');
 };
 const config={url:'https://example.invalid',service:'test-service',fetcher};
 assert.equal(await checkPlacesPriority({...config,authorization:'Bearer member-jwt'}),true);
 assert.equal(await checkPlacesPriority({...config,authorization:''}),false);
 assert.equal(await restPlacesReserve(config)(true),'allowed');
});

import {createHandler as happy} from '../supabase/functions/discover-happy-hours/handler.mjs';
import {createHandler as happyStaging} from '../supabase/functions/discover-happy-hours-staging/handler.mjs';
import {createHandler as contact} from '../supabase/functions/restaurant-contact/handler.mjs';
const env=k=>({SUPABASE_URL:'https://example.invalid',SUPABASE_SERVICE_ROLE_KEY:'fake-service',GOOGLE_PLACES_API_KEY:'fake-google'}[k]);
const post=body=>new Request('https://example.invalid',{method:'POST',headers:{authorization:'Bearer fake-user','content-type':'application/json'},body:JSON.stringify(body)});
const mock=({mode,cache=false,member=true})=>{
 let google=0,reservations=0;
 const venue={id:'test-place',displayName:{text:'Example Cafe'},formattedAddress:'Example address',location:{latitude:30,longitude:-97},businessStatus:'OPERATIONAL',types:['cafe']};
 const answer=data=>new Response(JSON.stringify(data));
 return {get google(){return google;},get reservations(){return reservations;},fetcher:async(url,opts)=>{
  if(url.startsWith('https://places.googleapis.com')){google++;return answer(url.includes(':searchText')?{places:[venue]}:venue);}
  if(url.endsWith('/auth/v1/user'))return answer({id:'test-member',is_anonymous:false});
  if(url.endsWith('/has_tablerec_pro'))return answer(member);
  if(url.endsWith('/consume_edge_rate_limit'))return answer({allowed:true});
  if(url.endsWith('/reserve_happy_staging_monthly_request'))return answer(true);
  if(url.endsWith('/reserve_tr_google_places_request')){reservations++;const priority=JSON.parse(opts.body).p_priority;return answer(mode==='paused'?'paused':mode==='conserve'&&!priority?'conserve':'allowed');}
  if(url.endsWith('/get_edge_cache'))return answer(cache?{venues:[venue],status:'unconfirmed'}:null);
  if(url.endsWith('/set_edge_cache'))return answer(true);
  assert.fail('Unexpected fetch '+url);
 }};
};
for(const [label,create] of [['Happy Hour',happy],['Happy Hour staging',happyStaging]]){
 test(label+' retains cached venues in emergency mode but blocks new provider requests',async()=>{
  for(const cache of [true,false]){
   const m=mock({mode:'paused',cache});
   const response=await create({env,fetcher:m.fetcher})(post({latitude:30,longitude:-97,radius:5000}));
   assert.equal(m.google,0);
   if(cache){assert.equal(response.status,200);assert.equal((await response.json()).results[0].name,'Example Cafe');assert.equal(m.reservations,0);}
   else{assert.ok([429,503].includes(response.status));assert.ok(m.reservations>0);}
  }
 });
 test(label+' accepts verified Pro in conserve mode',async()=>{
  const m=mock({mode:'conserve'}),response=await create({env,fetcher:m.fetcher})(post({latitude:30,longitude:-97,radius:5000}));
  assert.equal(response.status,200);assert.equal(m.google,1);assert.equal(m.reservations,2);
 });
}
test('contact uses global control and respects membership',async()=>{
 for(const [mode,member,want,requests] of [['paused',true,503,0],['conserve',true,200,1],['normal',false,403,0]]){
  const m=mock({mode,member}),response=await contact({env,fetcher:m.fetcher})(post({place_id:'test-place'}));
  assert.equal(response.status,want);assert.equal(m.google,requests);
 }
});
