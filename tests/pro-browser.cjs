/* Visual and mobile layout checks use the actual app HTML/CSS with isolated backend fixtures. */
const fs=require('node:fs');const path=require('node:path');const http=require('node:http');const assert=require('node:assert/strict');
const fixture=require('./pro-fixture.json');
const smoke=fs.readFileSync('tests/pro-native-smoke.cjs','utf8');
const start=smoke.indexOf('w.__maps=[];');const end=smoke.indexOf('w.tableRecProPreviewEnabled=enabled;');
let mock=smoke.slice(start,end).replace('w.eval(source);','').replace("w.eval(fs.readFileSync('native/dining-sources.js','utf8'));",'').replace("w.eval(fs.readFileSync('native/dining-evidence.js','utf8'));",'').replace("w.eval(fs.readFileSync('native/pantry-input.js','utf8'));",'');
const index=fs.readFileSync('index.html','utf8');
const peopleFinder=index.slice(index.indexOf('let peopleFinderOrigin=null;'),index.indexOf('let peopleSearchTimer=null;'));
const scrollLock=index.slice(index.indexOf("let lockedPageScrollY=0;"),index.indexOf("async function openConnections(type)"));
const recent=index.slice(index.indexOf("function renderRecentNearby("),index.indexOf("function renderHomeRankings("));
let html=index.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'');
const init=`${scrollLock} ${recent}
 let recentNearbyRequest=0,recentNearbyRows=[],recentNearbyExpanded=false,trAccountStateEpoch=0,area='Austin, TX';
 const currentCity=()=> 'austin',currentTableScoreCoords=()=>({latitude:30.53,longitude:-97.69});
 const trAccountRequestCurrent=(id,epoch)=>epoch===trAccountStateEpoch&&(window.currentUser?.id||null)===id;
 const isLocalRestaurant=r=>r.city==='Austin',tableRecMilesBetween=(a,b,lat)=>lat===31?10.1:lat===30.22?1:2,timeAgo=()=>'2 hours ago',esc=v=>String(v);
 const getPublicProfilesSafe=async()=>[{id:'public',is_private:false},{id:'private',is_private:true}];
 const openRestaurantById=id=>{window.openedRecentRestaurant=id};
${peopleFinder}function tableRecActiveScreenId(){return document.querySelector('.screen.active')?.id}async function loadPeopleSuggestions(){}const fixture=${JSON.stringify(fixture)};const recipe=fixture.recipes[0];const active=true,delay=0,native=false,offers=fixture.offers;const w=window;w.currentUser={id:'visual-test'};w.renderProfile=()=>{};const stack=[];${mock}w.tableRecProPreviewEnabled=true;document.body.classList.remove('booting');document.getElementById('trLaunch')?.remove();document.documentElement.dataset.theme='warm';document.getElementById('profileName').textContent='Ryan Johnson';document.getElementById('profileUsername').textContent='@ryanjohnson';document.querySelectorAll('.screen').forEach(s=>s.classList.toggle('active',s.id==='discover'));`;
html=html.replace('</body>','<script>'+init+'</script><script>'+fs.readFileSync('native/dining-sources.js','utf8')+'</script><script>'+fs.readFileSync('native/dining-evidence.js','utf8')+'</script><script>'+fs.readFileSync('native/pantry-input.js','utf8')+'</script><script src="/pro-preview.js"></script></body>');
fs.mkdirSync('test-results/pro',{recursive:true});fs.writeFileSync('test-results/pro/preview.html',html.replace('<script src="/pro-preview.js"></script>','<script>'+fs.readFileSync('native/pro-preview.js','utf8')+'</script>'));
if(process.env.PRO_PREPARE_ONLY==='true')process.exit(0);
const {chromium}=require('playwright');
const server=http.createServer((req,res)=>{if(req.url==='/pro-preview.js'){res.setHeader('Content-Type','text/javascript');res.end(fs.readFileSync('native/pro-preview.js'));}else if(['/pro-happy-hour.webp','/pro-cook-at-home.webp'].includes(req.url)){res.setHeader('Content-Type','image/webp');res.end(fs.readFileSync('native'+req.url));}else{res.setHeader('Content-Type','text/html');res.end(html);}});
(async()=>{await new Promise(r=>server.listen(4173,'0.0.0.0',r));const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE||undefined,headless:true,args:['--no-sandbox']});const page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:1});const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:4173');await page.waitForFunction(()=>!!window.TableRecProPreview);fs.mkdirSync('test-results/pro',{recursive:true});
 await page.evaluate(()=>{
  const spacer=document.createElement('div');spacer.id='finder-scroll-test';spacer.style.height='1800px';
  document.querySelector('#discover').append(spacer);window.scrollTo(0,500);window.openPeopleFinder();
 });
 assert(await page.locator('#peopleFinderModal').isVisible());
 assert(await page.evaluate(()=>document.activeElement.id!=='peopleSearch'));
 assert(await page.evaluate(()=>{
  const sheet=document.querySelector('#socialCard').getBoundingClientRect();
  return document.body.style.position==='fixed'&&Math.abs((sheet.top+sheet.bottom)/2-innerHeight/2)<3;
 }));
 await page.evaluate(()=>window.scrollTo(0,0));
 await page.locator('#peopleFinderModal button.tr-close-control').click();
 await page.waitForFunction(()=>Math.abs(window.scrollY-500)<=1);
 await page.evaluate(()=>{document.getElementById('finder-scroll-test').remove();window.scrollTo(0,0);});
 await page.evaluate(async ()=>{
  const previous=window.db;
  const make=(id,user_id='public',city='Austin')=>({id,user_id,overall_score:8.5,created_at:'2026-12-03T04:00:00Z',
   restaurants:{id:id.replace(/-duplicate$/,''),name:'Restaurant '+id,cuisine:'Tex-Mex',city,latitude:city==='Dallas'?31:id==='two'?30.22:30.21,longitude:-97.7}});
  const rows=[make('private','private'),make('blocked','blocked'),make('far','public','Dallas'),make('one'),make('one-duplicate'),make('two'),make('three'),make('four')];
  window.db={from(){const query=new Proxy({}, {get(_,key){if(key==='then')return resolve=>resolve({data:rows});return ()=>query;}});return query;}};
  try{await window.loadRecentNearby();}finally{window.db=previous;}
 });
 assert.equal(await page.locator('#recentNearby .row').count(),3);
 assert(!/private|blocked|far|duplicate/.test(await page.locator('#recentNearby').innerText()));
 await page.click('#recentNearbyAll');assert.equal(await page.locator('#recentNearby .row').count(),4);
 await page.locator('#recentNearby .row').first().click();assert.equal(await page.evaluate(()=>window.openedRecentRestaurant),'two');
 await page.click('#recentNearbyAll');
 await page.screenshot({path:'test-results/pro/discover.png',fullPage:true});
 for(const view of ['happy','recipes','home']){
  await page.evaluate(v=>window.TableRecProPreview.open(v),view);await page.waitForFunction(()=>!document.querySelector('#pro').textContent.includes('Getting your table ready'));

  if(view==='home'){
   assert.equal(await page.locator('.pr-feature-grid section').count(),2);
   await page.waitForFunction(()=>[...document.querySelectorAll('.pr-feature-grid img')].every(i=>i.complete&&i.naturalWidth>0));
  }
  await page.screenshot({path:'test-results/pro/'+view+'.png',fullPage:true});
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Horizontal overflow in '+view);
 }
 await page.evaluate(()=>window.TableRecProPreview.open('happy'));await page.click('[data-pro-action="happyDetail"]');await page.waitForSelector('.pr-snapshot');assert(await page.evaluate(()=>{const header=document.querySelector('.topbar').getBoundingClientRect(),point=document.elementFromPoint(header.left+header.width/2,header.top+Math.min(10,header.height/2));return !!point?.closest('.pr-snapshot-backdrop');}),'Happy Hour overlay blocks the fixed header as well as the map');await page.screenshot({path:'test-results/pro/happy-details.png',fullPage:true});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Overflow happy details');
 await page.click('[data-pro-action="closeHappy"]');await page.evaluate(()=>window.TableRecProPreview.open('recipes'));await page.fill('#prPantry','milk, lemon');await page.click('[data-pro-action="findRecipes"]');await page.waitForSelector('[data-pro-action="matchedRecipe"]');assert(await page.locator('.pr-pantry-form').isHidden(),'Results must replace the form');assert(await page.locator('#prRecipeMatches').evaluate(el=>el.getBoundingClientRect().top<innerHeight),'Recipe results are visible without manual scrolling');await page.screenshot({path:'test-results/pro/pantry-matches.png',fullPage:true});await page.click('[data-pro-action="matchedRecipe"]');await page.screenshot({path:'test-results/pro/recipe.png',fullPage:true});
 await page.evaluate(()=>window.TableRecProPreview.open('recipes'));await page.click('[data-pro-action="editPantry"]');await page.fill('#prPantry','Pasta milk cheese marinara beef chicken garlic flour sugar');assert.equal(await page.locator('.pr-pantry-chips span').count(),9);await page.click('[data-pro-action="findRecipes"]');await page.waitForSelector('[data-pro-action="matchedRecipe"]');assert.deepEqual(await page.evaluate(()=>Array.from(window.__matchArgs.p_pantry)),['pasta','milk','cheese','marinara','beef','chicken','garlic','flour','sugar']);await page.screenshot({path:'test-results/pro/exact-pantry.png',fullPage:true});
 await page.evaluate(()=>window.TableRecProPreview.open('recipes'));await page.click('[data-pro-action="editPantry"]');await page.fill('#prPantry','chicken breast brown rice olive oil black pepper');assert.equal(await page.locator('.pr-pantry-chips span').count(),4);
 // Exercise actual CSS with an iPhone-sized, offset visual viewport; this does not emulate iOS keyboard internals.
 await page.evaluate(()=>{const vv=new EventTarget();vv.height=350;vv.offsetTop=65;Object.defineProperty(window,'visualViewport',{configurable:true,value:vv});document.getElementById('prPantry').focus();document.getElementById('prPantry').dispatchEvent(new FocusEvent('focusin',{bubbles:true}));});
 assert(await page.evaluate(()=>{const p=document.getElementById('pro').getBoundingClientRect(),h=document.querySelector('.topbar').getBoundingClientRect();return p.top>=h.bottom-1&&p.bottom<=415+1&&h.top>=65-1&&document.body.classList.contains('pr-keyboard-open');}),'Keyboard viewport keeps the Pro panel below the safe header and above the keyboard');await page.screenshot({path:'test-results/pro/keyboard-viewport.png',fullPage:true});
 await page.evaluate(()=>{Object.defineProperty(window,'visualViewport',{configurable:true,value:undefined});document.activeElement.blur();window.TableRecProPreview.sync();});
 for(const width of [320,430,768,1200]){await page.setViewportSize({width,height:844});for(const view of ['happy','recipes','home']){await page.evaluate(v=>window.TableRecProPreview.open(v),view);assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Overflow '+width+' '+view);assert(await page.evaluate(()=>{const p=document.getElementById('pro').getBoundingClientRect(),h=document.querySelector('.topbar').getBoundingClientRect();return p.top>=h.bottom-1&&p.bottom<=innerHeight+1;}),'Pro panel fits below header at '+width);if(view==='happy')assert(await page.evaluate(()=>document.querySelector('#prHappyResults').getBoundingClientRect().top>=document.querySelector('#prHappyMap').getBoundingClientRect().bottom),'List stays below map at '+width);}}
 await page.setViewportSize({width:1200,height:900});await page.evaluate(()=>window.TableRecProPreview.open('happy'));await page.screenshot({path:'test-results/pro/happy-desktop.png',fullPage:true});assert(await page.evaluate(()=>document.querySelector('#prHappyResults').getBoundingClientRect().top>=document.querySelector('#prHappyMap').getBoundingClientRect().bottom),'Full-width map above list');
 await page.setViewportSize({width:320,height:568});
 for(const theme of ['warm','night']){
  await page.evaluate(theme=>{document.documentElement.dataset.theme=theme;window.TableRecProPreview.open('happy');},theme);
  const card=page.locator('[data-pro-action="happyDetail"]').first();
  await card.scrollIntoViewIfNeeded();
  await page.evaluate(()=>{window.__mapBeforeDetails=window.__maps.at(-1);window.__scrollBeforeDetails=document.getElementById('pro').scrollTop;});
  await card.click();
  const details=page.locator('.pr-snapshot-scroll'),close=page.getByRole('button',{name:'Close Happy Hour details'});
  await page.waitForFunction(()=>document.querySelector('.pr-snapshot-scroll').scrollHeight>document.querySelector('.pr-snapshot-scroll').clientHeight);
  await details.evaluate(el=>{el.scrollTop=el.scrollHeight;});
  assert(await details.evaluate(el=>el.scrollTop>0&&getComputedStyle(document.getElementById('pro')).overflowY==='hidden'&&document.querySelector('.pr-happy-explorer').hasAttribute('inert')));
  assert(await close.evaluate(el=>el.getBoundingClientRect().height>=43.9&&el.getBoundingClientRect().top>=0));
  await page.keyboard.press('Escape');
  assert(await page.evaluate(()=>window.__maps.at(-1)===window.__mapBeforeDetails&&document.getElementById('pro').scrollTop===window.__scrollBeforeDetails&&!document.querySelector('.pr-happy-explorer').hasAttribute('inert')));
  await page.evaluate(()=>window.TableRecProPreview.open('recipes'));
  const pantry=page.locator('.pr-pantry-form');
  if(await pantry.isHidden())await page.click('[data-pro-action="editPantry"]');
  assert.equal(await pantry.evaluate(el=>getComputedStyle(el).backgroundColor),theme==='night'?'rgb(53, 41, 31)':'rgb(255, 240, 215)');
 }
 await page.setViewportSize({width:320,height:568});
 for(const theme of ['warm','night']){
  await page.evaluate(theme=>{document.documentElement.dataset.theme=theme;window.TableRecProPreview.open('home');},theme);
  const going=page.locator('.pr-feature-going'),staying=page.locator('.pr-feature-staying');
  assert.equal(await going.evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(41, 33, 28)');
  assert.equal(await going.locator('button').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(243, 111, 33)');
  assert.equal(await staying.locator('button').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(36, 22, 14)');
  const footer=page.locator('.pr-landing footer');
  await footer.scrollIntoViewIfNeeded();
  assert(await footer.evaluate(el=>{
   const footer=el.getBoundingClientRect(),panel=document.getElementById('pro').getBoundingClientRect();
   return footer.bottom<=Math.min(panel.bottom,document.querySelector('.nav').getBoundingClientRect().top)+1&&footer.top>=panel.top;
  }),theme+' footer is fully reachable above navigation');
 }
 await page.setViewportSize({width:390,height:844});await page.evaluate(()=>{document.documentElement.dataset.theme='night';window.TableRecProPreview.open('recipes');});await page.screenshot({path:'test-results/pro/night.png',fullPage:true});
 await page.evaluate(()=>window.TableRecProPreview.open('recipes'));if(await page.locator('[data-pro-action="editPantry"]').count())await page.click('[data-pro-action="editPantry"]');await page.fill('#prPantry','I have milk and lemon');await page.click('[data-pro-action="findRecipes"]');await page.waitForSelector('[data-pro-action="spinRecipes"]');await page.click('[data-pro-action="spinRecipes"]');await page.waitForSelector('#prOpenRecipePick');await page.screenshot({path:'test-results/pro/pantry-run-it.png',fullPage:true});assert.equal(await page.evaluate(()=>window.__functionCalls.length),0,'No paid generation requests');
 await page.evaluate(()=>{window.showScreen('discover');window.scrollTo(0,0);});
 const metal=page.locator('[data-tr-pro-entry="happy"]');
 await metal.scrollIntoViewIfNeeded();
 await page.waitForFunction(()=>document.querySelector('[data-tr-pro-entry="happy"]').hasAttribute('data-pro-visible'));
 const metalButton=metal.locator('button');
 assert.equal(await metalButton.evaluate(el=>getComputedStyle(el,'::after').animationPlayState),'running');
 assert.equal(await metalButton.evaluate(el=>getComputedStyle(el,'::after').animationDuration),'8s');
 await page.emulateMedia({reducedMotion:'reduce'});
 assert.equal(await metalButton.evaluate(el=>getComputedStyle(el,'::after').animationName),'none');
 await page.emulateMedia({reducedMotion:'no-preference'});
 for(const theme of ['warm','night']){
  await page.evaluate(theme=>document.documentElement.dataset.theme=theme,theme);
  for(const entry of ['home','happy','recipes']){
   const button=page.locator('[data-tr-pro-entry="'+entry+'"] button');
   assert.equal(await button.locator('strong').evaluate(el=>getComputedStyle(el).color),'rgb(255, 240, 219)');
   assert.equal(await button.locator('small').evaluate(el=>getComputedStyle(el).color),'rgb(240, 219, 196)');
  }
 }
 const unlockedDimensions=await metalButton.evaluate(el=>[el.offsetWidth,el.offsetHeight]);
 await page.evaluate(async()=>{window.__proEntitlement=false;await window.TableRecProPreview.reload();});
 assert.deepEqual(await metalButton.evaluate(el=>[el.offsetWidth,el.offsetHeight]),unlockedDimensions);
 assert.match(await metalButton.getAttribute('aria-label'),/membership details/);
 for(const theme of ['warm','night']){
  await page.evaluate(theme=>document.documentElement.dataset.theme=theme,theme);
  for(const entry of ['home','happy','recipes']){
   const button=page.locator('[data-tr-pro-entry="'+entry+'"] button');
   assert.equal(await button.locator('strong').evaluate(el=>getComputedStyle(el).color),'rgb(37, 39, 44)');
   assert.equal(await button.locator('small').evaluate(el=>getComputedStyle(el).color),'rgb(70, 73, 78)');
  }
 }

 assert.equal(await metalButton.evaluate(el=>getComputedStyle(el.querySelector('.pr-metal-lock')).visibility),'visible');
 assert.equal(await metalButton.evaluate(el=>getComputedStyle(el,'::after').animationName),'none');
 await page.evaluate(async()=>{window.__proEntitlement=true;await window.TableRecProPreview.reload();});
 await page.evaluate(()=>window.showScreen('profile'));
 await page.waitForFunction(()=>!document.querySelector('[data-tr-pro-entry="happy"]').hasAttribute('data-pro-visible'));
 assert.equal(await metalButton.evaluate(el=>getComputedStyle(el,'::after').animationPlayState),'paused');
 assert.deepEqual(errors,[]);console.log('PASS: browser screenshots, actual TableRec styling, feature screens, and 320/390/430/768px overflow checks.');await browser.close();server.close();
})().catch(e=>{console.error(e);server.close();process.exit(1);});
