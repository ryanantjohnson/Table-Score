import test from 'node:test'; import assert from 'node:assert/strict';
import {createLiveHandler} from './live-controls.mjs';
const uid='00000000-0000-0000-0000-000000000001',json=(v,status=200)=>new Response(JSON.stringify(v),{status});
function fixture({auth=true,anonymous=false,reserve=true,dbError=false,google=true,website='https://restaurant.example/menu',providerStatus=200}={}){
 const calls=[],env=k=>({SUPABASE_URL:'https://fixture.invalid',SUPABASE_SERVICE_ROLE_KEY:'fixture-service',GOOGLE_PLACES_API_KEY:google?'fixture-key':undefined})[k];
 const fetcher=async (url,init)=>{calls.push(url);if(url.endsWith('/auth/v1/user')){assert.equal(init.headers.Authorization,'Bearer token');return auth?json({id:uid,role:'authenticated',is_anonymous:anonymous}):json({},401);}
 if(url.endsWith('/reserve_run_it_website_live_lookup')){assert.equal(init.headers.Authorization,'Bearer fixture-service');assert.deepEqual(JSON.parse(init.body),{p_user_id:uid});return dbError?json({},500):json(reserve);}
 if(url.startsWith('https://places.googleapis.com/')){assert.equal(init.headers['X-Goog-FieldMask'],'websiteUri');assert.equal(init.headers['X-Goog-Api-Key'],'fixture-key');assert.equal(init.redirect,'error');return json(website?{websiteUri:website}:{},providerStatus);}
 throw Error('unexpected');};
 const fn=createLiveHandler({env,fetcher});
 const request=(method='POST',body={place_id:'ChIJ_fixture'},origin='capacitor://localhost',token='Bearer token')=>fn(new Request('https://fixture.invalid/function',{method,headers:{Origin:origin,Authorization:token},...(method==='POST'?{body:JSON.stringify(body)}:{})}));
 return {calls,request};
}
test('preflight and invalid/unsigned requests spend zero',async()=>{const f=fixture();assert.equal((await f.request('OPTIONS')).status,204);assert.equal((await f.request('POST',{place_id:'oops!'})).status,400);assert.equal((await f.request('POST',undefined,'https://other.invalid')).status,403);assert.equal((await f.request('POST',undefined,undefined,'invalid')).status,401);assert.equal(f.calls.length,0);});
test('auth, anonymous rejection, missing key and quota errors never fetch Google',async()=>{for(const [config,status] of [[{auth:false},401],[{anonymous:true},401],[{google:false},503],[{reserve:false},429],[{dbError:true},503]]){const f=fixture(config);assert.equal((await f.request()).status,status);assert.ok(f.calls.every(v=>!v.includes('googleapis')));}});
test('one permitted request returns URL from one provider call',async()=>{const f=fixture();const r=await f.request();assert.equal(r.status,200);assert.deepEqual(await r.json(),{status:'found',website:'https://restaurant.example/menu'});assert.equal(f.calls.length,3);});
test('empty vs provider failure remain distinct, no retries',async()=>{for(const [fixtureConfig,status,expected] of [[{website:null},200,'not_listed'],[{website:'javascript:alert(1)'},200,'not_listed'],[{providerStatus:502},502,undefined]]){const f=fixture(fixtureConfig);const r=await f.request();assert.equal(r.status,status);assert.equal((await r.json()).status,expected);assert.equal(f.calls.length,3);}});
