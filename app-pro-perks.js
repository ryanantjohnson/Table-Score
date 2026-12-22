/* Optional Pro perks. Device icons never affect account or rating credibility. */
(function(root){
'use strict';
const icons=Object.freeze([['classic','Classic'],['sage','Herb Garden'],['espresso','Espresso'],['midnight','Midnight']].map(Object.freeze));
const validIcon=id=>icons.some(x=>x[0]===id);
const canChoose=(id,active)=>validIcon(id)&&(id==='classic'||active===true);
const validEarly=(r,id)=>!!id&&r?.user_id===id&&typeof r.active==='boolean'&&typeof r.opted_in==='boolean'&&r.eligible===(r.active&&r.opted_in);
if(typeof module==='object'&&module.exports){module.exports={icons,validIcon,canChoose,validEarly};return;}
const cfg=root.TableRecProConfig;
if(!cfg?.showEntry)return;
const owner=()=>typeof currentUser!=='undefined'?currentUser?.id||null:null;
const client=()=>typeof db!=='undefined'?db:null;
const deadline=p=>typeof tableRecRequestDeadline==='function'?tableRecRequestDeadline(p,12000,'Pro check timed out.'):p;
const el=(tag,cls,txt)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt)n.textContent=txt;return n;};
const button=txt=>{const n=el('button','secondary',txt);n.type='button';return n;};
let generation=0;
const alive=(host,id,epoch)=>host.isConnected&&owner()===id&&generation===epoch;
async function rpc(name,args,id){
 const r=await deadline(client().rpc(name,args||{}));
 if(r.error||r.data?.user_id!==id)throw Error('Account check failed');
 return r.data;
}
function mountIconPicker(host){
 if(!cfg.nativeIconsEnabled||!root.Capacitor?.isNativePlatform?.())return;
 const bridge=root.Capacitor?.Plugins?.TableRecAppIcon;
 if(!bridge?.getIcon||!bridge?.setIcon)return;
 const section=el('div','tr-pro-perk');section.append(el('h4','','Home-screen app icon'));
 const status=el('p','muted','Checking available icons…');status.setAttribute('role','status');section.append(status);host.append(section);
 const id=owner(),epoch=generation;
 let active=false,current='classic',busy=false;
 const live=()=>alive(section,id,epoch);
 async function refresh(){
  try{
   const native=await bridge.getIcon();if(!live())return;
   if(!native?.supported||!validIcon(native.icon)){status.textContent='Alternate icons are unavailable on this device.';return;}
   current=native.icon;
   try{active=(await rpc('get_my_pro_customization_v12',{},id)).active===true;}catch{active=false;}
   if(live())render();
  }catch{if(live())status.textContent='App icon settings are unavailable on this device.';}
 }
 function render(){
  section.replaceChildren(el('h4','','Home-screen app icon'),el('p','muted','Changes the icon on this device only. Classic is always available.'));
  const choices=el('div','tr-pro-icon-grid');
  for(const [key,name] of icons){
   const b=button(name);b.className='tr-pro-icon-choice';b.setAttribute('aria-pressed',String(key===current));b.disabled=busy||!canChoose(key,active)||key===current;
   const img=el('img','tr-pro-icon-preview');img.src='pro-icons/'+key+'.png';img.alt='';b.prepend(img);
   b.onclick=async()=>{
    if(busy||!live()||key===current||!canChoose(key,active))return;
    busy=true;render();status.textContent='Applying icon…';
    try{
      // Always check active access again when changing to a premium icon.
      if(key!=='classic'&&(await rpc('get_my_pro_customization_v12',{},id)).active!==true){active=false;throw Error('Membership inactive');}
      if(!live())return;
      const result=await bridge.setIcon({icon:key});
      if(!live())return;
      if(result?.icon!==key)throw Error('Icon change not confirmed');
      current=key;status.textContent='Icon updated. Your launcher may take a moment to refresh.';
    }catch{if(live()){status.textContent='Could not confirm the icon change. Reopen Edit Profile to retry.';}}
    finally{busy=false;if(live())render();}
   };choices.append(b);
  }
  section.append(choices,status);
  if(!status.textContent||status.textContent==='Checking available icons…')status.textContent=active?'Pick an icon. Your system may ask you to confirm.':'Pro unlocks alternate icons. You can return to Classic without Pro.';
 }
 void refresh();
}
function mountEarlyAccess(host){
 if(!cfg.earlyAccessEnabled)return;
 const section=el('section','card tr-pro-perk');
 section.append(el('h3','','Early access'),el('p','muted','Try eligible new features before general release. Optional; previews may be unfinished.'));
 const status=el('p','muted','Checking preference…');status.setAttribute('role','status');section.append(status);host.append(section);
 const id=owner(),epoch=generation;let pref=null,busy=false;
 const live=()=>alive(section,id,epoch);
 const action=button('Join early access');action.disabled=true;section.append(action);
 function render(){
   action.textContent=pref?.opted_in?'Leave early access':'Join early access';
   action.disabled=busy||!pref||(!pref.active&&!pref.opted_in);
   status.textContent=!pref?'Preference unavailable. Refresh status to try again.':pref.eligible?'You’re opted in. No experiments are open yet.':pref.opted_in?'Your preference is saved, but access is paused until Pro is active. You can leave anytime.':pref.active?'You’re not enrolled. Join whenever you like.':'An active Pro membership is required.';
 }
 action.onclick=async()=>{
  if(!live()||busy||!pref||(!pref.active&&!pref.opted_in))return;
  busy=true;action.disabled=true;status.textContent='Saving preference…';
  try{const response=await rpc('set_my_pro_early_access_v12',{p_enabled:!pref.opted_in},id);if(!live())return;if(!validEarly(response,id))throw Error('Invalid response');pref=response;}
  catch{if(live()){pref=null;status.textContent='Preference could not be confirmed.';}}
  finally{busy=false;if(live())render();}
 };
 if(!id){render();status.textContent='Sign in to manage early access.';return;}
 void rpc('get_my_pro_early_access_v12',{},id).then(r=>{if(live()){pref=validEarly(r,id)?r:null;render();}}).catch(()=>{if(live())render();});
}
root.TableRecProPerks=Object.freeze({mountIconPicker,mountEarlyAccess,invalidate(){generation++;}});
})(typeof window!=='undefined'?window:globalThis);
