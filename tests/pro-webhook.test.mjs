import test from 'node:test';
import assert from 'node:assert/strict';
import {createWebhook,equalSecret,eventUsers} from '../supabase/functions/pro-webhook/handler.mjs';
const a='82000000-0000-4000-8000-000000000028',b='82000000-0000-4000-8000-000000000029',secret='Bearer fixture-only-long-random-secret-not-a-real-key';
const date='2026-12-21T18:00:00Z',expiry='2027-01-21T18:00:00Z';
const make=(id=a,sub={})=>({original_app_user_id:id,entitlements:{tablerec_pro:{product_identifier:'monthly',purchase_date:date,expires_date:expiry}},subscriptions:{monthly:{is_sandbox:true,store:'app_store',...sub}}});
const event={id:'test-event',type:'RENEWAL',app_id:'ios-test',environment:'SANDBOX',app_user_id:a,expiration_at_ms:1};
function fixture(options={}){
 const writes=[],calls=[],done=new Set(),claims=new Set();
 const handler=createWebhook({enabled:true,secret,apps:['ios-test','android-test'],products:['monthly'],environment:'SANDBOX',now:()=>Date.parse(date),newAttempt:()=>a,
  claim:async id=>{calls.push('claim');if(done.has(id))return 'duplicate';if(claims.has(id))return 'busy';claims.add(id);return 'claimed';},
  finish:async id=>{done.add(id);claims.delete(id);return true;},
  retry:async id=>{claims.delete(id);return true;},
  resolveUsers:async ids=>ids.filter(x=>[a,b].includes(x)),
  fetchSubscriber:async id=>{calls.push(id);return make(id);},
  sync:async o=>{writes.push(o);return true;},...options});
 const request=(e=event,authorization=secret)=>handler(new Request('https://test.example',{method:'POST',headers:{authorization},body:JSON.stringify({api_version:'1.0',event:e})}));
 return {request,writes,calls,handler};
}
test('auth, environment, app allowlist, dashboard test, and disabled flags fail closed',async()=>{
 const f=fixture();assert(!equalSecret(secret,'different'));assert.equal((await f.request(event,'bad')).status,401);
 for(const e of [{...event,environment:'PRODUCTION'},{...event,app_id:'wrong'},{...event,type:'TEST'}])assert.equal((await f.request(e)).status,200);
 assert.deepEqual(f.writes,[]);assert.deepEqual(f.calls,[]);
 const disabled=fixture({enabled:false});assert.equal((await disabled.request()).status,503);
});
test('server reads current entitlement instead of trusting webhook receipts, deduplicates delivery',async()=>{
 const f=fixture();assert.equal((await f.request()).status,200);assert.equal(f.writes.length,1);assert.equal(f.writes[0].expiry,new Date(expiry).toISOString());
 assert.equal((await f.request()).status,200);assert.equal(f.writes.length,1);
});
test('transfer reconciles both real identities, never grants to another canonical owner',async()=>{
 const f=fixture({fetchSubscriber:async id=>make(b)});
 const e={...event,type:'TRANSFER',transferred_from:[a,'$RCAnonymousID:abc'],transferred_to:[b,b]};
 assert.deepEqual(eventUsers(e),[a,b]);assert.equal((await f.request(e)).status,200);
 assert.deepEqual(f.writes.map(x=>[x.userId,x.expiry]),[[a,null],[b,new Date(expiry).toISOString()]]);
});
test('refund / no provider record revoke subscription, production data cannot be granted in sandbox',async()=>{
 for(const subscriber of [make(a,{refunded_at:date}),null,make(a,{is_sandbox:false})]){
  const f=fixture({fetchSubscriber:async()=>subscriber});assert.equal((await f.request()).status,200);assert.equal(f.writes[0].expiry,null);
 }
});
test('provider outage retries without a partial write; rejected delivery can be retried',async()=>{
 let fail=true;
 const f=fixture({fetchSubscriber:async id=>{if(fail&&id===b)throw Error('outage');return make(id);}});
 const e={...event,type:'TRANSFER',transferred_from:[a],transferred_to:[b]};
 assert.equal((await f.request(e)).status,503);assert.equal(f.writes.length,0);
 fail=false;assert.equal((await f.request(e)).status,200);assert.equal(f.writes.length,2);
});
test('reject oversized input and never expand arbitrary user IDs',async()=>{
 const f=fixture();assert.equal((await f.request({...event,aliases:Array(50).fill('not-a-user')})).status,200);
 const response=await f.handler(new Request('https://test.example',{method:'POST',headers:{authorization:secret},body:'x'.repeat(70000)}));assert.equal(response.status,400);
 assert.equal(f.writes.length,1);
});
