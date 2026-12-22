// Existing repository jsdom dependency; no external services.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {JSDOM}=require('jsdom');
const src=readFileSync(require('node:path').join(__dirname,'../app-pro-customize.js'),'utf8');
const defaults={badge:'none',title:'none',frame:'none',accent:'none',animation:'none',show_pro:false};
function fixture({enabled=true,active=true}={}){
 const dom=new JSDOM('<div id="profileAvatar"></div><div id="profileTitle">Founder of TableRec</div><div id="profileBadges">Earned rewards</div><div id="publicProfileAvatar"></div><div id="publicProfileTitle">Table Regular</div><div id="trProfileEditScroll"></div>',{url:'https://tablerec.co',runScripts:'outside-only'});
 const w=dom.window;let allowed=active,style={...defaults},auth,changes=0;
 const calls=[];
 w.TableRecProConfig={showEntry:enabled,publicStylesEnabled:true,features:{customization:enabled}};
 w.currentUser={id:'a'};w.viewedProfile={id:'b'};w.trProfileEditorUpdate=()=>changes++;
 w.db={auth:{onAuthStateChange:fn=>{auth=fn;}},rpc:async(name,args)=>{
  calls.push([name,args]);
  if(name==='get_public_pro_customization_v12')return {data:{active:true,style:{title:'the-usual',badge:'vip-table',frame:'pearl',show_pro:false}}};
  if(name==='set_my_pro_customization_v12'){if(!allowed)return {error:{code:'42501'}};style={...args.p_style};}
  return {data:{user_id:w.currentUser?.id,active:allowed,style:allowed?style:{...defaults}}};
 }};
 w.eval(src);
 return {dom,w,calls,get changes(){return changes;},revoke(){allowed=false;},signOut(){w.currentUser=null;auth?.('SIGNED_OUT',null);}};
}
test('disabled flag creates no controls or RPCs',async()=>{
 const f=fixture({enabled:false});await new Promise(r=>setTimeout(r,0));assert.equal(f.w.TableRecProStyle,undefined);assert.equal(f.calls.length,0);f.dom.window.close();
});
test('style selection saves to server, keeps earned title and badges, hides optional Pro mark and clears on revoke',async()=>{
 const f=fixture(),w=f.w,d=w.document;await new Promise(r=>setTimeout(r,0));await w.TableRecProStyle.openEditor('a');
 for(const [key,val] of Object.entries({badge:'royalty',title:'chief-taste',frame:'copper',accent:'ocean',animation:'glow'})){
  const select=d.getElementById('trProStyle_'+key);select.value=val;select.dispatchEvent(new w.Event('change'));
 }
 assert.equal(w.TableRecProStyle.dirty('a'),true);assert(f.changes>0);
 await w.TableRecProStyle.saveEditor('a');assert.equal(w.TableRecProStyle.dirty('a'),false);
 assert.equal(d.getElementById('profileTitle').textContent,'Founder of TableRec');
 assert.equal(d.getElementById('profileBadges').textContent,'Earned rewards');
 assert.match(d.getElementById('profileProCosmetics').textContent,/Chief Taste Officer/);
 assert.equal(d.querySelector('#profileProCosmetics .tr-pro-member'),null);
 assert.equal(d.documentElement.dataset.trProAccent,'ocean');
 await w.TableRecProStyle.renderPublic('b');assert.match(d.getElementById('publicProfileProCosmetics').textContent,/The Usual/);
 assert.equal(d.getElementById('publicProfileAvatar').dataset.trProFrame,'pearl');
 f.revoke();await w.TableRecProStyle.openEditor('a');assert.equal(d.getElementById('trProStyle_badge'),null);
 assert.equal(d.getElementById('profileProCosmetics').hidden,true);assert.equal(d.documentElement.dataset.trProAccent,undefined);
 f.signOut();assert.equal(d.getElementById('publicProfileProCosmetics').hidden,true);assert.equal(d.getElementById('trProStyleSection').hidden,true);f.dom.window.close();
});
