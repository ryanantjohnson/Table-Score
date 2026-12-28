/* TableRec 1.2: cosmetic preferences are separate from all earned rewards.
 * The server alone accepts or returns an active member's choices. */
(function(root){
'use strict';
const choices=Object.freeze({
 badge:Object.freeze([['none','None',''],['royalty','Table Royalty','♛'],['connoisseur','The Connoisseur','✦'],['fine-taste','Fine Taste','◇'],['flavor-chaser','Flavor Chaser','✷'],['taste-explorer','Taste Explorer','✧'],['vip-table','VIP Table','◈']]),
 title:Object.freeze([['none','None'],['professional-foodie','Professional Foodie'],['menu-explorer','Certified Menu Explorer'],['the-usual','The Usual'],['chief-taste','Chief Taste Officer'],['table-enthusiast','Table Enthusiast'],['always-hungry','Always Hungry'],['food-snob','Food Snob']]),
 frame:Object.freeze([['none','Classic'],['copper','Copper Edge'],['midnight','Midnight Edge'],['pearl','Pearl Edge'],['sunset','Sunset Ring']]),
 accent:Object.freeze([['none','TableRec Orange'],['sage','Sage Green'],['berry','Vintage Burgundy'],['ocean','Ocean Blue'],['espresso','Espresso']]),
 animation:Object.freeze([['none','Classic'],['bounce','Pop'],['slide','Slide'],['glow','Spotlight']])
});
const DEFAULT=Object.freeze({badge:'none',title:'none',frame:'none',accent:'none',animation:'none',show_pro:false});
const fields=Object.keys(choices);
function normalize(input){
  const out={...DEFAULT};
  for(const k of fields)if(choices[k].some(([id])=>id===input?.[k]))out[k]=input[k];
  out.show_pro=input?.show_pro===true;return out;
}
function isValid(input){return !!input&&typeof input==='object'&&Object.keys(input).length===6&&fields.every(k=>choices[k].some(([id])=>id===input[k]))&&typeof input.show_pro==='boolean';}
const same=(a,b)=>JSON.stringify(normalize(a))===JSON.stringify(normalize(b));
const activeStyle=response=>response?.active===true&&isValid(response.style)?normalize(response.style):{...DEFAULT};
const label=(field,id)=>choices[field]?.find(x=>x[0]===id)?.[1]||'';
function newGate(owner){let n=0;return {invalidate(){n++;},start(){const id=owner(),generation=++n;return ()=>!!id&&owner()===id&&n===generation;}};}
const model={choices,DEFAULT,normalize,isValid,same,activeStyle,label,newGate};
if(typeof module==='object'&&module.exports){module.exports=model;return;}
const config=root.TableRecProConfig;
if(!config?.showEntry||!config.features?.customization)return;
const owner=()=>typeof currentUser!=='undefined'?currentUser?.id||null:null;
const client=()=>typeof db!=='undefined'?db:null;
const deadline=(promise,message)=>typeof tableRecRequestDeadline==='function'?tableRecRequestDeadline(promise,12000,message):promise;
const byId=id=>document.getElementById(id);
let current={account:null,active:false,style:{...DEFAULT},checked:0},editor=null,publicSeq=0,request=null;
const gate=newGate(owner),ttl=60000;
const el=(tag,cls,copy)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(copy!=null)n.textContent=copy;return n;};
function badgeNode(id){
 const entry=choices.badge.find(x=>x[0]===id);if(!entry||id==='none')return null;
 const b=el('span','tr-pro-medallion',entry[2]);b.dataset.badge=id;b.title=entry[1]+' · Pro cosmetic';b.setAttribute('aria-label',b.title);return b;
}
function renderAt(prefix,raw){
 const v=normalize(raw),avatar=byId(prefix+'Avatar'),title=byId(prefix+'Title');
 if(avatar){if(v.frame==='none')delete avatar.dataset.trProFrame;else avatar.dataset.trProFrame=v.frame;}
 const id=prefix+'ProCosmetics';let extra=byId(id);
 if(!title){extra?.remove();return;}
 if(!extra){extra=el('div','tr-pro-profile-cosmetics');extra.id=id;title.after(extra);}
 extra.replaceChildren();
 // A separate cosmetic title never replaces an earned/assigned profile title.
 const badge=badgeNode(v.badge);if(badge)extra.append(badge);
 if(v.title!=='none')extra.append(el('span','tr-pro-title',label('title',v.title)));
 if(v.show_pro)extra.append(el('span','tr-pro-member','PRO'));
 extra.hidden=!extra.children.length;
}
function applyOwn(){
 const v=current.account===owner()&&current.active?current.style:DEFAULT;
 renderAt('profile',v);
 const html=document.documentElement;
 if(v.accent==='none')delete html.dataset.trProAccent;else html.dataset.trProAccent=v.accent;
 if(v.animation==='none')delete html.dataset.trProAnimation;else html.dataset.trProAnimation=v.animation;
}
function clearOwn(){gate.invalidate();request=null;current={account:null,active:false,style:{...DEFAULT},checked:0};applyOwn();}
async function refresh(force=false){
 const id=owner();if(!id){clearOwn();return current;}
 if(current.account!==id){clearOwn();current.account=id;}
 if(!force&&current.checked&&Date.now()-current.checked<ttl){applyOwn();return current;}
 if(request)return request;
 const alive=gate.start();
 const pending=(async()=>{
  try{
   const r=await deadline(client().rpc('get_my_pro_customization_v12'),'Pro style check took too long.');
   if(!alive())return null;
   if(r.error||r.data?.user_id!==id||typeof r.data?.active!=='boolean'||(r.data.active&&!isValid(r.data.style)))throw Error('Customization unavailable');
   current={account:id,active:r.data.active,style:activeStyle(r.data),checked:Date.now()};
  }catch{if(alive())current={account:id,active:false,style:{...DEFAULT},checked:0,error:true};}
  if(!alive())return null;
  applyOwn();return current;
 })();
 request=pending;try{return await pending;}finally{if(request===pending)request=null;}
}
function renderOwn(){applyOwn();void refresh();}
function clearPublic(){publicSeq++;renderAt('publicProfile',DEFAULT);}
async function renderPublic(id){
 clearPublic();if(!config.publicStylesEnabled||!id||!owner())return;
 const seq=publicSeq,viewer=owner();
 try{
  const r=await deadline(client().rpc('get_public_pro_customization_v12',{p_user_id:id}),'Public style check took too long.');
  if(seq!==publicSeq||owner()!==viewer||typeof viewedProfile==='undefined'||viewedProfile?.id!==id)return;
  if(!r.error&&r.data?.active===true)renderAt('publicProfile',{badge:r.data.style?.badge,title:r.data.style?.title,frame:r.data.style?.frame,show_pro:r.data.style?.show_pro});
 }catch{/* A missing or unavailable public endpoint reveals no premium styles. */}
}
const panelId='trProStyleSection';
function panel(){
 const host=byId('trProfileEditScroll');if(!host)return null;
 let p=byId(panelId);if(!p){p=el('section','tr-edit-section tr-pro-style');p.id=panelId;host.append(p);}return p;
}
function sample(style){
 const area=el('div','tr-pro-style-sample');const avatar=el('span','tr-pro-sample-avatar','TR');
 if(style.frame!=='none')avatar.dataset.trProFrame=style.frame;area.append(avatar);
 const side=el('div','tr-pro-sample-copy'),title=el('strong','',style.title==='none'?'Your profile':label('title',style.title));side.append(title);
 const b=badgeNode(style.badge);if(b)side.append(b);
 if(style.show_pro)side.append(el('span','tr-pro-member','PRO'));
 area.append(side);return area;
}
function renderEditor(){
 const p=panel();if(!p)return;p.replaceChildren();
 if(!editor){p.hidden=true;return;}p.hidden=false;
 p.append(el('h3','','Pro customization'));
 if(editor.loading){p.append(el('p','muted','Checking membership…'));return;}
 if(editor.error){p.append(el('p','muted','Could not check your membership. Your existing style is safe.'));const retry=el('button','secondary','Try again');retry.type='button';retry.onclick=()=>void openEditor(editor.account);p.append(retry);root.TableRecProPerks?.mountIconPicker(p);return;}
 if(!editor.active){
  p.append(el('p','muted','Unlock exclusive cosmetic badges, titles, frames, accent colors and Run It effects with TableRec Pro.'),sample({badge:'royalty',title:'chief-taste',frame:'copper',show_pro:true}));root.TableRecProPerks?.mountIconPicker(p);return;
 }
 const preview=sample(editor.draft);preview.id='trProStylePreview';p.append(preview,el('p','muted','Cosmetics only — earned badges and your existing profile title stay unchanged.'));
 const names={badge:'Pro badge',title:'Pro title',frame:'Profile photo frame',accent:'App accent color',animation:'Run It animation'};
 for(const k of fields){
   const l=el('label','tr-pro-style-field',names[k]);const select=el('select','');select.id='trProStyle_'+k;select.setAttribute('aria-label',names[k]);
   for(const [id,name,glyph] of choices[k]){const o=el('option','',glyph?glyph+'  '+name:name);o.value=id;select.append(o);}
   select.value=editor.draft[k];select.disabled=editor.busy;
   select.onchange=()=>{if(!editor?.active||editor.busy)return;editor.draft[k]=select.value;updatePreview();};
   l.append(select);p.append(l);
 }
 const l=el('label','tr-pro-style-toggle');const toggle=el('input','');toggle.type='checkbox';toggle.checked=editor.draft.show_pro;toggle.disabled=editor.busy;toggle.id='trProStyle_show_pro';toggle.onchange=()=>{if(!editor?.active||editor.busy)return;editor.draft.show_pro=toggle.checked;updatePreview();};l.append(toggle,el('span','','Show Pro membership on profile'));p.append(l);
 root.TableRecProPerks?.mountIconPicker(p);
}
function updatePreview(){const old=byId('trProStylePreview');if(old&&editor){const next=sample(editor.draft);next.id=old.id;old.replaceWith(next);}if(typeof trProfileEditorUpdate==='function')trProfileEditorUpdate();}
async function openEditor(id){
 if(id!==owner())return;const token={account:id,loading:true,active:false,busy:false};editor=token;renderEditor();
 const result=await refresh(true);
 if(editor!==token||owner()!==id)return;
 token.loading=false;token.error=!result||!!result.error;token.active=!!result?.active;
 token.original=normalize(result?.style);token.draft=normalize(result?.style);renderEditor();if(typeof trProfileEditorUpdate==='function')trProfileEditorUpdate();
}
function dirty(id){return editor?.account===id&&editor.active===true&&!editor.loading&&!same(editor.original,editor.draft);}
function setBusy(busy){if(!editor)return;editor.busy=!!busy;for(const n of byId(panelId)?.querySelectorAll('select,input,button')||[])n.disabled=editor.busy;}
async function saveEditor(id){
 if(!dirty(id))return false;
 const token=editor;if(id!==owner()||!isValid(token.draft))throw Error('Pro customization is unavailable.');
 const draft=normalize(token.draft);
 const r=await deadline(client().rpc('set_my_pro_customization_v12',{p_style:draft}),'Pro style save took too long.');
 if(editor!==token||id!==owner())throw Error('Account changed.');
 if(r.error||r.data?.user_id!==id||r.data?.active!==true||!isValid(r.data.style)||!same(draft,r.data.style)){
  if(r.error?.code==='42501'){clearOwn();editor=null;renderEditor();}
  throw Error('Could not save your Pro style. Confirm membership and try again.');
 }
 // Invalidate an older read so it cannot overwrite this committed style.
 gate.invalidate();request=null;current={account:id,active:true,style:normalize(r.data.style),checked:Date.now()};
 token.original=normalize(current.style);token.draft=normalize(current.style);applyOwn();return true;
}
function resetEditor(){editor=null;const p=byId(panelId);if(p){p.hidden=true;p.replaceChildren();}}
function authChanged(){clearOwn();clearPublic();resetEditor();setTimeout(()=>void refresh(true),0);}
root.TableRecProStyle=Object.freeze({renderOwn,renderPublic,clearPublic,openEditor,dirty,setBusy,saveEditor,resetEditor});
document.addEventListener('DOMContentLoaded',()=>{
 let last=owner();client()?.auth.onAuthStateChange((_event,session)=>{const next=session?.user?.id||null;if(next!==last){last=next;authChanged();}});
 void refresh();
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)void refresh(true);});
 root.addEventListener('focus',()=>void refresh(true));
 root.setInterval(()=>{if(!document.hidden&&owner())void refresh();},ttl);
});
})(typeof window!=='undefined'?window:globalThis);
