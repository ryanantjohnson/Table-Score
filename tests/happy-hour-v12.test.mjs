import test from 'node:test';
import assert from 'node:assert/strict';
import {createHandler,validBounds,searchSections} from '../supabase/functions/discover-happy-hours/handler.mjs';
const env=k=>({SUPABASE_URL:'https://fixture.invalid',SUPABASE_SERVICE_ROLE_KEY:'test-service-only',GOOGLE_PLACES_API_KEY:'test-provider-only'})[k];
const city={latitude:29.7604,longitude:-95.3698};
const fixtureBounds={north:29.96,south:29.56,west:-95.56,east:-95.16};
const req=(body,auth=true)=>new Request('https://fixture.invalid',{method:'POST',headers:{...(auth?{authorization:'Bearer test-user'}:{}),origin:'capacitor://localhost'},body:JSON.stringify(body)});
const json=x=>new Response(JSON.stringify(x));
function fixture({member=true,monthly=true,mode='normal',failSection=false,failWebsite=false,delay=15}={}){
 const cache=new Map();const counters={google:0,monthly:0,global:0,website:0,inFlight:0,peak:0};let hit=0;
 const fetcher=async(url,options)=>{
  if(url.endsWith('/auth/v1/user'))return json({id:'tester',is_anonymous:false});
  if(url.endsWith('/has_tablerec_pro'))return json(member);
  if(url.endsWith('/consume_edge_rate_limit'))return json([{allowed:true}]);
  if(url.endsWith('/reserve_happy_staging_monthly_request')){counters.monthly++;return json(monthly);}
  if(url.endsWith('/reserve_tr_google_places_request')){counters.global++;return json(mode==='conserve'&&!JSON.parse(options.body).p_priority?'conserve':mode==='paused'?'paused':mode==='missing'?null:'allowed');}
  if(url.endsWith('/get_edge_cache'))return json(cache.get(JSON.parse(options.body).p_cache_key)??null);
  if(url.endsWith('/set_edge_cache')){const a=JSON.parse(options.body);cache.set(a.p_cache_key,a.p_payload);return new Response(null,{status:204});}
  assert.ok(url.endsWith('places:searchText'),url);
  const body=JSON.parse(options.body),pos=body.locationRestriction?.rectangle,center=pos?{latitude:(pos.low.latitude+pos.high.latitude)/2,longitude:(pos.low.longitude+pos.high.longitude)/2}:body.locationBias.circle.center;
  counters.google++;counters.inFlight++;counters.peak=Math.max(counters.peak,counters.inFlight);await new Promise(r=>setTimeout(r,delay));counters.inFlight--;
  if(failSection&&pos?.low.latitude===fixtureBounds.south&&pos?.low.longitude===fixtureBounds.west)return new Response('{}',{status:502});
  const group=String(center.latitude)+':'+String(center.longitude);
  const places=Array.from({length:4},(_,i)=>({id:group+'-'+i,displayName:{text:'Fixture venue '+i},formattedAddress:'Fixture address',location:center,businessStatus:'OPERATIONAL',...(i!==0?{websiteUri:'https://fixture.example/'}:{})}));
  places.push({id:'out-of-area',displayName:{text:'Outside view'},location:{latitude:0,longitude:0},businessStatus:'OPERATIONAL',websiteUri:'https://fixture.example/'});
  return json({places});
 };
 const inspect=async p=>{counters.website++;if(failWebsite&&hit++===0)throw Error('Fixture site failed');return {status:'published',source_url:'https://fixture.example/happy-hour',excerpt:'Fixture happy hour weekdays 3–6 pm, $5 drinks.'}};
 return {handler:createHandler({env,fetcher,inspect}),counters,cache};
}
test('map sections run concurrently with the original four-request budget; cache and cursor reuse cost zero extra provider calls',async()=>{
 const f=fixture(),body={...city,bounds:fixtureBounds};assert(validBounds(fixtureBounds));assert.equal(searchSections(fixtureBounds).length,4);
 const [first,duplicate]=await Promise.all([f.handler(req(body)),f.handler(req(body))]);assert.equal(first.status,200);assert.equal(duplicate.status,200);
 const result=await first.json(),other=await duplicate.json();
 assert.equal(result.venues_found,16);assert.equal(result.next_cursor,4);assert.equal(result.results.length,4);assert.deepEqual(result.results,other.results);
 assert.equal(f.counters.peak,4,'quadrants should overlap in time');assert.equal(f.counters.google,4);assert.equal(f.counters.monthly,4);assert.equal(f.counters.global,4);
 assert.equal(f.counters.website,4,'concurrent identical requests coalesce website inspections');
 assert(result.results.every(p=>p.status==='published'&&p.website_url&&p.source_url&&!p.name.includes('Outside')));
 const changed={...body,latitude:city.latitude+.001,bounds:{east:fixtureBounds.east,west:fixtureBounds.west,south:fixtureBounds.south,north:fixtureBounds.north}};
 const cached=await f.handler(req(changed));assert.equal(cached.status,200);assert.equal(f.counters.google,4);assert.equal(f.counters.website,4);
 let cursor=result.next_cursor,total=4;
 while(cursor!==null){const page=await(await f.handler(req({...body,cursor}))).json();total+=page.results.length;cursor=page.next_cursor;}
 assert.equal(total,16);assert.equal(f.counters.google,4,'pagination must never requery Google');
});
test('expired cursor never starts a paid search; signed-out and free users cannot query providers',async()=>{
 for(const [options,body,auth,want] of [[{}, {...city,cursor:4},true,409],[{member:false},city,true,403],[{},city,false,401],[{}, {...city,bounds:null},true,400]]){
  const f=fixture(options);const response=await f.handler(req(body,auth));assert.equal(response.status,want);assert.equal(f.counters.google,0);assert.equal(f.counters.monthly,0);
 }
});
test('monthly pause and missing or paused global control fail closed; cached results remain usable',async()=>{
 for(const config of [{monthly:false},{mode:'paused'},{mode:'missing'}]){
  const f=fixture(config);assert.ok([429,503].includes((await f.handler(req(city))).status));assert.equal(f.counters.google,0);
 }
 const live=fixture(),body={...city,bounds:fixtureBounds};await live.handler(req(body));const denied=fixture({monthly:false});for(const [k,v] of live.cache)denied.cache.set(k,v);
 assert.equal((await denied.handler(req(body))).status,200);assert.equal(denied.counters.google,0);assert.equal(denied.counters.monthly,0);
});
test('failed quadrant preserves other results, with a separately guarded bounded retry',async()=>{
 const f=fixture({failSection:true});const res=await f.handler(req({...city,bounds:fixtureBounds}));assert.equal(res.status,200);const d=await res.json();
 assert.equal(d.partial,true);assert.equal(d.failed_sections,1);assert.equal(d.venues_found,12);assert.equal(f.counters.google,5);assert.equal(f.counters.monthly,5);assert.equal(f.counters.global,5);
});
test('one unreachable venue does not discard successful reports in the same batch',async()=>{
 const f=fixture({failWebsite:true});const res=await f.handler(req({...city,bounds:fixtureBounds}));assert.equal(res.status,200);const d=await res.json();assert.equal(d.results.length,4);assert.equal(d.results.filter(x=>x.status==='unconfirmed').length,1);assert.equal(d.results.filter(x=>x.status==='published').length,3);
});
test('fixture coverage is geographic, not a claim of live deals',async()=>{
 for(const [name,latitude,longitude] of [['Austin',30.2672,-97.7431],['Houston',29.7604,-95.3698],['Dallas–Fort Worth',32.85,-97.04],['San Antonio',29.4241,-98.4936],['Waco',31.55,-97.15],['Temple',31.0982,-97.3428],['Denver',39.7392,-104.9903]]){
  const f=fixture({delay:0});const body={latitude,longitude,bounds:{north:latitude+.2,south:latitude-.2,east:longitude+.2,west:longitude-.2}};const res=await f.handler(req(body));assert.equal(res.status,200,name);const d=await res.json();assert.equal(d.venues_found,16,name);assert(d.results.every(p=>Math.abs(p.latitude-latitude)<.2&&Math.abs(p.longitude-longitude)<.2),name);assert.equal(f.counters.google,4,name);
 }
});

