/* TableRec physical merchandise. Independent from Pro & app store billing. */
(function(root){
'use strict';
const products=Object.freeze([
 {id:'classic-wordmark',name:'Classic Wordmark',kind:'Tee',image:'merch/assets/classic-wordmark.jpg',description:'The signature TableRec wordmark on a vintage charcoal tee.',catalog:1},
 {id:'matchbook',name:'Matchbook',kind:'Tee',image:'merch/assets/matchbook.jpg',description:'A vintage matchbook-inspired print on a charcoal tee.',catalog:3},
 {id:'trust-your-detours',name:'Trust Your Detours',kind:'Coastal tee',image:'merch/assets/trust-your-detours.jpg',description:'A road-trip-inspired sign and fork detail on an olive tee.',catalog:15},
 {id:'one-more-bite',name:'One More Bite',kind:'Tee',image:'merch/assets/one-more-bite.jpg',description:'A fork and looping noodles, printed on charcoal.',catalog:6}
].map(Object.freeze));
const shopOrigin='https://shop.tablerec.co';
function safeProductUrl(value){
 try{
   if(typeof value!=='string')return null;
   const url=new URL(value);
   if(url.origin!==shopOrigin||url.username||url.password||url.search||url.hash||
      !/^\/products\/[a-z0-9][a-z0-9-]{0,119}\/?$/.test(url.pathname))return null;
   return url.href;
 }catch{return null;}
}
function listingFor(config,id){
 if(config?.showEntry!==true||config.checkoutEnabled!==true||!products.some(p=>p.id===id))return null;
 if(!config.products||!Object.hasOwn(config.products,id))return null;
 const listing=config.products[id];
 if(listing?.published!==true||listing?.costsReviewed!==true||listing?.artworkApproved!==true||listing?.sampleApproved!==true||
    listing?.currency!=='USD'||!Number.isSafeInteger(listing.priceCents)||listing.priceCents<1||listing.priceCents>100000)return null;
 const url=safeProductUrl(listing.url);
 return url?{url,priceCents:listing.priceCents}:null;
}
const money=cents=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(cents/100);
if(typeof module==='object'&&module.exports){module.exports={products,safeProductUrl,listingFor,money};return;}
const config=root.TableRecShopConfig;
if(!config)return;
let modal=null,prior=null,detailId=null,backToSettings=false;
const node=(tag,cls,txt)=>{const el=document.createElement(tag);if(cls)el.className=cls;if(txt!=null)el.textContent=txt;return el;};
const button=(text,fn,cls='secondary')=>{const el=node('button',cls,text);el.type='button';el.addEventListener('click',fn);return el;};
const focusable=()=>[...modal.querySelectorAll('button:not([disabled]),a[href]')];
function keys(event){
 if(event.key==='Escape'){event.preventDefault();if(detailId)renderCollection();else close();return;}
 if(event.key==='Tab'&&modal){const items=focusable();if(event.shiftKey&&document.activeElement===items[0]){event.preventDefault();items.at(-1)?.focus();}else if(!event.shiftKey&&document.activeElement===items.at(-1)){event.preventDefault();items[0]?.focus();}}
}
function close(){
 if(!modal)return;
 document.removeEventListener('keydown',keys);modal.remove();modal=null;detailId=null;
 if(typeof unlockBackgroundScroll==='function')unlockBackgroundScroll();
 if(backToSettings&&typeof openSettings==='function')openSettings();
 if(prior?.isConnected)prior.focus();
 prior=null;backToSettings=false;
}
function image(p){
 const img=node('img','tr-shop-photo');img.src=p.image;img.alt=p.name+' approved garment concept';img.width=480;img.height=415;img.loading='lazy';return img;
}
function heading(title,back){
 const header=node('header','tr-shop-header');
 const names=node('div','');names.append(node('span','tr-shop-kicker','TableRec Shop'),node('h2','',title));names.lastChild.id='trShopTitle';
 header.append(names,button(back?'Collection':'Close',back?renderCollection:close,'secondary tr-shop-close'));
 return header;
}
function renderCollection(){
 if(!modal)return;detailId=null;
 const sheet=modal.querySelector('.tr-shop-sheet');sheet.replaceChildren();
 sheet.append(heading('First collection',false));
 const body=node('div','tr-shop-content');
 const any=products.some(p=>listingFor(config,p.id));
 body.append(node('p','tr-shop-intro',any?'Apparel for wherever good food takes you.':'A first look at our approved apparel. The shop is not taking orders yet.'));
 const grid=node('div','tr-shop-grid');
 for(const p of products){
   const listing=listingFor(config,p.id);
   const item=button('',()=>renderDetail(p.id),'tr-shop-card');
   item.setAttribute('aria-label','View '+p.name);
   item.append(image(p));
   const copy=node('div','tr-shop-card-copy');
   copy.append(node('span','tr-shop-kind',p.kind),node('strong','',p.name),node('span','tr-shop-card-price',listing?'From '+money(listing.priceCents):'Design preview'));
   item.append(copy);grid.append(item);
 }
 body.append(grid,node('p','muted tr-shop-note','Concept images show the approved designs. Final garments, sizes, colors and prices will be confirmed by the shop.'));
 sheet.append(body);
 modal.querySelector('.tr-shop-close')?.focus();
}
function renderDetail(id){
 const p=products.find(p=>p.id===id);if(!p||!modal)return;
 detailId=id;
 const sheet=modal.querySelector('.tr-shop-sheet');sheet.replaceChildren();
 sheet.append(heading(p.name,true));
 const body=node('div','tr-shop-content');
 const listing=listingFor(config,id);
 body.append(image(p),node('p','tr-shop-kind',p.kind),node('p','',p.description),
     node('p','muted','Approved concept. The final garment and available sizes will be confirmed on the product listing.'));
 if(listing){
   body.append(node('strong','tr-shop-detail-price','From '+money(listing.priceCents)));
   // A direct, user-initiated link to the configured physical-goods seller.
   // No account identity, subscription status, cart or payment details sent by TableRec.
   const buy=node('a','primary tr-shop-buy','View sizes & buy');buy.href=listing.url;buy.target='_blank';buy.rel='noopener noreferrer';
   body.append(buy,node('p','muted','Secure checkout, shipping, taxes, returns and final variant price are handled by the shop.'));
 }else{
   const unavailable=button('Not available yet',()=>{},'secondary tr-shop-buy');unavailable.disabled=true;
   body.append(unavailable);
 }
 sheet.append(body);
 modal.querySelector('.tr-shop-close')?.focus();
}
function open(){
 if(config.showEntry!==true||modal)return;
 prior=document.activeElement;
 backToSettings=!!document.getElementById('settingsModal')&&!document.getElementById('settingsModal').classList.contains('hidden');
 if(backToSettings&&typeof closeSettings==='function')closeSettings();
 modal=node('div','modal');modal.id='trShopModal';
 modal.addEventListener('click',e=>{if(e.target===modal)close();});
 const sheet=node('section','sheet tr-shop-sheet');sheet.setAttribute('role','dialog');sheet.setAttribute('aria-modal','true');sheet.setAttribute('aria-labelledby','trShopTitle');
 modal.append(sheet);document.body.append(modal);
 if(typeof lockBackgroundScroll==='function')lockBackgroundScroll();
 document.addEventListener('keydown',keys);renderCollection();
}
function mount(){
 const entry=document.getElementById('trShopEntry');
 if(entry){entry.hidden=config.showEntry!==true;entry.querySelector('button')?.addEventListener('click',open);}
}
root.TableRecShop=Object.freeze({open,close});
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});else mount();
})(typeof window!=='undefined'?window:globalThis);
