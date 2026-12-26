/* TableRec 1.2 Pro: isolated feature screens. No purchases or paid discovery
 * are enabled by this module. All real recipe/catalog data is server gated. */
(function (root) {
  'use strict';
  const array = v => Array.isArray(v) ? v : [];
  const validPoint = p => p && typeof p.latitude === 'number' && typeof p.longitude === 'number' &&
    Math.abs(p.latitude)<=90 && Math.abs(p.longitude)<=180 && !(p.latitude===0&&p.longitude===0);
  function safeLink(value) {
    try { const u=new URL(value); return u.protocol==='https:'&&!u.username&&!u.password?u.href:null; } catch { return null; }
  }
  function safePhone(value) {
    if(typeof value!=='string'||!/^[+0-9 ()-]+$/.test(value))return null;
    const digits=value.replace(/\D/g,'');
    return digits.length===10?'tel:+1'+digits:digits.length===11&&digits[0]==='1'?'tel:+'+digits:null;
  }
  function closureNote(o) {
    const dates=array(o.closed_dates).filter(d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&d>=o.checked_on&&d<=o.expires_on);
    return dates.length?'Published closure: '+dates.join(', '):'';
  }
  function recipeMatches(response) {
    const seen=new Set();
    return array(response?.matches).filter(m=>m?.recipe?.id && typeof m.recipe.name==='string' &&
      Array.isArray(m.missing) && Number.isInteger(m.required_count) && m.required_count>0 &&
      Number.isInteger(m.matched_count) && m.matched_count>0 && m.matched_count<=m.required_count &&
      m.missing.length===m.required_count-m.matched_count && array(m.recipe.ingredients).length)
      .sort((a,b)=>a.missing.length-b.missing.length||b.matched_count-a.matched_count)
      .filter(m=>{if(seen.has(m.recipe.id))return false;seen.add(m.recipe.id);return true;});
  }
  function recipePool(matches) {
    if(!matches.length)return [];
    const best=Math.min(...matches.map(m=>m.missing.length));
    return matches.filter(m=>m.missing.length===best);
  }
  // Keep repeat pantry searches in memory only, isolated to the current feature
  // view and authenticated user. Ingredient order does not affect the RPC.
  function createRecipeCache({owner,fetchMatches,now=()=>Date.now(),ttl=300000,maxEntries=6}) {
    const account=owner(), entries=new Map(), pending=new Map();
    let generation=0;
    function clear(){generation++;entries.clear();pending.clear();}
    async function get(pantry,staples){
      if(!account||owner()!==account){clear();throw Error('account changed');}
      const items=[...new Set(pantry)].sort(), key=JSON.stringify([items,!!staples]);
      const existing=entries.get(key);
      if(existing&&now()-existing.at<ttl){entries.delete(key);entries.set(key,existing);return existing.data;}
      entries.delete(key);
      if(pending.has(key))return pending.get(key);
      const started=generation;
      const task=Promise.resolve().then(async()=>{
        const data=await fetchMatches(items,!!staples);
        if(generation!==started||owner()!==account)throw Error('search cancelled');
        if(!Array.isArray(data?.matches))throw Error('invalid match response');
        const result={matches:recipeMatches(data),collection_fallback:data.collection_fallback===true};
        entries.set(key,{at:now(),data:result});
        while(entries.size>maxEntries)entries.delete(entries.keys().next().value);
        return result;
      });
      pending.set(key,task);
      try{return await task;}finally{if(pending.get(key)===task)pending.delete(key);}
    }
    return {get,clear};
  }
  const days=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
  function clock(n) {
    const hour=Math.floor(n/60)%24, minute=String(n%60).padStart(2,'0');
    return (hour%12||12)+':'+minute+(hour<12?' AM':' PM');
  }
  function scheduleLines(schedule) {
    return array(schedule).filter(s=>Array.isArray(s?.days)&&s.days.length&&s.days.every(d=>Number.isInteger(d)&&d>=1&&d<=7)&&
      Number.isInteger(s.start)&&Number.isInteger(s.end)&&s.start>=0&&s.start<1440&&s.end>=0&&s.end<=1440&&s.start!==s.end)
      .map(s=>s.days.map(d=>days[d-1]).join(', ')+' · '+clock(s.start)+'–'+clock(s.end)+(s.end<=s.start||s.end===1440?' (next day)':''));
  }
  function catalogRows(rows,now=new Date()) {
    const seen=new Set();
    return array(rows).map(r=>({...r?.offer,distance_miles:r?.distance_miles})).filter(o=>{
      if(o.active!==true||!o.id||!o.name||!validPoint(o)||!safeLink(o.source_url)||
        typeof o.offer!=='string'||!o.offer.trim()||!scheduleLines(o.schedule).length||
        !/^\d{4}-\d{2}-\d{2}$/.test(o.expires_on||'')||!/^\d{4}-\d{2}-\d{2}$/.test(o.checked_on||''))return false;
      // Use the venue's local day, never the device or UTC day.
      let today;try{const parts=new Intl.DateTimeFormat('en-US',{timeZone:o.timezone,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now);
        if(!o.timezone)return false;const part=k=>parts.find(p=>p.type===k).value;today=part('year')+'-'+part('month')+'-'+part('day');
      }catch{return false;}
      if(o.expires_on<today||o.checked_on>today||o.checked_on>o.expires_on||seen.has(o.id))return false;
      seen.add(o.id);return true;
    });
  }
  function distance(a,b) {
    const rad=n=>n*Math.PI/180,dlat=rad(b.latitude-a.latitude),dlon=rad(b.longitude-a.longitude);
    const h=Math.sin(dlat/2)**2+Math.cos(rad(a.latitude))*Math.cos(rad(b.latitude))*Math.sin(dlon/2)**2;
    return 3958.8*2*Math.asin(Math.sqrt(Math.min(1,Math.max(0,h))));
  }
  // Session-only cache of our independently sourced catalog, NOT provider Places data.
  // Cache is discarded when the view closes or the account changes. The server still
  // checks membership on each catalog miss. A bounded wider fetch covers small pans.
  function createCatalogCache({fetchRows,owner,now=()=>Date.now(),ttl=300000,emptyTtl=60000,maxEntries=8}){
    const entries=[], pending=new Map();let account=owner(),generation=0;
    function clear(){generation++;entries.length=0;pending.clear();account=owner();}
    function same(a,b){return a.latitude===b.latitude&&a.longitude===b.longitude;}
    function select(entry,center,miles){
      return catalogRows(entry.raw,new Date(now())).map(o=>({...o,distance_miles:distance(center,o)}))
        .filter(o=>o.distance_miles<=miles).sort((a,b)=>a.distance_miles-b.distance_miles||String(a.id).localeCompare(String(b.id))).slice(0,100);
    }
    async function get(center,miles){
      if(owner()!==account)clear();
      const id=account,version=generation;
      if(!id||!validPoint(center)||!Number.isFinite(miles)||miles<1||miles>100)throw Error('Invalid catalog request');
      center={latitude:center.latitude,longitude:center.longitude};
      for(let i=entries.length-1;i>=0;i--)if(entries[i].until<=now())entries.splice(i,1);
      const match=entries.find(e=>(same(e.center,center)&&e.radius>=miles)||
        (e.raw.length<100&&distance(e.center,center)+miles<=e.radius));
      if(match){entries.splice(entries.indexOf(match),1);entries.unshift(match);return select(match,center,miles);}
      const radius=Math.min(100,Math.ceil(miles*1.4+2));
      const key=JSON.stringify([center.latitude,center.longitude,radius]);
      let task=pending.get(key);
      if(!task){
        task=(async()=>{
          const raw=await fetchRows(center,radius);
          if(owner()!==id||generation!==version)throw Error('Catalog session changed');
          if(!Array.isArray(raw)||raw.length>100)throw Error('Unexpected catalog response');
          const entry={center,radius,raw,until:now()+(raw.length?ttl:emptyTtl)};
          entries.unshift(entry);if(entries.length>maxEntries)entries.length=maxEntries;
          return entry;
        })();
        pending.set(key,task);
        task.finally(()=>{if(pending.get(key)===task)pending.delete(key);}).catch(()=>{});
      }
      const entry=await task;
      if(owner()!==id||generation!==version)throw Error('Catalog session changed');
      return select(entry,center,miles);
    }
    return {get,clear};
  }
  // Approximate city centers for catalog navigation; never restaurant pins or user GPS.
  const cities=Object.freeze([
    ['Austin, TX',30.2672,-97.7431],['Houston, TX',29.7604,-95.3698],['Dallas–Fort Worth, TX',32.85,-97.04],
    ['San Antonio, TX',29.4241,-98.4936],['Waco, TX',31.5493,-97.1467],['Temple, TX',31.0982,-97.3428],
    ['Phoenix, AZ',33.4484,-112.0740],['Denver, CO',39.7392,-104.9903],['Atlanta, GA',33.749,-84.388],
    ['Miami, FL',25.7617,-80.1918],['Orlando, FL',28.5383,-81.3792],['Tampa, FL',27.9506,-82.4572],
    ['Los Angeles, CA',34.0522,-118.2437],['San Diego, CA',32.7157,-117.1611],['San Francisco, CA',37.7749,-122.4194],
    ['Las Vegas, NV',36.1699,-115.1398],['Seattle, WA',47.6062,-122.3321],['Portland, OR',45.5152,-122.6784],
    ['Chicago, IL',41.8781,-87.6298],['New York, NY',40.7128,-74.006],['Boston, MA',42.3601,-71.0589],
    ['Philadelphia, PA',39.9526,-75.1652],['Washington, DC',38.9072,-77.0369],['Charlotte, NC',35.2271,-80.8431],
    ['Nashville, TN',36.1627,-86.7816],['New Orleans, LA',29.9511,-90.0715],['Minneapolis, MN',44.9778,-93.265]
  ].map(([name,latitude,longitude])=>Object.freeze({name,latitude,longitude})));
  function cityPoint(value){return cities.find(c=>c.name===value)||null;}
  function findCity(value){
    const norm=v=>String(v||'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
    const q=norm(value);if(!q)return null;
    const direct=cities.find(c=>norm(c.name)===q||norm(c.name.split(',')[0])===q);
    if(direct)return direct;
    if(['dallas','fort worth','dfw','dallas tx','fort worth tx'].includes(q))return cities[2];
    return null;
  }
  // Latest request wins. Cancel invalidates an outstanding request even if the RPC
  // cannot be aborted, and changing accounts prevents old results rendering.
  function latestRequest(owner) {
    let seq=0;
    return {cancel(){seq++;}, begin(){const id=owner(),n=++seq;return ()=>!!id&&owner()===id&&n===seq;}};
  }
  const api={validPoint,safeLink,recipeMatches,recipePool,createRecipeCache,scheduleLines,catalogRows,distance,latestRequest,safePhone,closureNote,cities,cityPoint,findCity,createCatalogCache};
  if(typeof module==='object'&&module.exports){module.exports=api;return;}
  const config=root.TableRecProConfig;
  if(!config)return;
  const dbClient=()=>typeof db!=='undefined'?db:null;
  const owner=()=>typeof currentUser!=='undefined'?currentUser?.id:null;
  let view=null, previous=null, cleanup=()=>{}, epoch=0;
  function el(tag,Class,copy){
    const e=document.createElement(tag);if(Class)e.className=Class;if(copy!=null)e.textContent=String(copy);return e;
  }
  function button(label,click,Class='secondary'){
    const b=el('button',Class,label);b.type='button';b.onclick=click;return b;
  }
  function link(label,url){const href=safeLink(url);if(!href)return null;const a=el('a','secondary',label);a.href=href;a.target='_blank';a.rel='noopener noreferrer';return a;}
  function section(title,children=[]){const card=el('section','card');card.append(el('h3','',title),...children);return card;}
  function close(){
    if(!view)return;epoch++;cleanup();cleanup=()=>{};view.remove();view=null;
    document.removeEventListener('keydown',keyHandler);
    if(typeof unlockBackgroundScroll==='function')unlockBackgroundScroll();
    if(previous?.isConnected)previous.focus();
  }
  function keyHandler(e){
    if(e.key==='Escape'){e.preventDefault();close();return;}
    if(e.key!=='Tab'||!view)return;
    const focusable=[...view.querySelectorAll('button:not(:disabled),input:not(:disabled),textarea:not(:disabled),a[href],select:not(:disabled)')];
    if(e.shiftKey&&document.activeElement===focusable[0]){e.preventDefault();focusable.at(-1)?.focus();}
    else if(!e.shiftKey&&document.activeElement===focusable.at(-1)){e.preventDefault();focusable[0]?.focus();}
  }
  async function open(feature){
    if(view||!config.showEntry||!config.features[feature])return;
    const id=owner();if(!id){if(typeof openAccount==='function')openAccount(()=>open(feature));return;}
    previous=document.activeElement;
    view=el('div','modal');view.id='trProFeatureModal';
    const sheet=el('section','sheet');sheet.setAttribute('role','dialog');sheet.setAttribute('aria-modal','true');
    sheet.setAttribute('aria-label',feature==='happyHour'?'Happy Hour Locator':'Cook at Home');
    sheet.style.cssText='max-height:90dvh;overflow:auto;padding-bottom:max(24px,env(safe-area-inset-bottom))';
    const head=el('div','section-head');head.style.cssText='position:sticky;top:0;z-index:3;background:var(--card,#fff8f0);padding:8px 0;gap:8px';
    const closeButton=button('Close',close);closeButton.style.width='auto';
    head.append(el('h2','',feature==='happyHour'?'Happy Hour Locator':'Cook at Home'),closeButton);
    const body=el('div','');body.setAttribute('aria-live','polite');body.append(el('p','muted','Checking Pro access…'));
    sheet.append(head,body);view.append(sheet);document.body.append(view);
    if(typeof lockBackgroundScroll==='function')lockBackgroundScroll();document.addEventListener('keydown',keyHandler);closeButton.focus();
    const start=++epoch, alive=()=>view&&epoch===start&&owner()===id;
    try {
      // This is the same server-side grant checked by the actual feature RPCs.
      let a=await dbClient().rpc('has_tablerec_pro');
      if(!alive())return;
      // A renewed subscription may need a fresh short-lived server grant.
      // Only do this when purchases are configured; free/tester fixtures never call billing.
      if(!a.error&&a.data!==true&&config.billingEnabled){
        const refreshed=await dbClient().functions.invoke('pro-status',{body:{}});
        if(!alive())return;if(refreshed.error)throw Error('status');
        a=await dbClient().rpc('has_tablerec_pro');
        if(!alive())return;
      }
      if(a.error)throw Error('status');
      body.replaceChildren();
      if(a.data!==true){
        body.append(el('p','','This feature is part of TableRec Pro.'),button('Membership details',()=>{close();root.TableRecPro?.open();},'primary'));return;
      }
      if(feature==='cookAtHome')cook(body,alive);else happy(body,alive);
    }catch{if(alive())body.replaceChildren(el('p','muted','Could not confirm your membership. Close and try again.')); }
  }
  function cook(body,alive){
    const request=latestRequest(owner);
    const recipeCache=createRecipeCache({owner,fetchMatches:async(pantry,assumeStaples)=>{
      const r=await dbClient().rpc('match_pro_pantry_recipes_v4',{p_pantry:pantry,p_collection:'everyday_v2',p_limit:30,p_require_all:false,p_assume_staples:assumeStaples,p_category:null});
      if(r.error)throw Error('match');
      return r.data;
    }});
    let matches=[],spinTimer=null,spinEnd=null;
    const input=el('textarea','');input.id='trPantryInput';input.rows=4;input.placeholder='Chicken, rice, garlic, onions…';input.maxLength=2400;
    input.style.cssText='width:100%;min-height:96px;box-sizing:border-box';
    const label=el('label','','What’s in your kitchen?');label.htmlFor=input.id;
    const staples=el('input','');staples.type='checkbox';const staplesLabel=el('label','');staplesLabel.style.cssText='display:flex;gap:8px;align-items:center';staplesLabel.append(staples,el('span','','I have salt, water and black pepper'));
    const status=el('p','muted','Enter ingredients separated by commas or new lines.');status.setAttribute('role','status');
    const results=el('div','');const stage=el('div','card');stage.hidden=true;const stageName=el('h3','','');stage.append(stageName);
    function stopSpin(){clearInterval(spinTimer);clearTimeout(spinEnd);spinTimer=spinEnd=null;spin.disabled=!matches.length;}
    function clearResults(){request.cancel();stopSpin();matches=[];results.replaceChildren();stage.hidden=true;find.disabled=false;spin.hidden=true;spin.disabled=true;}
    function showRecipe(m,host){
      const r=m.recipe;
      const details=section(r.name,[el('p','muted',[r.category,r.time_text,r.servings_text?'Serves '+r.servings_text:''].filter(Boolean).join(' · ')),
        el('p','',m.missing.length?'Still needed: '+m.missing.join(' · '):'All required ingredient names matched. Check amounts before cooking.')]);
      const ingredients=el('ul');for(const item of array(r.ingredients))ingredients.append(el('li','',item));
      const method=el('ol');for(const item of array(r.steps))method.append(el('li','',item));
      details.append(el('h3','','Ingredients'),ingredients);
      if(method.children.length)details.append(el('h3','','Method'),method);
      const source=link('View original recipe',r.source_url)||link('View original recipe',r.original_source_url);if(source)details.append(source);
      if(r.attribution)details.append(el('p','muted',r.attribution));
      if(r.source_kind!=='public_recipe_reference'&&r.source_kind!=='table_rec_original'){const license=link('CC BY-SA 4.0','https://creativecommons.org/licenses/by-sa/4.0/');if(license)details.append(license);}
      details.append(el('p','muted','Ingredient names are matched, not quantities or dietary suitability.'));
      host.replaceChildren(details);details.scrollIntoView({block:'nearest',behavior:'smooth'});
    }
    function render(){
      results.replaceChildren();
      for(const m of matches){
        const card=section(m.recipe.name,[el('p','muted',m.missing.length?m.missing.length+' missing · '+m.missing.join(', '):'All required ingredients matched'),el('p','muted',m.recipe.time_text||'')]);
        const detail=el('div','');card.append(button('View recipe',()=>showRecipe(m,detail)),detail);results.append(card);
      }
    }
    const find=button('Find recipes',async()=>{
      clearResults();const parsed=root.TableRecPantryInput.parse(input.value),pantry=parsed.ingredients;
      if(!pantry.length||pantry.length>40||pantry.some(p=>p.length<2||p.length>60||!/[a-z]/i.test(p))){status.textContent='Enter 1–40 ingredient names, each 2–60 characters.';return;}
      const allowed=request.begin();find.disabled=true;
      status.textContent='Finding matching recipes…';
      try{
        const data=await recipeCache.get(pantry,staples.checked);
        if(!alive()||!allowed())return;
        matches=data.matches;const complete=matches.filter(m=>!m.missing.length).length;
        status.textContent=matches.length?matches.length+' matches · '+complete+' with all required ingredients'+(data.collection_fallback?' · Expanded recipe collection':''):'No close everyday recipes yet. Try adding your main ingredients, such as meat, pasta, rice, eggs or vegetables.';
        spin.hidden=!matches.length;spin.disabled=!matches.length;render();
      }catch{if(alive()&&allowed())status.textContent='Recipe search is unavailable. Your ingredients are still here. Try again.';}
      finally{if(alive()&&allowed())find.disabled=false;}
    },'primary');
    const spin=button('RUN IT · Pick a recipe',()=>{
      const pool=recipePool(matches);if(!pool.length||spinTimer||spinEnd)return;
      const pick=pool[Math.floor(Math.random()*pool.length)];stage.hidden=false;stage.replaceChildren(stageName);spin.disabled=true;
      stage.scrollIntoView({block:'nearest',behavior:'smooth'});
      const finish=()=>{if(!alive())return;stopSpin();stageName.textContent=pick.recipe.name;stage.append(el('p','muted',pick.missing.length?'Still needed: '+pick.missing.join(', '):'All required ingredients matched'),button('View recipe',()=>showRecipe(pick,stage)));};
      if(root.matchMedia?.('(prefers-reduced-motion: reduce)').matches){finish();return;}
      stageName.textContent='Choosing a recipe…';
      spinTimer=setInterval(()=>{if(alive())stageName.textContent=pool[Math.floor(Math.random()*pool.length)].recipe.name;},120);
      spinEnd=setTimeout(finish,1050);
    },'primary');spin.hidden=true;
    input.oninput=staples.onchange=()=>{clearResults();status.textContent='Find recipes using your updated ingredients.';};
    body.append(label,input,staplesLabel,find,status,spin,stage,results);
    cleanup=()=>{request.cancel();recipeCache.clear();stopSpin();input.value='';matches=[];};
  }
  function happy(body,alive){
    const request=latestRequest(owner);
    const catalog=createCatalogCache({owner,fetchRows:async(center,radius)=>{
      const r=await dbClient().rpc('nearby_happy_hours',{p_lat:center.latitude,p_lng:center.longitude,p_miles:radius});
      if(r.error)throw Error('catalog');return r.data;
    }});
    const status=el('p','muted','Choose an area to see sourced offers.');status.setAttribute('role','status');
    const mapHost=el('div','');mapHost.style.cssText='width:100%;height:38vh;min-height:215px;border-radius:18px;overflow:hidden';mapHost.hidden=true;
    const cards=el('div',''); const selected=el('div','');let map=null, maps=null, markers=[], mapWatch=null, idleListener=null, debounce=null, last=null, busy=false, locating=false, mapLoading=false, locationSeq=0;
    function clearMarkers(){for(const m of markers)m.setMap(null);markers=[];}
    function detail(o){
      const c=section(o.name,[el('p','muted',o.address||''),el('p','',''+scheduleLines(o.schedule).join(' · ')),el('p','',o.offer),
        el('p','muted','Restaurant local time · Checked '+o.checked_on+' · Confirm specials with the venue.')]);
      if(o.source_scope==='brand_published')c.append(el('p','muted','Brand-published offer · Confirm local participation.'));
      const holiday=closureNote(o);if(holiday)c.append(el('p','',holiday));
      if(o.review_note)c.append(el('p','muted',o.review_note));
      const website=link('Published offer',o.source_url);if(website)c.append(website);
      if(o.venue_url&&o.venue_url!==o.source_url){const venue=link('Restaurant website',o.venue_url);if(venue)c.append(venue);}
      const phone=safePhone(o.phone);if(phone){const call=el('a','secondary','Call '+o.phone);call.href=phone;c.append(call);}
      const directions=link('Directions','https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(o.name+' '+(o.address||'')));if(directions)c.append(directions);
      selected.replaceChildren(c);c.scrollIntoView({block:'nearest',behavior:'smooth'});
    }
    function show(rows){
      clearMarkers();cards.replaceChildren();selected.replaceChildren();
      for(const o of rows){
        const c=section(o.name,[el('p','muted',(o.address||'')+(Number.isFinite(o.distance_miles)?' · '+o.distance_miles.toFixed(1)+' mi':'')),el('p','',''+scheduleLines(o.schedule).join(' · ')),button('View specials',()=>detail(o))]);
        const holiday=closureNote(o);if(holiday)c.insertBefore(el('p','muted',holiday),c.lastChild);
        cards.append(c);
        if(map&&maps){const marker=new maps.Marker({map,position:{lat:o.latitude,lng:o.longitude},title:o.name});marker.addListener('click',()=>detail(o));markers.push(marker);}
      }
    }
    async function search(center,miles){
      if(!alive()||!validPoint(center))return;last={...center,miles,at:Date.now()};const allowed=request.begin();
      show([]);status.textContent='Looking for published specials in this area…';
      try {
        const rows=await catalog.get(center,miles);
        if(!alive()||!allowed())return;show(rows);
        status.textContent=rows.length?rows.length+' current sourced offers within '+miles+' mi':'No current sourced offers found within '+miles+' mi. Move the map or try another area.';
      }catch{if(alive()&&allowed()){if(last)last.at=0;status.textContent='Happy Hour listings are unavailable. Try again later.';}}
    }
    function updateMap(){
      if(!alive()||!map||locating)return;
      const c=map.getCenter(),zoom=map.getZoom();
      if(!c||!Number.isFinite(zoom))return;
      const center={latitude:c.lat(),longitude:c.lng()};
      if(!validPoint(center))return;
      const miles=Math.min(100,Math.max(1,Math.ceil(24901*Math.cos(center.latitude*Math.PI/180)*Math.hypot(mapHost.clientWidth||320,mapHost.clientHeight||240)/(512*2**zoom))));
      if(last&&Date.now()-last.at<60000&&last.miles===miles&&distance(last,center)<.015)return;
      void search(center,miles);
    }
    function queueMap(){clearTimeout(debounce);debounce=setTimeout(updateMap,650);}
    async function startMap(center){
      if(!config.mapEnabled||typeof loadGoogleMaps!=='function'||map||mapLoading)return;
      mapLoading=true;
      try{
        maps=await loadGoogleMaps();if(!alive())return;
        const starting=last||center;mapHost.hidden=false;map=new maps.Map(mapHost,{center:{lat:starting.latitude,lng:starting.longitude},zoom:10,streetViewControl:false,mapTypeControl:false});
        if(map.ready)await map.ready;if(!alive())return;
        if(last)last=null;
        if(map.addListener)idleListener=map.addListener('idle',queueMap);
        else mapWatch=setInterval(async()=>{if(!alive()||busy)return;busy=true;try{await map.syncState();if(alive())queueMap();}catch{}finally{busy=false;}},1250);
        queueMap();
      }catch{if(alive()){mapHost.hidden=true;status.textContent='Map unavailable. You can still browse sourced offers by area.';}}finally{mapLoading=false;}
    }
    const city=el('input','');city.type='search';city.placeholder='City or metro area';city.maxLength=100;city.setAttribute('aria-label','City or metro area');
    function jump(center,miles=35){
      if(!alive()||!validPoint(center))return;
      last=null;
      if(map){map.setCenter({lat:center.latitude,lng:center.longitude});map.setZoom(10);}
      void search(center,miles);
      if(!map)void startMap(center);
    }
    const metro=el('select','');metro.id='trHappyMetro';metro.setAttribute('aria-label','Browse US cities');metro.style.cssText='width:100%;margin:8px 0';
    const placeholder=el('option','','Choose a city');placeholder.value='';metro.append(placeholder);
    for(const c of cities){const o=el('option','',c.name);o.value=c.name;metro.append(o);}
    metro.onchange=()=>{const center=cityPoint(metro.value);if(center){locationSeq++;locating=false;locate.disabled=false;citySearch.disabled=false;jump(center);}};
    const locate=button('Use my browsing area',async()=>{
      if(locating)return;metro.value='';locate.disabled=true;locating=true;const sequence=++locationSeq,attempt=request.begin();
      try{
        const center=typeof currentTableScoreCoords==='function'?currentTableScoreCoords():null;if(!alive()||!attempt())return;
        if(!validPoint(center))throw Error('location');
        if(map){last=null;map.setCenter({lat:center.latitude,lng:center.longitude});map.setZoom(12);}else{void search(center,25);await startMap(center);}
      }catch{if(alive()&&attempt())status.textContent='Set a browsing area in Discover, then try again.';}finally{if(alive()&&sequence===locationSeq){locate.disabled=false;locating=false;if(map)queueMap();}}
    },'primary');
    // Known metros resolve offline. Do not use a paid geocoder for text search.
    const citySearch=button('Search city',()=>{
      const center=findCity(city.value);
      if(!center){status.textContent='Choose a listed metro area, use your browsing area, or move the map.';return;}
      locationSeq++;locating=false;locate.disabled=false;metro.value=center.name;jump(center);
    });
    city.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();citySearch.click();}});
    body.append(locate,metro,city,citySearch,mapHost,status,selected,cards);
    const refresh=button('Refresh offers',()=>{if(last){const {latitude,longitude,miles}=last;catalog.clear();void search({latitude,longitude},miles);}});
    body.append(refresh);
    // Load the saved browsing area immediately, without requesting GPS or paying for geocoding.
    if(typeof currentTableScoreCoords==='function'){
      try{const saved=currentTableScoreCoords();if(validPoint(saved))jump(saved,25);}catch{}
    }
    cleanup=()=>{request.cancel();catalog.clear();clearTimeout(debounce);clearInterval(mapWatch);idleListener?.remove();clearMarkers();map?.dispose?.();map=null;};
  }
  root.TableRecProFeatures=Object.freeze({open});
  document.addEventListener('DOMContentLoaded',()=>{
    if(!config.showEntry)return;
    const discover=document.getElementById('locationCard');
    if(discover&&config.features.happyHour){const c=section('Happy Hour Locator',[el('p','muted','Find published specials near you.'),button('Explore Happy Hours',()=>open('happyHour'),'primary')]);discover.after(c);}
    const toolbar=document.querySelector('#whereToEatModal .tr-modal-scroll');
    if(toolbar&&config.features.cookAtHome){const c=section('Cooking tonight?',[button('Cook at Home',()=>{if(typeof closeWhereToEat==='function')closeWhereToEat();open('cookAtHome');})]);toolbar.prepend(c);}
    let active=owner();dbClient()?.auth.onAuthStateChange((_event,session)=>{const next=session?.user?.id||null;if(next!==active){active=next;close();}});
  });
})(typeof window!=='undefined'?window:globalThis);

