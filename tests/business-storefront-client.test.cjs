const test=require('node:test');
const assert=require('node:assert/strict');
const B=require('../business/storefront-client.js');
const id='83000000-0000-4000-8000-000000000101';
test('actual persistence only through RPC and no local success',async()=>{
 const seen=[];const api=B.adapter({rpc:async(name,params)=>{seen.push([name,params]);return {data:{revision:2,bio:'Stored'}};}});
 const r=await api.saveProfile(id,{bio:'Stored',accent:'#295848',published:true,revision:1});assert.equal(r.revision,2);
 assert.deepEqual(seen[0],['tr_business_save_profile_v12',{p_restaurant:id,p_bio:'Stored',p_accent:'#295848',p_published:true,p_revision:1}]);
 await api.owner(id);await api.guest(id);assert.equal(seen[1][0],'tr_business_workspace_v12');assert.equal(seen[2][0],'tr_business_guest_storefront_v12');
});
test('server failures do not report success',async()=>{
 const a=B.adapter({rpc:async()=>({error:{code:'40001'}})});await assert.rejects(a.saveProfile(id,{}),/Another device/);
 const b=B.adapter({rpc:async()=>({error:{code:'42501'}})});await assert.rejects(b.owner(id),/Unable/);
});
test('native hook is off by default, requires staging and injects guest and owner entry',async()=>{
 const {installBusiness}=await import('../native/business-hooks.mjs');
 const src='<script src="app-pro.js"></script>\n<div id="proEntry" class="card" hidden>\n  selectedRestaurantId=r.id;\n<div id="rMeta" class="muted" style="font-size:12px;margin-top:4px">TableRec community ratings</div>';
 assert.equal(installBusiness(src),src);assert.throws(()=>installBusiness(src,{enabled:true}),/staging backend/);
 const html=installBusiness('const SUPABASE_URL="https://umebssapbiaitjlwnvtm.supabase.co";'+src,{enabled:true});
 assert.ok(html.includes('trBusinessEntry'));assert.ok(html.includes('trBusinessGuest'));assert.ok(html.includes('app-business.js'));assert.ok(html.includes('loadGuest(r.id)'));
});
