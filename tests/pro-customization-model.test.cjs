const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync,existsSync}=require('node:fs');
const path=require('node:path');
const model=require('../app-pro-customize.js');
const file=name=>readFileSync(path.join(__dirname,'..',name),'utf8');
test('6 cosmetic badges, 7 cosmetic titles, 4 frames, 4 accent colors, 3 animations plus defaults',()=>{
 assert.deepEqual(Object.fromEntries(Object.entries(model.choices).map(([k,v])=>[k,v.length-1])),{badge:6,title:7,frame:4,accent:4,animation:3});
 for(const [k,opts] of Object.entries(model.choices))assert.equal(new Set(opts.map(x=>x[0])).size,opts.length,k);
 assert.equal(model.DEFAULT.show_pro,false);
});
test('server and client share the exact permitted cosmetic IDs',()=>{
 const sql=file('supabase/pro-customization-v12.sql');
 for(const [key,opts] of Object.entries(model.choices)){
  const actual=sql.match(new RegExp('check \\('+key+' in \\(([^)]+)\\)\\)'))?.[1].match(/'[^']+'/g).map(s=>s.slice(1,-1));
  assert.deepEqual(actual,opts.map(([id])=>id),key);
 }
});
test('default on revoked access, untrusted codes, or malformed server response',()=>{
 const style={...model.DEFAULT,badge:'royalty',title:'chief-taste',show_pro:true};
 assert.deepEqual(model.activeStyle({active:true,style}),style);
 for(const response of [{active:false,style},{active:true,style:{...style,badge:'verified'}},{active:true,style:{...style,title:'Founder of TableRec'}},{active:true,style:{...style,show_pro:'true'}}])assert.deepEqual(model.activeStyle(response),model.DEFAULT);
 assert.equal(model.isValid({...style,user_id:'other'}),false);
 assert.deepEqual(model.normalize({badge:'og',title:'Founder of TableRec',show_pro:'yes'}),model.DEFAULT);
});
test('async requests cannot survive sign out, other account, or invalidation',()=>{
 let id='a';const g=model.newGate(()=>id);
 const a=g.start();const b=g.start();assert(!a());assert(b());id='b';assert(!b());
 const c=g.start();g.invalidate();assert(!c());id=null;assert(!g.start()());
});
test('only the staged generated copy adds hooks; exact anchor checks fail closed',async()=>{
 const {installProCustomization}=await import('../native/pro-customization-hooks.mjs');
 const target=existsSync(path.join(__dirname,'../index.html'))?'index.html':'.index-fixture.html';
 const html=file(target).replace('<script src="app-pro.js"></script>','<script src="app-pro-features.js"></script>\n<script src="app-pro.js"></script>');
 const out=installProCustomization(html);
 assert.match(out,/window.TableRecProStyle\?\.dirty\(state.account\)/);
 assert.match(out,/await window.TableRecProStyle\?\.saveEditor\(state.account\)/);
 assert.match(out,/window.TableRecProStyle\?\.renderPublic\(p.id\)/);
 assert.match(out,/script defer src="app-pro-customize.js"/);
 assert.throws(()=>installProCustomization(html.replace('function trResetProfileEditor(){','function moved(){')),/anchor changed/);
 assert.throws(()=>installProCustomization(out),/anchor changed/);
});
test('native CSS leaves free appearance and random selection untouched; reduced motion supported',()=>{
 const css=file('app-pro-customize.css'),hooks=file('native/pro-customization-hooks.mjs');
 assert.match(css,/prefers-reduced-motion:no-preference/);
 assert.match(css,/data-tr-pro-accent/);
 assert(!hooks.includes('chooseFreshWherePick'));assert(!hooks.includes('Math.random'));
 assert.match(file('app-pro.js'),/config.publicStylesEnabled===true/);
});
