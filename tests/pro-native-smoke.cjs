const assert=require('node:assert/strict');
const fs=require('node:fs');
const {JSDOM}=require('jsdom');
const fixture=require('./pro-fixture.json');
const source=fs.readFileSync('native/pro-preview.js','utf8');
new(require('node:vm').Script)(source);
const recipe=fixture.recipes[0];
function setup({enabled=true,active=true,delay=0,native=false,offers=fixture.offers}={}){
 const dom=new JSDOM('<html><head></head><body><div class="app"><header class="topbar">TableRec</header><section id="profile" class="screen active"><div id="profileBadges"><span>Existing badge</span></div><div id="profileBadgeFolderCard"></div></section><section id="discover" class="screen"><div id="locationCard"></div><div id="discoverPeopleCard"></div></section><section id="saved" class="screen"><div id="savedList"></div></section></div><nav class="nav">Main navigation</nav><section id="whereToEatModal" class="hidden"><div class="tr-modal-scroll"><div>Free Run It</div></div></section><section id="settingsModal" class="hidden"><div class="tr-modal-scroll"></div></section></body></html>',{url:'https://app.test',runScripts:'outside-only',pretendToBeVisual:true});
 const w=dom.window;w.scrollTo=()=>{};w.HTMLElement.prototype.scrollIntoView=function(){w.__scrolledTo=this.id;};w.matchMedia=()=>({matches:true});w.currentUser={id:'a'};w.renderProfile=()=>{};const stack=[];
 w.__maps=[];w.__markers=[];w.loadGoogleMaps=async()=>{};w.google={maps:{tableRecNativeBridge:native,Map:class{
 constructor(host,opts){this.center=opts.center;this.zoom=opts.zoom;this.ready=Promise.resolve();this.listeners={};w.__maps.push(this);}
 getCenter(){return {lat:()=>this.center.lat,lng:()=>this.center.lng};}getZoom(){return this.zoom;}
 getBounds(){if(native)return null;const c=this.center;return {getNorthEast:()=>({lat:()=>c.lat+.1,lng:()=>c.lng+.1}),getSouthWest:()=>({lat:()=>c.lat-.1,lng:()=>c.lng-.1})};}
 addListener(n,fn){this.listeners[n]=fn;return {remove:()=>delete this.listeners[n]};}emit(n){this.listeners[n]?.();}
 receive(msg){if(msg.center)this.center=msg.center;if(msg.zoom)this.zoom=msg.zoom;}async syncState(){}dispose(){this.disposed=true;}
 },Marker:class{constructor(opts){this.map=opts.map;this.opts=opts;this.listeners={};w.__markers.push(this);}setMap(m){this.map=m;}addListener(n,fn){this.listeners[n]=fn;}}}};
 w.currentTableScoreCoords=()=>({latitude:30.53,longitude:-97.69});
 w.showScreen=id=>{const prev=w.document.querySelector('.screen.active')?.id;if(prev!==id)stack.push(prev);w.document.querySelectorAll('.screen').forEach(s=>s.classList.toggle('active',s.id===id));if(id==='profile')w.renderProfile();};
 w.tableRecBack=()=>{const prev=stack.pop()||'profile';w.document.querySelectorAll('.screen').forEach(s=>s.classList.toggle('active',s.id===prev));return true;};
 w.signOut=async()=>{w.currentUser=null;};w.closeSettings=()=>{};w.closeWhereToEat=()=>{w.__closeRunCalls=(w.__closeRunCalls||0)+1;w.document.getElementById('whereToEatModal').classList.add('hidden');if(w.__staleRunOrigin)w.showScreen(w.__staleRunOrigin);};w.openWhereToEat=options=>{w.__restaurantOpened=true;w.__runOptions=options;w.document.getElementById('whereToEatModal').classList.remove('hidden');};
 w.__restaurantSearch=[];w.tableRecInvokeRestaurant=async(name,args)=>{w.__restaurantSearch.push(args);if(w.__diningFailure)throw Error('offline');if(w.__delayDining)await new Promise(r=>setTimeout(r,50));return {data:{restaurants:[{google_place_id:'test-chipotle',name:'Chipotle Mexican Grill',address:'Georgetown, TX 78628',latitude:30.531,longitude:-97.691,country:'United States'},{place_id:'unrelated-cava',name:'Cava Mezze',address:'Washington, DC',latitude:38.9,longitude:-77,country:'United States'},{place_id:'no-coordinates',name:'Unknown Cafe',address:'Georgetown, TX 78628'},{place_id:'test-cava',name:'CAVA',address:'Round Rock, TX 78664',latitude:30.532,longitude:-97.692,country:'United States'}]},error:null};};
 w.__books={};w.__prefs={};w.__writes=[];w.__error=false;w.__conflict=false;
 const result=async data=>{if(delay)await new Promise(r=>setTimeout(r,delay));return w.__error?{error:{code:'offline'}}:{data,error:null};};
 w.__functionCalls=[];w.db={functions:{invoke:async(name,args)=>{if(name==='discover-happy-hours-staging'&&args.body.mode==='dining'){w.__localMenuArgs=args.body;return {data:{place_id:args.body.place_id,status:'published',checked_at:new Date().toISOString(),dishes:[{name:'Published dish',claims:['Vegan'],disclosures:[{label:'May contain',value:'Sesame'}],source_url:'https://menu.example.com'}]}};}if(name==='discover-happy-hours-staging'){w.__discoveryArgs=args;w.__discoveryCursors=(w.__discoveryCursors||[]).concat(args.body.cursor);if(w.__discoveryDelay)await new Promise(r=>setTimeout(r,w.__discoveryDelay));return (w.__discoveryReplies?.length?w.__discoveryReplies.shift():w.__discoveryReply)||{error:{message:'offline'}};}if(name==='restaurant-contact'){w.__contactCalls=(w.__contactCalls||[]).concat([args]);if(w.__contactDelay)await new Promise(r=>setTimeout(r,50));return w.__contactError?{error:{message:'offline'}}:{data:{place_id:args.body.place_id,phone:w.__noPhone?null:'+1 512-555-0123',attributions:[]}};}w.__functionCalls.push(name);throw Error('Cook at Home must not call a paid generation service');}},rpc:async(name,args)=>{
  const id=w.currentUser?.id;
  if(name==='has_tablerec_pro'){w.__entitlementChecks=(w.__entitlementChecks||0)+1;return result(w.__proEntitlement??active);}
  if(name==='pro_recipe_summary')return result(fixture.summary);
  if(name==='match_pro_pantry_recipes_v4'){w.__matchArgs=args;if(w.__matchError)return {error:{message:'offline'}};return result({collection_fallback:!!w.__collectionFallback,count:w.__matchEmpty?0:1,matches:w.__matchEmpty?[]:[{recipe,matched_count:w.__lowMatch?1:w.__fullMatch?5:3,required_count:5,percent:60,have:recipe.ingredients.slice(0,3),missing:w.__fullMatch?[]:recipe.ingredients.slice(3),optional:[],used:['lemon','milk'],unused:[]}]});}
  if(name==='save_pro_notebook'){
   w.__writes.push({id,args:JSON.parse(JSON.stringify(args))});
   if(w.__conflict)return {error:{code:'40001'}};
   const prev=w.__books[id];if((prev?.revision||0)!==args.p_revision)return {error:{code:'40001'}};
   const book={document:JSON.parse(JSON.stringify(args.p_document)),revision:args.p_revision+1};
   const r=await result(book.revision);if(!r.error)w.__books[id]=book;return r;
  }throw Error(name);
 },from(table){let action='select',value,owner;const q=new Proxy({}, {get(_,key){if(key==='then')return (resolve,reject)=>{let data;if(table==='pro_notebooks')data=w.__books[owner]||null;else if(table==='user_dining_preferences'){if(action==='upsert')w.__prefs[value.user_id]=value;if(action==='delete')delete w.__prefs[owner];data=w.__prefs[owner]||null;}else if(table==='founder_control_access')data=owner==='founder'?{user_id:owner}:null;else if(table==='happy_staging_control')data={enabled:true};else if(['happy_staging_monthly_budget','founder_growth_snapshot'].includes(table))data=null;else if(table==='restaurants')data=fixture.places;else if(table==='happy_hour_offers')data=offers;else throw Error(table);return result(data).then(resolve,reject);};return(...args)=>{if(key==='eq'&&args[0]==='user_id')owner=args[1];if(['upsert','delete'].includes(key)){action=key;value=args[0];}return q;};}});return q;}};
 w.eval(fs.readFileSync('native/dining-sources.js','utf8'));w.eval(fs.readFileSync('native/dining-evidence.js','utf8'));w.eval(fs.readFileSync('native/pantry-input.js','utf8'));w.tableRecProPreviewEnabled=enabled;w.eval(source);return dom;
}
const flush=()=>new Promise(r=>setTimeout(r,30));
(async()=>{
 let d=setup({enabled:false});assert(!d.window.TableRecProPreview);d.window.close();
 d=setup();let w=d.window,doc=w.document;
 const click=(act,val)=>{const b=[...doc.querySelectorAll('#pro [data-pro-action]')].find(b=>b.dataset.proAction===act&&(val===undefined||b.dataset.value===val));assert(b,'Missing '+act+' '+val);b.click();};
 const open=async v=>{w.TableRecProPreview.open(v);await flush();};
 const change=(id,value)=>{const el=doc.getElementById(id);assert(el,id);el.value=value;el.dispatchEvent(new w.Event('change',{bubbles:true}));};
 assert(doc.querySelector('#discover [data-tr-pro-entry="happy"]'));
 assert(doc.querySelector('#profile [data-tr-pro-entry="home"]'));
 assert(!doc.querySelector('[data-tr-pro-entry="needs"]'));
 assert(doc.querySelector('#whereToEatModal [data-tr-pro-entry="recipes"]'));
 assert(!doc.querySelector('[data-tr-pro-entry="journal"]'));assert(!doc.querySelector('[data-tr-pro-entry="trip"]'));
 assert(!doc.querySelector('#settingsModal [data-tr-pro-entry]'));
 await open('recipes');await flush();assert(doc.querySelector('#pro').textContent.includes('Your ingredients.'));assert(!doc.querySelector('[data-pro-action="generateRecipes"]'));assert.equal(w.__functionCalls.length,0);
 assert(!doc.querySelector('#pro iframe'));assert(doc.querySelector('.topbar'));assert(doc.querySelector('.nav'));
 click('findRecipes');assert(!w.__matchArgs,'Empty pantry is rejected');
 doc.getElementById('prPantry').value='I have milk and lemon';doc.getElementById('prPantry').dispatchEvent(new w.Event('input',{bubbles:true}));assert(!doc.getElementById('prRequireAll'),'Strict-all checkbox removed');
 click('findRecipes');await flush();assert.equal(w.__matchArgs.p_pantry.join(','),'milk,lemon');assert.equal(w.__matchArgs.p_collection,'everyday');assert(doc.querySelector('.pr-pantry-form').hidden,'Form yields to visible results');assert.equal(w.__scrolledTo,'prRecipeMatches');assert.equal(w.__matchArgs.p_require_all,false);assert.equal(w.__matchArgs.p_assume_staples,false);
 assert(doc.querySelector('#pro').textContent.includes('Missing 2'));assert(doc.querySelector('#pro').textContent.includes(recipe.name));
 click('spinRecipes');await flush();assert.equal(doc.querySelector('#prRecipeStageName').textContent,recipe.name);assert(doc.querySelector('#prOpenRecipePick'));doc.querySelector('#pro').scrollTop=350;click('matchedRecipe',recipe.id);assert(doc.querySelector('.pr-recipe-source a.primary').href.startsWith('https://'));assert(doc.querySelector('#pro a[href*="creativecommons"]'));assert(doc.querySelector('#pro').textContent.includes('Still needed'));
 click('saveRecipe');await flush();assert.equal(w.__books.a.document.savedRecipes[0].id,recipe.id);click('again');assert.equal(doc.querySelector('#pro').scrollTop,350);assert(doc.querySelector('#prOpenRecipePick'));assert.equal(doc.querySelectorAll('.pr-recipe-match').length,1);
 click('editPantry');change('prRecipeCollection','all');click('findRecipes');await flush();assert.equal(w.__matchArgs.p_collection,'all');click('editPantry');change('prRecipeCollection','everyday');const editPantry=doc.getElementById('prPantry');editPantry.value='rice';editPantry.dispatchEvent(new w.Event('input',{bubbles:true}));assert.equal(doc.querySelectorAll('.pr-recipe-match').length,0,'Editing clears stale matches');
 w.__matchError=true;click('findRecipes');await flush();assert.equal(doc.getElementById('prPantry').value,'rice');assert(doc.querySelector('.pr-feedback').textContent.includes('unavailable'));w.__matchError=false;
 w.__lowMatch=true;click('findRecipes');await flush();assert(doc.querySelector('[data-pro-action="spinRecipes"]'));assert(doc.querySelector('#pro').textContent.includes('A few things to buy'));w.__lowMatch=false;
 w.__collectionFallback=true;click('findRecipes');await flush();assert(doc.querySelector('#pro').textContent.includes('These options come from All Recipes'));w.__collectionFallback=false;
 w.__fullMatch=true;click('findRecipes');await flush();assert(doc.querySelector('#pro').textContent.includes('YOU HAVE EVERYTHING'));click('spinRecipes');await flush();assert.equal(doc.querySelector('#prRecipeStageName').textContent,recipe.name);w.__fullMatch=false;
 click('editPantry');const exactPantry='Pasta milk cheese marinara beef chicken garlic flour sugar';doc.getElementById('prPantry').value=exactPantry;doc.getElementById('prPantry').dispatchEvent(new w.Event('input',{bubbles:true}));assert.equal(doc.querySelectorAll('.pr-pantry-chips span').length,9);click('findRecipes');await flush();assert.equal(w.__matchArgs.p_pantry.join(','),'pasta,milk,cheese,marinara,beef,chicken,garlic,flour,sugar');
 w.__matchEmpty=true;click('findRecipes');await flush();assert(doc.querySelector('#pro').textContent.includes('No close matches'));w.__matchEmpty=false;
 await open('needs');assert.equal(doc.querySelector('#pro h1').textContent,'TableRec PRO');
 assert(!doc.querySelector('#prDietConsent'));assert.equal(w.__restaurantSearch.length,0);
 assert.equal(Object.keys(w.__prefs).length,0);
 // Simulate an iPhone visual viewport panned by the keyboard. Pro must retain a bounded scroll panel.
 await open('recipes');click('editPantry');const vv=new w.EventTarget();vv.height=844;vv.offsetTop=0;Object.defineProperty(w,'visualViewport',{configurable:true,value:vv});
 // The production listener was registered before this fixture override; focus/input also invokes the same updater.
 doc.querySelector('.topbar').getBoundingClientRect=()=>({height:144});doc.querySelector('.nav').getBoundingClientRect=()=>({height:80});doc.getElementById('prPantry').focus();vv.height=300;vv.offsetTop=80;doc.getElementById('prPantry').dispatchEvent(new w.FocusEvent('focusin',{bubbles:true}));assert(doc.body.classList.contains('pr-keyboard-open'));assert.equal(doc.documentElement.style.getPropertyValue('--pr-viewport-top'),'80px');assert.equal(doc.documentElement.style.getPropertyValue('--pr-panel-height'),'156px');vv.height=844;vv.offsetTop=0;doc.querySelector('[data-pro-action="findRecipes"]').focus();assert(!doc.body.classList.contains('pr-keyboard-open'));assert.equal(doc.documentElement.style.getPropertyValue('--pr-panel-height'),'620px');
 await open('happy');assert(doc.getElementById('prHappyMap'));const map=w.__maps.at(-1);assert(map);map.center={lat:0,lng:0};map.emit('idle');await new Promise(r=>setTimeout(r,210));assert.equal(doc.querySelectorAll('.pr-deal').length,0);assert.equal(w.__maps.at(-1),map,'Panning preserves the live map');
 click('resetMap');await flush();assert(map.disposed);await flush();assert(!doc.getElementById('prDay'));assert(!doc.getElementById('prBudget'));assert(!doc.getElementById('prOpen'));assert(doc.querySelectorAll('.pr-deal').length>0);assert(!doc.querySelector('.pr-deal a'),'Opening a special does not leave the app');
 click('happyDetail',fixture.offers[0].id);assert(doc.querySelector('#pro').textContent.includes('Happy Hour times'));assert(doc.querySelector('#pro').textContent.includes(fixture.offers[0].offer));assert(doc.querySelector('#pro a').href.startsWith('https://'));assert.equal(w.__maps.at(-1).disposed,undefined,'Snapshot keeps the map mounted');assert.equal(doc.body.style.overflow,'hidden');click('closeHappy');assert.equal(doc.body.style.overflow,'');await flush();
 const marker=w.__markers.filter(m=>m.map).find(m=>m.opts.title===fixture.offers[0].name);assert(marker);marker.listeners.click();assert(doc.querySelector('#pro').textContent.includes('Specials & restrictions'));assert(doc.querySelector('[role="dialog"]'));click('closeHappy');await flush();
 click('happyDetail',fixture.offers[0].id);click('deal',fixture.offers[0].id);await flush();assert(w.__books.a.document.savedDeals.includes(fixture.offers[0].id));
 // Legacy private content is retained without offering retired features.
 w.__books.a.document.journal=[{notes:'Legacy private note'}];await w.TableRecProPreview.reload();await flush();click('happyDetail',fixture.offers[0].id);
 click('deal',fixture.offers[0].id);await flush();assert.equal(w.__books.a.document.journal[0].notes,'Legacy private note');
 w.__conflict=true;click('deal',fixture.offers[0].id);await flush();assert(doc.querySelector('.pr-snapshot-feedback').textContent.includes('another device'));w.__conflict=false;
 await open('recipes');assert.equal(w.__functionCalls.length,0,'No AI API status or generation calls');
 click('restaurants');assert(w.__restaurantOpened);assert(doc.getElementById('home')?.classList.contains('active')||!doc.getElementById('pro').classList.contains('active'));await open('home');assert(!doc.querySelector('#pro').textContent.includes('Trip Planner'));assert(!doc.querySelector('#pro').textContent.includes('Dining Journal'));
 await open('trip');assert(doc.querySelector('#pro').textContent.includes('Good food. Better decisions.'));
 assert.equal(doc.getElementById('profileBadges').textContent,'Existing badge');
 w.currentUser={id:'b'};w.TableRecProPreview.sync();await open('recipes');assert(!doc.querySelector('#pro').textContent.includes('Legacy private note'));
 await w.signOut();assert(!doc.getElementById('pro'));assert(doc.querySelector('#discover [data-tr-pro-entry]'));d.window.close();
 d=setup();w=d.window;w.matchMedia=()=>({matches:false});w.TableRecProPreview.open('recipes');await flush();const animatedPantry=w.document.getElementById('prPantry');animatedPantry.value='milk, lemon';animatedPantry.dispatchEvent(new w.Event('input',{bubbles:true}));w.document.querySelector('[data-pro-action="findRecipes"]').click();await flush();w.document.querySelector('[data-pro-action="spinRecipes"]').click();assert(w.document.querySelector('#prRecipeStage.running'));assert(w.document.querySelector('#prPantry').disabled,'Inputs locked during recipe shuffle');w.TableRecProPreview.open('happy');await new Promise(r=>setTimeout(r,130));assert(!w.document.querySelector('#prRecipeStage'),'Navigating cancels the old round');w.TableRecProPreview.open('recipes');assert(!w.document.querySelector('#prPantry').disabled);w.close();
 d=setup({active:false});w=d.window;w.TableRecProPreview.open('recipes');await flush();assert(w.document.querySelector('#pro').textContent.includes('purchases are not open'));assert(!w.document.querySelector('#pro [data-pro-action="findRecipes"]'));d.window.close();
 d=setup({delay:30});w=d.window;w.TableRecProPreview.open('recipes');w.currentUser={id:'new-account'};w.TableRecProPreview.sync();await new Promise(r=>setTimeout(r,80));assert(!w.document.getElementById('pro').textContent.includes('Private note'));d.window.close();
 d=setup({native:true});w=d.window;w.TableRecProPreview.open('happy');await flush();const nm=w.__maps.at(-1);assert(w.document.querySelectorAll('.pr-deal').length>0,'Native Mercator viewport must retain Central Texas offers');nm.receive({event:'state',center:{lat:0,lng:0},zoom:12});await new Promise(r=>setTimeout(r,210));assert.equal(w.document.querySelectorAll('.pr-deal').length,0,'Native idle bridge updates viewport results');assert.equal(w.__maps.length,1);w.close();
 // The expanded live-shaped catalog must render every in-bounds location and keep snapshots usable.
 const expandedOffers=JSON.parse(fs.readFileSync('data/happy-hour-expansion.json','utf8'));
 d=setup({offers:expandedOffers.map(offer=>({...offer,expires_on:'2099-01-01'}))});w=d.window;w.TableRecProPreview.open('happy');await flush();
 const expandedMap=w.__maps.at(-1);expandedMap.getBounds=()=>({getNorthEast:()=>({lat:()=>30.8,lng:()=>-97.3}),getSouthWest:()=>({lat:()=>30,lng:()=>-98.1})});expandedMap.emit('idle');await new Promise(r=>setTimeout(r,210));
 assert.equal(w.document.querySelectorAll('.pr-deal').length,expandedOffers.length);assert.equal(w.__markers.filter(m=>m.map).length,expandedOffers.length);
 for(const id of ['vacancy-brewing','house-wine','flutterfly']){w.document.querySelector('[data-pro-action="happyDetail"][data-value="'+id+'"]').click();assert(w.document.querySelector('[role="dialog"]').textContent.includes(expandedOffers.find(o=>o.id===id).offer));w.document.querySelector('[data-pro-action="closeHappy"]').click();}
 w.close();
 // Discover outside the curated region without replacing the live map or promoting unknown venues.
 d=setup();w=d.window;w.currentUser={id:'founder'};w.TableRecProPreview.sync();
 w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
 w.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new w.Event('close'));};
 await flush();
 const workspace=w.document.querySelector('[data-tr-pro-entry="founder"] button');
 workspace.click();await flush();
 w.document.querySelector('textarea[aria-label="Happy Hour diagnostic report"]').closest('section').querySelector('button').click();
 w.document.querySelector('.fc-close').click();
 w.TableRecProPreview.open('happy');await flush();const dm=w.__maps.at(-1);dm.center={lat:42.3314,lng:-83.0458};dm.emit('idle');await new Promise(r=>setTimeout(r,210));
 assert.equal(w.document.querySelectorAll('[data-pro-action="discoverHappy"]').length,1);assert(w.document.querySelector('#prHappySearch').compareDocumentPosition(w.document.querySelector('#prHappyMap'))&w.Node.DOCUMENT_POSITION_FOLLOWING);
 w.__discoveryReply={data:{results:[{place_id:'detroit-new',name:'Detroit Test Bar',address:'12 Main Street, Detroit, MI 48226',latitude:42.3314,longitude:-83.0458,status:'published',source_url:'https://venue.example.com/happy',excerpt:'Happy Hour 3pm–6pm. $5 beer <script>bad()</script>',checked_at:new Date().toISOString(),valid_until:new Date(Date.now()+3600000).toISOString()},{place_id:'unknown-new',name:'Unconfirmed place',status:'location_unconfirmed',source_url:'https://venue.example.com/happy'}],venues_found:2,checked_to:2,next_cursor:null}};
 w.__discoveryReplies=[{data:{results:[],venues_found:6,checked_to:4,next_cursor:4}},w.__discoveryReply];
 w.document.querySelector('[data-pro-action="discoverHappy"]').click();await flush();assert.deepEqual(Array.from(w.__discoveryCursors),[0,4]);assert.equal(w.__discoveryArgs.body.latitude,42.3314);assert.equal(w.document.querySelectorAll('.pr-deal').length,1);assert(w.document.querySelector('#prHappyDiscovery').textContent.includes('Unconfirmed place'));assert.equal(w.__maps.at(-1),dm);
 w.document.querySelector('[data-pro-action="happyDetail"][data-value="discovered:detroit-new"]').click();assert(w.document.querySelector('[role="dialog"]').textContent.includes('AUTOMATIC WEBSITE REPORT'));assert(!w.document.querySelector('[role="dialog"] script'));
 w.document.querySelector('[data-pro-action="confirmHappySpecial"]').click();
 w.document.querySelector('[data-pro-action="closeHappy"]').click();
 workspace.click();await flush();
 const diagnostics=JSON.parse(w.document.querySelector('textarea[aria-label="Happy Hour diagnostic report"]').value);
 assert.equal(diagnostics.runs[0].candidates,6);
 assert.equal(diagnostics.runs[0].published,1);
 assert(Number.isFinite(diagnostics.runs[0].firstPublishedMs));
 assert(Number.isFinite(diagnostics.runs[0].durationMs));
 assert.equal(diagnostics.venueConfirmations,1);
 assert(!JSON.stringify(diagnostics).includes('42.3314'));
 w.document.querySelector('.fc-close').click();
 w.__discoveryDelay=350;w.document.querySelector('[data-pro-action="discoverHappy"]').click();dm.center={lat:47.6,lng:-122.33};dm.emit('idle');await new Promise(r=>setTimeout(r,400));assert(w.document.querySelector('#prHappyDiscovery').textContent.includes('has not been checked'));assert.equal(w.document.querySelectorAll('.pr-deal').length,0);w.close();
 d=setup({native:true});w=d.window;
 w.__discoveryReply={data:{results:[],venues_found:0,next_cursor:null}};
 w.TableRecProPreview.open('happy');await new Promise(r=>setTimeout(r,650));
 assert.deepEqual(Array.from(w.__discoveryCursors),[0],'Native map readiness triggers automatic discovery');
 const idleMap=w.__maps.at(-1),home=idleMap.center;
 idleMap.receive({event:'state',requestId:'sync',center:{lat:home.lat+.001,lng:home.lng},zoom:11});
 await new Promise(r=>setTimeout(r,750));
 assert.deepEqual(Array.from(w.__discoveryCursors),[0],'Overlapping native viewport reuses the completed search, including empty results');
 w.close();
 d=setup({active:false});w=d.window;
 const entry=next=>w.document.querySelector('[data-tr-pro-entry="'+next+'"] button');
 w.__staleRunOrigin='rate';entry('home').click();await flush();
 assert.match(w.document.querySelector('#pro').textContent,/\$2\.99/);
 assert.equal(entry('home').parentElement.dataset.proAccess,'locked');
 assert.match(entry('home').getAttribute('aria-label'),/membership details/);
 w.tableRecBack();assert(w.document.getElementById('profile').classList.contains('active'));
 assert.equal(w.__closeRunCalls,undefined,'Closed Run It never changes Profile origin');
 // First Round grants reach the client through the same server entitlement boolean.
 w.__proEntitlement=true;await w.TableRecProPreview.reload();
 for(const feature of ['home','happy','recipes'])assert.equal(entry(feature).parentElement.dataset.proAccess,'unlocked');
 w.showScreen('discover');entry('happy').click();await flush();w.tableRecBack();
 assert(w.document.getElementById('discover').classList.contains('active'));
 delete w.__staleRunOrigin;w.openWhereToEat();entry('recipes').click();await flush();
 assert(w.document.getElementById('whereToEatModal').classList.contains('hidden'));
 w.tableRecBack();assert(!w.document.getElementById('whereToEatModal').classList.contains('hidden'));
 assert(w.__runOptions.restore);
 assert.equal(w.__entitlementChecks,2,'Entry appearance never adds entitlement requests');
 w.close();
 d=setup({delay:70});w=d.window;
 const coldCard=next=>w.document.querySelector('[data-tr-pro-entry="'+next+'"]');
 assert.equal(coldCard('happy').dataset.proAccess,'loading');
 assert(!coldCard('happy').querySelector('button').getAttribute('aria-label').includes('membership details'));
 w.TableRecProPreview.sync();
 coldCard('happy').querySelector('button').click();
 assert(!w.document.getElementById('prHappyMap'),'Pending entitlement cannot open discovery');
 await new Promise(r=>setTimeout(r,220));
 assert.equal(w.__entitlementChecks,1,'Cold startup and first tap share the same check');
 for(const next of ['home','happy','recipes'])assert.equal(coldCard(next).dataset.proAccess,'unlocked');
 const now=w.Date.now.bind(w.Date);
 w.Date.now=()=>now()+301000;w.__proEntitlement=false;w.TableRecProPreview.sync();
 await new Promise(r=>setTimeout(r,100));
 assert.equal(w.__entitlementChecks,2);
 assert.equal(coldCard('happy').dataset.proAccess,'locked','Expired entitlement updates all surfaces');
 assert(!w.document.getElementById('prHappyMap'));
 await w.signOut();
 assert.equal(coldCard('happy').dataset.proAccess,'locked');
 w.close();
 console.log('PASS: Pro placement, server access, real recipe collection, attributed recipes, consent/private preferences, honest unknowns, source-linked specials, persistent saves, conflicts, and account isolation.');
})().catch(e=>{console.error(e);process.exit(1);});
