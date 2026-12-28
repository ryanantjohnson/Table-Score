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
const BADGE_ART=Object.freeze({"royalty":"<ellipse cx=\"36\" cy=\"53\" rx=\"22\" ry=\"8\" fill=\"#F5EBDD\"/><ellipse cx=\"36\" cy=\"52\" rx=\"14\" ry=\"4\" fill=\"#D8CCBE\"/><path d=\"M17 23l11 8 8-16 8 16 11-8-5 23H22z\" fill=\"#F5B63E\" stroke=\"#AA7427\" stroke-width=\"2\" stroke-linejoin=\"round\"/><path d=\"M23 43h26v5H23z\" fill=\"#CF882C\"/><circle cx=\"36\" cy=\"35\" r=\"3\" fill=\"#A94948\"/><circle cx=\"17\" cy=\"22\" r=\"3\" fill=\"#FFD675\"/><circle cx=\"36\" cy=\"14\" r=\"3\" fill=\"#FFD675\"/><circle cx=\"55\" cy=\"22\" r=\"3\" fill=\"#FFD675\"/>","connoisseur":"<ellipse cx=\"36\" cy=\"53\" rx=\"22\" ry=\"8\" fill=\"#F5EBDD\"/><ellipse cx=\"36\" cy=\"52\" rx=\"14\" ry=\"4\" fill=\"#D8CCBE\"/><path d=\"M26 13h20l3 15c1 9-5 16-13 16s-14-7-13-16z\" fill=\"#F8E6D7\" stroke=\"#A77A76\" stroke-width=\"2\"/><path d=\"M25 28h22c1 8-4 13-11 13s-12-5-11-13z\" fill=\"#893B4C\"/><path d=\"M36 43v9m-8 0h16\" stroke=\"#A77A76\" stroke-width=\"3\" stroke-linecap=\"round\"/><path d=\"M30 17l-2 8\" stroke=\"#FFF9EF\" stroke-width=\"2.5\" stroke-linecap=\"round\"/>","fine-taste":"<ellipse cx=\"36\" cy=\"36\" rx=\"24\" ry=\"24\" fill=\"#F5EBDD\"/><circle cx=\"36\" cy=\"36\" r=\"17\" fill=\"#DED1BE\"/><circle cx=\"36\" cy=\"36\" r=\"14\" fill=\"#F9F0E0\"/><g fill=\"none\" stroke=\"#A47B42\" stroke-width=\"4\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M23 20v9c0 5 3 7 7 7l19 19M20 23l7 7m7-7v7M48 19c-11 6-14 13-8 19L24 55\"/><path d=\"M48 19l-8 19\"/></g>","flavor-chaser":"<path d=\"M38 10c4 7 4 11 2 17 6-3 8-6 9-12 8 9 11 19 5 29-5 8-15 11-23 7-12-5-12-16-3-28 0 5 2 9 5 10 3-6 1-14 5-23z\" fill=\"#FBA43B\"/><path d=\"M55 31c-4 15-16 29-37 29-4 0-7-2-7-4 16-2 19-10 21-19 3-10 13-13 23-6z\" fill=\"#E94C40\" stroke=\"#AF302D\" stroke-width=\"2\"/><path d=\"M55 31c1-6-1-10-5-13\" fill=\"none\" stroke=\"#459C59\" stroke-width=\"5\" stroke-linecap=\"round\"/><path d=\"M38 37c-1 6-5 11-9 14\" stroke=\"#FFAA79\" stroke-width=\"3\" stroke-linecap=\"round\" fill=\"none\"/>","taste-explorer":"<circle cx=\"36\" cy=\"36\" r=\"25\" fill=\"#318EBC\" stroke=\"#26617F\" stroke-width=\"2\"/><circle cx=\"36\" cy=\"36\" r=\"20\" fill=\"#F5EBDD\"/><g stroke=\"#A5A5A0\" stroke-width=\"2\" stroke-linecap=\"round\"><path d=\"M36 17v4m0 30v4M17 36h4m30 0h4\"/></g><path d=\"M46 20l-6 20-14 12 6-20z\" fill=\"#E76A3E\"/><path d=\"M26 52l6-20 8 8z\" fill=\"#3B6A84\"/><path d=\"M43 18l-4 8m9-5-4 8m-6-13-4 8\" fill=\"none\" stroke=\"#E76A3E\" stroke-width=\"2.6\" stroke-linecap=\"round\"/><circle cx=\"36\" cy=\"36\" r=\"3\" fill=\"#FFF5DC\"/>","vip-table":"<ellipse cx=\"36\" cy=\"53\" rx=\"22\" ry=\"8\" fill=\"#F5EBDD\"/><ellipse cx=\"36\" cy=\"52\" rx=\"14\" ry=\"4\" fill=\"#D8CCBE\"/><path d=\"M14 46c0-17 9-28 22-28s22 11 22 28z\" fill=\"#E9B34D\" stroke=\"#B27D29\" stroke-width=\"2\"/><path d=\"M21 39c1-8 6-13 12-15\" stroke=\"#FFE4A0\" stroke-width=\"4\" fill=\"none\" stroke-linecap=\"round\"/><circle cx=\"36\" cy=\"16\" r=\"4\" fill=\"#B27D29\"/><rect x=\"11\" y=\"44\" width=\"50\" height=\"5\" rx=\"2.5\" fill=\"#C18C36\"/><path d=\"M57 12l2 5 5 2-5 2-2 5-2-5-5-2 5-2z\" fill=\"#F0B846\"/>"});
function badgeArtwork(id){return BADGE_ART[id]?'<svg viewBox="0 0 72 72" width="42" height="42" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">'+BADGE_ART[id]+'</svg>':'';}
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
const model={choices,DEFAULT,normalize,isValid,same,activeStyle,label,newGate,badgeArtwork};
if(typeof module==='object'&&module.exports){module.exports=model;return;}
root.TableRecProBadgeArt=Object.freeze({choices:choices.badge,badgeArtwork});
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
 const b=el('span','tr-pro-medallion');b.innerHTML=badgeArtwork(id);b.dataset.badge=id;b.title=entry[1]+' · Pro cosmetic';b.setAttribute('aria-label',b.title);return b;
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
const mountIds=[panelId,'trProTitles','trProBadges'];
const accentColors={none:'#d95416',sage:'#48663d',berry:'#793c49',ocean:'#21617c',espresso:'#80512c'};
function choiceGrid(k,heading){
 const group=el('div','tr-pro-choice-group');group.append(el('h4','',heading));
 const grid=el('div','tr-pro-choice-grid tr-pro-choice-'+k);group.append(grid);
 for(const [id,name] of choices[k]){
  const card=el('button','tr-pro-choice');card.type='button';card.dataset.field=k;card.dataset.choice=id;
  if(k==='badge')card.append(badgeNode(id)||el('span','tr-pro-choice-none','—'));
  if(k==='frame'){const avatar=el('span','tr-pro-sample-avatar','TR');if(id!=='none')avatar.dataset.trProFrame=id;card.append(avatar);}
  if(k==='accent'){const swatch=el('span','tr-pro-accent-swatch');swatch.style.background=accentColors[id];swatch.append(el('span','','Aa'));card.append(swatch);}
  if(k==='animation'){const demo=el('span','tr-pro-animation-demo','⚄');demo.dataset.effect=id;card.append(demo);}
  card.append(el('span','',name));
  card.onclick=()=>{if(!editor?.active||editor.busy)return;editor.draft[k]=id;updatePreview();};
  grid.append(card);
 }
 return group;
}
function renderEditor(){
 const p=panel(),titles=byId('trProTitles'),badges=byId('trProBadges');if(!p||!titles||!badges)return;
 for(const m of [p,titles,badges]){m.replaceChildren();m.hidden=!editor;}
 if(!editor)return;
 p.append(el('h3','','Pro themes & customization'));
 if(editor.loading){p.append(el('p','muted','Checking membership…'));return;}
 if(editor.error){p.append(el('p','muted','Could not check your membership. Your existing style is safe.'));const retry=el('button','secondary','Try again');retry.type='button';retry.onclick=()=>void openEditor(editor.account);p.append(retry);return;}
 titles.append(choiceGrid('title','Pro exclusive titles'));badges.append(choiceGrid('badge','Pro exclusive badges'));
 if(!editor.active){p.append(el('p','muted','Unlock these styles with TableRec Pro.'));titles.append(el('p','muted','Pro membership required'));badges.append(el('p','muted','Pro membership required'));}
 for(const [k,name] of [['frame','Profile photo frame'],['accent','App accent color'],['animation','Run It animation']])p.append(choiceGrid(k,name));
 if(editor.active){const l=el('label','tr-pro-style-toggle');const toggle=el('input','');toggle.type='checkbox';toggle.checked=editor.draft.show_pro;toggle.id='trProStyle_show_pro';toggle.onchange=()=>{if(!editor?.active||editor.busy)return;editor.draft.show_pro=toggle.checked;updatePreview();};l.append(toggle,el('span','','Show Pro membership on profile'));p.append(l);}
 root.TableRecProPerks?.mountIconPicker(p);syncChoices();
}
function syncChoices(){
 if(!editor)return;
 for(const id of mountIds)for(const n of byId(id)?.querySelectorAll('[data-field]')||[]){
  n.disabled=editor.busy||!editor.active;n.setAttribute('aria-pressed',String(editor.draft?.[n.dataset.field]===n.dataset.choice));
 }
 const toggle=byId('trProStyle_show_pro');if(toggle)toggle.disabled=editor.busy;
}
function updatePreview(){syncChoices();if(typeof trProfileEditorUpdate==='function')trProfileEditorUpdate();}
async function openEditor(id){
 if(id!==owner())return;const token={account:id,loading:true,active:false,busy:false};editor=token;renderEditor();
 const result=await refresh(true);
 if(editor!==token||owner()!==id)return;
 token.loading=false;token.error=!result||!!result.error;token.active=!!result?.active;
 token.original=normalize(result?.style);token.draft=normalize(result?.style);renderEditor();if(typeof trProfileEditorUpdate==='function')trProfileEditorUpdate();
}
function dirty(id){return editor?.account===id&&editor.active===true&&!editor.loading&&!same(editor.original,editor.draft);}
function setBusy(busy){if(!editor)return;editor.busy=!!busy;syncChoices();}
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
function resetEditor(){editor=null;for(const id of mountIds){const p=byId(id);if(p){p.hidden=true;p.replaceChildren();}}}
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

