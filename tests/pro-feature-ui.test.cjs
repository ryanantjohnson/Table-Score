// Run in the repository's existing jsdom test environment. No external requests.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {JSDOM}=require('jsdom');
const source=name=>fs.readFileSync(path.join(__dirname,'..',name),'utf8');
const tick=()=>new Promise(r=>setTimeout(r,0));
function fixture({access=true,showEntry=true}={}){
 const dom=new JSDOM('<div id="locationCard"></div><div id="whereToEatModal"><div class="tr-modal-scroll"></div></div>',{runScripts:'outside-only',url:'https://tablerec.co'});
 const w=dom.window;w.TableRecProConfig={showEntry,purchasesEnabled:false,mapEnabled:false,features:{cookAtHome:true,happyHour:true}};
 w.eval('var currentUser={id:"test-user"}; var db; var getCurrentBrowseCoords=async()=>({latitude:30,longitude:-97});');
 w.HTMLElement.prototype.scrollIntoView=function(){};
 let calls=[],auth;
 w.db={auth:{onAuthStateChange:fn=>auth=fn},rpc:async(name,args)=>{calls.push([name,args]);if(name==='has_tablerec_pro')return {data:access};if(name==='match_pro_pantry_recipes_v4')return {data:{matches:[{recipe:{id:'r',name:'Fixture rice',ingredients:['rice'],steps:['Cook'],source_url:'https://example.com/recipe'},missing:[],required_count:1,matched_count:1}]}};return {data:[]};}};
 w.eval(source('native/pantry-input.js'));w.eval(source('app-pro-features.js'));
 return {w,dom,calls,signOut(){w.currentUser=null;auth?.('SIGNED_OUT',null);}};
}
test('disabled Pro flags never show or request feature data',async()=>{
 const f=fixture({showEntry:false});await tick();await f.w.TableRecProFeatures.open('cookAtHome');assert.equal(f.w.document.querySelector('#trProFeatureModal'),null);assert.equal(f.calls.length,0);f.dom.window.close();
});
test('free member cannot reach protected pantry form',async()=>{
 const f=fixture({access:false});await tick();await f.w.TableRecProFeatures.open('cookAtHome');assert.match(f.w.document.querySelector('#trProFeatureModal').textContent,/part of TableRec Pro/);assert.equal(f.w.document.querySelector('#trPantryInput'),null);assert.deepEqual(f.calls.map(c=>c[0]),['has_tablerec_pro']);f.dom.window.close();
});
test('pantry request, result, reduced-motion Run It, sign out clear',async()=>{
 const f=fixture();const {w}=f;await tick();await w.TableRecProFeatures.open('cookAtHome');
 w.matchMedia=()=>({matches:true});w.document.querySelector('#trPantryInput').value='rice';const btn=label=>[...w.document.querySelectorAll('#trProFeatureModal button')].find(b=>b.textContent===label);
 btn('Find recipes').click();await tick();
 assert.deepEqual([...f.calls[1][1].p_pantry],['rice']);assert.match(w.document.querySelector('#trProFeatureModal').textContent,/1 matches · 1 with all required/);
 btn('RUN IT · Pick a recipe').click();assert.match(w.document.querySelector('#trProFeatureModal').textContent,/Fixture rice/);
 f.signOut();assert.equal(w.document.querySelector('#trProFeatureModal'),null);f.dom.window.close();
});
test('Happy Hour empty catalog never fabricates a restaurant',async()=>{
 const f=fixture();await tick();await f.w.TableRecProFeatures.open('happyHour');
 [...f.w.document.querySelectorAll('#trProFeatureModal button')].find(b=>b.textContent==='Use my browsing area').click();await tick();
 assert.match(f.w.document.querySelector('#trProFeatureModal').textContent,/No current sourced offers/);
 assert.deepEqual(f.calls.map(c=>c[0]),['has_tablerec_pro','nearby_happy_hours']);f.dom.window.close();
});

test('city selector triggers a source-backed catalog query without the map or geocoding',async()=>{
 const f=fixture();await tick();await f.w.TableRecProFeatures.open('happyHour');
 const selector=f.w.document.querySelector('#trHappyMetro');
 assert(selector);assert(selector.options.length>=28);
 selector.value='Phoenix, AZ';selector.dispatchEvent(new f.w.Event('change'));await tick();
 const call=f.calls.find(c=>c[0]==='nearby_happy_hours');
 assert.deepEqual(JSON.parse(JSON.stringify(call[1])),{p_lat:33.4484,p_lng:-112.074,p_miles:35});
 assert.match(f.w.document.querySelector('#trProFeatureModal').textContent,/No current sourced offers/);
 f.dom.window.close();
});
