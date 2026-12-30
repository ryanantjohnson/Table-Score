import test from 'node:test';
import assert from 'node:assert/strict';
import {createHandler,viewportTile} from '../supabase/functions/discover-happy-hours-private-pilot/handler.mjs';
import {installProCustomization} from '../native/pro-customization-hooks.mjs';
import {readFileSync} from 'node:fs';
const user='founder';
const req=()=>new Request('https://test.invalid',{method:'POST',headers:{authorization:'Bearer test'},body:JSON.stringify({latitude:30.4,longitude:-97.6})});
const env=k=>({SUPABASE_URL:'https://db.invalid',SUPABASE_SERVICE_ROLE_KEY:'not-secret',GOOGLE_PLACES_API_KEY:'not-secret'})[k];
const json=(v,status=200)=>new Response(JSON.stringify(v),{status});
function mock({owner=true,allowed=true,member=true}={}){
 let paid=0,reserves=0;const fetcher=async(url,options)=>{
  if(url.includes('/auth/v1/user'))return json({id:user});
  if(url.includes('founder_control_access'))return json(owner?[{user_id:user}]:[]);
  if(url.includes('has_tablerec_pro'))return json(member);
  if(url.includes('reserve_happy_private_pilot')){reserves++;assert.deepEqual(JSON.parse(options.body),{p_user_id:user,p_cell:'304:-976'});return json(allowed);}
  if(url.includes('places.googleapis.com')){paid++;return json({places:[{id:'one',websiteUri:'https://example.com',businessStatus:'OPERATIONAL',location:{latitude:30.4,longitude:-97.6},displayName:{text:'One'},formattedAddress:'1 Main St'},{id:'two',websiteUri:'https://example.com',businessStatus:'OPERATIONAL',location:{latitude:30.4,longitude:-97.6}}]});}
  throw Error('Unexpected fetch');
 };
 const handler=createHandler({env,fetcher,inspect:async p=>p.id==='one'?{status:'published',excerpt:'Happy hour 4 pm $5',source_url:'https://example.com/menu'}:{status:'mentioned'}});
 return {handler,counts:()=>[paid,reserves]};
}
test('unauthorized and nonmember users cannot consume quota',async()=>{for(const opts of [{owner:false},{member:false}]){const m=mock(opts);assert.equal((await m.handler(req())).status,403);assert.deepEqual(m.counts(),[0,0]);}});
test('denied budget does not call Google',async()=>{const m=mock({allowed:false});assert.equal((await m.handler(req())).status,429);assert.deepEqual(m.counts(),[0,1]);});
test('one billable lookup; only published location-specific website evidence makes results',async()=>{const m=mock();const r=await m.handler(req());assert.equal(r.status,200);const body=await r.json();assert.equal(body.results.length,1);assert.equal(body.results[0].place_id,'one');assert.deepEqual(m.counts(),[1,1]);});
test('profile integration anchors are valid on source if available',()=>{const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');const installed=installProCustomization(html);assert.ok(installed.includes('app-pro-customize.css'));assert.ok(installed.includes('TableRecProStyle?.saveEditor'));assert.ok(installed.includes('TableRecProStyle?.openEditor'));});

import {publishedExcerpt,usefulSpecial,inspectWebsite} from '../supabase/functions/discover-happy-hours-private-pilot/website.mjs';
test('source parser accepts social hour and deals with real time ranges without guessing',async()=>{
 const html='<h2>Social Hour</h2><p>Monday–Friday 3–6 PM</p><p>Half off selected appetizers</p><p>100 Main Street, Austin, TX</p>';
 const excerpt=publishedExcerpt(html);
 assert.ok(usefulSpecial(excerpt));
 assert.ok(usefulSpecial(publishedExcerpt('<h2>Happy Hour</h2><p>Daily noon to 4 p.m. $6 bites</p>')));
 assert.equal(usefulSpecial(publishedExcerpt('<h2>Happy Hour</h2><p>Contact us.</p><h2>Dinner menu</h2>5–9 PM $20 steak')),false);
 assert.equal(usefulSpecial(publishedExcerpt('<h2>Happy Hour</h2>Call for details 4 PM')),false);
 const read=async url=>({status:200,url,text:url.endsWith('robots.txt')?'User-agent: *\nAllow: /':html});
 assert.equal((await inspectWebsite({websiteUri:'https://example.com',formattedAddress:'100 Main St, Austin, TX'},{read})).status,'published');
 assert.notEqual((await inspectWebsite({websiteUri:'https://example.com',formattedAddress:'300 Main St, Dallas, TX'},{read})).status,'published');
});

test('source parser reads immediately preceding happy-hour time and fractional discounts',()=>{
 assert.ok(usefulSpecial(publishedExcerpt('<h2>3–7 PM Happy Hour</h2><p>Tue–Fri: selected beer $4</p>')));
 assert.ok(usefulSpecial(publishedExcerpt('<h2>Happy Hour</h2><p>Monday–Thursday 3–6 PM</p><p>1/2 off cocktails, beer and wine</p>')));
 assert.equal(usefulSpecial(publishedExcerpt('<h2>Happy Hour</h2><p>Call us</p><h2>Restaurant hours</h2><p>11 AM–10 PM</p><p>$15 burger</p>')),false);
 assert.equal(usefulSpecial(publishedExcerpt('<p>11 AM–9 PM</p><p>Other news about our restaurant</p><h2>Happy Hour</h2><p>Monday $5 beer</p>')),false);
});

test('zoomed tile uses a restricted rectangle, does not repeat shared reservations, and filters outside candidates',async()=>{
 const area={latitude:30.405,longitude:-97.605,south:30.402,west:-97.609,north:30.409,east:-97.601};
 const tile=viewportTile(area);assert.ok(tile);assert.match(tile.key,/^\d{4}:\d{1,4}$/);
 assert.ok(Math.abs(tile.high.latitude-tile.low.latitude-.01)<1e-8);
 assert.notEqual(tile.key,viewportTile({...area,latitude:30.415,north:30.419}).key);
 assert.equal(viewportTile({...area,latitude:31}),null);
 let paid=0,reserved=0,checked=false;
 const fetcher=async(url,options)=>{
  if(url.includes('/auth/v1/user'))return json({id:user});
  if(url.includes('founder_control_access'))return json([{user_id:user}]);
  if(url.includes('has_tablerec_pro'))return json(true);
  if(url.includes('happy_hour_private_pilot_cells_v12'))return json(checked?[{reserved_at:new Date().toISOString()}]:[]);
  if(url.includes('reserve_happy_private_pilot')){reserved++;assert.equal(JSON.parse(options.body).p_cell,tile.key);return json(true);}
  if(url.includes('places.googleapis.com')){paid++;const q=JSON.parse(options.body);assert.deepEqual(q.locationRestriction.rectangle,{low:tile.low,high:tile.high});assert.equal(q.locationBias,undefined);return json({places:[{id:'inside',websiteUri:'https://example.com',businessStatus:'OPERATIONAL',location:{latitude:30.405,longitude:-97.605}},{id:'outside',websiteUri:'https://example.com',businessStatus:'OPERATIONAL',location:{latitude:31,longitude:-97.605}}]});}
  throw Error('Unexpected fetch');
 };
 const handler=createHandler({env,fetcher,inspect:async()=>({status:'published',excerpt:'Happy hour 3–6 PM $5 bites',source_url:'https://example.com/menu'})});
 const request=()=>new Request('https://test.invalid',{method:'POST',headers:{authorization:'Bearer test'},body:JSON.stringify(area)});
 const first=await (await handler(request())).json();assert.equal(first.results.length,1);assert.equal(first.results[0].place_id,'inside');
 checked=true;const second=await (await handler(request())).json();assert.equal(second.status,'recently_checked');assert.equal(paid,1);assert.equal(reserved,1);
});

test('a first match renders before a slow website finishes with one reservation',async()=>{
 const {Script}=await import('node:vm');
 const source=readFileSync(new URL('../native/pro-preview.js',import.meta.url),'utf8');
 const read=new Script(source.slice(source.indexOf('async function readPilotStream'),source.indexOf('async function pilotHappy('))+';readPilotStream').runInNewContext({TextDecoder});
 let release,paid=0,reserved=0;
 const slow=new Promise(resolve=>{release=resolve;});
 const handler=createHandler({env,fetcher:async url=>{
  if(url.includes('/auth/'))return json({id:user});
  if(url.includes('founder_control'))return json([{user_id:user}]);
  if(url.includes('has_tablerec_pro'))return json(true);
  if(url.includes('reserve_happy')){reserved++;return json(true);}
  if(url.includes('places.googleapis.com')){paid++;return json({places:['slow','fast'].map(id=>({id,websiteUri:'https://example.com',businessStatus:'OPERATIONAL',location:{latitude:30.4,longitude:-97.6}}))});}
  throw Error(url);
 },inspect:async p=>{if(p.id==='slow')await slow;return {status:'published',excerpt:'Happy Hour',source_url:'https://example.com'};}});
 const request=req();request.headers.set('accept','text/event-stream');
 const response=await handler(request),ids=[];
 assert.match(response.headers.get('content-type'),/event-stream/);
 const done=read(response,row=>ids.push(row.place_id));
 await new Promise(resolve=>setImmediate(resolve));
 assert.deepEqual(ids,['fast']);release();
 assert.equal((await done).results.length,2);
 assert.deepEqual(ids,['fast','slow']);assert.deepEqual([reserved,paid],[1,1]);
});
