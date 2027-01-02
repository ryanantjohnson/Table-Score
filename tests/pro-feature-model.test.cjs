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


const {createCatalogCache,findCity}=require('../app-pro-features.js');
const sample=(id,latitude=30,longitude=-97,expires_on='2026-12-30')=>({offer:{id,name:id,latitude,longitude,active:true,source_url:'https://example.com/menus',offer:'Test fixture',timezone:'America/Chicago',checked_on:'2026-12-20',expires_on,schedule:[{days:[1],start:900,end:1080}]}});
const baseCenter={latitude:30,longitude:-97};
test('cache-first: repeat, pan and zoom reuse one DB read and recalculate distance',async()=>{
 let calls=0,t=Date.parse('2026-12-26T18:00:00Z');
 const c=createCatalogCache({owner:()=> 'person',now:()=>t,fetchRows:async(_,r)=>{calls++;assert.equal(r,16);return [sample('near'),sample('far',30.15)];}});
 const initial=await c.get(baseCenter,10);
 assert.deepEqual(initial.map(x=>x.id),['near']);
 const moved=await c.get({latitude:30.04,longitude:-97},10);
 assert.equal(moved.length,2);assert.notEqual(moved[0].distance_miles,0);
 assert.equal((await c.get(baseCenter,2)).length,1);
 assert.equal(calls,1);
});
test('a capped result cannot certify adjacent coverage; outside coverage refetches',async()=>{
 let calls=0;const c=createCatalogCache({owner:()=> 'person',now:()=>Date.parse('2026-12-26'),fetchRows:async()=>{calls++;return Array.from({length:100},(_,i)=>sample(String(i)));}});
 await c.get(baseCenter,10);await c.get(baseCenter,5);assert.equal(calls,1);
 await c.get({latitude:30.01,longitude:-97},5);assert.equal(calls,2);
});
test('empty results are briefly cached; errors are not cached',async()=>{
 let t=Date.parse('2026-12-26'),calls=0;
 const c=createCatalogCache({owner:()=> 'person',now:()=>t,fetchRows:async()=>{calls++;if(calls===2)throw Error('offline');return [];}});
 await c.get(baseCenter,10);await c.get(baseCenter,10);assert.equal(calls,1);
 t+=60001;await assert.rejects(c.get(baseCenter,10));await c.get(baseCenter,10);assert.equal(calls,3);
});
test('catalog cache expiry, account isolation and venue-local expiration',async()=>{
 let t=Date.parse('2026-12-31T05:59:00Z'),account='a',calls=0;
 const c=createCatalogCache({owner:()=>account,now:()=>t,ttl:300000,fetchRows:async()=>{calls++;return [sample('expired locally')];}});
 assert.equal((await c.get(baseCenter,10)).length,1);
 t+=120000;assert.equal((await c.get(baseCenter,10)).length,0);assert.equal(calls,1);
 account='b';await c.get(baseCenter,10);assert.equal(calls,2);
 t+=300001;await c.get(baseCenter,10);assert.equal(calls,3);
});
test('identical pending catalog requests coalesce; clear cancels pending private results',async()=>{
 let calls=0,finish;
 const c=createCatalogCache({owner:()=> 'person',now:()=>Date.parse('2026-12-26'),fetchRows:()=>{calls++;return new Promise(r=>finish=r);}});
 const a=c.get(baseCenter,10),b=c.get(baseCenter,10);assert.equal(calls,1);
 c.clear();finish([sample('never render')]);await Promise.all([assert.rejects(a),assert.rejects(b)]);
 const d=c.get(baseCenter,10);finish([sample('fresh')]);assert.equal((await d)[0].id,'fresh');assert.equal(calls,2);
});
test('metro text lookup resolves offline without paid geocoding',()=>{
 assert.equal(findCity('Austin TX').name,'Austin, TX');
 assert.equal(findCity('DFW').name,'Dallas–Fort Worth, TX');
 assert.equal(findCity('unknown ZIP'),null);
});

const {createRecipeCache}=require('../app-pro-features.js');
test('pantry cache ignores ingredient order and duplicates, separates staple setting',async()=>{
 let calls=0;
 const c=createRecipeCache({owner:()=> 'tester',fetchMatches:async(p,s)=>{calls++;assert.deepEqual(p,['chicken','rice']);return {matches:[recipe(s?'staples':'plain',[])]};}});
 assert.equal((await c.get(['rice','chicken','rice'],false)).matches[0].recipe.id,'plain');
 assert.equal((await c.get(['chicken','rice'],false)).matches[0].recipe.id,'plain');
 assert.equal((await c.get(['rice','chicken'],true)).matches[0].recipe.id,'staples');
 assert.equal(calls,2);
});
test('pantry cache expires, is bounded and retries failed requests',async()=>{
 let calls=0,t=1000;
 const c=createRecipeCache({owner:()=> 'tester',now:()=>t,ttl:100,maxEntries:1,fetchMatches:async(p)=>{calls++;if(p[0]==='fail'&&calls===6)throw Error('temporary');return {matches:[]};}});
 await c.get(['rice'],false);t+=99;await c.get(['rice'],false);assert.equal(calls,1);
 t+=1;await c.get(['rice'],false);assert.equal(calls,2);
 await c.get(['chicken'],false);await c.get(['rice'],false);assert.equal(calls,4);
 await c.get(['other'],true);await assert.rejects(c.get(['fail'],true),/temporary/);
 await c.get(['fail'],true);assert.equal(calls,7);
});
test('pantry cache coalesces pending calls and invalidates private results after close',async()=>{
 let calls=0,resolve;
 const c=createRecipeCache({owner:()=> 'tester',fetchMatches:()=>{calls++;return new Promise(r=>resolve=r);}});
 const a=c.get(['rice'],true),b=c.get(['rice'],true);await Promise.resolve();assert.equal(calls,1);
 c.clear();resolve({matches:[recipe('rice',[])]});
 await Promise.all([assert.rejects(a,/cancelled/),assert.rejects(b,/cancelled/)]);
});
test('pantry cache never serves another account or caches invalid responses',async()=>{
 let account='a',calls=0;
 const c=createRecipeCache({owner:()=>account,fetchMatches:async()=>{calls++;return calls===1?null:{matches:[recipe('rice',[])]};}});
 await assert.rejects(c.get(['rice'],true),/invalid/);
 await c.get(['rice'],true);
 account='b';await assert.rejects(c.get(['rice'],true),/account/);assert.equal(calls,2);
});

test('Cook at Home matches copied lists like comma-separated ingredients',()=>{
 const {parse}=require('../native/pantry-input.js');
 require('../native/pro-curated-recipes.js');
 const foods=['Ground beef','Rice','Cheddar cheese','Onion','Garlic','Tortillas'];
 const expected=parse(foods.join(', '));
 assert.deepEqual(expected,{ingredients:foods.map(s=>s.toLowerCase()),unknown:[]});
 const meals=items=>globalThis.TableRecCuratedRecipes.match(items,{category:'meals',assumeStaples:false}).map(m=>m.recipe.id);
 const ids=meals(expected.ingredients);
 assert.ok(ids.length>0);
 for(const text of ['* '+foods.join('\n* '),foods.join('\r\n* '),foods.join(' * '),foods.join(' • '),foods.join('\n- '),'•'+foods.join('\n•')]){
  const actual=parse(text);
  assert.deepEqual(actual,expected);
  assert.deepEqual(meals(actual.ingredients),ids);
 }
 assert.deepEqual(parse('* Mystery spice\n* Rice').unknown,['mystery spice']);
});
