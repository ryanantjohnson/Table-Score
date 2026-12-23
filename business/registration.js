/* Claim UI adapter. No credentials, real account provisioning, billing, or Google calls. */
(function(root){
'use strict';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PRICE='$49.99/month per location';
const RESULTS=new Set(['denied','already_linked','pending','pending_elsewhere','retry_later','location_unavailable']);
function locationId(id){if(typeof id!=='string'||!UUID.test(id))throw Error('Choose an existing restaurant location.');return id;}
function validateStatus(value){
 if(!value||!['denied','not_started','pending','approved'].includes(value.state))throw Error('Unable to check application status.');
 if(value.state==='not_started'||value.state==='denied'&&!value.restaurant_id)return {state:value.state};
 const restaurant_id=locationId(value.restaurant_id);
 if(value.state==='approved'){
  if(!['subscription_required','active'].includes(value.access))throw Error('Unable to check subscription status.');
  return {state:'approved',restaurant_id,access:value.access};
 }
 return {state:value.state,restaurant_id,can_retry:value.can_retry===true};
}
function view(status){
 const s=validateStatus(status);
 if(s.state==='not_started')return {title:'Claim your restaurant',body:'Select the exact existing restaurant location to request access.',canApply:true,canManage:false};
 if(s.state==='pending')return {title:'Application received',body:'TableRec must confirm you are authorized to manage this location before you can access business tools.',canApply:false,canManage:false};
 if(s.state==='approved'&&s.access==='active')return {title:'Business access active',body:'Your restaurant is approved and has an active business plan.',canApply:false,canManage:true};
 if(s.state==='approved')return {title:'Ownership approved',body:'Your location is verified. An active business plan is required to unlock management tools.',canApply:false,canManage:false};
 if(s.restaurant_id)return {title:'Application not approved',body:s.can_retry?'You can submit a new request.':'Contact support for assistance or try again after 24 hours.',canApply:s.can_retry,canManage:false};
 return {title:'Secure business sign-in required',body:'Sign in with a confirmed dedicated business account and two-factor authentication.',canApply:false,canManage:false};
}
function createAdapter(client){
 if(!client||typeof client.rpc!=='function')throw Error('Business sign-in is unavailable.');
 async function rpc(name,args){const response=await client.rpc(name,args);if(!response||response.error)throw Error('Unable to complete the request. Please try again.');return response.data;}
 return Object.freeze({
  status:async()=>validateStatus(await rpc('tr_business_claim_status_v12',{})),
  request:async id=>{const value=await rpc('tr_business_request_claim_v12',{p_restaurant:locationId(id)});if(!RESULTS.has(value))throw Error('Unable to check request status.');return value;}
 });
}
const resultMessages=Object.freeze({denied:'Secure sign-in required.',already_linked:'This business account is already linked to a location.',pending:'Your request was received.',pending_elsewhere:'This business account already has a pending application.',retry_later:'Please wait 24 hours before submitting another request.',location_unavailable:'Select an existing TableRec restaurant.'});
root.TableRecBusinessRegistration=Object.freeze({PRICE,locationId,validateStatus,view,createAdapter,resultMessages});
if(typeof module==='object'&&module.exports)module.exports=root.TableRecBusinessRegistration;
})(typeof window==='object'?window:globalThis);
