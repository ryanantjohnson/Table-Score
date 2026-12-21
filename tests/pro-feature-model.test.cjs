const {test}=require('node:test');
const assert=require('node:assert/strict');
const {recipeMatches,recipePool,catalogRows,scheduleLines,validPoint,distance,latestRequest,safeLink}=require('../app-pro-features.js');
const recipe=(id,missing)=>({recipe:{id,name:id,ingredients:['rice','chicken','garlic']},missing,required_count:3,matched_count:3-missing.length});
test('complete recipes first; duplicates and inconsistent matches removed',()=>{
 const partial=recipe('partial',['garlic']),complete=recipe('complete',[]);
 assert.deepEqual(recipeMatches({matches:[partial,complete,complete,{...partial,required_count:5},null]}).map(m=>m.recipe.id),['complete','partial']);
 assert.deepEqual(recipePool([partial,complete]),[complete]);
 assert.deepEqual(recipePool([partial,recipe('less suitable',['rice','garlic'])]),[partial]);
 assert.deepEqual(recipePool([]),[]);
});
test('current, sourced, location-specific scheduled offers only',()=>{
 const base={id:'a',name:'Fixture only',latitude:30,longitude:-97,active:true,source_url:'https://example.com/menus',offer:'Fixture specials',timezone:'America/Chicago',checked_on:'2026-12-19',expires_on:'2026-12-21',schedule:[{days:[1,2],start:900,end:1080}]};
 const row=(patch)=>({offer:{...base,...patch},distance_miles:2});
 const rows=[row({}),row({id:'old',expires_on:'2026-12-20'}),row({id:'future',checked_on:'2026-12-22'}),row({id:'no-times',schedule:[]}),row({id:'bad-source',source_url:'javascript:alert(1)'}),row({id:'inactive',active:false}),row({id:'bad-coord',latitude:0,longitude:0}),row({id:'bad-zone',timezone:'bogus'}),row({})];
 assert.deepEqual(catalogRows(rows,new Date('2026-12-22T02:00:00Z')).map(o=>o.id),['a']); // still Dec 21 at venue
 assert.deepEqual(catalogRows(rows,new Date('2026-12-22T07:00:00Z')).map(o=>o.id),[]);
});
test('schedule validates day and time and identifies overnight specials',()=>{
 assert.deepEqual(scheduleLines([{days:[1,3],start:900,end:1080},{days:[5],start:1320,end:120},{days:[0],start:900,end:1080},{days:[2],start:-1,end:180}]),['Mon, Wed · 3:00 PM–6:00 PM','Fri · 10:00 PM–2:00 AM (next day)']);
});
test('only HTTPS source links; valid non-sentinel geographic coordinates',()=>{
 assert.equal(safeLink('https://example.com/menu'),'https://example.com/menu');
 for(const bad of ['javascript:alert(1)','data:text/html,abc','http://example.com','https://a:b@example.com','/relative'])assert.equal(safeLink(bad),null);
 assert.equal(validPoint({latitude:30,longitude:-97}),true);
 assert(!validPoint({latitude:0,longitude:0}));assert(!validPoint({latitude:'30',longitude:-97}));
 assert(Math.abs(distance({latitude:30,longitude:-97},{latitude:31,longitude:-97})-69.1)<.2);
});
test('new search, cancellation and sign-out prevent stale results',()=>{
 let account='a';const gate=latestRequest(()=>account), first=gate.begin(),second=gate.begin();
 assert(!first());assert(second());gate.cancel();assert(!second());
 const third=gate.begin();account='b';assert(!third());
 account=null;assert(!gate.begin()());
});
