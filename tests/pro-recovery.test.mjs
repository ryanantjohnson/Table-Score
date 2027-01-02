import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Script} from 'node:vm';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('recovered preview parses and uses the existing account plus a shared catalog',()=>{
const source=read('native/pro-preview.js');new Script(source);
assert.match(source,/has_tablerec_pro/);assert.match(source,/root\.loadGoogleMaps/);assert.match(source,/happy_hour_offers/);assert.match(source,/TableRecCuratedRecipes/);assert.doesNotMatch(source,/match_pro_pantry_recipes_v5/);assert.match(source,/functions\.invoke\('discover-happy-hours-private-pilot'/);assert.doesNotMatch(source.slice(source.indexOf('async function discoverHappy('),source.indexOf('function happyView()')),/functions\.invoke/);assert.match(source,/recipeCache.clear/);
});
test('pilot bundle uses the original preview, not staging identity overrides',()=>{const source=read('native/prepare-web.mjs');assert.match(source,/TR_PRO_PILOT === '1'/);assert.match(source,/tableRecProPreviewEnabled=true/);assert.doesNotMatch(source,/pro-staging/);assert.match(source,/pro-happy-hour.webp/);});

test('recipe course defaults to full meals and excludes non-meal courses before display',()=>{const source=read('native/pro-preview.js');assert.match(source,/category:'meals'/);assert.match(source,/engine.match\(pantry,\{category:state.category/);});

test('national viewport catalog queries only visible geography and never downloads the global catalog',async()=>{
 const source=read('native/pro-preview.js');
 const logic=source.slice(source.indexOf('const HAPPY_LIMIT='),source.indexOf('function paintHappyCatalog()'));
 const api=new Script(logic+';({happyCatalogRead,happyCachedArea,happyAreaTooWide,happyPaddedArea,happyAreaContains,happyNearbyArea,clearHappyCatalog})').runInNewContext({});
 const a={south:30.1,north:30.5,west:-98,east:-97.5},sa={south:29.2,north:29.6,west:-98.7,east:-98.2};
 const fakeRows=[{id:'a',latitude:30.3,longitude:-97.8},{id:'sa',latitude:29.4,longitude:-98.5},...Array.from({length:1300},(_,i)=>({id:'other'+i,latitude:40,longitude:-100}))];
 let calls=0;
 const db={from(table){assert.equal(table,'happy_hour_offers');calls++;let rows=fakeRows.slice();return {select(){return this},eq(){return this},gte(k,v){if(k!=='expires_on')rows=rows.filter(r=>r[k]>=v);return this},lte(k,v){rows=rows.filter(r=>r[k]<=v);return this},or(){throw Error('unexpected cross-dateline query')},order(){return this},limit(n){return Promise.resolve({data:rows.slice(0,n)})}}}};
 const manor=api.happyNearbyArea({latitude:30.34,longitude:-97.56});assert.ok(manor.west<-97.75);assert.ok(manor.east>-97.4);
 const first=await api.happyCatalogRead(db,a);assert.equal(first.rows[0].id,'a');
 const second=await api.happyCatalogRead(db,sa);assert.equal(second.rows[0].id,'sa');assert.equal(calls,2);
 assert.equal(api.happyCachedArea(a).rows[0].id,'a');assert.equal(calls,2);
 assert.equal(api.happyCachedArea(a,Date.now()+301000),null);
 assert.equal(api.happyAreaTooWide({south:20,north:50,west:-125,east:-60}),true);
 const wrap={south:50,north:51,west:179,east:-179};assert.equal(api.happyAreaContains(api.happyPaddedArea(wrap),wrap),true);
 assert.doesNotMatch(source.slice(source.indexOf('async function loadAccount'),source.indexOf('async function savePreferences')),/happy_hour_offers/);
});

test('reviewed recipes match real meal anchors and never fill with sides',()=>{
 const ctx={};new Script(read('native/pro-curated-recipes.js')).runInNewContext(ctx);const api=ctx.TableRecCuratedRecipes;
 assert.equal(api.catalog.length,100);
 assert.equal(new Set(api.catalog.map(r=>r.id)).size,api.catalog.length);
 assert.equal(new Set(api.catalog.map(r=>r.source_url)).size,api.catalog.length);
 const hosts=['www.budgetbytes.com','en.wikibooks.org','www.food.com','www.delish.com','www.foodnetwork.com','www.framedcooks.com'];
 for(const r of api.catalog){
  assert.equal(r.source_kind,'public_recipe_reference');
  assert.ok(r.ingredients.length>=3&&r.publisher&&r.source_url.startsWith('https://')&&hosts.includes(new URL(r.source_url).hostname));
  if(r.id.startsWith('archive-'))assert.ok(r.license==='CC BY-SA 4.0'&&r.ingredient_details.length>=5);
 }
 const pantry=['chicken breast','rice','broccoli','cheddar','milk','butter','flour','onion','olive oil','carrots','chicken broth','smoked paprika','garlic powder','onion powder','cooking spray'];
 assert.equal(api.match(['chicken breast','rice','broccoli','cheddar','milk','butter'])[0].recipe.id,'curated-chicken-rice-casserole');
 const results=api.match(pantry,{assumeStaples:true});
 assert.ok(results.some(r=>r.recipe.id==='curated-chicken-rice-casserole'&&r.missing.length===0));
 assert.ok(results.every(m=>!['sides','appetizers','desserts'].includes(m.recipe.course)));
 assert.equal(api.match(['water','salt','black pepper','butter']).length,0);
 assert.ok(api.match(['potatoes','butter','milk'],{category:'sides',assumeStaples:true}).some(m=>m.recipe.id==='curated-mashed-potatoes'));
 assert.ok(api.match(['egg','spinach','mushroom','feta','milk'],{category:'breakfast'}).some(m=>m.recipe.id==='curated-quiche'));
 assert.ok(api.match(['chicken','rice','broccoli','cheddar','milk']).some(m=>m.recipe.id==='curated-chicken-rice-casserole'&&m.missing.includes('chicken breast')));
 assert.ok(api.match(['ground beef','egg','breadcrumbs','ketchup']).some(m=>m.recipe.id==='curated-meatloaf'&&m.match_tier==='shopping'));
 assert.equal(api.match(['italian sausage','cannellini beans','spinach','olive oil','black pepper'])[0].recipe.id,'curated-sausage-white-bean');
 assert.ok(api.match(['andouille','rice','bell pepper','fire roasted tomatoes']).some(m=>m.recipe.id==='curated-cajun-sausage-rice'));
 assert.ok(api.match(['chicken breast','fettuccine','heavy cream','parmesan']).some(m=>m.recipe.id==='curated-chicken-alfredo'));
 assert.match(read('native/prepare-web.mjs'),/pro-curated-recipes.js/);
});


test('Published recipes with no paid calls: large pantry retains matching, complete meals and category filters',()=>{
 const ctx={};new Script(read('native/pantry-input.js')).runInNewContext(ctx);new Script(read('native/pro-curated-recipes.js')).runInNewContext(ctx);
 const parsed=ctx.TableRecPantryInput.parse('Chicken breast Ground beef Bacon Eggs Russet potatoes White rice Penne pasta Cheddar cheese Parmesan cheese Heavy cream Butter Milk Garlic Yellow onion Bell peppers Broccoli Spinach Canned diced tomatoes Black beans Flour tortillas Chicken broth Breadcrumbs Olive oil Smoked paprika Italian seasoning Worcestershire sauce');
 assert.equal(parsed.ingredients.length,26);assert.equal(parsed.unknown.length,0);
 const opts={assumeStaples:true},api=ctx.TableRecCuratedRecipes;
 const meals=api.match(parsed.ingredients,opts),entrees=api.match(parsed.ingredients,{...opts,category:'entrees'});
 // Generated dishes were removed. Require identifiable published matches instead.
 for(const id of ['source-one-alfredo','source-basic','source-garlic-breasts','source-garlic-chicken'])
  assert.ok(meals.some(m=>m.recipe.id===id&&m.match_tier==='ready'&&!m.missing.length));
 assert.ok(meals.length>=40);assert.ok(entrees.length>=12);assert.ok(new Set(meals.map(m=>m.recipe.id)).size===meals.length);
 assert.ok(entrees.filter(m=>m.match_tier==='ready').length>=2);
 assert.ok(meals.every(m=>!['sides','appetizers','desserts'].includes(m.recipe.course)));
});

test('Pantry matches distinguish missing ingredients from unconfirmed types',()=>{
 const ctx={};
 for(const file of ['pantry-input','pro-curated-recipes'])new Script(read('native/'+file+'.js')).runInNewContext(ctx);
 const {match}=ctx.TableRecCuratedRecipes;
 const pantry=ctx.TableRecPantryInput.parse('Ground beef, rice, cheddar cheese, onion, garlic, tortillas').ingredients;
 for(const assumeStaples of [true,false]){
  const matches=match(pantry,{assumeStaples});
  assert.equal(matches[0].recipe.id,assumeStaples?'source-rice':'source-taco-wraps');
  assert.ok(matches.every(m=>m.match_tier!=='ready'));
  const tacos=matches.find(m=>m.recipe.id==='source-taco-wraps');
  assert.equal(tacos.check.join(','),'flour tortillas');
  assert.ok(!tacos.unused.includes('tortillas')&&tacos.missing.includes('taco sauce'));
 }
 assert.ok(match([...pantry,'flour tortillas','taco sauce'],{collection:'ready'}).some(m=>m.recipe.id==='source-taco-wraps'));
 assert.ok(!match([...pantry,'corn tortillas','taco sauce'],{collection:'ready'}).some(m=>m.recipe.id==='source-taco-wraps'));
 const near=match(pantry,{collection:'close'});
 assert.ok(near.length&&near.every(m=>m.missing.length>0&&m.missing.length<=3));
 const ui=read('native/pro-preview.js');
 assert.doesNotMatch(ui,/prRecipeQuery|prRecipeCollection|copycat|Reader Favorites|tablerec_original/i);
 assert.doesNotMatch(read('native/pro-curated-recipes.js'),/copykat|copycat|olive garden|taco bell|big mac|cracker barrel/i);
 for(const opts of [{query:'chicken'},{collection:'favorite'},{collection:'copycat'}]){
  assert.equal(match([],opts).length,0);
  assert.equal(match(['unrelated ingredient'],opts).length,0);
 }
 assert.equal(match([]).length,0);
});
test('New and edited ratings keep an optional single-line highlight above return and a separate Quick Take',()=>{
 const html=read('index.html');
 for(const [dish,toggle,note] of [['dish','returnToggle','notes'],['editBestDish','editWouldReturn','editQuickTake']]){
  const start=html.indexOf('<label for="'+dish+'">What stood out? (optional)</label><input id="'+dish+'"');
  const middle=html.indexOf('id="'+toggle+'"');
  const end=html.indexOf('<label for="'+note+'">Quick Take (optional)</label><textarea id="'+note+'"');
  assert.ok(start>=0 && start<middle && middle<end);
  assert.ok(html.includes('best_dish:document.getElementById("'+dish+'").value.trim()||null'));
  assert.ok(html.includes('quick_take:document.getElementById("'+note+'").value.trim()||null'));
 }
 assert.ok(html.includes('document.getElementById("dish").value="";'));
 assert.ok(html.includes('document.getElementById("editBestDish").value=r.best_dish||"";'));
 assert.doesNotMatch(html,/Best Dish:/i);
 assert.ok(html.includes('esc(r.best_dish)'));
});