import {inspectWebsite,evidenceStatus,publishedExcerpt} from '../supabase/functions/discover-happy-hours/website.mjs';
test('published evidence requires days, times and explicit deal; hours-only and generic mentions do not inflate results',async()=>{
 assert.equal(evidenceStatus('Happy Hour weekdays 3–6pm. $5 beer.'),'published');
 assert.equal(evidenceStatus('Happy Hour Monday–Friday 4pm. 50% off appetizers.'),'published');
 assert.equal(evidenceStatus('Happy Hour 4pm. $5 drinks.'),'mentioned');
 assert.equal(evidenceStatus('Happy Hour daily 4–6pm. Ask about specials.'),'hours_only');
 assert.equal(evidenceStatus('Happy Hour weekdays 4–6pm. Off street parking.'),'hours_only');
 assert.equal(publishedExcerpt('<p>Host your private Happy Hour Monday 4pm. $5 beer.</p>'),null);
 const place={websiteUri:'https://fixture.example',formattedAddress:'12 Main Street, Houston, TX'};
 const run=async (snippet,address='12 Main Street Houston TX')=>inspectWebsite(place,{read:async url=>({url,text:url.endsWith('robots.txt')?'User-agent: *\nAllow: /':'<address>'+address+'</address><h1>'+snippet+'</h1>'})});
 assert.equal((await run('Happy Hour daily 3pm–6pm $5 beer')).status,'published');
 assert.equal((await run('Happy Hour 3pm–6pm $5 beer')).status,'mentioned');
 assert.equal((await run('Happy Hour daily 3pm–6pm $5 beer','999 Other Road Dallas TX')).status,'location_unconfirmed');
});
