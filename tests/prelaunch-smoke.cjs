const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const {JSDOM,VirtualConsole}=require(process.env.TABLE_REC_JSDOM_MODULE||'jsdom');
const source=fs.readFileSync('index.html','utf8');
for(const [,script] of source.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g))new vm.Script(script);
assert(!/[\u0080-\u009f\ufffd]/.test(source));
assert(!source.includes('tablerechelp@gmail.com'));
const errors=[];
const vc=new VirtualConsole();
vc.on('jsdomError',e=>{if(e.type!=='css parsing')errors.push(e.message);});
const dom=new JSDOM(source,{url:'https://test.tablerec.co/',runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:vc,beforeParse(w){
 w.scrollTo=()=>{};w.matchMedia=()=>({matches:false,addEventListener(){},addListener(){}});w.alert=()=>{};w.confirm=()=>true;w.TextDecoder=TextDecoder;w.TextEncoder=TextEncoder;
 w.HTMLElement.prototype.scrollIntoView=()=>{};
 w.CSS={escape:s=>s};w.fetch=async()=>({ok:false,json:async()=>({})});
 w.__calls=[];w.__throwAuth=false;w.__signup={data:{user:{id:'test-user'},session:null},error:null};w.__signin={data:{user:{id:'test-user',email:'tester@example.com'}},error:null};
 function query(table){return new Proxy({}, {get(target,key){if(key==='then')return resolve=>resolve({data:[],error:null,count:0});return (...args)=>{if(['insert','update','delete'].includes(key))w.__calls.push({table,action:key,args});if(key==='single'||key==='maybeSingle')return Promise.resolve({data:table==='ratings'?{id:'rating-test',overall_score:8.5,verified_visit:!!w.__visitConfirmed}:null,error:null});return query(table);};}});}
 w.__db={from:query,rpc:async()=>({data:[],error:null}),functions:{invoke:async()=>({data:{restaurants:[]},error:null})},auth:{getSession:async()=>({data:{session:null}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}}),signUp:async options=>{w.__calls.push({action:'signup',options});if(w.__throwAuth)throw Error('offline');return w.__signup;},signInWithPassword:async()=>{if(w.__throwAuth)throw Error('offline');return w.__signin;},resend:async()=>({error:null}),signOut:async()=>({error:null})}};
 w.supabase={createClient:()=>w.__db};
 w.tableRecGeo={available:true,permission:async()=> 'unknown',getCurrentPosition:(success,error)=>error({code:1}),watchPosition:()=>1,clearWatch:()=>{}};
}});
const w=dom.window;
const originalBrowseCoords=w.getTableRecBrowseCoords;
const originalAutomaticArea=w.updateAutomaticBrowseArea;
(async()=>{
 await new Promise(resolve=>setTimeout(resolve,100));
 assert.deepEqual(errors,[],'DOM boots without uncaught errors');
 // A temporary network failure must preserve equipped badges and permit account-mark retry.
 const fromBeforeBadge=w.__db.from,rpcBeforeBadge=w.__db.rpc;
 w.__db.rpc=async()=>({data:null,error:{message:"temporary network failure"}});
 w.eval("currentUser={id:'badge-regression'};trSyncAccountState();equippedBadgeSlugs=['burger-lover'];accountMarkCache.clear();");
 w.__db.from=()=>{const q=new Proxy({}, {get(_,key){if(key==='then')return resolve=>resolve({data:null,error:{message:'temporary network failure'}});return()=>q;}});return q;};
 await w.loadFoodBadges();assert.equal(w.eval('equippedBadgeSlugs[0]'),'burger-lover');
 await w.loadAccountMarks(['retry-mark']);assert.equal(w.eval("accountMarkCache.has('retry-mark')"),false);
 w.__db.from=()=>{const q=new Proxy({}, {get(_,key){if(key==='then')return resolve=>resolve({data:[{user_id:'retry-mark',mark_type:'og',is_active:true}],error:null});return()=>q;}});return q;};
 const recovered=await w.loadAccountMarks(['retry-mark']);assert(recovered['retry-mark'].includes('og'));
 w.__db.rpc=rpcBeforeBadge;w.__db.from=fromBeforeBadge;w.eval('currentUser=null;trSyncAccountState();');
 w.openAccount();w.setAccountMode('signup');
 for(const [id,value] of Object.entries({acctFirstName:'Test',acctLastName:'Diner',acctUsername:'test_diner',acctEmail:'tester@example.com',acctPassword:'TestPass1!'}))w.document.getElementById(id).value=value;
 w.document.getElementById('acctLegalAccepted').checked=true;
 await w.signUp();
 assert.equal(w.document.getElementById('accountModeTitle').textContent,'Check your email');
 assert.equal(w.document.getElementById('accountVerificationEmail').textContent,'tester@example.com');
 assert(w.document.getElementById('accountModal').classList.contains('verifying'));
 assert.equal(w.document.getElementById('acctPassword').value,'');
 assert(w.document.getElementById('resendConfirmationBtn').disabled);
 w.closeAccount();w.openAccount();assert(w.document.getElementById('accountModal').classList.contains('verifying'));
 w.returnToAccountSignIn();
 w.eval(`window.__actionDone=false;afterAuth=()=>{window.__actionDone=true};refreshUserData=async()=>{};loadFoodBadges=async()=>{};loadSecretRewards=async()=>{};loadProgressRewards=async()=>{};queueFirstSignInLocation=()=>{};`);
 w.document.getElementById('acctPassword').value='TestPass1!';await w.signIn();assert(w.__actionDone);assert.equal(w.pendingVerificationEmail(),'');
 w.eval('currentUser=null');w.openAccount();w.__throwAuth=true;w.document.getElementById('acctPassword').value='TestPass1!';await w.signIn();assert(!w.document.getElementById('accountPrimaryBtn').disabled);
 w.__throwAuth=false;w.__signin={data:null,error:{code:'email_not_confirmed'}};await w.signIn();assert(w.document.getElementById('accountModal').classList.contains('verifying'));
 const r={tablescore:8.3,avg_score_30d:8.4,ratings_30d:3,unique_raters_30d:3,unique_raters_7d:2,hot_eligible:true};
 assert(w.hotRankingEligible(r));for(const change of [{tablescore:6.32},{avg_score_30d:7.99},{unique_raters_7d:1},{tablescore:null},{hot_eligible:false}])assert(!w.hotRankingEligible({...r,...change}));
 assert.equal(w.tableRecDisplayText('â\x9c\x93'),'✓');assert.equal(w.tableRecDisplayText('ð\x9f\x8d\x94'),'🍔');assert.equal(w.tableRecDisplayText('café déjà vu'),'café déjà vu');assert.equal(w.esc('<script>'),'&lt;script&gt;');
 assert.equal(w.eval('STARTER_BADGES.map(b=>badgeMarkup(b.slug)).length'),19);
 for(const slug of w.secretBadgeSlugSet()){
   const markup=w.rewardVisualMarkup(slug);assert(markup.includes('<svg'));assert(!/[\u0080-\u009f\ufffd]/.test(markup));
 }
 assert(!w.topRankingEligible({rating_count:10,unique_rater_count:4,ranking_eligible:true}));
 assert(w.topRankingEligible({rating_count:10,unique_rater_count:5}));
 assert.equal(w.tableRecMilesBetween(null,null,30,-97),null);
 assert.equal(w.tableRecMilesBetween(0,0,0,0),0);
 let requests=0;w.tableRecGeo.getCurrentPosition=success=>{requests++;success({coords:{latitude:30.6,longitude:-97.7,accuracy:20}});};
 w.eval('updateAutomaticBrowseArea=async()=>{};');
 w.localStorage.setItem('ts_location_mode','current');w.localStorage.setItem('ts_location_enabled','1');w.localStorage.setItem('ts_lat','30');w.localStorage.setItem('ts_lon','-97');
 for(const state of ['prompt','denied','unknown']){w.tableRecGeo.permission=async()=>state;await w.resumeGrantedTableScoreLocation();assert.equal(requests,0);}
 w.tableRecGeo.permission=async()=> 'granted';await w.resumeGrantedTableScoreLocation();assert.equal(requests,1);
 w.localStorage.setItem('ts_location_mode','manual');await w.resumeGrantedTableScoreLocation();assert.equal(requests,1);
 // A fresh verification fix must not replace a deliberately selected browsing city.
 w.localStorage.setItem('ts_lat','40');w.localStorage.setItem('ts_lon','-100');
 w.tableRecGeo.watchPosition=success=>{setTimeout(()=>success({coords:{latitude:30,longitude:-97,accuracy:20}}),0);return 7;};
 const usable=w.tableRecUsableGpsCoords;
 assert(!usable({latitude:0,longitude:0}));assert(!usable({latitude:null,longitude:null}));
 assert(!usable({latitude:91,longitude:30}));assert(usable({latitude:0,longitude:30}));
 w.tableRecGeo.watchPosition=success=>{setTimeout(()=>{
   success({coords:{latitude:0,longitude:0,accuracy:5}});
   success({coords:{latitude:30,longitude:-97,accuracy:20}});
 },0);return 8;};
 const fresh=await w.getFreshTableScoreCoords();assert.equal(fresh.latitude,30);assert.equal(w.localStorage.getItem('ts_lat'),'40');
 // Verified Visit waits for a fresh, precise fix and releases the native watch.
 const fix=(accuracy,timestamp=Date.now())=>({timestamp,coords:{latitude:30,longitude:-97,accuracy}});
 let visitWatchesCleared=0;
 w.tableRecGeo.clearWatch=id=>{assert.equal(id,9);visitWatchesCleared++;};
 w.tableRecGeo.watchPosition=(success,failure,options)=>{
   assert.equal(options.maximumAge,0);assert.equal(options.enableHighAccuracy,true);
   success(fix(5,Date.now()-20000));success(fix(150));failure({code:2});success(fix(20));
   return 9;
 };
 assert.equal((await w.getVerifiedVisitCoords()).latitude,30);
 for(const [emit,code] of [
   [(success)=>success(fix(5,Date.now()-20000)),'VV_STALE'],
   [(success)=>success(fix(175)),'VV_ACCURACY'],
   [(success)=>success(fix(null)),'VV_ACCURACY'],
   [()=>{},'VV_TIMEOUT'],
   [(_success,failure)=>failure({code:1}),'VV_PERMISSION'],
   [(_success,failure)=>failure({code:2}),'VV_UNAVAILABLE']
 ]){
   w.tableRecGeo.watchPosition=(success,failure)=>{emit(success,failure);return 9;};
   await assert.rejects(w.getVerifiedVisitCoords({timeoutMs:10}),{code});
 }
 assert.equal(visitWatchesCleared,7);
 assert.equal(w.localStorage.getItem('ts_lat'),'40');
 const pin={google_place_id:'exact-pin',latitude:30,longitude:-97};
 assert.equal(w.verifiedVisitServerReason({},fix(20).coords),'VV_RESTAURANT_PIN');
 assert.equal(w.verifiedVisitServerReason(pin,{latitude:30.01,longitude:-97}),'VV_OUTSIDE_ZONE');
 assert.equal(w.verifiedVisitServerReason(pin,fix(20).coords),'VV_SERVER_UNCONFIRMED');
 // A pinless autocomplete label must resolve to real search results, not a rateable row.
 w.eval(`window.__visitSearch=0; window.__visitOpened=0;
   restaurantPredictionRows=[{name:'Test Wings',address:'Test Road',google_place_id:'pinless'}];
   window.__visitOriginalSearch=searchRestaurantsAnywhere; window.__visitOriginalAction=openRestaurantAction;
   searchRestaurantsAnywhere=()=>window.__visitSearch++; openRestaurantAction=()=>window.__visitOpened++;`);
 w.chooseRestaurantPrediction(0);
 assert.equal(w.__visitSearch,1);assert.equal(w.__visitOpened,0);
 assert.equal(w.document.getElementById('globalRestaurantSearch').value,'Test Wings Test Road');
 w.eval('searchRestaurantsAnywhere=window.__visitOriginalSearch;openRestaurantAction=window.__visitOriginalAction;');
 w.eval(`selectedRestaurantId=null;
   selectedGoogleRestaurant={name:'Test Wings',address:'Test Road',google_place_id:'pinless'};`);
 const visitRpc=w.__db.rpc;
 let createCalls=0;
 w.__db.rpc=async()=>{createCalls++;return {data:[{id:'created-pin',name:'Test Wings'}],error:null};};
 await assert.rejects(w.findOrCreateRestaurant('Test Wings'),/VV_RESTAURANT_PIN/);
 assert.equal(createCalls,0);
 const visitFrom=w.__db.from;
 w.__db.from=table=>table==='restaurants'?{
   select:()=>({eq:(column,value)=>column==='google_place_id'
     ?{maybeSingle:async()=>({data:null,error:null})}
     :{single:async()=>({data:{id:value,name:'Test Wings',...pin},error:null})}})
 }:visitFrom(table);
 w.eval(`selectedGoogleRestaurant={name:'Test Wings',google_place_id:'exact-pin',latitude:30,longitude:-97};`);
 const storedPin=await w.findOrCreateRestaurant('Test Wings');
 assert.equal(storedPin.id,'created-pin');assert.equal(storedPin.latitude,30);assert.equal(createCalls,1);
 w.__db.rpc=visitRpc;w.__db.from=visitFrom;
 // A photo failure after insert must never ask for a second rating submission.
 w.eval(`currentUser={id:'test-user'};selectedRestaurantId='restaurant-test';selectedRestaurantName='Test Restaurant';getScores=()=>[8,8,8,8,8,8,8];findOrCreateRestaurant=async()=>({id:'restaurant-test',name:'Test Restaurant',google_place_id:'exact-pin',latitude:30,longitude:-97});getVerifiedVisitCoords=async()=>{throw Object.assign(Error('denied'),{code:'VV_PERMISSION'})};pendingRatingPhotos=[{}];uploadRatingPhotos=async()=>{throw Error('upload failure')};openRestaurantById=async()=>{};loadRestaurantStats=async()=>{};`);
 w.document.getElementById('rateRestaurant').value='Test Restaurant';const alerts=[];w.alert=message=>alerts.push(message);await w.submitRating();
 // Rejecting an unverified save keeps the draft and must not insert a rating.
 const priorCount=w.__calls.filter(c=>c.table==='ratings'&&c.action==='insert').length;
 w.confirm=()=>false;
 w.document.getElementById('rateRestaurant').value='Still Here Restaurant';
 await w.submitRating();
 assert.equal(w.__calls.filter(c=>c.table==='ratings'&&c.action==='insert').length,priorCount);
 assert.equal(w.document.getElementById('rateRestaurant').value,'Still Here Restaurant');
 assert(!w.document.getElementById('submitBtn').disabled);w.confirm=()=>true;
 const inserts=w.__calls.filter(c=>c.table==='ratings'&&c.action==='insert');assert.equal(inserts.length,1);assert.equal(inserts[0].args[0].visit_latitude,null);assert(alerts.some(a=>a.includes('Your rating was saved')&&a.includes('VV_PERMISSION')));
 assert(!w.document.getElementById('submitBtn').disabled);
 // A fresh fix is sent for evaluation, but only the server can confirm a visit.
 w.__visitConfirmed=true;
 w.eval('getVerifiedVisitCoords=async()=>({latitude:30,longitude:-97});');
 w.document.getElementById('rateRestaurant').value='Test Restaurant';
 await w.submitRating();
 const confirmedInsert=w.__calls.filter(c=>c.table==='ratings'&&c.action==='insert').at(-1).args[0];
 assert.equal(confirmedInsert.visit_latitude,30);
 assert.equal(confirmedInsert.verified_visit,false);
 assert(alerts.some(message=>message.includes('Verified Visit confirmed')));
 w.__visitConfirmed=false;
 // Follow approval by a signed-in user must mutate their request and avoid auth prompts.
 w.eval(`loadSocialCounts=async()=>{};loadPendingFollowRequests=async()=>{};loadNotifications=async()=>{};showFollowRequests=async()=>{};renderProfile=()=>{};`);
 w.__db.from=table=>{const proxy=new Proxy({}, {get(target,key){if(key==='then')return resolve=>resolve({data:[{follower_id:'follower',status:'accepted'}],error:null});return()=>proxy;}});return proxy;};
 await w.approveFollowRequest('follower',{fromNotifications:true});
 assert(!alerts.some(a=>/sign in again/i.test(a)));
 // Location regressions: a legacy enabled flag cannot suppress native permission,
 // and a manual GPS refresh must leave an active movement watch behind.
 w.eval(`currentUser={id:'location-upgrade-test'};tableRecLocationIntroducedUsers.clear();
 tableScoreLocation=null;tableScoreLocationWatchId=null;
 reverseGeocodeBrowseArea=async()=> 'Round Rock, TX';loadRestaurantStats=async()=>{};
 window.__watchStarts=0;window.__originalStartWatch=startTableScoreLocationWatch;
 startTableScoreLocationWatch=async()=>{window.__watchStarts++};`);
 w.localStorage.setItem('ts_location_enabled','1');w.localStorage.setItem('ts_location_mode','current');
 w.localStorage.setItem('tr_location_intro_v1_location-upgrade-test','1');
 w.tableRecGeo.permission=async()=> 'prompt';let firstFixes=0;
 w.eval('getTableRecBrowseCoords=async()=>{window.__firstFixRequested=true;return {latitude:30.5,longitude:-97.7}}');
 await w.introduceFirstSignInLocation();assert(w.__firstFixRequested);
 w.eval('getFreshTableScoreCoords=async()=>({latitude:30.6,longitude:-97.6,accuracy:12})');
 const beforeWatch=w.__watchStarts;assert(await w.refreshLiveBrowseLocation());
 assert(w.__watchStarts>beforeWatch);assert.equal(w.currentTableScoreCoords().latitude,30.6);
 // The ordinary Enable/Refresh control must switch out of deliberate city mode.
 w.localStorage.setItem('ts_location_mode','manual');
 w.tableRecGeo.getCurrentPosition=success=>success({coords:{latitude:30.7,longitude:-97.5,accuracy:10}});
 w.enableTableScoreLocation();assert.equal(w.localStorage.getItem('ts_location_mode'),'current');
 // A transient GPS error preserves the last fix and schedules a foreground retry.
 let retry;const realTimer=w.setTimeout;
 w.setTimeout=(callback,delay)=>{if(delay===15000){retry=callback;return 987;}return realTimer(callback,delay)};
 const savedCoords=w.currentTableScoreCoords();w.tableScoreLocationError({code:3});
 assert.deepEqual(w.currentTableScoreCoords(),savedCoords);assert.equal(typeof retry,'function');
 const starts=w.__watchStarts;retry();assert(w.__watchStarts>starts);
 w.setTimeout=realTimer;
 // Exercise the real watch startup after cold launch and app resume.
 w.eval('startTableScoreLocationWatch=window.__originalStartWatch;stopTableScoreLocationWatch();tableScoreLocation=null;');
 for(const key of ['ts_lat','ts_lon','ts_location_enabled'])w.localStorage.removeItem(key);
 w.localStorage.setItem('ts_location_mode','current');
 let watches=0,oneShots=0,cleared=0,positionCallback;
 w.getTableRecBrowseCoords=originalBrowseCoords;
 w.tableRecGeo.permission=async()=> 'granted';
 w.tableRecGeo.getCurrentPosition=(success,failure)=>{oneShots++;failure({code:3})};
 w.tableRecGeo.watchPosition=success=>{watches++;positionCallback=success;return watches+100};
 w.tableRecGeo.clearWatch=()=>{cleared++};
 await Promise.all([w.resumeGrantedTableScoreLocation(),w.resumeGrantedTableScoreLocation()]);
 assert.equal(watches,1,'OS grant starts one watch even without saved flags');
 assert.equal(oneShots,1,'foreground asks for a fresh fix while the watch remains running if that fix fails');
 positionCallback({coords:{latitude:30.6,longitude:-97.6,accuracy:12}});
 positionCallback({coords:{latitude:30.8,longitude:-97.4,accuracy:10}});
 assert.equal(w.currentTableScoreCoords().latitude,30.8,'movement updates the current position');
 Object.defineProperty(w.document,'hidden',{configurable:true,value:true});
 const beforeBackgroundClear=cleared;w.document.dispatchEvent(new w.Event('visibilitychange'));assert.equal(cleared,beforeBackgroundClear+1);
 Object.defineProperty(w.document,'hidden',{configurable:true,value:false});
 w.document.dispatchEvent(new w.Event('visibilitychange'));
 await new Promise(resolve=>setTimeout(resolve,0));assert.equal(watches,2,'foreground resumes tracking');
 // A silent native watch is replaced and refreshed without asking permission.
 w.eval('tableScoreLocation.capturedAt=Date.now()-61000');
 let healthTick;const realHealthTimer=w.setTimeout;
 w.setTimeout=(cb,delay)=>{if(delay===30000){healthTick=cb;return 876};return realHealthTimer(cb,delay)};
 await w.resumeGrantedTableScoreLocation({forceFresh:false});
 assert.equal(watches,3,'stale watch replaced');
 assert.equal(typeof healthTick,'function','foreground health check stays scheduled');
 w.tableRecGeo.getCurrentPosition=success=>{oneShots++;success({coords:{latitude:31,longitude:-98,accuracy:15}})};
 w.eval('tableScoreLocation.capturedAt=Date.now()-61000');
 healthTick();await new Promise(resolve=>setTimeout(resolve,0));
 assert.equal(watches,4,'scheduled health check repairs a silent watch');
 assert.equal(w.currentTableScoreCoords().latitude,31);
 // Browsing must not silently reuse an old city after a missed update.
 w.eval('tableScoreLocation.capturedAt=Date.now()-61000');
 const beforeBrowse=oneShots;await w.getCurrentBrowseCoords();assert.equal(oneShots,beforeBrowse+1);
 w.setTimeout=realHealthTimer;
 w.stopTableScoreLocationWatch();
 w.tableRecGeo.permission=async()=> 'denied';await w.resumeGrantedTableScoreLocation();
 assert.equal(watches,4,'denied permission does not restart or prompt');
 w.tableRecGeo.permission=async()=> 'prompt';await w.resumeGrantedTableScoreLocation();
 assert.equal(watches,4,'automatic resume does not request permission again');
 w.tableRecGeo.permission=async()=> 'granted';w.localStorage.setItem('ts_location_mode','manual');
 await w.resumeGrantedTableScoreLocation();assert.equal(watches,4,'manual browsing stays manual');
 w.localStorage.setItem('ts_location_mode','current');
 w.tableRecGeo.getCurrentPosition=success=>success({coords:{latitude:0,longitude:0,accuracy:5}});
 await assert.rejects(originalBrowseCoords(),/unusable location/);
 // Moving during a slow city lookup drops the old city and queues the newest fix.
 w.eval('updateArea=()=>{};renderExplore=()=>{};renderHomeRankings=()=>{};tableRecAutoAreaFix=null;area="Pflugerville, TX";');
 w.updateAutomaticBrowseArea=originalAutomaticArea;
 let finishCity;let cityLookups=0;
 w.reverseGeocodeBrowseArea=()=>{cityLookups++;if(cityLookups===1)return new Promise(resolve=>{finishCity=resolve});return Promise.resolve('Georgetown, TX')};
 w.eval('tableScoreLocation={latitude:30.5,longitude:-97.7,capturedAt:Date.now()}');
 const pendingCity=originalAutomaticArea(w.eval('tableScoreLocation'));
 assert.equal(w.eval('area'),'Near you','old city removed while moved GPS coordinates resolve');
 w.eval('tableScoreLocation={latitude:30.7,longitude:-97.7,capturedAt:Date.now()}');
 finishCity('Round Rock, TX');await pendingCity;await new Promise(resolve=>setTimeout(resolve,0));
 assert.equal(cityLookups,2);assert.equal(w.eval('area'),'Georgetown, TX');
 // Pro's Cook at home card must not push the restaurant reel off screen.
 const scroller=w.document.querySelector('.where-eat-sheet .tr-modal-scroll');
 const result=w.document.getElementById('whereEatResult');
 const proCard=w.document.createElement('div');proCard.textContent='Cook at home';scroller.prepend(proCard);
 Object.defineProperty(scroller,'clientHeight',{value:600});Object.defineProperty(result,'offsetHeight',{value:200});
 scroller.scrollTop=70;scroller.getBoundingClientRect=()=>({top:100});result.getBoundingClientRect=()=>({top:510});
 let scrollCalls=[];scroller.scrollTo=options=>scrollCalls.push(options);
 await w.focusWhereEatResult();assert.equal(scroller.scrollTop,470);assert.equal(scroller.style.paddingBottom,'0px','No artificial blank space below the reel');
 assert(w.document.querySelector('.where-eat-sheet').classList.contains('where-result-focus'));
 w.eval('loadWhereEatPool=async()=>{window.__focusedBeforeSearch=document.getElementById("whereEatResult").textContent.includes("Finding your options");return [];}');
 await w.spinWhereToEat();assert.equal(w.__focusedBeforeSearch,true);assert(w.document.querySelector('.where-eat-sheet'));assert.equal(w.document.getElementById('whereEatSpinBtn').disabled,false);assert.equal(scroller.style.paddingBottom,'');assert.equal(scroller.scrollTop,0,'Failure brings status back into view');
 assert.deepEqual(errors,[]);
 dom.window.close();
 // Test native bridge without invoking browser geolocation.
 let called=[];let watchCallback;let resolveWatch;
 const native={navigator:{geolocation:{getCurrentPosition(){throw Error('WebView API must not run');}}},Capacitor:{isNativePlatform:()=>true,isPluginAvailable:()=>true,nativePromise:async(name,method,options)=>{called.push(method);return method==='checkPermissions'?{location:'granted'}:{coords:{latitude:1,longitude:2}};},nativeCallback:(name,method,options,cb)=>{watchCallback=cb;return 'native-watch-1';}}};
 vm.runInNewContext(fs.readFileSync('app-platform.js','utf8'),{window:native});
 assert.equal(await native.tableRecGeo.permission(),'granted');
 await new Promise(resolve=>native.tableRecGeo.getCurrentPosition(pos=>{assert.equal(pos.coords.latitude,1);resolve();},assert.fail,{}));
 const watch=native.tableRecGeo.watchPosition(()=>{},assert.fail,{});native.tableRecGeo.clearWatch(watch);await new Promise(r=>setTimeout(r,0));assert(called.includes('clearWatch'));
 console.log('PASS: 30+ assertions covering syntax, DOM boot, signup, verification persistence, cooldown, auth callback, auth failure, rankings, badges, encoding, permission states, manual location, rating/photo failure, follow approval, and native bridge');
})().catch(e=>{console.error(e);dom.window.close();process.exit(1);});

