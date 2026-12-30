/* Membership checkout for the existing Pro screen; store and server must both authorize. */
(function(root){
'use strict';
let busy=false, pendingVerification=new Set();
const model=()=>root.TableRecProPurchase;
function canPurchase(config,status,packageData,id){
 return config?.billingEnabled===true&&config?.purchasesEnabled===true&&model()?.validStatus(status,id)===true&&status.active===false&&status.purchases_enabled===true&&model().validMonthlyOffer(packageData,status.offer_product_ids);
}
function nativeStore(config){return config?.billingEnabled===true&&!!root.TableRecBilling&&root.Capacitor?.isNativePlatform?.()===true;}
function mount(host,{getUser,getClient,access,onAccessChanged}){
 if(!host)return;
 const config=root.TableRecProConfig,owner=()=>{const u=getUser();return u?.is_anonymous===true?null:u?.id;};
 const id=owner(),current=()=>host.isConnected&&owner()===id;
 host.innerHTML='<p class="pr-note" data-membership-status role="status" aria-live="polite"></p><div style="display:grid;gap:10px"><button type="button" class="primary" data-membership-buy hidden disabled>Subscribe</button><button type="button" class="secondary" data-membership-restore hidden disabled>Restore purchases</button><button type="button" class="secondary" data-membership-check hidden>Refresh membership</button><button type="button" class="secondary" data-membership-manage hidden>Manage subscription</button></div><p class="pr-note"><a href="legal.html">Privacy &amp; terms</a> · <a href="mailto:support@tablerec.co">Get help</a></p>';
 const q=n=>host.querySelector('[data-membership-'+n+']'),say=t=>{if(current())q('status').textContent=t;};
 const buy=q('buy'),restore=q('restore'),check=q('check'),manage=q('manage');
 let status=null,plan=null,checking=false;
 function controls(){
  if(!current())return;
  const complimentary=['first_round','tester'].includes(status?.source);
  buy.hidden=!canPurchase(config,status,plan,id)||pendingVerification.has(id);buy.disabled=busy||checking||buy.hidden;
  restore.hidden=!nativeStore(config)||status?.restores_enabled!==true||complimentary;restore.disabled=busy||checking||restore.hidden;
  manage.hidden=!nativeStore(config)||complimentary;manage.disabled=busy||checking;
  check.hidden=!nativeStore(config);check.disabled=busy||checking;
 }
 async function readStatus(){
  const result=await getClient()?.functions.invoke('pro-status',{body:{}});
  if(!current()||result?.error||!model()?.validStatus(result?.data,id))throw Error('Unavailable');
  return result.data;
 }
 async function refresh({notify=false}={}){
  if(!current()||checking||!id||!nativeStore(config))return;
  checking=true;status=null;plan=null;controls();say('Checking membership…');
  try{
   status=await readStatus();
   if(status.active){
    pendingVerification.delete(id);
    say(status.source==='first_round'?'First Round includes complimentary Pro. No subscription required.':status.source==='tester'?'Your tester access is active. No payment required.':'Your Pro subscription is active.');
    if(!busy&&(notify||!access))onAccessChanged();
   }else if(pendingVerification.has(id)){
    say('Your store action is not confirmed yet. Restore or refresh; do not subscribe again.');
   }else if(config.purchasesEnabled===true&&status.purchases_enabled===true){
    const result=await root.TableRecBilling.offerings(id,status.store_public_keys);
    if(!current())return;
    plan=model().eligibleOffers(result,config.offering,status.offer_product_ids)[0]||null;
    if(plan){buy.textContent='Subscribe · '+plan.product.priceString+'/month';say(plan.product.priceString+' per month, auto-renews until canceled in your store settings. No free trial. You can cancel future renewals at any time.');}
    else say('The approved monthly plan is unavailable. No payment has been started.');
   }else say('New memberships are not open yet. No payment has been started.');
  }catch{status=null;plan=null;say('Membership status unavailable. No new payment has been started.');}
  finally{checking=false;controls();}
 }
 async function transact(kind){
  if(busy||checking||!current()||!nativeStore(config))return;
  if(kind==='buy'&&(!canPurchase(config,status,plan,id)||pendingVerification.has(id)))return;
  if(kind==='restore'&&status?.restores_enabled!==true)return;
  busy=true;controls();let storeStarted=false;
  try{
   const latest=await readStatus();
   if(kind==='buy'&&!canPurchase(config,latest,plan,id))throw Error('Unavailable');
   if(kind==='restore'&&(latest.restores_enabled!==true||['first_round','tester'].includes(latest.source)))throw Error('Unavailable');
   if(!current())return;
   storeStarted=true;if(kind==='buy')pendingVerification.add(id);
   if(kind==='buy')await root.TableRecBilling.purchase(id,plan,latest.offer_product_ids,latest.store_public_keys);
   else await root.TableRecBilling.restore(id,latest.store_public_keys);
   if(current())await refresh({notify:true});
  }catch(error){
   if(error?.userCancelled===true&&storeStarted){pendingVerification.delete(id);say('Purchase canceled.');}
   else say(storeStarted?'Store result not confirmed. Restore or refresh before trying again.':'Membership unavailable. No store action started.');
  }finally{busy=false;controls();if(current()&&status?.active)onAccessChanged();}
 }
 buy.onclick=()=>void transact('buy');restore.onclick=()=>void transact('restore');check.onclick=()=>void refresh({notify:true});
 manage.onclick=()=>{if(current()){const platform=root.Capacitor?.getPlatform?.();if(platform==='ios'||platform==='android')root.open(platform==='ios'?'https://apps.apple.com/account/subscriptions':'https://play.google.com/store/account/subscriptions','_blank','noopener');}};
 say(access?'Your Pro access is active.':'Membership purchases are not open yet. No charge has been made.');controls();
 if(id&&nativeStore(config)&&!busy)void refresh();
}
root.TableRecProMembership=Object.freeze({mount,canPurchase});
})(typeof window!=='undefined'?window:globalThis);
