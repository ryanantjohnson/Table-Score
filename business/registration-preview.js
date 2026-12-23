/* Offline mock only. The production applicant must not have review controls. */
(function(){
'use strict';
const R=window.TableRecBusinessRegistration;
const $=id=>document.getElementById(id);
let state={state:'not_started'};
function render(){
 const v=R.view(state);
 $('statusTitle').textContent=v.title;
 $('statusBody').textContent=v.body;
 $('claimForm').hidden=!v.canApply;
 $('workspace').hidden=!v.canManage;
 const opt=Array.from($('location').options).find(o=>o.value===state.restaurant_id);
 $('locationLabel').textContent=opt?opt.textContent:'';
 $('approve').disabled=state.state!=='pending';
 $('deny').disabled=state.state!=='pending';
 $('active').disabled=state.state!=='approved'||state.access!=='subscription_required';
}
$('claimForm').addEventListener('submit',e=>{
 e.preventDefault();
 if(!R.view(state).canApply||!$('authority').checked)return;
 try {state={state:'pending',restaurant_id:R.locationId($('location').value)};$('notice').textContent='Demo request received.';render();}
 catch { $('notice').textContent='Choose an existing restaurant location.'; }
});
$('reset').addEventListener('click',()=>{state={state:'not_started'};$('claimForm').reset();$('notice').textContent='';render();});
$('approve').addEventListener('click',()=>{if(state.state==='pending'){state={...state,state:'approved',access:'subscription_required'};$('notice').textContent='Demo review approved.';render();}});
$('deny').addEventListener('click',()=>{if(state.state==='pending'){state={...state,state:'denied',can_retry:false};$('notice').textContent='Demo review denied.';render();}});
$('active').addEventListener('click',()=>{if(state.state==='approved'){state={...state,access:'active'};$('notice').textContent='Demo access activated. No charge.';render();}});
render();
})();
