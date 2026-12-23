/* Inactive in launch builds. Server status, never local storage, authorizes Pro. */
(() => {
  const config=window.TableRecProConfig;
  let dialog=null, busy=false, status=null, packages=[], selected=null, generation=0;
  const owner=()=>typeof currentUser!=='undefined'&&currentUser?.is_anonymous!==true?currentUser?.id:null;
  const client=()=>typeof db!=='undefined'?db:null;
  const ready=()=>Object.values(config.features).every(x=>x===true)&&config.publicStylesEnabled===true&&config.nativeIconsEnabled===true&&config.earlyAccessEnabled===true;
  const purchaseModel=()=>window.TableRecProPurchase;
  const storeReady=()=>config.billingEnabled===true&&!!window.TableRecBilling;
  const checkoutReady=()=>config.showEntry===true&&storeReady()&&config.purchasesEnabled===true&&ready()&&status?.purchases_enabled===true&&status?.active===false;
  async function requestStatus(){
    const c=client();
    if(config.privatePilot===true){
      if(typeof SUPABASE_URL==='undefined'||SUPABASE_URL!=='https://umebssapbiaitjlwnvtm.supabase.co'||config.billingEnabled!==false||config.purchasesEnabled!==false)throw Error('Unsafe pilot configuration');
      const result=await c.rpc('get_my_pro_access_v12');
      if(result.error)return result;
      return {...result,data:{...result.data,purchases_enabled:false,restores_enabled:false,offer_product_ids:[]}};
    }
    return c.functions.invoke('pro-status',{body:{}});
  }
  function message(copy){const el=dialog?.querySelector('#proStatus');if(el)el.textContent=copy;}
  function controls(){
    if(!dialog)return;
    dialog.querySelector('#proSubscribe').disabled=busy||!owner()||!checkoutReady()||!selected;
    dialog.querySelector('#proSubscribe').hidden=status?.active===true||!config.purchasesEnabled;
    dialog.querySelector('#proRestore').disabled=busy||!owner()||!storeReady()||status?.restores_enabled!==true;
    dialog.querySelector('#proRestore').hidden=!storeReady()||status?.source==='first_round'||status?.source==='tester';
    dialog.querySelector('#proRefresh').disabled=busy;
    dialog.querySelector('#proManage').hidden=!storeReady()||status?.source==='first_round'||status?.source==='tester';
    dialog.querySelector('#proClose').disabled=busy;
  }
  async function refresh(){
    const id=owner(),epoch=++generation;dialog?.querySelector("#proPerks")?.replaceChildren();status=null;packages=[];selected=null;renderPlans();controls();
    if(!id){message('Sign in to manage Pro. Core restaurant discovery and Run It stay free.');return;}
    message('Checking your account…');
    try{
      const result=await requestStatus();
      if(epoch!==generation||owner()!==id)return;
      if(result.error||!(purchaseModel()?.validStatus(result.data,id)??(result.data?.user_id===id&&typeof result.data?.active==='boolean')))throw Error('status');
      status=result.data;
      const perks=dialog?.querySelector("#proPerks");if(perks){perks.replaceChildren();window.TableRecProPerks?.mountEarlyAccess(perks);}
      renderPlans();
      if(status.active)message(status.source==='first_round'?'Your First Round badge includes complimentary Pro. No subscription or payment card needed.':status.source==='tester'?'Your Pro tester access is active. No paid subscription needed.':'Your Pro membership is active.');
      else message(config.privatePilot?'Private Pro test: access must be granted to your test account. No payment is possible.':checkoutReady()?'Choose a monthly plan to continue.':'New Pro subscriptions are not available right now. No payment has been started.');
      if(checkoutReady()){
        const offers=await window.TableRecBilling.offerings(id);
        if(epoch!==generation||owner()!==id)return;
        packages=purchaseModel()?.eligibleOffers(offers,config.offering,status.offer_product_ids)||[];
        renderPlans();
        if(!packages.length)message('The approved monthly plan is unavailable or has a pricing mismatch. No payment has been started.');
      }
    }catch(_){if(epoch===generation)message('Account status is temporarily unavailable. No purchase has been started.');}
    finally{if(epoch===generation)controls();}
  }
  function renderPlans(){
    const area=dialog?.querySelector('#proPlans');if(!area)return;area.replaceChildren();
    dialog.querySelector('#proStatusPill').textContent=status?.active?(status.source==='first_round'?'First Round · Complimentary Pro':status.source==='tester'?'Pro · Tester access':'TableRec Pro · Active'):(checkoutReady()?'TableRec Pro':'TableRec Pro · Preview');
    const terms=dialog.querySelector('#proTerms');terms.textContent=status?.active?(status.source==='subscription'?'Manage your existing membership using your app store account.':'No billing is required for this access.'):'No payment has been started.';
    if(status?.active){return;}
    if(!packages.length){const p=document.createElement('p');p.textContent='Planned membership: $2.99/month. Store pricing will be confirmed before signup opens.';area.append(p);}
    for(const p of packages){
      const button=document.createElement('button');button.className='secondary';button.type='button';button.setAttribute('aria-pressed','false');
      button.textContent='Monthly · '+p.product.priceString;
      button.onclick=()=>{if(busy)return;selected=p;for(const b of area.children)b.setAttribute('aria-pressed',String(b===button));dialog.querySelector('#proTerms').textContent=p.product.priceString+' billed each month.'+' Payment is charged to your Apple or Google account. Subscription renews automatically unless canceled in store settings. No free trial. Canceling stops future renewals; access continues through the paid period unless refunded or revoked.';controls();};area.append(button);
    }
  }
  async function transact(kind){
    if(busy||!owner()||!storeReady())return;
    const id=owner();
    if(kind==='purchase'&&(!selected||!checkoutReady()))return;
    if(kind==='restore'&&status?.restores_enabled!==true)return;
    let storeStarted=false;busy=true;controls();message(kind==='restore'?'Restoring purchases…':'Opening your app store…');
    try{
      // Revalidate fresh membership and release gates immediately before the store action.
      const check=await requestStatus();
      if(owner()!==id||check.error||!purchaseModel()?.validStatus(check.data,id))throw Error('status changed');
      status=check.data;
      if(kind==='restore'){if(status.restores_enabled!==true)throw Error('restore unavailable');storeStarted=true;await window.TableRecBilling.restore(id);}
      else{if(!checkoutReady()||!purchaseModel()?.validMonthlyOffer(selected,status.offer_product_ids)){await refresh();message('Membership availability changed. No purchase was started.');return;}storeStarted=true;await window.TableRecBilling.purchase(id,selected,status.offer_product_ids);}
      if(owner()!==id){message('Account changed. Reopen Pro to check your membership.');return;}
      await refresh();
      if(!status?.active)message('The store action finished, but Pro is not confirmed yet. Refresh status shortly. Do not buy again.');
    }catch(error){message(!storeStarted?'Account or store availability changed. No store action was started.':error?.userCancelled?'Purchase canceled. No new membership was activated.':'We couldn’t confirm the store action. Use Restore purchases or check your store subscriptions before trying another purchase.');}
    finally{busy=false;controls();}
  }
  function close(){if(busy||!dialog)return;generation++;dialog.remove();dialog=null;document.removeEventListener('keydown',keys);if(typeof unlockBackgroundScroll==='function')unlockBackgroundScroll();prior?.focus();}
  let prior;
  function keys(event){
    if(event.key==='Escape'){event.preventDefault();close();}
    if(event.key==='Tab'&&dialog){const items=[...dialog.querySelectorAll('button:not(:disabled),a[href]')];if(event.shiftKey&&document.activeElement===items[0]){event.preventDefault();items.at(-1)?.focus();}else if(!event.shiftKey&&document.activeElement===items.at(-1)){event.preventDefault();items[0]?.focus();}}
  }
  function open(){
    if(dialog)return;prior=document.activeElement;if(typeof closeSettings==='function')closeSettings();
    dialog=document.createElement('div');dialog.className='modal';dialog.id='proModal';
    dialog.innerHTML=`<section class="sheet" role="dialog" aria-modal="true" aria-labelledby="proTitle" style="max-height:88dvh;overflow:auto"><div class="section-head"><h2 id="proTitle">A little more TableRec.</h2><button id="proClose" class="secondary">Close</button></div><p class="pill" id="proStatusPill">TableRec Pro · Preview</p><p>More ways to find your next favorite.</p><div class="card"><h3>Happy Hour Locator</h3><p>Explore published specials, times, and deal details near you or in a new city.</p><h3>Cook at Home</h3><p>Find recipes using ingredients you already have, see what you’re missing, or let Run It choose a recipe.</p><h3>Pro customization</h3><p>Exclusive cosmetic badges, titles, profile frames, app accent colors and Run It effects.</p><p class="muted">Pro features are available when enabled for your account.</p></div><p>Restaurant discovery, rating, and the core Run It experience stay free.</p><div id="proPlans" style="display:grid;gap:10px"><p>Planned membership: $2.99/month. Store pricing will be confirmed before signup opens.</p></div><p id="proTerms" class="muted">No payment is collected from this preview.</p><div id="proPerks"></div><p id="proStatus" role="status" aria-live="polite"></p><button id="proSubscribe" class="primary" disabled>Continue with Pro</button><button id="proRestore" class="secondary">Restore purchases</button><button id="proRefresh" class="secondary">Refresh status</button><button id="proManage" class="secondary">Manage store subscription</button><p><a href="legal.html">Privacy & terms</a> · <a href="mailto:support@tablerec.co">Get help</a></p></section>`;
    document.body.append(dialog);if(typeof lockBackgroundScroll==='function')lockBackgroundScroll();document.addEventListener('keydown',keys);
    dialog.querySelector('#proClose').onclick=close;
    if(config.showEntry&&window.TableRecProFeatures){
      const area=dialog.querySelector('#proPlans');
      const actions=document.createElement('div');actions.style.cssText='display:grid;gap:8px';
      for(const [key,label] of [['happyHour','Explore Happy Hours'],['cookAtHome','Cook at Home']]){
        if(!config.features[key])continue;
        const b=document.createElement('button');b.type='button';b.className='secondary';b.textContent=label;
        b.onclick=()=>{if(busy)return;close();void window.TableRecProFeatures.open(key);};actions.append(b);
      }
      if(actions.children.length)area.before(actions);
    }
    dialog.querySelector('#proSubscribe').onclick=()=>transact('purchase');dialog.querySelector('#proRestore').onclick=()=>transact('restore');
    dialog.querySelector('#proRefresh').onclick=()=>{if(!busy)void refresh();};
    dialog.querySelector('#proManage').onclick=()=>{const platform=window.Capacitor?.getPlatform?.();if(platform==='ios')window.open('https://apps.apple.com/account/subscriptions','_blank','noopener');else if(platform==='android')window.open('https://play.google.com/store/account/subscriptions','_blank','noopener');else message('Manage an existing subscription through the Apple App Store or Google Play account used to purchase it.');};
    dialog.querySelector('#proClose').focus();void refresh();
  }
  async function access(){
    const id=owner();if(!id)return false;
    try{const result=await requestStatus();return owner()===id&&!result.error&&purchaseModel()?.validStatus(result.data,id)===true&&result.data.active===true;}catch{return false;}
  }
  window.TableRecPro={open,refresh,hasAccess:access};
  document.addEventListener('DOMContentLoaded',()=>{
    const entry=document.getElementById('proEntry');if(entry)entry.hidden=!config.showEntry;
    client()?.auth.onAuthStateChange(()=>{generation++;status=null;packages=[];selected=null;window.TableRecProPerks?.invalidate();dialog?.querySelector("#proPerks")?.replaceChildren();void window.TableRecBilling?.reset();if(dialog){renderPlans();message('Account changed. Refresh status to continue.');controls();}});
  });
})();
