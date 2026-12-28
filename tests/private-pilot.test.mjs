import test from 'node:test';
import assert from 'node:assert/strict';
import {createHandler} from '../supabase/functions/discover-happy-hours-private-pilot/handler.mjs';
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
