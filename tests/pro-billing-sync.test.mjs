import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {stripTypeScriptTypes} from 'node:module';
import {membership,monthlyMembership} from '../supabase/functions/pro-status/policy.mjs';
const userId='authenticated-test-user',expires='2099-01-01T00:00:00Z';
const make=(over={})=>({original_app_user_id:userId,entitlements:{tablerec_pro:{product_identifier:'monthly-test',purchase_date:'2026-12-01T00:00:00Z',expires_date:expires}},subscriptions:{'monthly-test':{is_sandbox:false,store:'app_store',...over}}});
test('monthly allowlist, store, refunds, expiry and sandbox restrictions',()=>{
 const args={userId,products:['monthly-test'],now:Date.parse('2026-12-21T12:00:00Z')};
 assert(monthlyMembership({...args,subscriber:make()}).active);
 assert(!monthlyMembership({...args,subscriber:make(),products:[]}).active);
 assert(!monthlyMembership({...args,subscriber:make({store:'promotional'})}).active);
 assert(!monthlyMembership({...args,subscriber:make({is_sandbox:undefined})}).active);
 assert(!monthlyMembership({...args,subscriber:make({is_sandbox:true})}).active);
 assert(monthlyMembership({...args,subscriber:make({is_sandbox:true}),allowSandbox:true}).active);
 assert(!monthlyMembership({...args,subscriber:make({refunded_at:'2026-12-20'})}).active);
 const lifetime=make();lifetime.entitlements.tablerec_pro.expires_date=null;
 assert(!monthlyMembership({...args,subscriber:lifetime}).active);
});
function fixture({sync=true,provider=make(),syncResult=true,providerCode=200,marks=[],url='https://jyojnjkpwhwzgarfpepm.supabase.co',sandbox=false}={}){
 let handle, writes=[], fetched=[];
 const env={SUPABASE_URL:url,SUPABASE_ANON_KEY:'not-a-real-key',SUPABASE_SERVICE_ROLE_KEY:'fixture-server-only',REVENUECAT_SECRET_KEY:'fixture-provider-only',PRO_MONTHLY_PRODUCT_IDS:'monthly-test',PRO_ENTITLEMENT_SYNC_ENABLED:String(sync),PRO_PURCHASES_ENABLED:'true',PRO_FEATURES_READY:'true',PRO_WEBHOOK_ENABLED:'true',PRO_ALLOW_SANDBOX:String(sandbox)};
 const source=stripTypeScriptTypes(readFileSync(new URL('../supabase/functions/pro-status/index.ts',import.meta.url),'utf8')).replace(/^import .*;$/gm,'');
 runInNewContext(source,{Deno:{env:{get:k=>env[k]},serve:fn=>handle=fn},Request,Response,URL,AbortSignal,Date,membership,monthlyMembership,
  createClient:(_url,key)=>key===env.SUPABASE_SERVICE_ROLE_KEY?{rpc:async(name,args)=>{writes.push([name,args]);return {data:syncResult};}}:{auth:{getUser:async()=>({data:{user:{id:userId}}})},rpc:async()=>({data:{user_id:userId,active:marks.includes('first_round'),source:marks.includes('first_round')?'first_round':'free',expires_at:null}})},
  fetch:async url=>{fetched.push(url);return new Response(providerCode===404?'':JSON.stringify({subscriber:provider}),{status:providerCode});}
 });
 const call=()=>handle(new Request('https://example.com',{method:'POST',headers:{authorization:'Bearer fixture'},body:JSON.stringify({user_id:'victim',expires_at:expires,active:true})}));
 return {call,writes,fetched};
}
test('paid status is only returned after successful service-only sync to authenticated account',async()=>{
 const f=fixture();const r=await f.call();assert.equal(r.status,200);assert.equal((await r.json()).active,true);
 assert.equal(f.writes[0][0],'sync_pro_subscription_v12');assert.equal(f.writes[0][1].p_user_id,userId);assert.equal(f.writes[0][1].p_expires_at,new Date(expires).toISOString());
 assert.match(f.fetched[0],/authenticated-test-user$/);
 const bad=fixture({syncResult:false});assert.equal((await bad.call()).status,503);
});
test('refund and missing provider record revoke only subscription lease; API outage does not rewrite grants',async()=>{
 for(const f of [fixture({provider:make({refunded_at:'2026-12-20'})}),fixture({providerCode:404})]){
  const r=await f.call();assert.equal(r.status,200);assert.equal((await r.json()).active,false);assert.equal(f.writes[0][1].p_expires_at,null);
 }
 const down=fixture({providerCode:503});assert.equal((await down.call()).status,503);assert.equal(down.writes.length,0);
});
test('disabled billing, First Round, and production sandbox fail closed',async()=>{
 for(const f of [fixture({sync:false}),fixture({marks:['first_round']})]){
  const data=await(await f.call()).json();assert.equal(data.purchases_enabled,false);assert.equal(f.writes.length,0);assert.equal(f.fetched.length,0);
 }
 const prod=fixture({sandbox:true,provider:make({is_sandbox:true})});assert.equal((await(await prod.call()).json()).active,false);
 const staging=fixture({sandbox:true,url:'https://umebssapbiaitjlwnvtm.supabase.co',provider:make({is_sandbox:true})});assert.equal((await(await staging.call()).json()).active,true);
});
