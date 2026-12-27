import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
const source=readFileSync(new URL('../app-intro.js',import.meta.url),'utf8');
function openNews(version, pilot, number='88.1'){
 const nodes=new Map(), stored=new Map(),body={children:[],style:{},append(el){this.children.push(el);nodes.set(el.id,el);}};
 const make=()=>({innerHTML:'',addEventListener(){},querySelector(sel){if(!nodes.has(sel))nodes.set(sel,{focus(){}});return nodes.get(sel);},remove(){},inert:false});
 const document={body,head:{append(el){nodes.set(el.id,el);}},createElement:make,getElementById:id=>nodes.get(id),addEventListener(){},removeEventListener(){},readyState:'loading'};
 const window={tableRecBuild:{platform:'iOS',version,number},tableRecProPreviewEnabled:pilot,addEventListener(){}};
 runInNewContext(source,{window,document,localStorage:{getItem:key=>stored.get(key),setItem:(k,v)=>stored.set(k,v)},setTimeout(){},clearTimeout(){}});
 window.TableRecIntro.open('news');
 const html=nodes.get('trIntro').innerHTML, label=nodes.get('#triVersion').textContent;
 window.TableRecIntro.close();
 return {html,label,seen:stored.get('tr_intro_release')};
}
test('1.2 pilot shows actual Pro changes with correct build label',()=>{
 const a=openNews('1.2',true);
 assert.match(a.html,/Cook at Home/);assert.match(a.html,/Happy Hour Locator/);assert.doesNotMatch(a.html,/A cleaner feed/);
 assert.equal(a.label,'Version 1.2 · Build 88.1');assert.match(a.seen,/pilot-meals-happy-hour-notes:iOS:1.2:88.1/);
});
test('1.1 public release keeps public notes and does not announce the pilot',()=>{
 const a=openNews('1.1',false);assert.match(a.html,/A cleaner feed/);assert.doesNotMatch(a.html,/Cook at Home/);
});
test('unknown public version never inherits old or tester-only notes',()=>{
 const a=openNews('1.2',false);assert.match(a.html,/Detailed release notes are not available/);assert.doesNotMatch(a.html,/A cleaner feed|Cook at Home/);
});
test('new build changes the seen key',()=>assert.notEqual(openNews('1.2',true,'88.1').seen,openNews('1.2',true,'89.1').seen));
