/* TableRec Pro: integrated app screens. Tester flag does not grant a paid entitlement. */
(function(root){
'use strict';
if(root.tableRecProPreviewEnabled!==true)return;
var DAY=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
var CATALOG=[
 {title:'Food allergies',items:['Peanut','Milk','Wheat','Egg','Soy','Sesame','Tree nuts','Fish','Crustacean shellfish','Molluscs','Mustard','Celery','Lupin','Sulfites']},
 {title:'Medical dietary needs',items:['Celiac / gluten','Lactose intolerance','Alpha-gal (manual review)','Low-FODMAP (manual review)','Diabetes / carbohydrate targets (manual review)','Kidney / potassium / phosphorus limits (manual review)','Low sodium (manual review)','Other medical dietary needs (manual review)']},
 {title:'Religious requirements',items:['Halal','Kosher','No pork','No alcohol']},
 {title:'Personal preferences',items:['Vegan','Vegetarian','Pescatarian']}
];
var VENUES=[],DEALS=[],RECIPES=[];
const SOURCES=Array.isArray(root.TableRecDiningSources)?root.TableRecDiningSources:[];
const DISHES=Array.isArray(root.TableRecDiningDishes)?root.TableRecDiningDishes:[];
const evidence=root.TableRecDiningEvidence;
const norm=s=>String(s||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const officialFor=v=>SOURCES.find(s=>(!s.city||norm(v.area).includes(s.city))&&(s.id==='cava'?norm(v.name)==='cava':s.id==='chipotle'?['chipotle','chipotle mexican grill'].includes(norm(v.name)):s.aliases.some(a=>(' '+norm(v.name)+' ').includes(' '+a+' '))));
function sourceCard(s){const selected=activeNeeds();const stale=new Date().toISOString().slice(0,10)>s.review_due;return '<div class="card pr-source-card"><div class="pr-eyebrow">PUBLISHED DIETARY GUIDANCE'+(stale?' · REVIEW OVERDUE':'')+'</div><h2>'+esc(s.name)+'</h2><p>'+esc(s.summary)+'</p>'+s.claims.filter(c=>!selected.length||c.needs.some(n=>selected.includes(n))).map(c=>'<div class="pr-evidence"><strong>'+esc(c.needs.join(' · '))+'</strong><p>'+esc(c.note)+'</p>'+badge(stale?'Review overdue':c.status)+'</div>').join('')+'<p class="pr-note">'+esc(s.scope)+' · Checked '+esc(s.checked_on)+'</p><a class="linkbtn" href="'+safeUrl(s.source_url)+'" target="_blank" rel="noopener noreferrer">Official source ↗</a>'+s.additional_sources.map((u,i)=>' · <a href="'+safeUrl(u)+'" target="_blank" rel="noopener noreferrer">Related source '+(i+1)+'</a>').join('')+'</div>';}
function evaluate(v,needs){
 const rows=needs.map(need=>{const e=v.data?.[need]||{status:'unknown',note:'No reviewed evidence for this requirement.',source:'No source supplied',checked:null,scope:'Not documented'};
 const date=Date.parse(e.checked||'');const stale=!Number.isFinite(date)||Date.now()-date>30*86400000;
 return {need,e,stale,manual:need.includes('(manual review)')};});
 const conflicts=rows.filter(r=>['conflict','conflicting'].includes(r.e.status)).length;
 const gaps=rows.filter(r=>r.e.status!=='documented'||r.stale||r.manual).length;
 return {rows,conflicts,gaps,complete:needs.length>0&&gaps===0};
}
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icon=(name)=>{const paths={needs:'M12 21s-8-5-8-12a4 4 0 0 1 8-1 4 4 0 0 1 8 1c0 7-8 12-8 12Z',happy:'M5 3h14l-7 9-7-9Zm7 9v9m-4 0h8',recipes:'M12 3v3m0 12v3M3 12h3m12 0h3M5.6 5.6l2.1 2.1m8.6 8.6 2.1 2.1M5.6 18.4l2.1-2.1m8.6-8.6 2.1-2.1',trip:'M4 4h6v6H4V4Zm10 10h6v6h-6v-6ZM7 10v7h7',journal:'M5 3h14v18H5V3Zm4 5h6m-6 4h6m-6 4h4',arrow:'m9 5 7 7-7 7',back:'m15 5-7 7 7 7',plus:'M12 5v14M5 12h14',check:'m5 12 4 4L19 6'};return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(paths[name]||paths.needs).split(/(?=M)/).map(d=>'<path d="'+d+'"/>').join('')+'</svg>';};
const initial=()=>({needs:[],dietNotes:'',group:[],groupOn:false,filter:'all',query:'',diningResults:null,diningSearching:false,diningMessage:'',diningRequest:0,diningRadius:5,diningMode:null,diningOrigin:null,diningError:false,diningShowAll:false,day:DAY[(new Date().getDay()+6)%7],budget:0,savedDeals:[],recipe:null,category:'meals',recipeCollection:'all',recipeQuery:'',pantryText:'',assumeStaples:false,recipeMatches:[],recipeVisibleCount:20,recipeMatchCount:0,recipeSearching:false,recipeResultsReady:false,recipeRequest:0,recipeError:'',recipeRoundPick:null,recipeRoundSerial:0,recipeHistory:[],recipeSummary:{count:0,categories:[]},radius:25,happyCenter:null,happyBounds:null,happyZoom:11,happySelected:null,happyDiscovery:null,happyDiscoveryBusy:false,happyDiscoveryRequest:0,openNow:false,savedRecipes:[],trip:{name:'My food trip',days:2,budget:150,stops:[]},journal:[]});
let clearing=false,signingOut=false,epoch=0,loadPromise=null,loaded=false,access=false,revision=0,saveBusy=false,savePending=false,saveConflict=false,loading=false,errorText='',feature='home';
const client=()=>{try{return typeof db!=='undefined'?db:null;}catch{return null;}};
let happyMap=null,happyMarkers=[],happyMarkerKey='',happyMapVersion=0,happyMapTimer=null,happyDiscoveryTimer=null,happyMapListener=null;
let lastHappyAutoArea='',lastHappyAutoAt=0;const happyCompletedAreas=new Map(),pilotAutoAreas=new Map();let pilotTimer=null,pilotFlight=null,pilotAutoCount=0;let happyRatePauseUntil=0;
let recipeRunning=false;
const diningContacts=new Map(), localMenus=new Map();
let happyAbort=null;
let state=initial(),account=null,screen=null,view='home',detail=null,recipeTimer=null;
const titles={home:'TableRec Pro',needs:'Dining Needs',edit:'Your dining needs',venue:'Restaurant details',happy:'Happy Hours',happyDetail:'Happy Hour details',recipes:'Cook at Home',recipe:'Your recipe',about:'About your access'};
const MENU_VENUES=[
 {id:'menu:cava',brand:'cava',name:'CAVA',country_code:'US',area:'Published US brand menu'},
 {id:'menu:chipotle',brand:'chipotle',name:'Chipotle Mexican Grill',country_code:'US',area:'Published US brand menu'},
 {id:'menu:chick-fil-a',brand:'chick-fil-a',name:'Chick-fil-A',country_code:'US',area:'Published US brand menu'},
 {id:'menu:five-guys',brand:'five-guys',name:'Five Guys',country_code:'US',area:'Published US brand menu'},
 {id:'menu:carve-barton',brand:'carve-barton',name:'CARVE American Grille · Barton Creek',country_code:'US',area:'Barton Creek, Austin only',address:'7415 SW Parkway, Austin, TX 78735',evidencePlaceId:'ChIJL1aO2dZLW4YRKsx-SrrIrcw'},
 {id:'menu:bouldin',brand:'bouldin',name:'Bouldin Creek Cafe',country_code:'US',area:'1900 S 1st Street, Austin only',address:'1900 S 1st St, Austin, TX 78704'}
].map(v=>Object.freeze({...v,referenceOnly:true}));
const venue=id=>[...VENUES,...(state.diningResults||[]),...MENU_VENUES].find(v=>v.id===id);
const DINING_BRANDS=Object.freeze({'chipotle':'chipotle','chipotle mexican grill':'chipotle','cava':'cava','chick fil a':'chick-fil-a','chickfila':'chick-fil-a','five guys':'five-guys','five guys burgers and fries':'five-guys','five guys burgers fries':'five-guys','carve american grille':'carve-barton','carve american grille barton creek':'carve-barton','bouldin creek cafe':'bouldin','seva':'seva-ann-arbor','seva restaurant':'seva-ann-arbor','more life foods':'more-life-detroit'});
const dishesFor=v=>{const brand=v.referenceOnly?v.brand:DINING_BRANDS[norm(v.name)],placeId=String(v.evidencePlaceId||v.id||'').replace(/^lookup:/,'');return DISHES.filter(d=>d.brand===brand&&(!d.allowed_place_ids||d.allowed_place_ids.includes(placeId))&&(!d.allowed_address_prefixes||d.allowed_address_prefixes.some(a=>(' '+norm(v.address)+' ').includes(' '+a+' '))));};
const venueCountry=v=>/^(US|USA|United States)$/i.test(String(v.country_code||v.country||''))||/\b(?:USA|United States)\s*$/i.test(v.address||'')||/\b(?:AL|AK|AZ|AR|CA|CO|CT|DE|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY|DC)[,\s]+\d{5}(?:-\d{4})?\b/.test(v.address||'')?'US':'unknown';
const rawDishEvaluation=(d,v)=>evidence?.evaluate(d,activeNeeds(),{notes:state.dietNotes,country:v?venueCountry(v):'US',locationId:v?.evidencePlaceId||v?.id||null,locationAddress:v?.address||''})||{rows:[],outcome:'unknown'};
const dishLabels={supported:'Published ingredients fit',confirm:'Ask before ordering',conflict:'Conflicts with your needs',unknown:'More information needed',unfiltered:'Choose your dining needs'};
function dishEvaluation(d,v){return rawDishEvaluation(d,v);}
function dishCard(d,v){const e=dishEvaluation(d,v);return '<article class="card pr-dish"><div class="pr-eyebrow">'+esc(d.brand.toUpperCase()+' · '+d.kind)+'</div><h2>'+esc(d.name)+'</h2>'+badge(dishLabels[e.outcome],e.outcome==='conflict'?'pr-concern':'')+(d.components?'<p>'+esc(d.components.join(' · '))+'</p>':'')+'<p><strong>How to order:</strong> '+esc(d.order_notes)+'</p>'+(d.source_limits?note(d.source_limits):'')+(d.concern_details?'<div class="pr-concerns"><strong>What to ask about</strong><ul>'+Object.entries(d.concern_details).map(([need,reason])=>'<li>'+esc(need)+': '+esc(reason)+'</li>').join('')+'</ul></div>':'')+note('Allergen evidence applies to the whole listed order. The exact sauce or ingredient responsible may not be identified in the source.')+'<details><summary>Why this result?</summary>'+e.rows.map(r=>'<div class="pr-evidence"><strong>'+esc(r.need)+'</strong>'+badge({supported:'Published preference',confirm:'Confirm preparation',conflict:'Reported conflict',unknown:'Unknown'}[r.status])+'<p>'+esc(r.reason)+'</p></div>').join('')+(!e.rows.length?note('Select your needs to compare this dish.'): '')+'</details>'+note(d.scope+' · Checked '+d.checked_on)+'<a class="secondary pr-website-action" href="'+safeUrl(d.source_url)+(d.source_page?'#page='+d.source_page:'')+'" target="_blank" rel="noopener noreferrer">Dish evidence ↗</a></article>';}
function user(){try{return typeof currentUser!=='undefined'?currentUser:null;}catch(_){return null;}}
function activeNeeds(){return [...new Set([...state.needs,...(state.groupOn?state.group:[])])];}
function button(label,act,value='',cls='secondary'){return '<button type="button" class="'+cls+'" data-pro-action="'+act+'" data-value="'+esc(value)+'">'+label+'</button>';}
function row(title,sub,act,value='',ico='arrow'){return '<button type="button" class="pr-row" data-pro-action="'+act+'" data-value="'+esc(value)+'"><span class="pr-row-text"><strong>'+esc(title)+'</strong>'+(sub?'<small>'+esc(sub)+'</small>':'')+'</span>'+icon(ico)+'</button>';}
function badge(text,type=''){return '<span class="pr-badge '+type+'">'+esc(text)+'</span>';}
function note(text){return '<p class="pr-note">'+esc(text)+'</p>';}
function heading(text,sub){return '<div class="pr-heading"><h2>'+esc(text)+'</h2>'+(sub?'<p>'+esc(sub)+'</p>':'')+'</div>';}
function field(label,id,html){return '<div class="field"><label for="'+id+'">'+esc(label)+'</label>'+html+'</div>';}
function select(id,items,value){return '<select id="'+id+'">'+items.map(x=>'<option value="'+esc(x)+'"'+(String(x)===String(value)?' selected':'')+'>'+esc(x)+'</option>').join('')+'</select>';}
const supportedViews=new Set(['home','happy','happyDetail','recipes','recipe','about']);
let recipeReturn=null,proOrigin=null,proParents=[],openedFromEntry=false,entitlementKnown=false;
let entitlementPromise=null,entitlementCheckedAt=0,entitlementRetryAt=0;
const ENTITLEMENT_TTL=5*60*1000;
function go(next,id,{returning=false}={}){
 if(!user())return;
 if(!supportedViews.has(next))next='home';
 const restore=view==='recipe'&&next==='recipes'?recipeReturn:null;
 if(view==='recipes'&&next==='recipe')recipeReturn={scroll:screen.scrollTop,pick:state.recipeRoundPick};
 if(!returning&&next!==view){
  if(proParents.at(-1)?.view===next)proParents.pop();
  else proParents.push({view,detail});
 }
 invalidateRecipeRound();if(restore)state.recipeRoundPick=restore.pick;
 view=next;detail=id||null;render();root.scrollTo(0,0);screen.scrollTop=restore?.scroll||0;
 syncProViewport();screen.querySelector('h1')?.focus({preventScroll:true});
}
function open(next='home',fromEntry=false){
 invalidateRecipeRound();
 if(!supportedViews.has(next))next='home';
 sync();if(!user()||!screen){root.openAccount?.(()=>open(next,fromEntry));return;}
 const run=document.getElementById('whereToEatModal');
 const fromRun=!!run&&!run.classList.contains('hidden');
 const active=document.querySelector('.screen.active');
 if(active!==screen){
  proOrigin={screen:active?.id||'profile',run:fromRun,scroll:root.scrollY||0,focus:document.activeElement,
   runScroll:run?.querySelector('.tr-modal-scroll')?.scrollTop||0};
 }
 openedFromEntry=fromEntry;proParents=[];recipeReturn=null;
 feature=next;view=fromEntry&&entitlementKnown&&!access&&Date.now()-entitlementCheckedAt<ENTITLEMENT_TTL?'about':next;detail=null;
 const settings=document.getElementById('settingsModal');
 if(settings&&!settings.classList.contains('hidden'))root.closeSettings?.();
 if(fromRun){root.closeWhereToEat?.();if(proOrigin)proOrigin.scroll=root.scrollY||0;}
 root.showScreen('pro',{restore:true});render();screen.scrollTop=0;syncProViewport();void loadAccount();
}
function back(){
 if(state.happySelected){closeHappySnapshot();return true;}
 const parent=proParents.pop();
 if(parent){go(parent.view,parent.detail,{returning:true});return true;}
 if(!screen?.classList.contains('active'))return false;
 const origin=proOrigin;proOrigin=null;openedFromEntry=false;disposeHappyMap();
 const destination=origin?.screen||'profile';
 root.showScreen(destination,{restore:true});
 root.scrollTo(0,destination==='discover'&&feature==='happy'&&!origin?.run?0:origin?.scroll||0);
 if(origin?.run){
  root.openWhereToEat?.({restore:true});
  const run=document.querySelector('#whereToEatModal .tr-modal-scroll');
  if(run)run.scrollTop=origin.runScroll;
 }
 if(origin?.focus?.isConnected)origin.focus.focus({preventScroll:true});
 return true;
}
let proIdleViewportHeight=0;
function syncProViewport(){
 const active=!!screen?.classList.contains('active'),body=document.body;
 if(!active){body.classList.remove('pr-keyboard-open');return;}
 const vv=root.visualViewport,finite=(n,f)=>Number.isFinite(n)?n:f;
 const height=Math.max(160,finite(vv?.height,root.innerHeight||800)),top=Math.max(0,finite(vv?.offsetTop,0));
 const editing=!!document.activeElement?.matches('input,textarea,select');
 if(!editing)proIdleViewportHeight=height;else proIdleViewportHeight=Math.max(proIdleViewportHeight,root.innerHeight||height);
 const keyboard=editing&&height<proIdleViewportHeight-120;
 body.classList.toggle('pr-keyboard-open',keyboard);
 const css=document.documentElement.style;
 css.setProperty('--pr-viewport-top',top+'px');
 const header=document.querySelector('.app>.topbar,.app>header'),headerHeight=Math.ceil(header?.getBoundingClientRect().height||0);
 const nav=keyboard?0:Math.ceil(document.querySelector('.nav')?.getBoundingClientRect().height||0);
 css.setProperty('--pr-header-height',headerHeight+'px');
 css.setProperty('--pr-panel-height',Math.max(40,height-headerHeight-nav)+'px');
}
root.visualViewport?.addEventListener('resize',syncProViewport);
root.visualViewport?.addEventListener('scroll',syncProViewport);
root.addEventListener('resize',syncProViewport);
document.addEventListener('focusin',syncProViewport);
document.addEventListener('focusout',()=>root.setTimeout(syncProViewport,0));
function clear(){
 void root.TableRecBilling?.reset().catch(()=>{});
 clearHappyCatalog();recipeCache.clear();clearing=true;if(founderCleanup)founderCleanup();founderCleanup=null;document.body.classList.remove('pr-keyboard-open');epoch++;recipeReturn=null;proOrigin=null;proParents=[];openedFromEntry=false;entitlementKnown=false;entitlementPromise=null;entitlementCheckedAt=0;entitlementRetryAt=0;closeHappySnapshot(false);disposeHappyMap();recipeRunning=false;clearTimeout(recipeTimer);recipeTimer=null;state=initial();diningContacts.clear();localMenus.clear();founderDiagnosticsOwner=null;happyDiagnostic=null;happyCompletedAreas.clear();pilotAutoAreas.clear();clearTimeout(pilotTimer);pilotFlight=null;pilotAutoCount=0;lastHappyAutoArea='';lastHappyAutoAt=0;happyRatePauseUntil=0;happyPauseMessage='';activeHappyBounds=null;loaded=false;loadPromise=null;loading=false;access=false;revision=0;saveBusy=false;saveConflict=false;errorText='';VENUES=[];DEALS=[];RECIPES=[];
 const wasActive=screen?.classList.contains('active');screen?.remove();screen=null;if(wasActive)root.showScreen('profile');
 document.querySelectorAll('[data-tr-pro-entry]').forEach(n=>{entryObserver?.unobserve(n);n.remove();});clearing=false;
}
function render(){
 if(!screen)return;closeHappySnapshot(false);disposeHappyMap();
 screen.dataset.proView=view;
 const body=loading?'<div class="pr-empty"><h2>Getting your table ready…</h2><p>Loading your private account.</p></div>':errorText?'<div class="pr-empty"><h2>We couldn’t load this right now.</h2><p>'+esc(errorText)+'</p>'+button('Try again','retry','','primary')+'</div>':(!access&&!['home','about','edit','needs'].includes(view))?lockedView():{home:homeView,needs:needsView,edit:editView,venue:venueView,happy:happyView,happyDetail:happyDetailView,recipes:recipesView,recipe:recipeView,about:aboutView}[view]();
 screen.innerHTML='<div class="backline pr-backline">'+button(icon('back'),'back','','backbtn')+'<span class="muted">'+(view==='home'?'Profile':'TableRec Pro')+'</span></div>'+(view==='home'&&!loading&&!errorText?'':'<div class="pr-title"><h1 class="page-title" tabindex="-1">'+titles[view]+'</h1>'+(view==='home'?badge('PRO','pr-orange'):'')+'</div>')+body+'<div class="pr-feedback" role="status" aria-live="polite"></div>';
 if(view==='about'&&!loading&&!errorText)root.TableRecProMembership?.mount(screen.querySelector('#prMembership'),{getUser:user,getClient:client,access,onAccessChanged:()=>void loadAccount(true)});
 if(view==='happy'&&access&&!loading&&!errorText)void mountHappyMap();
 if(view==='venue'&&access&&!loading&&!errorText)void loadDiningContact(venue(detail));
 syncProViewport();
 screen.querySelectorAll('[data-pro-action="nearbyDining"],[data-pro-action="searchDining"],#prDiningRadius').forEach(el=>{el.disabled=state.diningSearching;});
 screen.querySelectorAll('#prPantry,#prRecipeQuery,#prRecipeCollection,#prCategory,#prStaples,[data-pro-action="findRecipes"],[data-pro-action="spinRecipes"]').forEach(el=>{el.disabled=recipeRunning||state.recipeSearching;});
}
function proPerksPreview(){
 return '<section class="card pr-perks-preview"><h2>Make TableRec yours</h2><p class="pr-note">Customize in Profile → Edit profile. Your earned rewards remain unchanged.</p><div class="pr-perk-list">'+
 '<div><strong>Cosmetic badges &amp; titles</strong><p>Table Royalty, Flavor Chaser, The Usual and more. Earned rewards stay separate.</p><div class="pr-perk-swatches">'+(root.TableRecProBadgeArt?.choices||[]).filter(x=>x[0]!=='none').map(x=>root.TableRecProBadgeArt.badgeArtwork(x[0])).join('')+'</div></div>'+
 '<div><strong>Profile photo frames</strong><p>Copper, Midnight, Pearl and Sunset.</p></div>'+
 '<div><strong>Run It effects</strong><p>Pop, Jackpot and Spotlight.</p></div>'+
 '</div></section>';
}
function homeView(){
 return '<div class="pr-landing"><header class="pr-landing-head"><h1 tabindex="-1">TableRec <span>PRO</span></h1><h2>Good food. Better decisions.</h2><p>Going out or staying in? We’ve got you.</p></header>'+
  '<div class="pr-feature-grid"><section class="pr-feature-going"><img src="pro-happy-hour.webp" alt="" width="620" height="820">'+
  '<div><p class="pr-feature-context">Going out</p><h3>Happy Hour Locator</h3><p>Good drinks. Great bites. Better prices.</p>'+button('Find your happy hour','go','happy','pr-feature-button')+'</div></section>'+
  '<section class="pr-feature-staying"><img src="pro-cook-at-home.webp" alt="" width="620" height="820">'+
  '<div><p class="pr-feature-context">Staying in</p><h3>Cook at Home</h3><p>Your ingredients. Endless inspiration.</p>'+button('Let’s get cooking','go','recipes','pr-feature-button')+'</div></section></div>'+
  proPerksPreview()+'<footer><p>Two great tools. One delicious membership.</p>'+button('Membership details','go','about','linkbtn')+'</footer></div>';
}
function needsSummary(){const n=activeNeeds();return '<div class="pr-needs-summary"><span class="pr-eyebrow">YOUR SAVED DINING NEEDS</span><h2>'+esc(n.length?n.map(x=>x.replace(' (manual review)','')).join(' · '):state.dietNotes?'Additional needs saved':'Let’s make this your table')+'</h2>'+(state.dietNotes?note('Additional notes saved. These need individual review and are not automatically matched.'):'')+button(n.length||state.dietNotes?'Edit my needs':'Set my dining needs','go','edit','linkbtn')+'</div>';}
function diningOptions(v){return dishesFor(v).map(d=>({dish:d,e:dishEvaluation(d,v)}));}
function diningCounts(v){const rows=diningOptions(v);return {potential:rows.filter(x=>['supported','confirm'].includes(x.e.outcome)).length,conflicts:rows.filter(x=>x.e.outcome==='conflict').length,total:rows.length};}
function diningVenueCard(v){const c=diningCounts(v);return '<button type="button" class="pr-restaurant" data-pro-action="venue" data-value="'+esc(v.id)+'"><span class="pr-restaurant-top"><strong>'+esc(v.name)+'</strong>'+icon('arrow')+'</span><span class="pr-meta">'+esc(v.area)+(v.distance==null?'':' · '+v.distance.toFixed(1)+' mi')+'</span><span class="pr-result-bottom">'+badge(c.potential?c.potential+' potential dish option'+(c.potential===1?'':'s'):c.conflicts?'Known allergen or dietary concern':'More information needed',c.potential?'pr-orange':c.conflicts?'pr-concern':'')+'</span><span class="pr-meta">'+(c.potential?'Published ingredient information suggests potential options; shared preparation must be confirmed.':c.conflicts?'Some published dishes have documented ingredient or dietary concerns. Open for evidence.':'Dish information does not establish a match for every need.')+'</span></button>';}
function menuLibrary(){const menus=MENU_VENUES.filter(v=>diningCounts(v).total);return '<section class="pr-menu-library"><h2>Check a published menu</h2>'+note('These are menu references, not nearby restaurant recommendations. Choose a menu to compare every saved need. US brand recipes and local kitchen practices can differ.')+'<div class="pr-menu-grid">'+menus.map(v=>'<button type="button" class="pr-menu-card" data-pro-action="venue" data-value="'+v.id+'"><strong>'+esc(v.name)+'</strong><span>'+esc(v.area)+'</span><span>'+diningCounts(v).total+' published dishes / order options</span><b>Compare menu ↗</b></button>').join('')+'</div>'+note(DISHES.length+' dish/order records across '+menus.length+' brands or locations. Only restaurants with enough evidence for every selected need can have a potential match.')+'</section>';}
function needsView(){
 const ready=activeNeeds().length>0||!!state.dietNotes;
 let places=state.diningResults||[];if(state.diningMode==='nearby')places=places.filter(v=>v.distance!=null&&v.distance<=state.diningRadius);
 places=[...places].sort((a,b)=>Number(diningCounts(b).potential>0)-Number(diningCounts(a).potential>0)||(a.distance??Infinity)-(b.distance??Infinity)||a.name.localeCompare(b.name));
 const potential=places.filter(v=>diningCounts(v).potential>0),unknown=places.filter(v=>!diningCounts(v).potential);
 return needsSummary()+(!access?lockedView():
 '<div class="pr-dining-start"><h2>Where could you eat?</h2><p>Find nearby restaurants and compare their published dishes with all your saved needs.</p>'+field('Distance from my TableRec browsing location','prDiningRadius','<select id="prDiningRadius">'+[1,3,5,10,15].map(n=>'<option value="'+n+'"'+(n===state.diningRadius?' selected':'')+'>'+n+' miles</option>').join('')+'</select>')+button(state.diningSearching?'Finding restaurants…':'Find restaurants for my needs','nearbyDining','','primary')+'</div>'+note('Dish evidence currently covers CAVA, Chipotle, Chick-fil-A, Five Guys and selected Austin restaurants. Coverage varies by dish and need. Nearby restaurants without sufficient evidence stay unknown. Always confirm ingredients, substitutions and shared preparation with the restaurant.')+
 '<details class="pr-dining-manual"><summary>Looking for a particular restaurant?</summary><div class="search"><input id="prSearch" maxlength="150" aria-label="Search restaurants" placeholder="Restaurant name, city or address" value="'+esc(state.query)+'"></div>'+button('Search restaurants','searchDining','','secondary')+'</details>'+
 '<section id="prDiningResults" tabindex="-1" aria-label="Restaurant results"><p role="status" aria-live="polite" class="pr-note">'+esc(state.diningMessage|| (ready?'Your saved needs will be applied to every dish comparison.':'Set your dining needs first to compare dishes.'))+'</p>'+(state.diningResults!==null&&!state.diningSearching?'<h2>'+potential.length+' restaurant'+(potential.length===1?'':'s')+' with potential options</h2><div class="pr-results">'+potential.map(diningVenueCard).join('')+'</div>'+(!potential.length?'<div class="pr-empty"><h3>No documented dish matches in these results yet.</h3><p>This does not mean there is nowhere you can eat. Try a wider radius or another restaurant; missing evidence stays unknown.</p></div>':'')+(unknown.length?'<section class="pr-dining-unknown"><h3>'+unknown.length+' more restaurant'+(unknown.length===1?'':'s')+' — more information needed</h3>'+note('These places are not confirmed matches. Missing menu evidence is different from a restaurant having no suitable food.')+'<div class="pr-results">'+(state.diningShowAll?unknown:unknown.slice(0,6)).map(diningVenueCard).join('')+'</div>'+(unknown.length>6?button(state.diningShowAll?'Show fewer':'Show all '+unknown.length+' restaurants','toggleDiningAll','','secondary'):'')+'</section>':''):'')+'</section>'+menuLibrary());
}
function locationPoint(v){const lat=v?.latitude,lng=v?.longitude;if(lat==null||lng==null||!Number.isFinite(+lat)||!Number.isFinite(+lng)||Math.abs(+lat)>90||Math.abs(+lng)>180)return null;return {latitude:+lat,longitude:+lng};}
function diningPlace(v,i,origin){const point=locationPoint(v);return {id:'lookup:'+String(v.google_place_id||v.place_id||v.id||i),name:String(v.name||'Restaurant'),area:String(v.address||v.city||''),cuisine:String(v.cuisine||'Restaurant'),address:String(v.address||''),country_code:String(v.country_code||v.country||''),...(point||{}),distance:origin&&point?miles(origin.latitude,origin.longitude,point.latitude,point.longitude):null,data:{},lookup:true};}
async function searchDining(nearby=false){
 if(!access||state.diningSearching)return;
 if(nearby&&!activeNeeds().length&&!state.dietNotes){go('edit');return;}
 const query=state.query.trim();if(!nearby&&query.length<2){toast('Enter a restaurant name, city, or address.');return;}
 const origin=locationPoint(browseCoords());if(nearby&&!origin){state.diningResults=null;state.diningMode=null;state.diningMessage='Set your location in TableRec, then try nearby restaurants again. You can also search a restaurant by name.';render();screen.querySelector('#prDiningResults')?.scrollIntoView?.({behavior:'smooth',block:'start'});return;}
 const e=epoch,id=user()?.id,request=++state.diningRequest;state.diningSearching=true;state.diningResults=null;state.diningMode=nearby?'nearby':'search';state.diningOrigin=origin;state.diningError=false;state.diningMessage='Finding restaurants and comparing available dish information…';render();screen.querySelector('#prDiningResults')?.scrollIntoView?.({behavior:'smooth',block:'start'});
 try{
  if(typeof root.tableRecInvokeRestaurant!=='function')throw Error('Restaurant search is unavailable. Try again shortly.');
  const bodies=nearby?[{mode:'nearby',...origin,radiusMeters:Math.min(25000,Math.round(state.diningRadius*1609.344))}]:[{mode:'search',query,...(origin||{})}];
  // Only restaurant names and coordinates leave the app. Dietary needs stay local.
  const responses=await Promise.allSettled(bodies.map(body=>root.tableRecInvokeRestaurant('nearby-restaurants',{body})));
  if(epoch!==e||user()?.id!==id||request!==state.diningRequest)return;
  let failed=0;const found=[];for(const r of responses){if(r.status!=='fulfilled'||r.value.error||r.value.data?.error){failed++;continue;}found.push(...(Array.isArray(r.value.data?.restaurants)?r.value.data.restaurants:[]));}
  if(failed===responses.length)throw Error('Could not search restaurants. Please try again.');
  const seen=new Set();state.diningResults=found.map((v,i)=>diningPlace(v,i,origin)).filter(v=>{const key=v.id;if(seen.has(key))return false;seen.add(key);return true;}).filter(v=>!nearby||(v.distance!=null&&v.distance<=state.diningRadius));
  const count=state.diningResults.filter(v=>diningCounts(v).potential>0).length;
  state.diningMessage=(nearby?'Within '+state.diningRadius+' miles of your TableRec browsing location. ':'')+state.diningResults.length+' restaurants found; '+count+' with potential dish options.'+(failed?' Some searches could not finish; these results are incomplete.':'')+' Published menu information does not verify local kitchen practices.';
 }catch(err){if(epoch===e&&user()?.id===id&&request===state.diningRequest){state.diningResults=[];state.diningError=true;state.diningMessage=err.message;}}
 finally{if(epoch===e&&user()?.id===id&&request===state.diningRequest){state.diningSearching=false;if(view==='needs'){render();const results=screen.querySelector('#prDiningResults');results?.scrollIntoView?.({behavior:'smooth',block:'start'});results?.focus?.({preventScroll:true});}}}
}
function editView(){
 return heading('What matters at your table?','Select every need that applies. Your choices are private and never appear on your public profile.')+
 CATALOG.map(g=>'<h3 class="pr-label">'+esc(g.title)+'</h3><div class="pr-group">'+g.items.map(n=>'<label class="pr-choice"><span>'+esc(n.replace(' (manual review)',''))+(n.includes('manual review')?'<small>Personal targets and individual review required</small>':'')+'</span><input type="checkbox" data-need="'+esc(n)+'"'+(state.needs.includes(n)?' checked':'')+'></label>').join('')+'</div>').join('')+
 field('Other needs or specific ingredients','prDietNotes','<textarea id="prDietNotes" maxlength="1000" rows="3" placeholder="Specific tree nuts, oils, derivatives, certification needs, or personal targets…">'+esc(state.dietNotes)+'</textarea>')+
 note('Free-text needs are a reminder for you and are not automatically matched. No catalog covers every condition. Wheat allergy and celiac disease are evaluated separately. Halal and kosher require scope-specific evidence.')+
 '<label class="pr-consent"><input id="prDietConsent" type="checkbox"'+(state.needs.length||state.dietNotes?' checked':'')+'>I agree to store these dietary choices privately in my TableRec account. I can clear them at any time.</label>'+button('Save dining needs','saveNeeds','','primary')+button('Clear dining needs','clearNeeds','','linkbtn');
}
function diningContactView(v){
 if(v.referenceOnly)return note('Choose a nearby location from restaurant results to call that business.');
 const contact=diningContacts.get(v.id),maps='https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(v.name+' '+v.address)+(v.lookup?'&query_place_id='+encodeURIComponent(v.id.slice(7)):'');
 const phone=contact?.phone&&/^[+()0-9 .-]{7,40}$/.test(contact.phone)?contact.phone:null;
 return '<section class="card pr-contact"><h3>Confirm with this location</h3><p>'+esc(v.address||v.area)+'</p><div id="prDiningContact" role="status">'+(phone?'<a class="primary linkbtn" href="tel:'+esc(phone.replace(/[^+0-9]/g,''))+'">Call '+esc(phone)+'</a>':note(contact?.loading?'Getting this location’s phone number…':contact?.error?'Phone lookup could not finish. Try again or open the location listing.':'No phone number is published for this location.'))+(contact?.error?button('Retry phone lookup','retryContact',v.id,'secondary'):'')+'</div><a class="linkbtn" href="'+esc(maps)+'" target="_blank" rel="noopener noreferrer">Location listing ↗</a>'+note('Location contact information: Google Maps. Call to confirm ingredients, substitutions and preparation.')+(contact?.attributions||[]).map(a=>'<p class="pr-note">'+esc(a.name)+' <a href="'+safeUrl(a.url)+'" target="_blank" rel="noopener noreferrer">Source ↗</a></p>').join('')+'</section>';
}
async function loadDiningContact(v,retry=false){
 if(!v?.lookup||v.referenceOnly||!access)return;
 if(diningContacts.has(v.id)&&!retry)return;
 const e=epoch,id=user()?.id;diningContacts.set(v.id,{loading:true});
 const host=screen?.querySelector('.pr-contact');if(host)host.outerHTML=diningContactView(v);
 try{
  const r=await client().functions.invoke('restaurant-contact',{body:{place_id:v.id.slice(7)}});
  if(epoch!==e||user()?.id!==id)return;
  if(r.error||r.data?.error||r.data?.place_id!==v.id.slice(7))throw Error('Contact unavailable');
  diningContacts.set(v.id,{phone:r.data.phone,attributions:Array.isArray(r.data.attributions)?r.data.attributions:[]});
 }catch{if(epoch!==e||user()?.id!==id)return;diningContacts.set(v.id,{error:true});}
 if(view==='venue'&&detail===v.id){const host=screen?.querySelector('.pr-contact');if(host)host.outerHTML=diningContactView(v);}
}
function localMenuView(v){
 if(!v.lookup)return '';
 const cached=localMenus.get(v.id);
 const report=cached?.checked_at&&Date.now()-Date.parse(cached.checked_at)>6*3600000?null:cached;
 let text='Check the official website for menu claims published for this location.';
 if(report?.loading)text='Checking this location’s published menu…';
 else if(report?.error)text='The website check could not finish. Please try again or contact the restaurant.';
 else if(report?.status==='blocked')text='This website disallows automated checks. Open the official website or contact the restaurant.';
 else if(report?.status==='published')text='These are claims published by this location. Ask about ingredients, preparation and cross-contact, including shared fryers and refined oils. Check location-specific certification for halal or kosher. A gluten-free label does not establish celiac suitability.';
 else if(report)text='No location-specific dish claims verified. Ask the restaurant for ingredient, allergen and cross-contact information.';
 const cards=(report?.dishes||[]).map(d=>{
  const labels={'Celiac / gluten':['gluten-free'],'Lactose intolerance':['low lactose'],'Milk':['milk-free','dairy-free'],'Tree nuts':['tree nut-free'],'Molluscs':['mollusc-free'],'Sulfites':['sulfite-free'],'No pork':['pork-free'],'No alcohol':['alcohol-free']};
  const relevant=activeNeeds().filter(need=>(labels[need]||[need.toLowerCase(),need.toLowerCase()+'-free']).some(label=>d.claims.some(claim=>claim.toLowerCase()===label)));
  const unknown=activeNeeds().filter(need=>!relevant.includes(need));
  return '<article class="pr-detail"><strong>'+esc(d.name)+'</strong>'+(d.claims.length?note('Published labels: '+d.claims.join(' · ')):'')+
   (d.disclosures||[]).map(item=>note(item.label+': '+item.value)).join('')+
   (relevant.length?note('Labels relevant to your needs: '+relevant.join(' · ')):'')+
   (unknown.length?note('No matching published label for: '+unknown.join(' · ')):'')+
   '<a href="'+safeUrl(d.source_url)+'" target="_blank" rel="noopener noreferrer">Official menu evidence ↗</a>'+
   (d.location_url?'<a href="'+safeUrl(d.location_url)+'" target="_blank" rel="noopener noreferrer">Location source ↗</a>':'')+'</article>';
 }).join('');
 return '<section id="prLocalMenu" class="card"><h3>Official local menu</h3><div role="status">'+note(text)+'</div>'+
  (!report||report.error?button('Check official menu','localMenu',v.id,'secondary'):'')+
  (report?.checked_at?note('Checked '+report.checked_at.slice(0,10)):'')+cards+
  (report?.website?'<a class="linkbtn" href="'+safeUrl(report.website)+'" target="_blank" rel="noopener noreferrer">Official website ↗</a>':'')+'</section>';
}
async function loadLocalMenu(v){
 if(!access||!v?.lookup||localMenus.get(v.id)?.loading)return;
 const e=epoch,id=user()?.id;
 const paint=()=>{if(view==='venue'&&detail===v.id){const host=screen.querySelector('#prLocalMenu');if(host)host.outerHTML=localMenuView(v);}};
 localMenus.set(v.id,{loading:true});paint();
 try{
  const r={error:new Error('Live discovery is paused')};
  if(epoch!==e||user()?.id!==id)return;
  if(r.error||r.data?.place_id!==v.id.slice(7)||!Array.isArray(r.data?.dishes))throw Error('Menu unavailable');
  localMenus.set(v.id,r.data);
 }catch{if(epoch!==e||user()?.id!==id)return;localMenus.set(v.id,{error:true});}
 if(localMenus.size>40)localMenus.delete(localMenus.keys().next().value);
 paint();
}
function venueView(){
 const v=venue(detail);if(!v)return needsView();const options=diningOptions(v),potential=options.filter(x=>['supported','confirm'].includes(x.e.outcome)),other=options.filter(x=>!['supported','confirm'].includes(x.e.outcome));
 return heading(v.name,v.area+(v.distance==null?'':' · '+v.distance.toFixed(1)+' mi'))+(v.referenceOnly?note('PUBLISHED MENU REFERENCE · This is not a nearby recommendation or confirmation of availability at your location.'):'')+needsSummary()+
 '<section class="pr-potential-dishes"><h2>What you could order</h2>'+note('These published dishes or documented order changes have potential for every selected need. Confirm with this location; TableRec cannot promise a kitchen can make an unlisted modification.')+(potential.length?potential.sort((a,b)=>Number(a.e.outcome==='confirm')-Number(b.e.outcome==='confirm')).map(x=>dishCard(x.dish,v)).join(''):'<div class="card"><h3>No documented dish matches yet.</h3><p>We do not have enough information to recommend a dish for all your needs here. Ask the restaurant about suitable options.</p></div>')+'</section>'+localMenuView(v)+diningContactView(v)+
 (other.length?'<details class="pr-dining-manual pr-other-dishes"><summary>Other reviewed dishes: known concerns or information gaps ('+other.length+')</summary>'+other.map(x=>dishCard(x.dish,v)).join('')+'</details>':!options.length?badge('MORE INFORMATION NEEDED'):'')+
 (officialFor(v)?'<details class="pr-dining-manual"><summary>Official restaurant guidance & sources</summary>'+sourceCard(officialFor(v))+'</details>':'')+'<details class="pr-dining-manual"><summary>What should I ask the restaurant?</summary><div class="pr-group">'+['Confirm every ingredient, seasoning, sauce and substitution against your needs.','Ask about cooking oils, shared fryers, grills, utensils and preparation surfaces.','For halal or kosher, ask about current certification for this exact location and dish.'].map(t=>'<div class="pr-detail">'+esc(t)+'</div>').join('')+'</div></details>'+button('Back to restaurants','go','needs','primary')+(!v.lookup&&!v.referenceOnly?button('View restaurant','openRestaurant',v.id,'secondary'):'');
}
function filteredHappyDeals(nearby=false){
 const coords=state.happyCenter||browseCoords(),today=new Date().toISOString().slice(0,10);
 return DEALS.filter(d=>d.active&&d.checked_on<=today&&d.expires_on>=today&&(!d.valid_until||Date.parse(d.valid_until)>Date.now())&&locationPoint(d))
 .map(d=>({...d,distance:coords?miles(coords.latitude,coords.longitude,+d.latitude,+d.longitude):null}))
 .filter(d=>nearby?d.distance!==null&&d.distance<=15&&!!state.happyBounds&&!withinHappyBounds(d,state.happyBounds):state.happyBounds?withinHappyBounds(d,state.happyBounds):(d.distance===null||d.distance<=state.radius))
 .sort((a,b)=>(a.distance??Infinity)-(b.distance??Infinity));
}
function withinHappyBounds(d,b){return d.latitude>=b.south&&d.latitude<=b.north&&(b.west<=b.east?d.longitude>=b.west&&d.longitude<=b.east:d.longitude>=b.west||d.longitude<=b.east);}
function cleanHappyOffer(value){return String(value||'').split(/\b(?:Menu\s+Apply|Apply\s*[-–]\s*Staff|Apply\s*[-–]\s*Managers|Careers|Catering\s*&\s*Parties)\b/i)[0].trim();}
function happyScheduleLine(d){
 if(d.discovered||!Array.isArray(d.schedule))return '';
 return d.schedule.map(s=>{
  const days=s.days.map(n=>DAY[n-1]);
  const consecutive=s.days.every((n,i)=>!i||n===s.days[i-1]%7+1);
  const label=days.length===7&&consecutive?'Daily':days.length>2&&consecutive?days[0]+'–'+days.at(-1):days.join(', ');
  return label+' · '+clock(s.start)+'–'+clock(s.end);
 }).join(' / ');
}
function happyCards(){const deals=filteredHappyDeals(),nearby=!deals.length&&!state.happyDiscoveryBusy&&!state.happyDiscovery?.error&&state.happyDiscovery?.nearby?filteredHappyDeals(true).slice(0,8):[];return (nearby.length?'<h3>Nearby saved specials (outside this map)</h3><p class="pr-note">Within 15 miles of the map center. No saved specials in the visible area.</p>':'')+(deals.length?deals:nearby).map((d,i)=>'<button type="button" id="prDeal-'+esc(d.id)+'" class="card pr-deal pr-deal-card'+(state.happySelected===d.id?' pr-selected':'')+'" data-pro-action="happyDetail" data-value="'+esc(d.id)+'"><span class="pr-eyebrow">'+(i+1)+(d.discovered?' · WEBSITE REPORT':' · HAPPY HOUR')+(d.distance===null?'':' · '+d.distance.toFixed(1)+' MI')+'</span><strong class="pr-deal-name">'+esc(d.name)+'</strong>'+(d.discovered?'':'<b class="pr-deal-hours">'+esc(happyScheduleLine(d))+'</b>')+'<span class="pr-deal-summary">'+esc(d.discovered?cleanHappyOffer(d.offer):d.offer)+'</span><small class="pr-deal-address">'+esc(d.address)+'</small><b class="pr-deal-cta">See times & specials ↗</b></button>').join('')+(!deals.length&&!nearby.length?'<div class="pr-empty"><h2>'+(state.happyDiscoveryBusy?'Loading specials…':state.happyDiscovery?.error?'Could not load specials':state.happyDiscovery?.message?.startsWith('Zoom')?'Explore a smaller area':'No current specials saved here yet.')+'</h2><p>'+(state.happyDiscoveryBusy?'Refreshing the shared specials catalog.':esc(state.happyDiscovery?.error||state.happyDiscovery?.message||'Move the map to explore saved specials. Coverage is still expanding.'))+'</p></div>':'');}
function happyProviders(rows){return (Array.isArray(rows)?rows:[]).slice(0,10).map(a=>'<p class="pr-note">'+esc(a.provider||'')+' <a href="'+safeUrl(a.providerUri)+'" target="_blank" rel="noopener noreferrer">Data provider ↗</a></p>').join('');}
function happySearchView(){return button(state.happyDiscoveryBusy?'Refreshing…':'Refresh this area','discoverHappy','','primary')+'<p class="pr-note" role="status" aria-live="polite">'+esc(state.happyDiscoveryBusy?(state.happyDiscovery?.message||'Refreshing saved specials…'):state.happyDiscovery?.error||state.happyDiscovery?.message||'Move the map to explore saved specials.')+'</p>';}
function paintHappySearch(){const host=screen?.querySelector('#prHappySearch');if(!host)return;
 const btn=host.querySelector('button'),status=host.querySelector('[role="status"]');
 if(!btn||!status){host.innerHTML=happySearchView();return;}
 btn.disabled=!!state.happyDiscoveryBusy;
 btn.textContent=btn.disabled?'Refreshing…':'Refresh this area';
 status.textContent=state.happyDiscovery?.error||state.happyDiscovery?.message||'Move the map to explore saved specials.';
}
// Quantize coverage, not the visible results. The server independently derives
// the same tile and atomically reserves the existing shared search allowance.
function pilotGrid(b){
 if(!happyAreaValid(b)||b.west>=b.east||b.south<18||b.north>72||b.west< -180||b.east> -60||b.north-b.south>.5||b.east-b.west>.6)return 0;
 return Math.max(b.north-b.south,b.east-b.west)<=.035?100:20;
}
function pilotAreaKey(p,b=happyRequestBounds()){
 const scale=pilotGrid(b);return p&&scale?scale+':'+Math.floor((p.latitude-18)*scale+1e-8)+':'+Math.floor((p.longitude+180)*scale+1e-8):'';
}
function pilotViewportKey(){const b=happyRequestBounds(),key=pilotAreaKey(locationPoint(state.happyCenter||browseCoords()),b);return key?key+':z'+Math.round(state.happyZoom||11):'';}
function pilotTarget(){
 const p=locationPoint(state.happyCenter||browseCoords()),b=happyRequestBounds(),scale=pilotGrid(b);
 if(!p||!scale)return null;
 const options=[],deals=filteredHappyDeals();
 for(let y=Math.floor((b.south-18)*scale+1e-8);y<Math.ceil((b.north-18)*scale-1e-8);y++){
  for(let x=Math.floor((b.west+180)*scale+1e-8);x<Math.ceil((b.east+180)*scale-1e-8);x++){
   const south=18+y/scale,north=18+(y+1)/scale,west=-180+x/scale,east=-180+(x+1)/scale;
   const candidate={latitude:(Math.max(south,b.south)+Math.min(north,b.north))/2,longitude:(Math.max(west,b.west)+Math.min(east,b.east))/2,...b};
   const key=pilotAreaKey(candidate,b);
   if(happyCompletedAreas.has(key))continue;
   const count=deals.filter(d=>d.latitude>=south&&d.latitude<north&&d.longitude>=west&&d.longitude<east).length;
   if(count>=8)continue;
   options.push({candidate,count,distance:Math.hypot(candidate.latitude-p.latitude,candidate.longitude-p.longitude)});
  }
 }
 options.sort((a,b)=>a.distance-b.distance||a.count-b.count);
 return options[0]?.candidate||null;
}
function pilotEligible(){
 return access&&canDiagnoseHappy()&&view==='happy'&&!state.happyDiscoveryBusy&&!!state.happyDiscovery&&!state.happyDiscovery.error&&!!pilotTarget()&&!pilotFlight;
}
function mergePilotRows(saved){
 const today=new Date().toISOString().slice(0,10);
 const rows=[...happyCompletedAreas.values()].flatMap(r=>r.rows||[]).filter(r=>r.checked_on===today);
 const unique=new Map();for(const d of [...saved.filter(d=>!d.discovered),...rows]){const key=d.place_id||d.google_place_id||d.id;if(!unique.has(key))unique.set(key,d);}return [...unique.values()];
}
function schedulePilot(){
 clearTimeout(pilotTimer);if(!happyMap||!pilotEligible()||pilotAutoCount>=6)return;
 const key=pilotViewportKey();
 if(!key||(pilotAutoAreas.get(key)||0)>=2)return;
 pilotTimer=setTimeout(()=>{if(key===pilotViewportKey()&&(pilotAutoAreas.get(key)||0)<2&&pilotEligible()&&pilotAutoCount<6){pilotAutoAreas.set(key,(pilotAutoAreas.get(key)||0)+1);pilotAutoCount++;void pilotHappy();}},650);
}
function happyDiscoveryView(){
 if(!canDiagnoseHappy()||!state.happyDiscovery)return '';
 if(state.happyDiscoveryBusy||pilotFlight)return note('Checking saved or published specials…');
 if(!pilotGrid(happyRequestBounds()))return note('Zoom closer to check restaurant websites in this area.');
 if(!pilotTarget())return note('Visible search tiles checked this session or already have saved specials. Coverage is still expanding.');
 return '<div class="card"><h3>Find more specials</h3>'+note(pilotAutoCount<6?'Private pilot · checks visible neighborhoods after the map settles; shared limits still apply.':'Automatic checks paused for this session. You may request a manual check within the existing server limits.')+button('Check another visible neighborhood','pilotHappy','','primary')+'</div>';
}
function pilotRows(input){
 const today=new Date().toISOString().slice(0,10);
 const rows=input.filter(x=>locationPoint(x)&&x.source_url&&x.excerpt&&x.place_id).map(x=>({id:'pilot:'+x.place_id,place_id:x.place_id,name:x.name,address:x.address,latitude:x.latitude,longitude:x.longitude,offer:x.excerpt,source_url:x.source_url,attributions:x.attributions,active:true,discovered:true,checked_on:today,expires_on:today}));
 return rows;
}
async function readPilotStream(response,onRow){
 const reader=response.body.getReader(),decoder=new TextDecoder();
 let buffer='';
 try{
  while(true){
   const part=await reader.read();
   if(part.done)throw Error('Incomplete search');
   buffer+=decoder.decode(part.value,{stream:true});
   let end;
   while((end=buffer.indexOf('\n'))>=0){
    const line=buffer.slice(0,end).trim();buffer=buffer.slice(end+1);
    if(!line.startsWith('data:'))continue;
    const event=JSON.parse(line.slice(5));
    if(event.done)return event.done;
    if(event.row)onRow(event.row);
   }
  }
 }finally{void reader.cancel().catch(()=>{});}
}
async function pilotHappy(manual=false){
 if(!pilotEligible()){if(manual&&view==='happy'&&!pilotFlight){state.happyDiscovery={...state.happyDiscovery,message:'No unchecked visible search tiles. Move or zoom the map to explore another area.'};paintHappyCatalog();}return;}
 clearTimeout(pilotTimer);
 const p=pilotTarget(),key=pilotAreaKey(p),centerKey=happyAreaKey(happyRequestBounds()),e=epoch,id=user()?.id,version=happyMapVersion,serial=state.happyDiscoveryRequest,token={};
 pilotFlight=token;
 const owned=()=>epoch===e&&user()?.id===id;
 const current=()=>owned()&&view==='happy'&&version===happyMapVersion&&centerKey===happyAreaKey(happyRequestBounds());
 state.happyDiscovery={...state.happyDiscovery,pilotAttempted:true,message:(manual?state.happyDiscovery.message+' ':'')+'Checking restaurant websites…'};paintHappyCatalog();
 let message='Live check could not finish. No automatic retry.',continueSearch=false;
 try{
  const partial=[];
  const r=await happyWait((async()=>{
   const result=await client().functions.invoke('discover-happy-hours-private-pilot',{body:p,headers:{Accept:'text/event-stream'}});
   if(result.error||!result.data?.body?.getReader)return result;
   const data=await readPilotStream(result.data,x=>{
    if(!owned()||pilotFlight!==token||!access)return;
    partial.push(...pilotRows([x]));
    happyCompletedAreas.set(key,{rows:partial});
    if(!current()||state.happyDiscoveryBusy)return;
    DEALS=mergePilotRows(DEALS);
    state.happyDiscovery={...state.happyDiscovery,message:filteredHappyDeals().length+' in view. Checking more websites…'};
    paintHappyCatalog();
   });
   return {data};
  })(),65000);
  if(!owned())return;
  if(r.error){happyCompletedAreas.set(key,{rows:[]});message=r.error.context?.status===429?'Live discovery paused or search budget reached. Saved specials remain available.':'Live restaurant search failed. Saved specials remain available; no automatic retry.';return;}
  const today=new Date().toISOString().slice(0,10);
  const rows=pilotRows(r.data?.results||[]);
  happyCompletedAreas.set(key,{rows});
  continueSearch=true;message=r.data?.status==='recently_checked'?'This neighborhood was checked in the last 24 hours. Saved specials remain available.':'Checked '+(r.data?.venues_checked||0)+' restaurant websites · '+rows.filter(d=>withinHappyBounds(d,p)).length+' reports in this map. Website reports require confirmation.';
 }catch{if(owned()&&!happyCompletedAreas.has(key))happyCompletedAreas.set(key,{rows:[]});}finally{
  if(pilotFlight===token)pilotFlight=null;
  if(owned()&&view==='happy'&&access&&version===happyMapVersion&&!state.happyDiscoveryBusy){
   DEALS=mergePilotRows(DEALS);
   if(current()&&serial===state.happyDiscoveryRequest)state.happyDiscovery={...state.happyDiscovery,pilotAttempted:true,nearby:true,message:filteredHappyDeals().length+' in view. '+message};
   paintHappyCatalog();
   if(continueSearch)schedulePilot();
  }
 }
}
let activeHappyBounds=null,happyPauseMessage='',happyManualRetryAt=0;
function happyOverlap(cached,current){
 if(!cached||!current)return 0;
 const width=current.east-current.west,height=current.north-current.south;
 if(width<=0||height<=0)return 0;
 const x=Math.max(0,Math.min(current.east,cached.east)-Math.max(current.west,cached.west));
 const y=Math.max(0,Math.min(current.north,cached.north)-Math.max(current.south,cached.south));
 return x*y/(width*height);
}
function pauseHappySearch(message,retry){
 happyPauseMessage=message;happyManualRetryAt=Date.now()+60000;
 happyRatePauseUntil=retry===null?Infinity:Date.now()+1000*Math.min(3600,Math.max(1,retry||60));
}
// Shared bounded catalog reads; no external discovery or paid Places queries.
 const HAPPY_LIMIT=200,HAPPY_CACHE_LIMIT=8;
 const happyCatalogCache=new Map(),happyCatalogPending=new Map(),recipeCache=new Map();
 let happyCatalogGeneration=0;
 function clearHappyCatalog(){happyCatalogGeneration++;happyCatalogCache.clear();happyCatalogPending.clear();DEALS=[];}
 function happyAreaKey(b){return b?[b.south,b.west,b.north,b.east].map(n=>Number(n).toFixed(5)).join(':'):'';}
 function happyLongitudeSpan(b){return b.east>=b.west?b.east-b.west:360+b.east-b.west;}
 function happyAreaValid(b){return !!b&&[b.north,b.south,b.east,b.west].every(Number.isFinite)&&b.north<=90&&b.south>=-90&&b.north>b.south&&Math.abs(b.west)<=180&&Math.abs(b.east)<=180&&happyLongitudeSpan(b)>0;}
 function happyAreaTooWide(b){return !happyAreaValid(b)||b.north-b.south>3||happyLongitudeSpan(b)>5;}
 function happyWrap(n){return ((n+180)%360+360)%360-180;}
 function happyPaddedArea(b){
  const lat=(b.north-b.south)*.2,lng=happyLongitudeSpan(b)*.2;
  return {south:Math.max(-90,b.south-lat),north:Math.min(90,b.north+lat),west:happyWrap(b.west-lng),east:happyWrap(b.east+lng)};
 }
 function happyAreaContains(outer,inner){
  if(!happyAreaValid(outer)||!happyAreaValid(inner)||outer.south>inner.south||outer.north<inner.north)return false;
  const offset=((inner.west-outer.west)%360+360)%360;
  return offset+happyLongitudeSpan(inner)<=happyLongitudeSpan(outer)+1e-9;
 }
 function happyCachedArea(area,now=Date.now()){
  for(const [key,entry] of [...happyCatalogCache].reverse()){
   if(now-entry.at>(entry.rows.length?300000:60000)){happyCatalogCache.delete(key);continue;}
   if(key===happyAreaKey(area)){
    happyCatalogCache.delete(key);happyCatalogCache.set(key,entry);return entry;
   }
  }
  return null;
 }
 function happyQueryArea(c,area,today){
  let q=c.from('happy_hour_offers').select('*').eq('active',true).gte('expires_on',today)
   .gte('latitude',area.south).lte('latitude',area.north);
  q=area.west<=area.east?q.gte('longitude',area.west).lte('longitude',area.east):q.or('longitude.gte.'+area.west+',longitude.lte.'+area.east);
  return q.order('id',{ascending:true}).limit(HAPPY_LIMIT+1);
 }
 function happyRequestBounds(){
  if(happyAreaValid(state.happyBounds))return state.happyBounds;
  const p=locationPoint(state.happyCenter||browseCoords())||{latitude:30.508,longitude:-97.75};
  return {south:Math.max(-90,p.latitude-.2),north:Math.min(90,p.latitude+.2),west:happyWrap(p.longitude-.25),east:happyWrap(p.longitude+.25)};
 }
 function happyNearbyArea(p,radius=15){
  if(!p)return null;const lat=radius/69,lng=radius/(69*Math.max(.15,Math.cos(p.latitude*Math.PI/180)));
  return {south:Math.max(-90,p.latitude-lat),north:Math.min(90,p.latitude+lat),west:happyWrap(p.longitude-lng),east:happyWrap(p.longitude+lng)};
 }
 function happyCatalogRead(c,area,force=false){
  if(force){happyCatalogGeneration++;happyCatalogCache.clear();happyCatalogPending.clear();}
  const key=happyAreaKey(area),generation=happyCatalogGeneration;
  if(happyCatalogPending.has(key))return happyCatalogPending.get(key);
  const request=(async()=>{
   let bounds=happyPaddedArea(area),today=new Date().toISOString().slice(0,10);
   // Cover nearby fallback in the same bounded read when it contains the view.
   const nearby=happyNearbyArea({latitude:(area.north+area.south)/2,longitude:happyWrap(area.west+happyLongitudeSpan(area)/2)},15.25);
   if(happyAreaContains(nearby,bounds))bounds=nearby;
   let r=await happyQueryArea(c,bounds,today);
   if(r.error)throw Error('Saved specials could not refresh. Please try again.');
   if((r.data||[]).length>HAPPY_LIMIT){bounds=area;r=await happyQueryArea(c,bounds,today);if(r.error)throw Error('Saved specials could not refresh. Please try again.');}
   const rows=r.data||[],entry={bounds,rows:rows.slice(0,HAPPY_LIMIT),truncated:rows.length>HAPPY_LIMIT,at:Date.now()};
   if(generation===happyCatalogGeneration){
    happyCatalogCache.set(key,entry);
    while(happyCatalogCache.size>HAPPY_CACHE_LIMIT)happyCatalogCache.delete(happyCatalogCache.keys().next().value);
   }
   return entry;
  })();
  happyCatalogPending.set(key,request);
  const cleanup=()=>{if(happyCatalogPending.get(key)===request)happyCatalogPending.delete(key);};
  request.then(cleanup,cleanup);return request;
 }
 function paintHappyCatalog(){
  if(view!=='happy')return;
  if(happyMap){const before=state.happyDiscoveryRequest;updateHappyViewport();if(before!==state.happyDiscoveryRequest)queueHappyAutoDiscovery(happyMapVersion);}else{const list=screen?.querySelector('#prHappyResults');if(list)list.innerHTML=happyCards();}
  paintHappySearch();
 }
 async function discoverHappy(more,manual=false){
  if(!access||view!=='happy')return;
  if(manual){clearTimeout(pilotTimer);clearTimeout(happyDiscoveryTimer);clearTimeout(happyMapTimer);if(happyMap)updateHappyViewport();}

  const area=happyRequestBounds(),key=happyAreaKey(area),e=epoch,id=user()?.id,version=happyMapVersion,serial=++state.happyDiscoveryRequest;
  const current=()=>epoch===e&&user()?.id===id&&access&&view==='happy'&&version===happyMapVersion&&serial===state.happyDiscoveryRequest&&happyAreaKey(happyRequestBounds())===key;
  if(happyAreaTooWide(area)){DEALS=[];state.happyDiscoveryBusy=false;state.happyDiscovery={message:'Zoom in to see saved Happy Hours in a city or neighborhood.'};paintHappyCatalog();return;}
  const cached=manual?null:happyCachedArea(area);
  state.happyDiscoveryBusy=true;state.happyDiscovery={message:manual?'Refreshing this map and checking for more specials…':'Refreshing saved specials…'};paintHappyCatalog();
  try{
   const entry=cached||await happyWait(happyCatalogRead(client(),area,manual),8000);
   if(!current())return;
   DEALS=mergePilotRows(entry.rows);const count=filteredHappyDeals().length;
   let nearby=false;
   if(!count&&!entry.truncated){
    const wider=happyNearbyArea(locationPoint(state.happyCenter||browseCoords()));
    if(wider&&!happyAreaTooWide(wider)){
     const next=happyAreaContains(entry.bounds,wider)?entry:happyCachedArea(wider)||await happyWait(happyCatalogRead(client(),wider),5000);
     if(!current())return;
     DEALS=mergePilotRows([...new Map([...entry.rows,...next.rows].map(d=>[d.id,d])).values()]);
     nearby=filteredHappyDeals(true).length>0;
    }
   }
   state.happyDiscovery={nearby,message:(manual?'Refreshed '+new Date().toLocaleTimeString()+'. ':'')+(entry.truncated?'Showing up to '+HAPPY_LIMIT+' specials; zoom in for additional results.':count?count+' sourced specials in this map area.':nearby?'No saved specials in this map; nearby saved specials are listed below.':'No current sourced specials saved in this area yet.')};
  }catch(err){if(current())state.happyDiscovery={error:err.message};}
  finally{
   if(current()){
    state.happyDiscoveryBusy=false;paintHappyCatalog();
    if(manual&&canDiagnoseHappy()&&!state.happyDiscovery?.error){
     if(pilotEligible())void pilotHappy(true);
    }else schedulePilot();
   }
  }
 }
 async function happyWait(request,ms){
  let timer;
  try{return await Promise.race([request,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Refresh timed out. Tap Refresh this area to retry.')),ms);})]);}
  finally{clearTimeout(timer);}
 }
 async function refreshHappyArea(){
  if(!access||view!=='happy')return;
  if(state.happyDiscoveryBusy){paintHappySearch();return;}
  const map=happyMap,version=happyMapVersion;
  clearTimeout(pilotTimer);clearTimeout(happyDiscoveryTimer);clearTimeout(happyMapTimer);
  if(map?.syncState){
   state.happyDiscoveryBusy=true;state.happyDiscovery={message:'Reading the current map area…'};paintHappySearch();
   try{await happyWait(map.syncState(),3000);}catch{if(version===happyMapVersion&&view==='happy'){state.happyDiscoveryBusy=false;state.happyDiscovery={error:'The map did not respond. Reload the map and try again.'};paintHappyCatalog();}return;}
   if(version!==happyMapVersion||view!=='happy')return;
   clearTimeout(happyMapTimer);clearTimeout(happyDiscoveryTimer);state.happyDiscoveryBusy=false;
  }
  await discoverHappy(false,true);
 }
 function happyView(){return '<p class="pr-note">Move the map to explore. The list and confirmed catalog pins update as you move. Website reports must be confirmed with the venue.</p><div class="pr-happy-toolbar"><span>Map controls</span>'+button('Reload map','reloadHappyMap','','linkbtn')+button('My area','resetMap','','linkbtn')+'</div><div id="prHappySearch">'+happySearchView()+'</div>'+
 '<div class="pr-happy-explorer"><div class="pr-happy-map-pane"><div id="prHappyMap" class="pr-happy-map" role="region" tabindex="0" aria-label="Happy Hour map"><p class="pr-map-loading" role="status">Loading map…</p></div><p id="prMapStatus" role="status" aria-live="polite" class="pr-note">Loading this area…</p></div><h2 class="pr-happy-list-title">Happy Hours in this area</h2><div id="prHappyResults" class="pr-happy-results" role="region" aria-label="Happy Hour restaurant list">'+happyCards()+'</div><div id="prHappyDiscovery">'+happyDiscoveryView()+'</div></div>'+note('All published schedules are included, even when Happy Hour is not active right now. Confirm current specials before traveling.');}
function happyDetailView(){const d=DEALS.find(d=>d.id===detail)||(happySelectedDeal?.id===detail?happySelectedDeal:null);if(!d)return '';if(d.discovered)return '<div class="pr-eyebrow">AUTOMATIC WEBSITE REPORT · CONFIRM WITH VENUE</div>'+heading(d.name,d.address)+'<div class="card pr-offer-panel"><h3>Published hours & specials</h3><p class="pr-preserve">'+esc(d.discovered?cleanHappyOffer(d.offer):d.offer)+'</p></div>'+note('Website text found '+d.checked_on+'. This is not a confirmation that the offer is available today. Check dates, restrictions and the exact location before traveling.')+button('Get directions','directions',d.id,'secondary')+'<a class="secondary pr-website-action" href="'+safeUrl(d.source_url)+'" target="_blank" rel="noopener noreferrer">Visit restaurant website ↗</a>'+happyProviders(d.attributions)+note('Venue information: Google Maps. Automatically found reports are temporary and cannot yet be saved.');return '<div class="pr-eyebrow">HAPPY HOUR · RESTAURANT DETAILS</div>'+heading(d.name,d.address)+'<div class="card pr-schedule-panel"><h3 class="pr-label">Happy Hour times</h3>'+d.schedule.map(s=>'<div class="pr-detail"><strong>'+esc(s.days.map(n=>DAY[n-1]).join(' · '))+'</strong><p>'+clock(s.start)+'–'+clock(s.end)+'</p></div>').join('')+note('Local restaurant time · '+d.timezone)+(d.closed_dates?.length?note('Published closure dates: '+d.closed_dates.join(', ')):'')+'</div><div class="card pr-offer-panel"><h3 class="pr-label">Specials & restrictions</h3><p class="pr-preserve">'+esc(d.discovered?cleanHappyOffer(d.offer):d.offer)+'</p></div>'+button(state.savedDeals.includes(d.id)?'Saved special':'Save special','deal',d.id,'primary')+button('Get directions','directions',d.id,'secondary')+note('Source checked '+d.checked_on+'. Schedules, availability and prices can change; confirm with the restaurant.')+(d.phone?'<a class="secondary pr-website-action" href="tel:'+esc(d.phone.replace(/[^+0-9]/g,''))+'">Call '+esc(d.phone)+'</a>':'')+'<a class="secondary pr-website-action" href="'+safeUrl(d.venue_url||d.source_url)+'" target="_blank" rel="noopener noreferrer">Visit restaurant website ↗</a>';}
let happySnapshotTrigger=null,happySelectedDeal=null;
function openHappySnapshot(id){
 const d=DEALS.find(d=>d.id===id);
 if(!access||view!=='happy'||!d)return;
 happySnapshotTrigger=document.activeElement;happySelectedDeal=d;state.happySelected=id;
 if(happyMap&&state.happyBounds&&!withinHappyBounds(d,state.happyBounds))happyMap.setCenter({lat:+d.latitude,lng:+d.longitude});
 renderHappySnapshot();
 screen?.querySelector('#prHappyMap')?.scrollIntoView({block:'start',behavior:'auto'});
}
function happyPinKey(d){return Number(d.latitude).toFixed(6)+':'+Number(d.longitude).toFixed(6);}
function happyPinGroups(rows){
 const pins=new Map();
 rows.forEach((d,i)=>{
  const key=happyPinKey(d);
  if(!pins.has(key))pins.set(key,{first:i+1,venues:[]});
  pins.get(key).venues.push(d);
 });
 return [...pins.values()];
}
function renderHappySnapshot(){
 const d=DEALS.find(d=>d.id===state.happySelected)||happySelectedDeal;if(!d||!screen)return;
 let host=screen.querySelector('#prHappySnapshot');if(!host){
  host=document.createElement('section');host.id='prHappySnapshot';host.className='card pr-inline-detail';
  screen.querySelector('.pr-happy-map-pane')?.after(host);
 }
 const neighbors=filteredHappyDeals().filter(x=>x.id!==d.id&&happyPinKey(x)===happyPinKey(d));
 const alternatives=neighbors.length?'<h3>Also at this pin</h3>'+neighbors.map(x=>button(esc(x.name),'happyDetail',x.id)).join(''):'';
 const oldDetail=detail;detail=d.id;const content=happyDetailView().replace('<h2>','<h2 id="prSnapshotTitle">');detail=oldDetail;
 host.innerHTML='<div class="pr-inline-detail-top"><strong>Selected restaurant</strong><button type="button" class="secondary" data-pro-action="closeHappy" aria-label="Close Happy Hour details">Close</button></div>'+alternatives+content+(canDiagnoseHappy()&&happyDiagnostic?button('Record venue confirmation','confirmHappySpecial',d.id):'')+'<div class="pr-feedback pr-snapshot-feedback" role="status" aria-live="polite"></div>';
 screen.querySelectorAll('.pr-deal-card').forEach(b=>b.classList.toggle('pr-selected',b.dataset.value===d.id));
}
function closeHappySnapshot(restore=true){
 state.happySelected=null;happySelectedDeal=null;screen?.querySelector('#prHappySnapshot')?.remove();
 screen?.querySelectorAll('.pr-selected').forEach(b=>b.classList.remove('pr-selected'));
 if(restore){const target=happySnapshotTrigger?.isConnected?happySnapshotTrigger:screen?.querySelector('#prHappyMap');target?.focus?.({preventScroll:true});}happySnapshotTrigger=null;
}
function disposeHappyMap(){clearTimeout(pilotTimer);state.happyDiscoveryRequest++;state.happyDiscoveryBusy=false;if(happyAbort){happyAbort.abort();happyAbort=null;state.happyDiscoveryRequest++;state.happyDiscoveryBusy=false;}happyMapVersion++;clearTimeout(happyMapTimer);clearTimeout(happyDiscoveryTimer);happyMapTimer=null;happyDiscoveryTimer=null;happyMapListener?.remove?.();happyMapListener=null;for(const marker of happyMarkers)marker.setMap?.(null);happyMarkers=[];happyMarkerKey='';happyMap?.dispose?.();happyMap=null;}
function happyBoundsFromMap(map,host){
 const b=map.getBounds?.();if(b){const ne=b.getNorthEast(),sw=b.getSouthWest();return {north:ne.lat(),east:ne.lng(),south:sw.lat(),west:sw.lng()};}
 // The existing native HTTPS bridge publishes idle center/zoom. Its flat north-up
 // map uses the same Mercator viewport; no deployment of the shared map page is required.
 const c=map.getCenter(),z=map.getZoom?.()||11,w=256*2**z;
 const x=(c.lng()+180)/360*w,lat=Math.max(-85.05112878,Math.min(85.05112878,c.lat()))*Math.PI/180;
 const y=(.5-Math.log((1+Math.sin(lat))/(1-Math.sin(lat)))/(4*Math.PI))*w;
 const width=host.clientWidth||400,height=host.clientHeight||300;
 const lng=n=>((n/w*360)%360+360)%360-180;
 const latitude=n=>Math.atan(Math.sinh(Math.PI*(1-2*n/w)))*180/Math.PI;
 return {north:latitude(y-height/2),south:latitude(y+height/2),west:width>=w?-180:lng(x-width/2),east:width>=w?180:lng(x+width/2)};
}
function updateHappyViewport(version=happyMapVersion){
 const host=screen?.querySelector('#prHappyMap'),map=happyMap;if(version!==happyMapVersion||!map||!host||view!=='happy')return;
 const c=map.getCenter();if(!Number.isFinite(c.lat())||!Number.isFinite(c.lng()))return;
 const nextBounds=happyBoundsFromMap(map,host);
 const changed=happyAreaKey(state.happyBounds)!==happyAreaKey(nextBounds);
 state.happyCenter={latitude:c.lat(),longitude:c.lng()};state.happyZoom=map.getZoom?.()||11;state.happyBounds=nextBounds;
 if(changed){state.happyDiscoveryRequest++;state.happyDiscoveryBusy=false;state.happyDiscovery=null;}
 paintHappySearch();const list=screen.querySelector('#prHappyResults');if(list)list.innerHTML=happyCards();const discovery=screen.querySelector('#prHappyDiscovery');if(discovery){discovery.innerHTML=happyDiscoveryView();discovery.querySelectorAll('button').forEach(button=>button.disabled=state.happyDiscoveryBusy);}
 const visible=filteredHappyDeals();const markerKey=visible.map(d=>[d.id,d.latitude,d.longitude,d.name].join(':')).join('|');
 if(markerKey!==happyMarkerKey){happyMarkerKey=markerKey;
 for(const marker of happyMarkers)marker.setMap?.(null);happyMarkers=[];
 for(const {first,venues} of happyPinGroups(visible)){
  const d=venues[0];
  const m=new root.google.maps.Marker({map,position:{lat:+d.latitude,lng:+d.longitude},title:venues.map(v=>v.name).join(' / '),label:String(first)+(venues.length>1?'+':'')});happyMarkers.push(m);m.addListener('click',()=>{if(version===happyMapVersion)openHappySnapshot(d.id);});
 }}
 const status=screen.querySelector('#prMapStatus');if(status)status.textContent=state.happyDiscoveryBusy?'Loading saved specials in this area…':state.happyDiscovery?.error||state.happyDiscovery?.message||'Loading this area…';
}
function queueHappyViewport(version){
 if(version!==happyMapVersion||!happyMap||view!=='happy')return;
 const host=screen?.querySelector('#prHappyMap');if(!host)return;
 const next=happyBoundsFromMap(happyMap,host);
 if(happyAreaKey(next)===happyAreaKey(state.happyBounds))return;
 clearTimeout(pilotTimer);clearTimeout(happyMapTimer);clearTimeout(happyDiscoveryTimer);
 happyMapTimer=setTimeout(()=>{updateHappyViewport(version);queueHappyAutoDiscovery(version);},180);
}
function queueHappyAutoDiscovery(version){clearTimeout(happyDiscoveryTimer);happyDiscoveryTimer=setTimeout(()=>{if(version===happyMapVersion)void discoverHappy(false);},120);}
async function mountHappyMap(){
 const host=document.getElementById('prHappyMap'),version=happyMapVersion;if(!host)return;
 try{
  if(typeof root.loadGoogleMaps!=='function')throw Error('Map unavailable');await root.loadGoogleMaps();if(version!==happyMapVersion||!host.isConnected)return;
  const center=state.happyCenter||browseCoords()||{latitude:30.508,longitude:-97.75};
  happyMap=new root.google.maps.Map(host,{center:{lat:+center.latitude,lng:+center.longitude},zoom:state.happyZoom||11,tilt:0,heading:0,mapTypeControl:false,streetViewControl:false,fullscreenControl:false,clickableIcons:false,gestureHandling:'greedy'});
  const map=happyMap;
  if(root.google.maps.tableRecNativeBridge&&typeof map.receive==='function'){
   const receive=map.receive.bind(map);map.receive=msg=>{receive(msg);if(msg.event==='state'&&msg.center)queueHappyViewport(version);};
  }else happyMapListener=map.addListener?.('idle',()=>queueHappyViewport(version));
  await map.ready;if(version!==happyMapVersion)return;updateHappyViewport(version);queueHappyAutoDiscovery(version);
 }catch{if(host.isConnected&&version===happyMapVersion){host.innerHTML='<div class="pr-empty"><h3>Map unavailable right now</h3><p>You can still open specials from the list.</p></div>';const status=screen.querySelector('#prMapStatus');if(status)status.textContent='Showing saved browsing-area results.';void discoverHappy(false);}}
}
function recipesView(){return libraryRecipesView();}
function pantryParsed(text){return root.TableRecPantryInput?.parse(text)||{ingredients:[],unknown:[],unavailable:true};}
function pantryItems(text){return pantryParsed(text).ingredients;}
function pantryPreview(){const p=pantryParsed(state.pantryText);return p.ingredients.length?'<strong>We read '+p.ingredients.length+' ingredient'+(p.ingredients.length===1?'':'s')+'</strong><div class="pr-pantry-chips">'+p.ingredients.map(i=>'<span>'+esc(i)+'</span>').join('')+'</div>'+(p.unknown.length?note('Please review: '+p.unknown.join(' · ')+'. Use commas around unfamiliar or longer ingredient names if these do not look right.'):''):note('Ingredient names appear here as you type.');}
function invalidateRecipeRound(){state.recipeRoundSerial++;recipeRunning=false;state.recipeRoundPick=null;}
function pantryNeeds(m){
 const check=m.check||[],missing=m.missing.filter(x=>!check.includes(x));
 return [missing.length?'Missing '+missing.length+': '+missing.join(' · '):'',check.length?'Check type: '+check.join(' · '):''].filter(Boolean).join(' — ');
}
function openMatchedRecipe(id){const m=state.recipeMatches.find(m=>m.recipe.id===id);if(m){state.recipe={...m.recipe,pantry_match:m.browsing?null:{matched_count:m.matched_count,required_count:m.required_count,missing:m.missing,check:m.check,have:m.have}};go('recipe',id);}}
async function spinPantryRecipes(){
 if(!access||recipeRunning||state.recipeSearching||!state.recipeResultsReady||!state.recipeMatches.length)return;
 const e=epoch,id=user()?.id,serial=++state.recipeRoundSerial;
 // Prefer recipes with everything available, then the closest displayed matches.
 const eligible=state.recipeMatches.filter(m=>!m.browsing&&m.match_tier!=='shopping');if(!eligible.length)return;
 const complete=eligible.filter(m=>m.missing.length===0),fewest=Math.min(...eligible.map(m=>m.missing.length)),pool=complete.length?complete:eligible.filter(m=>m.missing.length===fewest);
 const fresh=pool.filter(m=>!state.recipeHistory.includes(m.recipe.id)),options=fresh.length?fresh:pool;
 const pick=options[Math.floor(Math.random()*options.length)];recipeRunning=true;state.recipeRoundPick=null;render();
 const stage=screen.querySelector('#prRecipeStage');stage?.scrollIntoView?.({behavior:'smooth',block:'center'});
 const delays=root.matchMedia?.('(prefers-reduced-motion: reduce)').matches?[]:[85,90,100,115,135,160,195,245,315,400];
 for(const delay of delays){
  if(e!==epoch||id!==user()?.id||serial!==state.recipeRoundSerial||view!=='recipes'||!screen?.classList.contains('active')){if(e===epoch&&serial===state.recipeRoundSerial)recipeRunning=false;return;}
  const name=screen.querySelector('#prRecipeStageName');if(name)name.textContent=pool[Math.floor(Math.random()*pool.length)].recipe.name;
  await new Promise(resolve=>setTimeout(resolve,delay));
 }
 if(e!==epoch||id!==user()?.id||serial!==state.recipeRoundSerial||view!=='recipes'||!screen?.classList.contains('active')){if(e===epoch&&serial===state.recipeRoundSerial)recipeRunning=false;return;}
 state.recipeRoundPick=pick.recipe.id;state.recipeHistory=[...state.recipeHistory.filter(x=>x!==pick.recipe.id),pick.recipe.id].slice(-12);recipeRunning=false;render();
 screen.querySelector('#prRecipeStage')?.scrollIntoView?.({behavior:'smooth',block:'center'});screen.querySelector('#prOpenRecipePick')?.focus({preventScroll:true});
}
function recipeRoundView(){
 if(!state.recipeMatches.some(m=>!m.browsing&&m.match_tier!=='shopping'))return '';
 const pick=state.recipeMatches.find(m=>m.recipe.id===state.recipeRoundPick);
 if(!pick&&!recipeRunning)return '<section class="card"><h3>Let TableRec choose dinner</h3><p>Randomly select one of your best matching recipes.</p>'+button('RUN IT — RANDOM RECIPE','spinRecipes','','primary')+'</section>';
 return '<div id="prRecipeStage" class="card where-stage pr-recipe-stage '+(recipeRunning?'running':'')+'" aria-busy="'+recipeRunning+'"><div class="where-stage-label">'+(recipeRunning?'SHUFFLING YOUR MATCHES':pick?'TONIGHT, YOU’RE COOKING…':'LET TABLEREC CHOOSE')+'</div><div id="prRecipeStageName" class="where-stage-name">'+esc(pick?pick.recipe.name:recipeRunning?'RUNNING IT…':'What’s cooking?')+'</div><p class="where-stage-sub" role="status">'+(recipeRunning?'Choosing from recipes matched to your kitchen.':pick?(pick.missing.length?esc(pantryNeeds(pick)):'You have every required ingredient listed. Check quantities.'):'Your ingredients. A little help choosing.')+'</p>'+(pick?'<button type="button" id="prOpenRecipePick" class="primary" data-pro-action="matchedRecipe" data-value="'+esc(pick.recipe.id)+'">OPEN RECIPE</button>':'')+'</div><div class="pr-spin-footer">'+button(recipeRunning?'RUNNING…':pick?'RUN IT AGAIN':'RUN IT','spinRecipes','','primary')+'</div>';
}
const recipeCourses={"meals":"Full meals","entrees":"Entrées","bakes":"Casseroles & oven bakes","texmex":"Tex-Mex & tortilla dishes","onepot":"Skillet & one-pot meals","pasta":"Pasta","soups":"Soups & stews","breakfast":"Breakfast","sides":"Sides","appetizers":"Appetizers","desserts":"Desserts","all":"All dishes"};
function recipeCourseSelect(){return '<select id="prCategory">'+Object.entries(recipeCourses).map(([key,label])=>'<option value="'+esc(key)+'"'+(state.category===key?' selected':'')+'>'+esc(label)+'</option>').join('')+'</select>';}
const recipeCollections={all:'Best matches',ready:'Make It Tonight',close:'Almost There',copycat:'Restaurant Copycats',favorite:'Reader Favorites'};
function collectionPicker(){
 return '<select id="prRecipeCollection">'+Object.entries(recipeCollections).map(([key,title])=>'<option value="'+key+'"'+(key===state.recipeCollection?' selected':'')+'>'+title+'</option>').join('')+'</select>';
}
function recipeResult(m){
 const r=m.recipe,tag=r.collection==='copycat'?'Restaurant copycat':r.collection==='favorite'?'Reader favorite':'';
 const tier=m.browsing?'':m.match_tier==='ready'?'Make It Tonight':m.match_tier==='close'?'Almost There':'Shopping list';
 const details=m.browsing?'':(m.matched_count?'<span class="pr-have">Have: '+esc(m.used.filter(x=>!m.assumed.includes(x)).join(', ')||'staples only')+'</span>':'')+
  (m.assumed.length?'<small>Pantry staples: '+esc(m.assumed.join(', '))+'</small>':'')+
  '<span class="pr-missing">'+esc(pantryNeeds(m)||'All ingredients matched. Check amounts and preparation.')+'</span>'+
  (m.unused.length?'<small>Not used: '+esc(m.unused.join(', '))+'</small>':'');
 return '<button type="button" class="card pr-recipe-match" data-pro-action="matchedRecipe" data-value="'+esc(r.id)+'">'+
  '<span class="pr-eyebrow">'+esc([tier,tag,r.time_text].filter(Boolean).join(' · ')||r.category)+'</span>'+
  '<strong>'+esc(r.name)+'</strong><span>'+esc(r.publisher)+' · '+esc(recipeCourses[r.course]||r.category)+'</span>'+
  details+'<b>See recipe ↗</b></button>';
}
function recipeResults(matches){
 const title=recipeCollections[state.recipeCollection]||'Best matches';
 const hint=state.recipeCollection==='favorite'?'Featured in Delish’s most popular recipes or Food Network’s fan favorites.':state.recipeCollection==='copycat'?'Restaurant-inspired recipes from independent publishers.':'';
 return '<div class="pr-match-heading" role="status"><h2>'+matches.length+' recipe'+(matches.length===1?'':'s')+'</h2><p>'+
  esc([title,state.recipeQuery,state.pantryText].filter(Boolean).join(' · '))+'</p>'+button('Change search','editPantry','','secondary')+'</div>'+
  (hint?note(hint):'')+(!matches.length?'<div class="pr-empty"><h3>No recipes match these filters.</h3><p>Try Best matches, a shorter dish name or All dishes.</p></div>':'')+
  recipeRoundView()+matches.slice(0,state.recipeVisibleCount).map(recipeResult).join('')+
  (matches.length>state.recipeVisibleCount?button('Show more recipes','moreRecipes','','secondary'):'');
}
function libraryRecipesView(){
 const matches=state.recipeMatches;
 return (state.recipeError?'<p role="alert" class="pr-feedback">'+esc(state.recipeError)+'</p>':'')+'<div class="pr-pantry-form"'+(state.recipeResultsReady||state.recipeSearching?' hidden':'')+'><div class="pr-recipe-intro"><span class="pr-eyebrow">COOK AT HOME</span><h2>Your ingredients.<br>Tonight’s dinner.</h2><p>Match your pantry or look up a dish, restaurant or publisher. Open the original for the full recipe.</p></div><div class="pr-browse-picks">'+button('Restaurant Copycats','collection','copycat')+button('Reader Favorites','collection','favorite')+'</div>'+field('Collection','prRecipeCollection',collectionPicker())+field('Dish, restaurant or publisher (optional)','prRecipeQuery','<input type="search" id="prRecipeQuery" maxlength="100" value="'+esc(state.recipeQuery)+'" placeholder="Try Olive Garden, Alfredo or Delish">')+field('Tell us what you have','prPantry','<textarea id="prPantry" rows="3" maxlength="2500" aria-describedby="prPantryHelp" placeholder="I have chicken, rice, broccoli, cheddar, milk and butter…">'+esc(state.pantryText)+'</textarea>')+'<p id="prPantryHelp" class="pr-note">Use commas or paste a list of up to 40 ingredients. Leave blank to browse copycats, reader favorites or a dish search.</p><div id="prPantryParsed" class="pr-pantry-parsed" role="status" aria-live="polite">'+pantryPreview()+'</div>'+'<div class="pr-pantry-options"><label><input id="prStaples" type="checkbox"'+(state.assumeStaples?' checked':'')+'>I also have water, salt and black pepper</label></div>'+field('Recipe category','prCategory',recipeCourseSelect())+button(state.recipeSearching?'Finding your recipes…':'FIND RECIPES','findRecipes','','primary')+button('Choose a restaurant instead','restaurants','','linkbtn')+note('Recipes are not allergy- or medical-diet screened. Check every ingredient and preparation step yourself.')+
 '</div><section id="prRecipeMatches" tabindex="-1" aria-label="Recipe search results">'+(state.recipeSearching?note('Finding recipes…'):state.recipeResultsReady?recipeResults(matches):'')+
 '</section>'+ (state.savedRecipes.length?'<h3 class="pr-label">Your saved recipes</h3><div class="pr-group">'+state.savedRecipes.map(r=>row(r.name,r.category,'recipe',r.id)).join('')+'</div>':'');
}
function isStandaloneRecipe(recipe){
 return /^(sauce|condiment|dressing|marinade|spice mix|seasoning|spread|dip|syrup)s?$/.test(norm(recipe.category))||
   /(?:^| )(?:pizza sauce|pasta sauce|salad dressing)(?: from scratch)?$/.test(norm(recipe.name));
}
async function findPantryRecipes(){
 if(!access||state.recipeSearching)return;const input=screen.querySelector('#prPantry');if(input)state.pantryText=input.value;
 const parsed=pantryParsed(state.pantryText),pantry=parsed.ingredients;
 if(parsed.unavailable){toast('Ingredient input could not load. Please close and reopen the app.');return;}
 state.recipeQuery=(screen.querySelector('#prRecipeQuery')?.value||'').trim();
 const canBrowse=state.recipeCollection==='copycat'||state.recipeCollection==='favorite'||(state.recipeCollection==='all'&&/[a-z0-9]/i.test(state.recipeQuery));
 if(!pantry.length&&!canBrowse){toast('Enter ingredients, search for a dish in Best matches, or browse Restaurant Copycats or Reader Favorites.');return;}
 if(pantry.length>40||pantry.some(x=>x.length<2||x.length>60||!/[a-z]/i.test(x))){toast('Enter 1 to 40 ingredient names, separated by commas. Each can be 2 to 60 characters.');return;}
 invalidateRecipeRound();const e=epoch,id=user()?.id,request=++state.recipeRequest;state.recipeError='';state.recipeSearching=true;state.recipeResultsReady=false;render();screen.querySelector('#prRecipeMatches')?.focus?.({preventScroll:true});screen.querySelector('#prRecipeMatches')?.scrollIntoView?.({behavior:'smooth',block:'start'});const button=screen.querySelector('[data-pro-action="findRecipes"]');if(button)button.disabled=true;
 try{
  const engine=root.TableRecCuratedRecipes;
  if(!engine)throw Error('Curated recipe catalog could not load. Please reopen the app.');
  if(e!==epoch||id!==user()?.id||request!==state.recipeRequest)return;
  state.recipeVisibleCount=20;state.recipeMatches=engine.match(pantry,{category:state.category,assumeStaples:state.assumeStaples,collection:state.recipeCollection,query:state.recipeQuery});
  state.recipeMatchCount=state.recipeMatches.length;state.recipeResultsReady=true;
 }catch(err){if(e===epoch&&id===user()?.id&&request===state.recipeRequest){state.recipeError=err.message;}}
 finally{if(e===epoch&&id===user()?.id&&request===state.recipeRequest){state.recipeSearching=false;if(view==='recipes'){render();if(state.recipeError){toast(state.recipeError);}screen.querySelector('#prRecipeMatches')?.scrollIntoView?.({behavior:'smooth',block:'start'});screen.querySelector('#prRecipeMatches')?.focus?.({preventScroll:true});}}}
}
function recipeSource(r){
 if(r.source_kind==='tablerec_original')return note(r.attribution||'TableRec original · not kitchen-tested');
 const source=safeUrl(r.source_url),original=safeUrl(r.original_source_url);
 const published=source!=='#'?source:original;
 if(published==='#')return note('The source link is unavailable for this saved recipe.');
 return '<section class="pr-recipe-source"><a class="primary" href="'+published+'" target="_blank" rel="noopener noreferrer">View original recipe ↗</a>'+
  note(r.attribution||'Wikibooks Cookbook contributors')+
  (r.feature_url&&safeUrl(r.feature_url)!=='#'?'<a href="'+safeUrl(r.feature_url)+'" target="_blank" rel="noopener noreferrer">See the publisher’s favorites list ↗</a>':'')+
  (original!=='#'&&original!==published?'<a href="'+original+'" target="_blank" rel="noopener noreferrer">Original publication record ↗</a>':'')+
  (r.source_kind==='public_recipe_reference'&&r.license!=='CC BY-SA 4.0'?'':' · <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener noreferrer">CC BY-SA 4.0</a>')+'</section>';
}
function recipeView(){
 const r=state.recipe?.id===detail?state.recipe:state.savedRecipes.find(x=>x.id===detail);if(!r)return recipesView();
 return '<div class="pr-eyebrow">'+esc(r.category)+' · '+esc(r.time_text||'See recipe for timing')+'</div>'+heading(r.name,r.servings_text?'Serves '+r.servings_text:'Review quantities before cooking')+recipeSource(r)+note('Check suitability for your own needs before cooking. Matches compare ingredient names, not quantities or prepared forms.')+(r.pantry_match?'<div class="card"><h3>From your kitchen</h3><p>Matched '+r.pantry_match.matched_count+' of '+r.pantry_match.required_count+' required ingredient names.</p><p>'+esc(r.pantry_match.missing.length?pantryNeeds(r.pantry_match):'Check that you have the listed amounts and prepared forms.')+'</p>'+note(r.source_kind==='tablerec_original'?'Use the measured amounts in the method below.':'Check the original recipe for ingredient forms, quantities and optional ingredients.')+'</div>':'')+'<h3 class="pr-label">'+(r.source_kind==='public_recipe_reference'?'Ingredient checklist':'Ingredients')+'</h3><div class="pr-group">'+(r.ingredient_details||r.ingredients||[]).map(x=>'<div class="pr-detail">'+esc(x)+'</div>').join('')+'</div>'+(r.source_kind==='public_recipe_reference'?note('Open the original recipe above for step-by-step instructions and exact measurements.'):'<h3 class="pr-label">Method</h3><div class="pr-group">'+(r.steps||[]).map((x,i)=>'<div class="pr-method"><b>'+(i+1)+'</b><p>'+esc(x)+'</p></div>').join('')+'</div>')+(r.notes?.length?note(r.notes.join(' ')):'')+button(r.generated?'Back to pantry ideas':'Back to ingredient matches','again','','primary')+button(state.savedRecipes.some(x=>x.id===r.id)?'Saved to your recipes':'Save recipe','saveRecipe',r.id,'primary');
}
function aboutView(){return heading(access?'Your Pro access is active':'TableRec Pro','Happy Hour Locator and Cook at Home')+note('$2.99 per month. First Round members receive complimentary Pro access. Restaurant Run It remains free.')+'<section class="card" id="prMembership"></section>';}
function lockedView(){return '<div class="pr-empty">'+icon('needs')+'<h2>A little more with Pro.</h2><p>Discover specials and find your next home-cooked favorite. See membership details for availability. You have not been charged.</p>'+button('Membership details','go','about','primary')+'</div>';}
function safeUrl(url){try{const u=new URL(url);return ['https:','http:'].includes(u.protocol)?esc(u.href):'#';}catch{return '#';}}
function browseCoords(){try{return typeof currentTableScoreCoords==='function'?currentTableScoreCoords():null;}catch{return null;}}
function miles(a,b,c,d){const rad=x=>x*Math.PI/180;const h=Math.sin(rad(c-a)/2)**2+Math.cos(rad(a))*Math.cos(rad(c))*Math.sin(rad(d-b)/2)**2;return 3958.8*2*Math.atan2(Math.sqrt(h),Math.sqrt(1-h));}
function clock(n){const h=Math.floor(n/60)%24,m=n%60;return (h%12||12)+(m?':'+String(m).padStart(2,'0'):'')+(h>=12?' PM':' AM');}
function localOfferTime(d,now){const parts=new Intl.DateTimeFormat('en-US',{timeZone:d.timezone,weekday:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(now);const get=k=>parts.find(p=>p.type===k)?.value;const day=DAY.indexOf(get('weekday'))+1;const minute=Number(get('hour'))*60+Number(get('minute'));return {day,minute};}
function offerOpen(d,now){try{const {day,minute}=localOfferTime(d,now);return d.schedule.some(s=>s.days.includes(day)&&minute>=s.start&&minute<s.end);}catch{return false;}}
function savedDocument(){return {version:1,savedDeals:state.savedDeals,savedRecipes:state.savedRecipes,trip:state.trip,journal:state.journal};}
async function saveNotebook(){
 if(saveConflict){toast('Your notebook changed on another device. Reload before saving.');return;}
 if(saveBusy){savePending=true;return;}
 const id=user()?.id,e=epoch;if(!id||!access)return;saveBusy=true;toast('Saving privately…');
 try{do{savePending=false;const doc=savedDocument();const r=await client().rpc('save_pro_notebook',{p_document:doc,p_revision:revision});if(epoch!==e||user()?.id!==id)return;
 if(r.error){if(r.error.code==='40001')saveConflict=true;throw Error(r.error.code==='40001'?'Your notebook changed on another device. Reload before saving.':'Save failed. Keep this screen open and tap Retry save.');}revision=r.data;}while(savePending);toast('Saved to your account');}
 catch(err){if(epoch===e){toast(err.message);(screen?.querySelector('.pr-snapshot-feedback')||screen?.querySelector('.pr-feedback'))?.insertAdjacentHTML('beforeend',button(saveConflict?'Reload account':'Retry save',saveConflict?'reload':'retrySave','','linkbtn'));}}
 finally{if(epoch===e)saveBusy=false;}
}

function resolveEntitlement(force=false){
 if(entitlementPromise)return entitlementPromise;
 if(entitlementKnown&&!force&&Date.now()-entitlementCheckedAt<ENTITLEMENT_TTL)return Promise.resolve(access);
 const id=user()?.id,e=epoch;
 if(!id)return Promise.resolve(false);
 const current=()=>e===epoch&&id===user()?.id;
 entitlementPromise=Promise.resolve().then(async()=>{
  if(!current())return false;
  const result=await client()?.rpc('has_tablerec_pro');
  if(!current())return false;
  if(result?.error||typeof result?.data!=='boolean')throw Error('Check your connection and try again.');
  const wasEntitled=access;
  access=result.data;entitlementKnown=true;entitlementCheckedAt=Date.now();entitlementRetryAt=0;
  if(wasEntitled&&!access){
   loaded=false;clearHappyCatalog();recipeCache.clear();invalidateRecipeRound();
   if(screen?.classList.contains('active')&&!loading)render();
  }
  return access;
 }).catch(error=>{
  if(!current())return false;
  entitlementKnown=false;access=false;loaded=false;clearHappyCatalog();
  entitlementRetryAt=Date.now()+60_000;
  if(screen?.classList.contains('active')&&!loading){errorText=error.message;render();}
  throw error;
 }).finally(()=>{
  if(current()){entitlementPromise=null;updateEntries();}
 });
 updateEntries();
 return entitlementPromise;
}
async function loadAccount(force=false){
 if(loadPromise)return loadPromise;if(loaded&&!force&&entitlementKnown&&Date.now()-entitlementCheckedAt<ENTITLEMENT_TTL){render();return;}
 const id=user()?.id,e=epoch;if(!id)return;loading=true;errorText='';render();
 loadPromise=(async()=>{try{
 const c=client();if(!c)throw Error('Please sign in again.');
 await resolveEntitlement(force);
 if(epoch!==e||user()?.id!==id)return;
 if(!access&&openedFromEntry&&screen?.classList.contains('active')){view='about';detail=null;}
 if(access){const book=await c.from('pro_notebooks').select('document,revision').eq('user_id',id).maybeSingle();
 if(epoch!==e||user()?.id!==id)return;if(book.error)throw Error('Some account data could not load. Try again.');
 const doc=book.data?.document||{};revision=book.data?.revision||0;saveConflict=false;
 state.savedDeals=Array.isArray(doc.savedDeals)?doc.savedDeals:[];state.savedRecipes=Array.isArray(doc.savedRecipes)?doc.savedRecipes:[];state.trip=doc.trip||state.trip;state.journal=Array.isArray(doc.journal)?doc.journal:[];
 state.recipeSummary={count:root.TableRecCuratedRecipes?.catalog.length||0,categories:[]};
 }loaded=true;updateEntries();
 }catch(err){if(epoch===e)errorText=err.message;}finally{if(epoch===e){loading=false;loadPromise=null;render();}}})();return loadPromise;
}
async function savePreferences(clear=false){const e=epoch,id=user()?.id;if(!id)return;if(!clear&&!screen.querySelector('#prDietConsent')?.checked){toast('Please agree to private storage before saving.');return;}
 const needs=clear?[]:[...screen.querySelectorAll('[data-need]:checked')].map(x=>x.dataset.need);const notes=clear?'':screen.querySelector('#prDietNotes').value.trim();
 const b=screen.querySelector('[data-pro-action="saveNeeds"]');if(b)b.disabled=true;
 try{const r=clear?await client().from('user_dining_preferences').delete().eq('user_id',id):await client().from('user_dining_preferences').upsert({user_id:id,needs,notes,updated_at:new Date().toISOString()},{onConflict:'user_id'});if(epoch!==e||user()?.id!==id)return;if(r.error)throw Error('Your dining needs could not be saved. Try again.');state.needs=needs;state.dietNotes=notes;state.diningRequest++;state.diningSearching=false;state.diningResults=null;state.diningMessage='';go('needs');updateEntries();toast(clear?'Dining needs cleared':'Dining needs saved privately');}catch(err){if(epoch===e){toast(err.message);if(b)b.disabled=false;}}
}
function toast(s){const el=screen?.querySelector('.pr-snapshot-feedback')||screen?.querySelector('.pr-feedback');if(el)el.textContent=s;}
function action(act,val){
 if(act==='retrySave')return void saveNotebook();if(act==='reload')return void loadAccount(true);if(act==='back')return back();if(act==='go')return go(val);if(act==='retry')return void loadAccount(true);if(act==='venue')return go('venue',val);if(act==='recipe')return go('recipe',val);
 if(act==='confirmHappySpecial'&&canDiagnoseHappy()&&happyDiagnostic&&state.happySelected===val){
  happyDiagnostic.venueConfirmations.add(val);toast('Venue confirmation recorded.');return;
 }
 if(act==='pilotHappy')return void pilotHappy(true);
 if(act==='discoverHappy'||act==='moreHappy')return void refreshHappyArea();
 if(act==='retryContact')return void loadDiningContact(venue(val),true);
 if(act==='toggleDiningAll'){state.diningShowAll=!state.diningShowAll;render();return;}
 if(act==='searchDining')return void searchDining();
 if(act==='nearbyDining')return void searchDining(true);
 if(act==='coveredArea'){state.happyCenter={latitude:30.43,longitude:-97.76};state.happyBounds=null;state.happyZoom=9;render();return;}
 if(act==='happyDetail')return openHappySnapshot(val);if(act==='closeHappy')return closeHappySnapshot();if(act==='reloadHappyMap'){render();return;}if(act==='resetMap'){state.happyCenter=null;state.happyBounds=null;state.happyZoom=11;render();return;}
 if(act==='saveNeeds')return void savePreferences();if(act==='clearNeeds')return void savePreferences(true);
 if(act==='filter'){state.filter=val;render();return;}
 if(act==='restaurants'){invalidateRecipeRound();root.showScreen('home');root.openWhereToEat?.();return;}
 if(!access)return;
 if(act==='collection'){
  if(recipeRunning||!['copycat','favorite'].includes(val))return;
  state.recipeQuery='';state.recipeCollection=val;state.category='all';
  render();return void findPantryRecipes();
 }
 if(act==='again')return go('recipes');
 if(act==='moreRecipes'){state.recipeVisibleCount+=20;render();return;}
 if(act==='editPantry'){invalidateRecipeRound();state.recipeResultsReady=false;state.recipeRequest++;state.recipeSearching=false;render();screen.querySelector('#prPantry')?.focus();return;}
 if(act==='findRecipes')return void findPantryRecipes();
 if(act==='matchedRecipe'){if(!recipeRunning)openMatchedRecipe(val);return;}
 if(act==='localMenu')return void loadLocalMenu(venue(val));
 if(act==='spinRecipes')return void spinPantryRecipes();
 if(act==='openRestaurant'){if(typeof root.openRestaurantById==='function')root.openRestaurantById(val);return;}
 if(act==='directions'){const d=DEALS.find(d=>d.id===val)||(happySelectedDeal?.id===val?happySelectedDeal:null);if(d)root.open('https://www.google.com/maps/dir/?api=1&destination='+encodeURIComponent(d.address),'_blank','noopener,noreferrer');return;}
 if(act==='deal'){state.savedDeals=state.savedDeals.includes(val)?state.savedDeals.filter(x=>x!==val):[...state.savedDeals,val];if(state.happySelected){renderHappySnapshot();void saveNotebook();return;}}
 if(act==='saveRecipe'){const r=state.recipe?.id===val?state.recipe:state.savedRecipes.find(r=>r.id===val);if(r&&!state.savedRecipes.some(x=>x.id===val))state.savedRecipes.push({...r,pantry_match:undefined});}
 render();void saveNotebook();
}
function bind(){
 screen.addEventListener('click',e=>{if(e.target.classList.contains('pr-snapshot-backdrop'))closeHappySnapshot();});
 screen.addEventListener('keydown',e=>{if(state.happySelected&&e.key==='Escape'){e.preventDefault();e.stopPropagation();closeHappySnapshot();}});

 screen.addEventListener('keydown',e=>{if(e.target.id==='prRecipeQuery'&&e.key==='Enter'){e.preventDefault();void findPantryRecipes();return;}if(e.target.id==='prSearch'&&e.key==='Enter'){e.preventDefault();void searchDining();}});
 screen.addEventListener('click',e=>{const b=e.target.closest('[data-pro-action]');if(b&&screen.contains(b))action(b.dataset.proAction,b.dataset.value);});
 screen.addEventListener('input',e=>{if(e.target.id==='prRecipeQuery')state.recipeQuery=e.target.value;if(e.target.id==='prPantry'){state.pantryText=e.target.value;const preview=screen.querySelector('#prPantryParsed');if(preview)preview.innerHTML=pantryPreview();invalidateRecipeRound();state.recipeResultsReady=false;state.recipeRequest++;state.recipeSearching=false;const b=screen.querySelector('[data-pro-action="findRecipes"]');if(b){b.disabled=false;b.textContent='FIND RECIPES';}screen.querySelector('#prRecipeMatches')?.replaceChildren();return;}if(e.target.id==='prSearch'){state.query=e.target.value;}});
 screen.addEventListener('change',e=>{
  const t=e.target;
  if(t.id==='prDiningRadius'){state.diningRadius=+t.value;state.diningRequest++;state.diningSearching=false;state.diningResults=null;state.diningMessage='';render();return;}
  if(t.id==='prGroupOn'){state.groupOn=t.checked;render();}
  if(recipeRunning)return;
  if(t.id==='prRecipeCollection'){invalidateRecipeRound();state.recipeCollection=Object.hasOwn(recipeCollections,t.value)?t.value:'all';state.recipeResultsReady=false;state.recipeRequest++;state.recipeSearching=false;render();return;}
  if(t.id==='prCategory'){invalidateRecipeRound();state.category=t.value;state.recipeResultsReady=false;state.recipeRequest++;state.recipeSearching=false;render();return;}
  if(t.id==='prStaples'){invalidateRecipeRound();state.assumeStaples=t.checked;state.recipeResultsReady=false;state.recipeRequest++;state.recipeSearching=false;render();return;}
  if(t.id==='prRecipeQuery'){state.recipeQuery=t.value;return;}
  if(t.id==='prRadius'){state.radius=+t.value;render();return;}
  if(t.id==='prOpen'){state.openNow=t.value==='Active now';render();return;}
  if(t.id==='prDay'){state.day=t.value;render();}
  if(t.id==='prBudget'){state.budget=+t.value;render();}
 });
}
const entryObserver=typeof root.IntersectionObserver==='function'?new root.IntersectionObserver(entries=>{
 for(const item of entries)item.target.toggleAttribute('data-pro-visible',item.isIntersecting);
}):null;
const lockIcon='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg>';
function entry(title,sub,next,ico){
 const n=document.createElement('div');
 n.className='pr-metal-entry'+(next==='happy'?' tr-happy-compact':'');
 n.dataset.trProEntry=next;
 const cta=next==='happy'?'Explore deals':next==='recipes'?'Cook with what you have':'Explore Pro';
 n.innerHTML='<button type="button" class="pr-metal-button"><span class="pr-metal-top"><span class="pr-metal-icon" aria-hidden="true">'+icon(ico)+'</span><span class="pr-metal-emblem"><span class="pr-metal-lock">'+lockIcon+'</span>PRO</span></span>'+
  '<strong>'+esc(title)+'</strong><small>'+esc(sub)+'</small><span class="pr-metal-cta">'+cta+' ↗</span></button>';
 n.querySelector('button').addEventListener('click',()=>open(next,true));
 entryObserver?.observe(n);
 return n;
}
function updateEntries(){
 const unlocked=entitlementKnown&&access;
 const locked=entitlementKnown&&!access||!user();
 for(const n of document.querySelectorAll('.pr-metal-entry')){
  const state=unlocked?'unlocked':locked?'locked':entitlementPromise?'loading':'unconfirmed';
  if(n.dataset.proAccess===state)continue;
  n.dataset.proAccess=state;
  const title=n.querySelector('strong').textContent;
  const button=n.querySelector('button');
  button.setAttribute('aria-label',locked?title+' — Pro membership details':state==='loading'?title+' — Checking Pro access':title);
  if(state==='loading')button.setAttribute('aria-busy','true');
  else button.removeAttribute('aria-busy');
 }
}
function mountEntries(){
 const add=(parent,title,sub,next,ico,anchor)=>{if(!parent||parent.querySelector('[data-tr-pro-entry="'+next+'"]'))return;const n=entry(title,sub,next,ico);if(anchor?.parentNode===parent)parent.insertBefore(n,anchor);else parent.append(n);};
 const profilePanel=document.getElementById('profile');
 add(profilePanel,'TableRec Pro','Happy Hour Locator and Cook at Home','home','happy',document.getElementById('profileBadgeFolderCard'));
 const discover=document.getElementById('discoverHappyEntry')||document.getElementById('discover');add(discover,'Happy Hour Locator','Find nearby deals.','happy','happy',document.getElementById('locationCard'));
 const run=document.querySelector('#whereToEatModal .tr-modal-scroll');add(run,'Cook at Home','Find recipes with what you have.','recipes','recipes',run?.firstElementChild);
 updateEntries();
}
// Founder controls: database RLS is the authorization boundary.
let founderChecked=null, founderCleanup=null, founderDiagnosticsOwner=null, happyDiagnostic=null;
const canDiagnoseHappy=()=>!!founderDiagnosticsOwner&&founderDiagnosticsOwner===user()?.id;
function diagnosticSearch(more){
 if(!canDiagnoseHappy()||!happyDiagnostic)return null;
 const result={startedAt:new Date().toISOString(),trigger:more?'continue':'search',firstResponseMs:null,firstPublishedMs:null,durationMs:null,
  candidates:null,checked:0,published:0,hoursOnly:0,unconfirmed:0,outcome:'running'};
 happyDiagnostic.runs.push(result);
 if(happyDiagnostic.runs.length>40)happyDiagnostic.runs.shift();
 return result;
}
function showHappyDiagnostics(body){
 if(!canDiagnoseHappy())return;
 const section=document.createElement('section');section.className='fc-panel';
 section.innerHTML='<h2>Happy Hour test diagnostics</h2><p>Record searches during this app session. Add city labels to your test notes separately.</p><button type="button"></button><p class="fc-diagnostic-status"></p><textarea aria-label="Happy Hour diagnostic report" readonly rows="8"></textarea>';
 const button=section.querySelector('button'),output=section.querySelector('textarea');
 function paint(){
  button.textContent=happyDiagnostic?'Start new recording':'Start recording';
  section.querySelector('.fc-diagnostic-status').textContent=happyDiagnostic?'Recording · '+happyDiagnostic.runs.length+' searches':'Recording is off';
  output.hidden=!happyDiagnostic;
  output.value=happyDiagnostic?JSON.stringify({build:root.tableRecBuild?.number||'preview',...happyDiagnostic,venueConfirmations:happyDiagnostic.venueConfirmations.size},null,2):'';
 }
 button.onclick=()=>{if(canDiagnoseHappy()){happyDiagnostic={runs:[],venueConfirmations:new Set()};paint();}};
 output.onclick=()=>output.select();
 paint();
 body.append(section);
}
// Growth is measured from recorded totals, never inferred from missing days.
function founderGrowthChart(history,snapshot){
 const day=86400000,end=Date.parse(snapshot?.captured_at),cutoff=end-30*day;
 const byDay=new Map();
 for(const r of [...(history||[]),snapshot]){
  if(!r)continue;
  const t=Date.parse(r.captured_at),n=Number(r.accounts);
  if(!Number.isFinite(t)||t<cutoff||t>end||!Number.isSafeInteger(n)||n<0||r.accounts==null)continue;
  const key=new Date(t).toISOString().slice(0,10),old=byDay.get(key);
  if(!old||t>=old.t)byDay.set(key,{t,n});
 }
 const points=[...byDay.values()].sort((a,b)=>a.t-b.t),first=points[0],last=points.at(-1);
 const prefix='<section class="fc-panel fc-growth-chart"><h3>Account growth · Last 30 days</h3>';
 if(points.length<2||!first||first.n===0)return prefix+'<p>Not enough recorded history to calculate a percentage yet.</p></section>';
 const date=t=>new Date(t).toLocaleDateString(undefined,{month:'short',day:'numeric'});
 const pct=n=>100*(n-first.n)/first.n,fmt=n=>(n>0?'+':'')+n.toFixed(1)+'%';
 const delta=pct(last.n),direction=delta>0?'positive':delta<0?'negative':'flat';
 const low=Math.min(0,...points.map(p=>pct(p.n))),high=Math.max(0,...points.map(p=>pct(p.n)));
 const min=low===high?-5:low-Math.max(3,(high-low)*.12),max=low===high?5:high+Math.max(3,(high-low)*.12);
 const x=t=>48+282*(t-cutoff)/(30*day),y=n=>12+104*(max-n)/(max-min),num=n=>n.toFixed(2);
 let lines='';
 for(let i=1;i<points.length;i++){
  const a=points[i-1],b=points[i];
  lines+='<line x1="'+num(x(a.t))+'" y1="'+num(y(pct(a.n)))+'" x2="'+num(x(b.t))+'" y2="'+num(y(pct(b.n)))+'" stroke="currentColor" stroke-width="2" '+(b.t-a.t>1.6*day?'stroke-dasharray="4 5"':'')+'/>';
 }
 const dots=points.map(p=>'<circle cx="'+num(x(p.t))+'" cy="'+num(y(pct(p.n)))+'" r="3" fill="currentColor"><title>'+esc(date(p.t)+': '+p.n+' accounts ('+fmt(pct(p.n))+')')+'</title></circle>').join('');
 const span=(last.t-first.t)/day;
 const summary=fmt(delta)+' · '+first.n+' → '+last.n+' accounts';
 return prefix+'<div class="fc-growth-rate '+direction+'"><strong>'+esc(fmt(delta))+'</strong><span>'+esc(delta>0?'Growth':delta<0?'Decline':'No change')+'</span></div><p>'+esc(first.n)+' → '+esc(last.n)+' registered accounts · '+esc(date(first.t))+' – '+esc(date(last.t))+'</p><svg class="fc-growth-plot '+direction+'" viewBox="0 0 350 144" role="img" aria-label="'+esc(summary)+'"><line x1="48" x2="330" y1="'+num(y(0))+'" y2="'+num(y(0))+'" stroke="#aa9988" stroke-dasharray="3 4"/><text x="3" y="'+num(y(0)+4)+'">0%</text>'+lines+dots+'<text x="48" y="137">'+esc(date(cutoff))+'</text><text x="330" y="137" text-anchor="end">'+esc(date(end))+'</text></svg><p class="fc-growth-note">'+(span<29?'Partial history: change since '+esc(date(first.t))+'. ':'Change from earliest recorded total in the window. ')+(points.some((p,i)=>i>0&&p.t-points[i-1].t>1.6*day)?'Dashed segments indicate missing daily records. ':'')+'One recorded total per UTC day.</p></section>';
}
function founderGrowthMarkup(g,h){
 if(g.error||!g.data)return '<section class="fc-panel">Growth snapshot unavailable</section>';
 const d=g.data;
 return '<div class="fc-grid"><article><small>Registered accounts</small><strong>'+esc(d.accounts)+'</strong><span>Includes unconfirmed accounts</span></article><article><small>New accounts · 7 days</small><strong>'+esc(d.new_7d)+'</strong></article><article><small>Signed in · 30 days</small><strong>'+esc(d.signed_in_30d)+'</strong><span>Not monthly active users</span></article></div>'+(h.error?'<section class="fc-panel fc-growth-chart">Growth history unavailable</section>':founderGrowthChart(h.data,d))+'<p class="fc-foot">Updated '+esc(new Date(d.captured_at).toLocaleString())+' · Automatic hourly snapshots</p>';
}
async function mountFounder(){
 const uid=user()?.id,c=client();if(!uid||!c)return;
 const key=uid+':'+epoch;if(founderChecked===key)return;founderChecked=key;
 try{
  const a=await c.from('founder_control_access').select('user_id').eq('user_id',uid).maybeSingle();
  if(a.error){founderChecked=null;return;}if(!a.data||user()?.id!==uid||founderChecked!==key)return;
  founderDiagnosticsOwner=uid;
  const modal=document.getElementById('ownerTableModal'),overview=document.getElementById('ownerMetricsGrid')?.closest('.tr-owner-panel'),api=document.getElementById('ownerHappyCalls')?.closest('.tr-owner-panel');
  if(!modal||!overview||!api){founderChecked=null;return;}
  const growth=document.createElement('div'),controls=document.createElement('div'),diagnostics=document.createElement('div');
  growth.dataset.trProEntry='founder';controls.dataset.trProEntry='founder';diagnostics.dataset.trProEntry='founder';
  overview.after(growth);api.after(controls);controls.after(diagnostics);showHappyDiagnostics(diagnostics);
  const visible=()=>user()?.id===uid&&founderChecked===key&&!modal.classList.contains('hidden')&&!document.hidden;
  let pending=false;
  async function refresh(){
   if(!visible()||pending)return;pending=true;
   try{
    const month=new Date().toISOString().slice(0,7)+'-01';
    const [g,b,t]=await Promise.all([c.from('founder_growth_snapshot').select('accounts,new_7d,signed_in_30d,captured_at').eq('id',true).maybeSingle(),c.from('happy_staging_monthly_budget').select('request_count').eq('month_start',month).maybeSingle(),c.from('happy_staging_control').select('enabled').eq('id',true).single()]);
    if(!visible())return;
    let h={error:true};if(!g.error&&g.data){const cutoff=new Date(Date.parse(g.data.captured_at)-30*86400000).toISOString();h=await c.from('founder_growth_history').select('accounts,captured_at').gte('captured_at',cutoff).order('captured_at');}
    if(!visible())return;
    growth.innerHTML=founderGrowthMarkup(g,h);
    if(b.error||t.error){controls.textContent='Happy Hour controls unavailable.';return;}
    const used=b.data?.request_count||0,enabled=t.data.enabled;
    controls.innerHTML='<section class="tr-owner-panel fc-panel"><h3>Happy Hour discovery</h3><p>'+esc(month.slice(0,7))+' UTC · '+esc(used)+' / 1,000 reservations</p><progress max="1000" value="'+esc(used)+'"></progress><p>'+esc(Math.max(0,1000-used))+' remaining. Reservations are not actual billed charges.</p><button class="fc-toggle '+(enabled?'fc-stop':'')+'">'+(enabled?'Pause paid discovery':'Resume paid discovery')+'</button><p class="fc-message" role="status"></p></section>';
    const toggle=controls.querySelector('button');toggle.onclick=async()=>{if(!visible()||!root.confirm(toggle.textContent+'?'))return;toggle.disabled=true;try{const result=await c.from('happy_staging_control').update({enabled:!enabled}).eq('id',true).select('enabled').single();if(result.error)throw Error('Change failed. Please retry.');await refresh();}catch(err){if(visible())controls.querySelector('.fc-message').textContent=err.message;}finally{toggle.disabled=false;}};
   }catch{if(visible()&&!growth.innerHTML)growth.textContent='Growth snapshot unavailable.';}finally{pending=false;}
  }
  const observer=new MutationObserver(()=>{if(visible())void refresh();});observer.observe(modal,{attributes:true,attributeFilter:['class']});
  const timer=setInterval(()=>void refresh(),5*60*1000);
  const onVisible=()=>void refresh();document.addEventListener('visibilitychange',onVisible);
  founderCleanup=()=>{observer.disconnect();clearInterval(timer);document.removeEventListener('visibilitychange',onVisible);growth.remove();controls.remove();diagnostics.remove();};
  void refresh();
 }catch{founderChecked=null;}
}
const founderStyle=document.createElement('style');founderStyle.textContent=`
.tr-founder-dashboard{position:fixed;inset:0;margin:0;width:100%;max-width:none;height:100%;max-height:none;border:0;padding:0;background:#faf4eb;color:#242321;overflow:auto;font-family:inherit;box-sizing:border-box}
.tr-founder-dashboard *{box-sizing:border-box}.tr-founder-dashboard::backdrop{background:#211b18}.fc-header{position:sticky;top:0;z-index:2;background:#242321;color:#fff5e9;padding:calc(env(safe-area-inset-top) + 18px) 20px 18px;display:flex;align-items:center;justify-content:space-between;gap:12px}.fc-header small{font-size:10px;letter-spacing:1.5px;color:#ffb77e;font-weight:800}.fc-header h1{font-size:23px;margin:6px 0 0;line-height:1.1}.fc-close{width:44px!important;min-width:44px;border:1px solid #a69b91!important;background:transparent!important;color:white!important;font-size:26px!important;padding:0!important}.fc-body{max-width:760px;margin:auto;padding:18px 18px calc(24px + env(safe-area-inset-bottom))}.fc-hero{background:#282421;color:#fff5e9;border-radius:22px;padding:24px;border-left:6px solid #f36f21}.fc-hero small,.fc-panel small,.fc-grid small{font-size:11px;font-weight:800;letter-spacing:.5px}.fc-hero h2{font-size:30px;margin:10px 0}.fc-hero p{color:#e8cbb7;font-size:13px;margin:0}.fc-label{font-size:17px;margin:26px 0 12px}.fc-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.fc-grid article,.fc-panel{background:#fffaf3;border:1px solid #e1cdb9;border-radius:16px;padding:16px;box-shadow:0 3px 0 #e9d9c9}.fc-grid article{display:flex;flex-direction:column;gap:8px}.fc-grid strong,.fc-usage strong{font-size:30px;letter-spacing:-1px}.fc-grid span,.fc-panel p,.fc-panel small,.fc-foot{font-size:12px;color:#746458;line-height:1.5}.fc-usage{display:flex;align-items:baseline;gap:8px;margin:10px 0}.fc-usage span{font-size:13px}.fc-panel progress{width:100%;height:12px;accent-color:#e66017}.fc-panel button,.fc-refresh{width:100%;min-height:48px;border-radius:12px!important;background:#d85013!important;color:white!important;font-weight:800;border:0!important}.fc-panel .fc-stop{background:#fff1e8!important;color:#a23a12!important;border:1px solid #d85013!important}.fc-refresh{margin-top:20px}.fc-foot{text-align:center;margin-top:18px}
.fc-growth-chart{margin-top:12px}.fc-growth-chart h3{font-size:15px;margin:0 0 10px}.fc-growth-rate{display:flex;align-items:baseline;gap:10px}.fc-growth-rate strong{font-size:32px;letter-spacing:-1px}.fc-growth-rate span{font-weight:700;font-size:13px}.fc-growth-rate.positive,.fc-growth-plot.positive{color:#287344}.fc-growth-rate.negative,.fc-growth-plot.negative{color:#ac3628}.fc-growth-rate.flat,.fc-growth-plot.flat{color:#746458}.fc-growth-plot{display:block;width:100%;height:auto;max-height:220px;margin:10px 0 0}.fc-growth-plot text{font-size:10px;fill:#746458}.fc-growth-chart p{margin:8px 0}.fc-growth-chart .fc-growth-note{font-size:11px;margin-bottom:0}
`;document.head.append(founderStyle);const inlineDetailStyle=document.createElement("style");inlineDetailStyle.textContent=".pr-inline-detail{scroll-margin-top:10px;margin:12px 0;padding:14px}.pr-inline-detail-top{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:12px}.pr-inline-detail-top button{width:auto!important;min-height:44px}";document.head.append(inlineDetailStyle);
function sync(){
 if(clearing||signingOut)return;syncProViewport();const u=user(),next=u?.id||null;if(next!==account){account=next;clear();}
 mountEntries();if(!u)return;void mountFounder();
 if(!document.hidden&&!entitlementPromise&&Date.now()>=entitlementRetryAt&&
    (!entitlementKnown||(access&&Date.now()-entitlementCheckedAt>=ENTITLEMENT_TTL))){
  void resolveEntitlement().catch(()=>{});
 }
 if(!screen){screen=document.createElement('section');screen.id='pro';screen.className='screen pr-screen';(document.querySelector('.app')||document.body).append(screen);bind();}
}
const explorerStyle=document.createElement('style');explorerStyle.textContent='\n.pr-happy-explorer{display:grid;grid-template-columns:minmax(0,1fr);gap:14px;margin-top:20px}.pr-happy-map-pane{min-width:0}.pr-happy-explorer .pr-happy-map{height:300px!important;min-height:300px}.pr-happy-results{max-height:540px;overflow:auto;padding:2px;overscroll-behavior:contain}.pr-deal-card{display:flex!important;flex-direction:column;gap:10px;width:100%;text-align:left;color:var(--ink);cursor:pointer;margin:0 0 12px!important;border:1px solid var(--line)}.pr-deal-card:hover,.pr-deal-card:focus-visible{border-color:var(--gold);background:var(--heroSoft)}.pr-deal-card .pr-eyebrow{margin:0}.pr-deal-name{font-size:21px;line-height:1.2}.pr-deal-card>span:not(.pr-eyebrow){font-size:13px;line-height:1.6;color:var(--muted)}.pr-deal-card small{font-size:12px;color:var(--muted)}.pr-deal-cta{font-size:12px;color:var(--gold)}.pr-pantry-options{display:grid;gap:12px;margin:16px 0 20px}.pr-pantry-options label{display:flex;align-items:center;gap:10px;font-size:13px;line-height:1.5}.pr-pantry-options input{width:20px!important;height:20px;flex:none}.pr-screen #prPantry{width:100%;resize:vertical;min-height:105px}.pr-match-heading{margin:25px 0 15px}.pr-match-heading p{font-size:13px;color:var(--muted)}.pr-recipe-match{display:flex;flex-direction:column;gap:10px;width:100%;text-align:left;color:var(--ink);border:1px solid var(--line);margin-bottom:12px}.pr-recipe-match>strong{font-size:22px;line-height:1.2}.pr-recipe-match>span,.pr-recipe-match>small{font-size:13px;line-height:1.6;overflow-wrap:anywhere}.pr-recipe-match .pr-eyebrow{font-size:10px;margin:0}.pr-have{color:var(--green)}.pr-missing{color:var(--muted)}.pr-recipe-match>b{font-size:12px;color:var(--gold)}\n@media(min-width:900px){.app:has(#pro.active .pr-happy-explorer){max-width:1200px}.pr-happy-explorer{grid-template-columns:minmax(0,1.2fr) minmax(320px,1fr);align-items:start}.pr-happy-explorer .pr-happy-map{height:clamp(440px,65vh,700px)!important}.pr-happy-results{max-height:clamp(440px,65vh,700px)}}\n';document.head.append(explorerStyle);
const dishStyle=document.createElement('style');dishStyle.textContent='.pr-dish h2{font-size:22px;line-height:1.2;margin:0 0 12px}.pr-dish p{font-size:13px;line-height:1.6;color:var(--muted)}.pr-dish details{margin-top:14px}.pr-dish summary{font-size:13px;font-weight:800;cursor:pointer;padding:10px 0}.pr-dish .pr-evidence strong{display:block;margin-bottom:6px}.pr-dish a{overflow-wrap:anywhere}';document.head.append(dishStyle);
const style=document.createElement('style');style.textContent="\n.pr-screen{padding-bottom:14px}.pr-screen *{min-width:0}.pr-screen h1,.pr-screen h2,.pr-screen h3{color:var(--ink)}.pr-screen .page-title{margin:0;font-size:28px;letter-spacing:-.8px}.pr-title{display:flex;align-items:center;gap:10px;margin:4px 0 18px}.pr-backline{font-size:12px;padding:12px 0 8px}.pr-backline button{padding:6px 8px 6px 0}.pr-screen svg,.pr-profile-entry svg{width:22px;height:22px;flex:none;vertical-align:middle}.pr-backline svg{width:24px;height:24px}.pr-screen .card{background:var(--card);box-shadow:none}.pr-heading{margin:12px 0 20px}.pr-heading h2{font-size:24px;line-height:1.15;letter-spacing:-.5px;margin:0 0 8px}.pr-heading p,.pr-membership p{font-size:14px;line-height:1.5;color:var(--muted);margin:0}.pr-membership{background:var(--heroSoft);border:1px solid var(--line);border-radius:20px;padding:20px;margin:12px 0 22px}.pr-membership h2{font-size:25px;line-height:1.12;letter-spacing:-.7px;margin:20px 0 10px;max-width:280px}.pr-member-top{display:flex;justify-content:space-between;align-items:center;gap:8px}.pr-badge{display:inline-block;font-size:10px;font-weight:850;padding:5px 8px;border-radius:7px;background:var(--card2);color:var(--muted);line-height:1.3}.pr-orange{background:var(--gold);color:var(--accentText)}.pr-concern{background:var(--card2);color:var(--red);border:1px solid var(--red)}.pr-group{border:1px solid var(--line);border-radius:17px;overflow:hidden;background:var(--card);margin:12px 0 18px}.pr-group>.field{margin:14px}.pr-feature,.pr-row{display:flex;align-items:center;gap:13px;width:100%;padding:18px 15px;border:0;border-bottom:1px solid var(--line);background:transparent;color:var(--ink);text-align:left}.pr-feature:last-child,.pr-row:last-child{border-bottom:0}.pr-feature>svg,.pr-row>svg{width:16px;color:var(--muted)}.pr-feature-icon{width:42px;height:42px;display:grid;place-items:center;border-radius:13px;background:var(--card2);color:var(--gold);flex:none}.pr-row-text{flex:1;display:block}.pr-row-text strong{display:block;font-size:16px;font-weight:850}.pr-row-text small{display:block;color:var(--muted);font-size:12px;line-height:1.45;margin-top:5px}.pr-note{font-size:12px;line-height:1.55;color:var(--muted);margin:14px 2px}.pr-foot{font-size:12px;text-align:center;color:var(--muted);margin:26px 0}.pr-profile-entry{padding:0!important;background:var(--card)!important}.pr-profile-entry>button{display:flex;align-items:center;gap:12px;width:100%;padding:16px;background:transparent;border:0;color:var(--ink);text-align:left}.pr-profile-entry .pr-badge{font-size:8px;margin-left:5px;vertical-align:middle}.pr-profile-entry>button>svg{width:16px;color:var(--muted)}.pr-label{font-size:13px;font-weight:850;margin:25px 2px 10px;color:var(--muted)!important}.pr-choice,.pr-toggle{display:flex;gap:16px;align-items:center;justify-content:space-between;padding:15px;border-bottom:1px solid var(--line);font-size:14px;line-height:1.4}.pr-choice:last-child{border-bottom:0}.pr-choice small,.pr-toggle small{display:block;font-size:11px;color:var(--muted);margin-top:3px}.pr-choice input,.pr-toggle input{width:22px;height:22px;accent-color:var(--gold);flex:none}.pr-screen input,.pr-screen select,.pr-screen textarea{color:var(--ink);background:var(--inputBg);border:1px solid var(--line);border-radius:12px;padding:12px;width:100%;font-size:16px;min-height:46px}.pr-screen input[type=checkbox]{width:22px;min-height:22px}.pr-segments{display:flex;gap:8px;margin:14px 0;overflow-x:auto;padding-bottom:3px}.pr-screen button{touch-action:manipulation}.pr-screen .primary{color:var(--accentText);min-height:48px}.pr-screen .primary svg{width:18px;margin-right:5px}.pr-screen .chip.active{color:var(--accentText)}.pr-restaurant{display:block;width:100%;text-align:left;border:1px solid var(--line);border-radius:18px;padding:17px;margin:10px 0;background:var(--card);color:var(--ink)}.pr-restaurant-top{display:flex;justify-content:space-between;align-items:center;gap:8px}.pr-restaurant-top strong{font-size:18px;letter-spacing:-.3px}.pr-restaurant-top svg{width:16px;color:var(--muted)}.pr-meta{display:block;color:var(--muted);font-size:12px;margin-top:6px}.pr-dish{display:block;font-size:14px;margin:17px 0 14px}.pr-result-bottom{display:flex;justify-content:space-between;align-items:center;gap:10px}.pr-result-bottom small{font-size:9px;color:var(--muted)}.pr-dish-title{font-size:21px;line-height:1.2;margin:2px 0 12px}.pr-evidence{padding:16px 0;border-top:1px solid var(--line)}.pr-evidence>div{display:flex;justify-content:space-between;gap:10px;align-items:center}.pr-evidence strong{font-size:14px}.pr-evidence p,.pr-detail p{font-size:13px;line-height:1.6;margin:8px 0;color:var(--muted)}.pr-evidence small{display:block;font-size:10px;line-height:1.6;color:var(--muted)}.pr-detail{padding:16px;border-bottom:1px solid var(--line);font-size:14px;line-height:1.5}.pr-detail:last-child{border-bottom:0}.pr-inline-fields{display:grid;grid-template-columns:1fr 1fr;gap:12px}.pr-inline-fields .field{margin:0}.pr-group>.pr-inline-fields{padding:0 14px 14px}.pr-eyebrow{font-size:10px;font-weight:850;letter-spacing:.7px;color:var(--gold);margin-bottom:12px}.pr-deal h2{font-size:22px;margin:0 0 5px}.pr-deal p{color:var(--muted);font-size:14px}.pr-deal-bottom{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-top:24px}.pr-deal-bottom strong{font-size:24px}.pr-deal-bottom small{display:block;font-weight:400;font-size:12px;color:var(--muted);margin-top:4px}.pr-wheel-card{text-align:center;border:1px solid var(--line);background:var(--card);border-radius:20px;padding:25px 20px;margin-top:18px}.pr-wheel{width:132px;height:132px;background:var(--heroSoft);border:1px solid var(--line);border-radius:50%;margin:2px auto 24px;display:grid;place-items:center;color:var(--gold)}.pr-wheel svg{width:78px;height:78px}.pr-wheel-card h2{font-size:24px;letter-spacing:-.6px;margin:0}.pr-wheel-card p{font-size:13px;color:var(--muted);margin:10px 0 24px}.pr-spinning{animation:pr-spin .65s ease-in-out}.pr-method{display:flex;gap:14px;padding:16px;border-bottom:1px solid var(--line)}.pr-method:last-child{border:0}.pr-method b{background:var(--card2);color:var(--gold);width:28px;height:28px;border-radius:50%;display:grid;place-items:center;flex:none;font-size:12px}.pr-method p{font-size:14px;line-height:1.6;margin:2px 0}.pr-budget{display:grid;grid-template-columns:1fr 1fr;border:1px solid var(--line);border-radius:17px;background:var(--card2);padding:18px;gap:10px}.pr-budget small{display:block;font-size:9px;letter-spacing:.5px;color:var(--muted)}.pr-budget strong{display:block;font-size:30px;letter-spacing:-1px;margin-top:7px}.pr-stop{padding:16px;border-bottom:1px solid var(--line)}.pr-stop>.pr-inline-fields{margin-top:14px}.pr-stop>.linkbtn{padding:12px 0 0}.pr-add-stop{display:block;padding:16px;color:var(--gold);font-size:13px;font-weight:800}.pr-add-stop select{margin-top:8px;font-weight:400}.pr-journal-intro p{font-size:14px;line-height:1.5}.pr-empty{text-align:center;padding:40px 18px;color:var(--muted)}.pr-empty>svg{width:42px;height:42px;color:var(--gold)}.pr-empty h2{font-size:21px;color:var(--ink);letter-spacing:-.4px}.pr-empty p{font-size:14px;line-height:1.6}.pr-preserve{white-space:pre-wrap;overflow-wrap:anywhere;font-size:14px;line-height:1.6}.pr-feedback:not(:empty){margin:14px 0;padding:12px 14px;background:var(--card2);border-radius:12px;font-size:13px;color:var(--ink)}.pr-screen button:focus-visible,.pr-profile-entry button:focus-visible{outline:2px solid var(--gold);outline-offset:2px}.pr-screen h1:focus{outline:none}@keyframes pr-spin{to{transform:rotate(360deg)}}@media(prefers-reduced-motion:reduce){.pr-spinning{animation:none}}@media(min-width:600px){.pr-membership{padding:25px}.pr-feature{padding:20px}.pr-results{display:grid;grid-template-columns:1fr 1fr;gap:12px}.pr-restaurant{margin:0}}";document.head.append(style);
const extra=document.createElement('style');extra.textContent=`
.pr-profile-entry{border-radius:18px!important;margin:14px 0!important}.pr-feature-icon{background:var(--heroSoft)!important}.pr-recipe-intro{padding:8px 2px 14px}.pr-recipe-intro h2{font-size:30px;letter-spacing:-1px;line-height:1.1;margin:8px 0 12px}.pr-recipe-intro p{color:var(--muted);font-size:14px;line-height:1.6}.pr-coverage{display:flex;align-items:center;gap:8px;margin:20px 0 14px;flex-wrap:wrap}.pr-coverage>span:last-child{color:var(--muted);font-size:11px}.pr-source-card>p{font-size:13px;line-height:1.6;color:var(--muted)}.pr-source-card h2{font-size:22px;margin:0 0 12px}.pr-source-card>a{font-size:12px}.pr-source{font-size:11px;color:var(--muted);display:flex;align-items:center;justify-content:space-between;margin-top:14px;border-top:1px solid var(--line);padding-top:10px}.pr-consent{display:flex;gap:10px;font-size:12px;line-height:1.6;margin:18px 0}.pr-consent input{width:22px!important;flex:none}.pr-screen .pr-wheel{background:conic-gradient(from 15deg,var(--gold) 0 60deg,var(--card2) 60deg 120deg,var(--gold) 120deg 180deg,var(--card2) 180deg 240deg,var(--gold) 240deg 300deg,var(--card2) 300deg);width:160px;height:160px;box-shadow:inset 0 0 0 7px var(--card),0 0 0 1px var(--line);color:var(--ink)}.pr-wheel svg{background:var(--card);border-radius:50%;padding:15px;width:85px!important;height:85px!important}.pr-screen .pr-wheel-card{background:var(--heroSoft)}.pr-profile-entry>button{min-height:85px}.pr-profile-entry>button:hover{background:var(--heroSoft)}.pr-screen .pr-deal{padding:20px}.pr-screen .pr-deal h2{font-size:24px;line-height:1.15}.pr-screen .pr-deal>p{line-height:1.6}.pr-screen .pr-deal-bottom a{font-size:12px;text-align:right}.pr-screen .pr-deal button{min-height:40px}.pr-screen .pr-empty{padding:40px 16px}.pr-screen .pr-result-bottom{margin-top:15px}.pr-screen .linkbtn{min-height:40px}.pr-screen .pr-backline{position:sticky;top:0;z-index:5;background:var(--bg)}
`;document.head.append(extra);
const polish=document.createElement('style');polish.textContent=`
.pr-profile-entry{position:relative;overflow:hidden;border:1.5px solid var(--gold)!important;box-shadow:0 5px 0 var(--line)!important;background:linear-gradient(120deg,var(--heroSoft),var(--card))!important}.pr-profile-entry:before{content:'';position:absolute;left:0;top:0;bottom:0;width:5px;background:var(--gold)}.pr-profile-entry>button{padding:22px 18px!important;gap:16px!important}.pr-profile-entry .pr-feature-icon{width:56px;height:56px;border-radius:18px;border:1px solid var(--line);transform:rotate(-7deg)}.pr-profile-entry .pr-feature-icon svg{width:30px;height:30px;transform:rotate(7deg)}.pr-feature-kicker{display:block;font-size:9px;font-weight:950;letter-spacing:.12em;color:var(--gold);margin-bottom:7px}.pr-profile-entry .pr-row-text strong{font-size:23px;line-height:1.1;letter-spacing:-.6px}.pr-feature-cta{display:block;color:var(--gold);font-size:12px;font-weight:900;margin-top:12px}.pr-happy-map{height:270px;overflow:hidden;border-radius:18px;border:1px solid var(--line);margin-top:20px;background:var(--card2)}.pr-happy-map>.muted{padding:18px}.pr-map-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}.pr-map-actions button{min-height:44px}.pr-collection{display:flex;gap:8px;flex-wrap:wrap;margin:8px 0 12px}.pr-collection button{min-height:42px}.pr-recipe-stage{margin:22px 0 0;text-align:center;min-height:205px;padding:26px 20px!important;border:2px solid var(--gold)!important;border-radius:22px!important;background:var(--heroSoft)!important;box-shadow:0 6px 0 var(--line)!important}.pr-recipe-stage .where-stage-name{font-size:30px;line-height:1.15;min-height:72px;display:grid;place-items:center;overflow-wrap:anywhere}.pr-reel-neighbors{border-top:1px solid var(--line);padding-top:14px;margin-top:18px;font-size:12px;color:var(--muted);min-height:30px}.pr-spin-footer{padding:20px 0 5px}.pr-spin-footer button{width:100%;min-height:54px;font-weight:950;letter-spacing:.06em;font-size:15px}.pr-recipe-intro h2{font-size:34px}.pr-screen>.primary+.primary{margin-top:10px}@media(prefers-reduced-motion:reduce){.pr-recipe-stage.running .where-stage-name{animation:none}}
`;document.head.append(polish);
const snapshotStyle=document.createElement('style');snapshotStyle.textContent='\n.pr-happy-filterbar{display:grid;grid-template-columns:1fr 1fr 1.25fr;gap:8px}.pr-happy-filterbar label{font-size:11px}.pr-happy-filterbar select{width:100%;padding:9px 6px;font-size:12px}.pr-happy-toolbar{display:flex;align-items:center;justify-content:space-between;gap:8px;color:var(--muted);font-size:10px}.pr-happy-toolbar button{font-size:12px}.pr-happy-explorer{grid-template-columns:minmax(118px,.42fr) minmax(0,.58fr)!important;gap:9px;height:clamp(350px,54dvh,650px);align-items:stretch;margin-top:8px}.pr-happy-results{grid-column:1;grid-row:1;height:100%;max-height:none!important;min-height:0;overflow:auto;padding:0 2px 0 0}.pr-happy-map-pane{grid-column:2;grid-row:1;display:flex;flex-direction:column;min-height:0}.pr-happy-explorer .pr-happy-map{height:auto!important;min-height:0!important;flex:1;margin-top:0;border-radius:15px}.pr-happy-map-pane .pr-note{font-size:9px;line-height:1.4;margin:6px 1px 0}.pr-screen .pr-deal-card{padding:12px 9px!important;gap:7px;border-radius:14px!important}.pr-deal-card .pr-eyebrow{font-size:8px;line-height:1.5}.pr-deal-name{font-size:14px;line-height:1.25;overflow-wrap:anywhere}.pr-deal-card .pr-deal-summary{font-size:10px!important;line-height:1.5!important;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}.pr-deal-address{display:none}.pr-deal-cta{font-size:10px}.pr-deal-card.pr-selected{border:2px solid var(--gold);background:var(--heroSoft)}.pr-happy-results .pr-empty{padding:20px 6px!important}.pr-happy-results .pr-empty h2{font-size:15px}.pr-happy-results .pr-empty p{font-size:11px}.pr-snapshot-backdrop{position:fixed;inset:0;z-index:1000;display:flex;align-items:flex-end;justify-content:center;background:rgba(24,18,14,.38);padding:12px 10px max(12px,env(safe-area-inset-bottom))}.pr-snapshot{width:min(100%,600px);max-height:78dvh;display:flex;flex-direction:column;overflow:hidden;background:var(--bg);border:1px solid var(--line);border-radius:24px;padding:18px;box-shadow:0 15px 60px rgba(0,0,0,.25);overscroll-behavior:contain;color:var(--ink)}.pr-snapshot-scroll{min-height:0;overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch}.pr-snapshot-top{flex-shrink:0;position:relative;top:0;z-index:2;display:flex;align-items:center;justify-content:space-between;background:var(--bg);gap:12px;padding:0 0 12px}.pr-snapshot-top>strong{font-size:13px}.pr-snapshot-top button{padding:8px 12px;min-height:40px}.pr-snapshot .pr-heading h2{font-size:26px}.pr-snapshot .pr-detail p{margin:5px 0}.pr-snapshot>.primary,.pr-snapshot>.secondary{width:100%;margin-top:8px}.pr-snapshot a{overflow-wrap:anywhere}.pr-snapshot:focus{outline:none}\n@media(min-width:900px){.pr-happy-explorer{grid-template-columns:340px minmax(0,1fr)!important;height:65dvh}.pr-deal-name{font-size:20px}.pr-deal-card .pr-eyebrow{font-size:10px}.pr-deal-card .pr-deal-summary{font-size:13px!important}.pr-screen .pr-deal-card{padding:18px!important}.pr-deal-address{display:block!important}.pr-deal-cta{font-size:12px}.pr-snapshot-backdrop{align-items:center}.pr-happy-filterbar{max-width:640px}}\n';document.head.append(snapshotStyle);
const flowStyle=document.createElement('style');flowStyle.textContent=`
.pr-happy-explorer{display:flex!important;flex-direction:column;height:auto!important;gap:12px!important}.pr-happy-map-pane{display:block!important;flex:none;width:100%}.pr-happy-explorer .pr-happy-map{height:clamp(270px,42dvh,430px)!important;min-height:270px!important;width:100%}.pr-happy-results{height:auto!important;max-height:none!important;overflow:visible!important;width:100%}.pr-happy-list-title{font-size:21px;margin:10px 0 0}.pr-screen .pr-deal-card{padding:18px!important}.pr-deal-name{font-size:21px}.pr-deal-card .pr-deal-summary{font-size:14px!important;line-height:1.5!important;display:block}.pr-deal-address{display:block!important}.pr-deal-cta{font-size:12px}.pr-needs-summary,.pr-dining-start{padding:18px;border:1px solid var(--line);border-radius:18px;background:var(--heroSoft);margin:12px 0 18px}.pr-needs-summary h2{font-size:19px;line-height:1.4;overflow-wrap:anywhere}.pr-dining-start h2{font-size:25px}.pr-dining-start p{font-size:14px;color:var(--muted);line-height:1.5}.pr-dining-start .primary{width:100%}.pr-dining-manual,.pr-dining-unknown{margin:18px 0;padding:14px;border:1px solid var(--line);border-radius:14px}.pr-dining-manual summary,.pr-dining-unknown summary{cursor:pointer;font-weight:800;font-size:14px;line-height:1.5}.pr-restaurant .pr-result-bottom{margin-top:12px}#prDiningResults,#prRecipeMatches{scroll-margin-top:100px;outline:none}.pr-pantry-form[hidden]{display:none!important}.pr-match-heading h2{font-size:27px}.pr-match-heading p{overflow-wrap:anywhere}.pr-recipe-stage .primary{margin-top:12px;width:100%}
`;document.head.append(flowStyle);
const viewportStyle=document.createElement('style');viewportStyle.textContent=`
.app:has(#pro.active){--pr-width:720px}.app:has(#pro.active .pr-happy-explorer){--pr-width:1200px}
.app:has(#pro.active)>.topbar,.app:has(#pro.active)>header{position:fixed!important;top:var(--pr-viewport-top,0px)!important;left:max(0px,calc((100vw - var(--pr-width))/2));right:max(0px,calc((100vw - var(--pr-width))/2));margin:0;padding:calc(12px + env(safe-area-inset-top,0px)) 14px 14px!important;box-sizing:border-box;z-index:41;background:var(--bg)}
#pro.active{position:fixed;top:calc(var(--pr-viewport-top,0px) + var(--pr-header-height,0px));left:max(0px,calc((100vw - var(--pr-width,720px))/2));right:max(0px,calc((100vw - var(--pr-width,720px))/2));height:var(--pr-panel-height,100dvh);overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;box-sizing:border-box;margin:0;padding:0 14px calc(20px + env(safe-area-inset-bottom,0px));background:var(--bg);z-index:12;scroll-padding-top:64px;scroll-padding-bottom:24px}
#pro.active:has(.pr-snapshot-backdrop){z-index:50}
#pro input,#pro textarea,#pro select{font-size:16px}
#pro .pr-backline{position:sticky;top:0;z-index:5;background:var(--bg)}
body.pr-keyboard-open:has(#pro.active) .nav{visibility:hidden;pointer-events:none}
.pr-menu-library{margin-top:24px}.pr-menu-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(220px,100%),1fr));gap:12px}.pr-menu-card{display:flex;flex-direction:column;gap:8px;text-align:left;padding:16px;border:1px solid var(--line);border-radius:16px;background:var(--card);color:var(--ink);font:inherit}.pr-menu-card strong{font-size:19px}.pr-menu-card span{font-size:12px;color:var(--muted)}.pr-menu-card b{font-size:12px;color:var(--gold)}
.pr-pantry-parsed{padding:14px;border:1px solid var(--line);border-radius:14px;background:var(--heroSoft);margin:10px 0;font-size:13px;overflow-wrap:anywhere}.pr-pantry-chips{display:flex;flex-wrap:wrap;gap:6px;margin:10px 0}.pr-pantry-chips span{padding:5px 9px;border-radius:20px;background:var(--card);border:1px solid var(--line);font-size:12px}.pr-pantry-parsed .pr-note{margin-bottom:0}
`;document.head.append(viewportStyle);
const origRender=root.renderProfile;if(typeof origRender==='function')root.renderProfile=function(){const r=origRender.apply(this,arguments);sync();return r;};
const origSignOut=root.signOut;if(typeof origSignOut==='function')root.signOut=async function(){signingOut=true;clear();account=null;try{return await origSignOut.apply(this,arguments);}finally{signingOut=false;sync();}};
const proLandingStyles=document.createElement('style');
proLandingStyles.textContent=`
#pro .pr-landing-head{padding:22px 4px 20px}
#pro .pr-landing-head h1{display:inline-flex;align-items:center;gap:9px;font-size:clamp(25px,7vw,32px);line-height:1.1;letter-spacing:-.055em;margin:0 0 14px;font-weight:950}
#pro .pr-landing-head h1 span{font-size:11px;line-height:1;letter-spacing:.13em;background:#29211c;color:#fff0d7;border:1px solid var(--tr-orange,#f36f21);border-radius:6px;padding:6px 8px;font-weight:900}
#pro .pr-landing-head h2{font-size:clamp(28px,8vw,42px);letter-spacing:-.04em;line-height:1.02;margin:0}
#pro .pr-landing-head p,#pro .pr-landing footer p{margin:8px 0;color:var(--muted)}
#pro .pr-feature-grid{display:grid;gap:12px}
#pro .pr-feature-grid section{display:grid;grid-template-columns:minmax(0,2fr) minmax(0,3fr);overflow:hidden;border:1px solid var(--line);border-radius:20px}
#pro .pr-feature-grid img{width:100%;height:100%;min-height:186px;object-fit:cover}
#pro .pr-feature-grid section>div{padding:16px 12px;align-self:center}
#pro .pr-feature-going{color:#fff0d7;background:#29211c;border-color:#6b5040}
#pro .pr-feature-staying{color:#24190f;background:#fff0d7}
[data-theme="night"] #pro .pr-feature-staying{color:#fff1d7;background:#35291f;border-color:#655343}
#pro .pr-feature-context{font-size:11px;letter-spacing:.11em;text-transform:uppercase;font-weight:900}
#pro .pr-feature-grid h3{color:inherit;font-size:clamp(17px,4.6vw,24px);margin:3px 0}
#pro .pr-feature-grid p{margin:3px 0 9px;line-height:1.4}
#pro .pr-feature-button{background:#24160e;color:#fff9ee;border:1px solid #24160e;min-height:44px;border-radius:12px;padding:8px 10px;font-weight:800;transition:transform .16s ease}
#pro .pr-feature-going .pr-feature-context{color:#ffad79}
#pro .pr-feature-going .pr-feature-button{background:var(--tr-orange,#f36f21);border-color:var(--tr-orange,#f36f21);color:#24160e}
#pro .pr-feature-going .pr-feature-button:focus-visible{outline-color:#fff0d7}
#pro .pr-feature-button:active{transform:translateY(2px)}
#pro .pr-perks-preview{margin:18px 0 0;padding:18px;border-radius:18px}#pro .pr-perks-preview h2{font-size:23px;margin:0 0 8px}#pro .pr-perk-list>div{padding:13px 0;border-top:1px solid var(--line)}#pro .pr-perk-list strong{font-size:15px}#pro .pr-perk-list p{font-size:13px;color:var(--muted);margin:5px 0 0;line-height:1.4}#pro .pr-perk-swatches{display:flex;gap:8px;margin:8px 0}#pro .pr-perk-swatches span{width:22px;height:22px;border:1px solid var(--line);border-radius:50%}
#pro .pr-landing footer{text-align:center;padding:16px 4px 12px;scroll-margin-bottom:16px}
#pro .pr-landing footer button{min-height:44px}
#pro .pr-recipe-source{border:1px solid var(--line);background:var(--card);border-radius:15px;padding:12px;margin:12px 0}
#pro .pr-recipe-source .primary{display:block;text-align:center;text-decoration:underline;text-underline-offset:3px;padding:12px}
#pro :is(button,a,input,select,textarea):focus:not(:focus-visible),#pro h1:focus,#pro [tabindex="-1"]:focus{outline:none}
#pro :is(button,a,input,select,textarea):focus-visible{outline:2px solid var(--ink);outline-offset:3px}
@media(prefers-reduced-motion:reduce){#pro .pr-feature-button{transition:none}}
`;document.head.append(proLandingStyles);
const origBack=root.tableRecBack;
if(typeof origBack==='function')root.tableRecBack=function(){
 return screen?.classList.contains('active')?back():origBack.apply(this,arguments);
};
root.TableRecProPreview={open,close:back,sync,reload:()=>loadAccount(true)};
document.addEventListener('visibilitychange',()=>{
 if(document.hidden)return;
 sync();
 if(user()&&entitlementKnown&&Date.now()-entitlementCheckedAt>=ENTITLEMENT_TTL)void resolveEntitlement().catch(()=>{});
});
setInterval(sync,1000);sync();
})(window);
const trPopupPolish=document.createElement('style');trPopupPolish.textContent='.pr-snapshot-backdrop{z-index:9999!important;align-items:stretch!important;position:fixed!important;inset:0!important;padding:max(8px,env(safe-area-inset-top)) 10px max(12px,env(safe-area-inset-bottom))!important;box-sizing:border-box}.pr-snapshot{max-height:100%!important;min-height:0;margin:auto 0;padding:14px!important;box-sizing:border-box}.pr-snapshot-scroll{flex:1 1 auto;min-height:0;overflow:auto!important;padding-bottom:12px}.pr-snapshot-top{flex:0 0 auto!important;display:flex!important;align-items:center;justify-content:space-between;gap:8px}.pr-snapshot-top strong{min-width:0;overflow-wrap:anywhere}.pr-snapshot-top button{width:40px!important;min-width:40px;padding:8px!important;margin:0!important}.pr-website-action{display:block;text-align:center;padding:12px;margin:10px 0;text-decoration:none}';document.head.append(trPopupPolish);

const trCompactStyle=document.createElement('style');trCompactStyle.textContent=`#discoverQuickActions{grid-template-columns:repeat(2,minmax(0,1fr))!important;align-items:stretch!important}#discoverHappyEntry,.tr-happy-compact{min-width:0;display:flex;margin:0!important;padding:0!important}#discoverQuickActions button.tr-discover-friends{position:relative;display:flex!important;flex-direction:column!important;align-items:flex-start!important;justify-content:flex-start!important;gap:8px!important;min-height:150px!important;height:100%!important;width:100%!important;margin:0!important;padding:12px!important;text-align:left!important;white-space:normal!important;border:1px solid var(--gold)!important;border-radius:16px!important;box-shadow:none!important;background:var(--card)!important;color:var(--ink)!important}#discoverQuickActions button.tr-discover-friends strong{font-size:17px!important;line-height:1.2}#discoverQuickActions button.tr-discover-friends small{font-size:12px!important;color:var(--muted)}#discoverQuickActions .tr-quick-cta{margin-top:auto;color:var(--gold);font-size:13px;font-weight:800}#discoverQuickActions .tr-compact-pro{position:absolute;right:12px;top:16px;font-size:10px;font-weight:800}#discoverQuickActions .tr-quick-icon{height:30px!important;width:30px!important;display:grid!important;place-items:center;color:var(--gold)}#discoverQuickActions .tr-quick-icon svg{width:24px;height:24px}`;document.head.append(trCompactStyle);

const trEqualCards=document.createElement('style');trEqualCards.textContent=`#discoverQuickActions>#discoverHappyEntry{width:100%!important;min-width:0!important;justify-self:stretch!important;display:block!important}#discoverQuickActions .tr-happy-compact{display:block!important;width:100%!important;height:100%!important}#discoverQuickActions .tr-happy-compact>button{width:100%!important;height:100%!important}`;document.head.append(trEqualCards);

;(()=>{const style=document.createElement('style');style.textContent=`.pr-contact #prDiningContact{display:block;margin:12px 0}.pr-contact #prDiningContact a.primary{display:block;position:static;color:#fff!important;text-align:center;margin:0 0 12px}.pr-contact>a.linkbtn{display:block;position:static;margin:12px 0}.pr-contact{margin-bottom:32px;padding-bottom:16px}`;document.head.append(style)})();

const proToolStyles=document.createElement('style');
proToolStyles.textContent=`
#pro[data-pro-view="happy"],#pro[data-pro-view="happyDetail"]{
  --pro-tool-bg:#29211c;--pro-tool-ink:#fff0d7;--pro-tool-line:#7c5e4a;
  --pro-tool-action:#f36f21;--pro-tool-action-ink:#24160e
}
#pro[data-pro-view="recipes"],#pro[data-pro-view="recipe"]{
  --pro-tool-bg:#fff0d7;--pro-tool-ink:#24190f;--pro-tool-line:#c8ab85;
  --pro-tool-action:#29211c;--pro-tool-action-ink:#fff0d7
}
[data-theme="night"] #pro[data-pro-view="recipes"],[data-theme="night"] #pro[data-pro-view="recipe"]{
  --pro-tool-bg:#35291f;--pro-tool-ink:#fff0d7;--pro-tool-line:#80684e
}
#pro[data-pro-view="happy"] .page-title,#pro[data-pro-view="recipes"] .page-title,#pro[data-pro-view="recipe"] .pr-heading h2{
  font-weight:950;letter-spacing:-.045em;line-height:1.08
}
#pro[data-pro-view="happy"] .primary,#pro[data-pro-view="recipes"] .primary,#pro[data-pro-view="recipe"] .primary{
  background:var(--pro-tool-action);color:var(--pro-tool-action-ink);border:1px solid var(--pro-tool-action);
  border-radius:14px;min-height:44px;font-weight:850
}
#pro .pr-happy-toolbar,#pro .pr-pantry-form,#pro .pr-match-heading,#pro[data-pro-view="recipe"] .pr-recipe-source{
  background:var(--pro-tool-bg);color:var(--pro-tool-ink);border:1px solid var(--pro-tool-line);border-radius:18px;padding:14px
}
#pro .pr-happy-toolbar{flex-wrap:wrap;gap:6px 10px;margin:14px 0 10px;font-size:13px}
#pro .pr-happy-toolbar span{margin-inline-end:auto;font-weight:800}
#pro .pr-happy-toolbar .linkbtn{background:#fff0d7;color:#29211c;border-radius:11px;min-height:44px;padding:6px 11px}
#pro #prHappySearch .primary{width:100%}
#pro .pr-happy-map{border-color:var(--pro-tool-line);border-radius:18px;background:var(--pro-tool-bg)}
#pro .pr-map-loading{color:var(--pro-tool-ink);padding:16px 18px;font-weight:800}
#pro #prMapStatus{font-size:12px;margin:8px 2px;color:var(--muted)}
#pro .pr-deal-card,#pro .pr-recipe-match{
  text-align:start;line-height:1.45;background:var(--card);color:var(--ink);
  border:1px solid var(--line);border-radius:18px;box-shadow:none
}
#pro .pr-deal-card{border-inline-start:4px solid #f36f21}
#pro .pr-deal-card.pr-selected{border-color:#f36f21}
#pro .pr-deal-card .pr-deal-summary{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:3;overflow:hidden;font-variant-numeric:tabular-nums}
#pro .pr-deal-card .pr-deal-cta,#pro .pr-recipe-match b{color:var(--ink);text-decoration:underline;text-underline-offset:3px}
#pro .pr-happy-explorer .pr-empty,#pro #prRecipeMatches .pr-empty{border:1px dashed var(--line);border-radius:18px;padding:24px 16px}
#pro.active:has(#prHappySnapshot){overflow:hidden}
#pro .pr-snapshot-backdrop{background:rgba(22,15,11,.66)}
#pro .pr-snapshot{border:1px solid var(--pro-tool-line);border-radius:22px;max-height:min(740px,100%)!important}
#pro .pr-snapshot-top{
  background:var(--pro-tool-bg);color:var(--pro-tool-ink);border-radius:13px;
  padding:7px 8px 7px 13px;margin-bottom:12px
}
#pro .pr-snapshot-top button{min-width:44px;width:44px!important;min-height:44px;height:44px;box-sizing:border-box;background:#fff0d7;color:#29211c;border-color:#fff0d7}
#pro .pr-snapshot-scroll{overscroll-behavior:contain;touch-action:pan-y}
#pro .pr-offer-panel,#pro .pr-schedule-panel{border:1px solid var(--line);border-radius:16px;padding:14px;background:var(--card)}
#pro .pr-offer-panel .pr-preserve{font-size:16px;line-height:1.65;font-variant-numeric:tabular-nums}
#pro .pr-schedule-panel .pr-detail p{font-weight:800;font-variant-numeric:tabular-nums}
#pro .pr-recipe-intro h2,#pro .pr-recipe-intro p,#pro .pr-match-heading h2,#pro .pr-match-heading p,
#pro .pr-pantry-form label,#pro .pr-pantry-form .pr-note,#pro .pr-pantry-form .pr-eyebrow{color:var(--pro-tool-ink)}
#pro .pr-pantry-form :is(textarea,select){border:1px solid var(--pro-tool-line);border-radius:12px;background:var(--card);color:var(--ink)}
#pro .pr-pantry-form select{min-height:44px}
#pro .pr-pantry-options{margin:12px 0}
#pro .pr-pantry-options input{accent-color:#d95a13}
#pro .pr-browse-picks{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:10px 0 20px}
#pro .pr-browse-picks button{font-size:15px;line-height:1.25;min-height:48px;padding:10px 6px;margin:0;white-space:normal}
#pro #prRecipeQuery,#pro #prRecipeCollection{width:100%;min-height:46px;padding:10px 12px;font:inherit;color:var(--ink);background:var(--card);border:1px solid var(--pro-tool-line);border-radius:12px}
#pro .pr-recipe-match{border-inline-start:4px solid #b88d5d;padding:16px}
#pro .pr-recipe-match .pr-have,#pro .pr-recipe-match .pr-missing{color:var(--ink);line-height:1.5}
#pro .pr-recipe-stage{background:var(--pro-tool-bg)!important;border:1px solid var(--pro-tool-line)!important;border-radius:18px!important;box-shadow:none!important;color:var(--pro-tool-ink)}
#pro .pr-recipe-stage :is(.where-stage-name,.where-stage-label,.where-stage-sub){color:var(--pro-tool-ink)!important}
#pro[data-pro-view="recipe"] :is(.pr-method,.pr-detail){padding:12px 14px;line-height:1.6}
#pro[data-pro-view="recipe"] .pr-recipe-source :is(p,a:not(.primary)){color:var(--pro-tool-ink)}
#pro :is(.pr-happy-toolbar,.pr-pantry-form,.pr-match-heading,.pr-snapshot-top) :focus-visible{outline:2px solid var(--pro-tool-ink);outline-offset:2px}
@media(prefers-reduced-motion:no-preference){
 #pro :is(.pr-deal-card,.pr-recipe-match,.pr-happy-toolbar button){transition:border-color .16s ease,background-color .16s ease}
 #pro :is(.pr-deal-card,.pr-recipe-match):hover{border-color:var(--pro-tool-line)}
 #pro .pr-snapshot{animation:pro-detail-in .18s ease-out}
 @keyframes pro-detail-in{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:translateY(0)}}
}
`;
document.head.append(proToolStyles);

const proEntryStyles=document.createElement('style');
document.addEventListener('visibilitychange',()=>document.documentElement.toggleAttribute('data-pro-motion-hidden',document.hidden));
proEntryStyles.textContent=`
.pr-metal-entry{width:100%;min-width:0;margin:12px 0}
.pr-metal-entry[data-tr-pro-entry="happy"]{margin:0;height:100%}
.pr-metal-entry .pr-metal-button{
  appearance:none;position:relative;isolation:isolate;overflow:hidden;display:grid;
  grid-template-rows:auto auto 1fr auto;align-content:start;gap:6px;width:100%;margin:0;
  min-height:132px;padding:12px 14px;text-align:start;white-space:normal;cursor:pointer;
  border:1px solid #aeb1b7;border-radius:18px;background:linear-gradient(120deg,#f7f7f7,#e0e1e3 42%,#eeeeef 68%,#c9cbd0);
  color:#25272c;box-shadow:inset 0 1px #ffffffad,0 3px 9px #18110f25;
  font-family:inherit;touch-action:manipulation
}
.pr-metal-entry[data-tr-pro-entry="happy"] .pr-metal-button{height:100%;min-height:150px}
.pr-metal-button::before,.pr-metal-button::after{content:"";position:absolute;inset:0;pointer-events:none}
.pr-metal-button::before{
  z-index:-2;opacity:0;background:linear-gradient(115deg,#654332,#2c1d18 43%,#18110f 70%,#58301e)
}
.pr-metal-button::after{
  z-index:-1;opacity:0;transform:translateX(-120%);
  background:linear-gradient(112deg,transparent 22%,rgba(255,204,155,.12) 48%,rgba(255,231,202,.16) 50%,transparent 71%)
}
.pr-metal-entry[data-pro-access="unlocked"] .pr-metal-button{border-color:#b57e5b}
.pr-metal-entry[data-pro-access="unlocked"] .pr-metal-button::before{opacity:1}
.pr-metal-button .pr-metal-top{display:flex;align-items:center;justify-content:space-between;gap:8px}
.pr-metal-icon{display:inline-grid;place-items:center;color:#494d55}
.pr-metal-icon svg,.pr-metal-lock svg{width:20px;height:20px;display:block}
:is(#discover,#whereToEatModal,#profile) .pr-metal-entry .pr-metal-button>strong{font-size:17px;line-height:1.2;font-weight:900;letter-spacing:-.025em;color:#25272c!important}
:is(#discover,#whereToEatModal,#profile) .pr-metal-entry .pr-metal-button>small{display:block;font-size:12px;line-height:1.4;color:#46494e!important}
.pr-metal-emblem{
  display:inline-flex;align-items:center;gap:4px;min-height:24px;border:1px solid #90949c;border-radius:7px;
  padding:2px 6px;background:linear-gradient(145deg,#fff,#d9dce0);color:#34373d;font-size:10px;line-height:1;letter-spacing:.11em;font-weight:900
}
.pr-metal-lock{display:inline-grid;width:14px;place-items:center;color:#555a63}
.pr-metal-lock svg{width:13px;height:13px}
.pr-metal-entry:not([data-pro-access="locked"]) .pr-metal-lock{visibility:hidden}
:is(#discover,#whereToEatModal,#profile) .pr-metal-entry .pr-metal-button>.pr-metal-cta{color:#353942!important;font-weight:850;font-size:12px;line-height:1.35}
:is(#discover,#whereToEatModal,#profile) .pr-metal-entry[data-pro-access="unlocked"] .pr-metal-button>strong{color:#fff0db!important}
:is(#discover,#whereToEatModal,#profile) .pr-metal-entry[data-pro-access="unlocked"] .pr-metal-button>small{color:#f0dbc4!important}
:is(#discover,#whereToEatModal,#profile) .pr-metal-entry[data-pro-access="unlocked"] .pr-metal-button>.pr-metal-cta{color:#ffbd8c!important}
.pr-metal-entry[data-pro-access="unlocked"] :is(.pr-metal-icon,.pr-metal-emblem){color:#ffbd8c}
.pr-metal-entry[data-pro-access="loading"] .pr-metal-emblem{border-style:dashed}
.pr-metal-entry[data-pro-access="unlocked"] .pr-metal-emblem{border-color:#b57e5b;background:linear-gradient(145deg,#493025,#211411)}
.pr-metal-entry .pr-metal-button:focus-visible{outline:2px solid var(--ink,#35261e);outline-offset:3px}
@media(prefers-reduced-motion:no-preference){
  .pr-metal-button{transition:border-color .3s ease}
  .pr-metal-button::before{transition:opacity .35s ease}
  .pr-metal-entry[data-pro-access="unlocked"] .pr-metal-button::after{animation:pr-metal-sweep 8s ease-in-out infinite paused}
  .pr-metal-entry[data-pro-access="unlocked"][data-pro-visible] .pr-metal-button::after{animation-play-state:running}
  [data-pro-motion-hidden] .pr-metal-entry[data-pro-access="unlocked"][data-pro-visible] .pr-metal-button::after{animation-play-state:paused}
  @keyframes pr-metal-sweep{
    0%,78%{transform:translateX(-120%);opacity:0}
    81%{opacity:1}
    94%,100%{transform:translateX(120%);opacity:0}
  }
}
`;
document.head.append(proEntryStyles);

