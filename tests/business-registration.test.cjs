const test=require('node:test');
const assert=require('node:assert/strict');
const R=require('../business/registration.js');
const id='83000000-0000-4000-8000-000000000101';
test('only active approved accounts display management entry',()=>{
 for(const status of [{state:'not_started'},{state:'denied'},{state:'denied',restaurant_id:id,can_retry:true},{state:'pending',restaurant_id:id},{state:'approved',restaurant_id:id,access:'subscription_required'}])assert.equal(R.view(status).canManage,false);
 assert.equal(R.view({state:'approved',restaurant_id:id,access:'active'}).canManage,true);
});
test('only initial or eligible denied state accepts application',()=>{
 assert.equal(R.view({state:'not_started'}).canApply,true);
 assert.equal(R.view({state:'denied',restaurant_id:id,can_retry:true}).canApply,true);
 assert.equal(R.view({state:'denied',restaurant_id:id,can_retry:false}).canApply,false);
 assert.equal(R.view({state:'pending',restaurant_id:id}).canApply,false);
});
test('fail closed on invalid backend result',()=>{
 assert.throws(()=>R.view({state:'approved',restaurant_id:id,access:'unknown'}));
 assert.throws(()=>R.view({state:'approved',restaurant_id:'invalid',access:'active'}));
 assert.throws(()=>R.view(null));
});
test('adapter sends only location ID and uses server status',async()=>{
 const calls=[]; const a=R.createAdapter({rpc:async(name,args)=>{calls.push([name,args]);return {data:name.includes('status')?{state:'approved',restaurant_id:id,access:'subscription_required',review_case:'private'}:'pending'};}});
 assert.equal(await a.request(id),'pending');
 assert.deepEqual(await a.status(),{state:'approved',restaurant_id:id,access:'subscription_required'});
 assert.deepEqual(calls,[['tr_business_request_claim_v12',{p_restaurant:id}],['tr_business_claim_status_v12',{}]]);
});
test('invalid id and backend failures never grant access',async()=>{
 let calls=0;const a=R.createAdapter({rpc:async()=>{calls++;return {error:{message:'server internals'}};}});
 await assert.rejects(a.request('invalid'));assert.equal(calls,0);
 await assert.rejects(a.status(),/Unable to complete/);
});
