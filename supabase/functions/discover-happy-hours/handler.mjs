import {createPlacesGate,restPlacesReserve} from "../_shared/google-places-control.mjs";
import {inspectWebsite} from './website.mjs';

const origins=new Set(['https://tablerec.co','https://www.tablerec.co','https://ryanantjohnson.github.io','capacitor://localhost','https://localhost','http://localhost']);
const hash=async s=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)))].map(n=>n.toString(16).padStart(2,'0')).join('');
const point=p=>p&&Number.isFinite(p.latitude)&&Number.isFinite(p.longitude)&&Math.abs(p.latitude)<=90&&Math.abs(p.longitude)<=180;
export function withinRadius(p,c,r){if(!point(p)||!point(c))return false;const rad=n=>n*Math.PI/180,dLat=rad(p.latitude-c.latitude),dLon=rad(p.longitude-c.longitude),a=Math.sin(dLat/2)**2+Math.cos(rad(c.latitude))*Math.cos(rad(p.latitude))*Math.sin(dLon/2)**2;return Number.isFinite(a)&&6371000*2*Math.asin(Math.sqrt(Math.min(1,a)))<=r;}
export function validBounds(b){return b&&Object.keys(b).length===4&&['north','south','east','west'].every(k=>typeof b[k]==='number'&&Number.isFinite(b[k]))&&b.north<=85&&b.south>=-85&&b.west>=-180&&b.east<=180&&b.north>b.south&&b.east>b.west&&b.north-b.south<=2&&b.east-b.west<=3;}
export function searchSections(b){const lat=(b.north+b.south)/2,lon=(b.east+b.west)/2;return [{north:b.north,south:lat,west:b.west,east:lon},{north:b.north,south:lat,west:lon,east:b.east},{north:lat,south:b.south,west:b.west,east:lon},{north:lat,south:b.south,west:lon,east:b.east}];}
const inside=(p,b)=>point(p)&&p.latitude>=b.south&&p.latitude<=b.north&&p.longitude>=b.west&&p.longitude<=b.east;
const messageFor=code=>code==='monthly_limit_or_paused'?'Happy Hour discovery is paused or its monthly request limit was reached. Saved current specials remain available.':code==='hourly_limit'?'Discovery is busy. Existing sourced specials remain available; try later.':'New Happy Hour discovery is temporarily limited. Existing sourced specials remain available.';
const websiteUrl=value=>{try{const u=new URL(value);return (u.protocol==='https:'||u.protocol==='http:')&&!u.username&&!u.password?u.href:null;}catch{return null;}};

export function createHandler({env=k=>Deno.env.get(k),fetcher=fetch,inspect=inspectWebsite}={}){
 // Cache in-flight work within a runtime. The database cache remains shared across runtimes.
 const pendingAreas=new Map(),pendingReports=new Map();
 async function coalesce(map,key,work){
  if(map.has(key))return map.get(key);
  const pending=Promise.resolve().then(work);map.set(key,pending);
  try{return await pending;}finally{if(map.get(key)===pending)map.delete(key);}
 }
 return async req=>{
 const origin=req.headers.get('origin'),headers={'Content-Type':'application/json','Cache-Control':'no-store','Access-Control-Allow-Headers':'authorization,apikey,content-type,x-client-info','Access-Control-Allow-Methods':'POST, OPTIONS','Vary':'Origin'};
 if(origins.has(origin))headers['Access-Control-Allow-Origin']=origin;const reply=(status,body)=>new Response(JSON.stringify(body),{status,headers});
 if(origin&&!origins.has(origin))return reply(403,{error:'Origin not allowed'});if(req.method==='OPTIONS')return new Response(null,{status:204,headers});if(req.method!=='POST')return reply(405,{error:'POST required'});
 const auth=req.headers.get('authorization')||'';if(!/^Bearer .+$/i.test(auth))return reply(401,{error:'Sign in required'});
 try{
  const raw=await req.text();if(raw.length>1024)return reply(413,{error:'Request too large'});let body;try{body=JSON.parse(raw);}catch{return reply(400,{error:'Invalid request'});}
  if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).some(k=>!['latitude','longitude','radius','cursor','bounds'].includes(k)))return reply(400,{error:'Invalid search'});
  if(body.bounds!==undefined&&!validBounds(body.bounds))return reply(400,{error:'Zoom in to a city or metro area, then search again'});
  const bounds=body.bounds?{north:body.bounds.north,south:body.bounds.south,west:body.bounds.west,east:body.bounds.east}:undefined;
  const cap=bounds?60:20;
  const {latitude,longitude}=body,radius=body.radius??5000,cursor=body.cursor??0;
  if(!point({latitude,longitude})||!Number.isFinite(radius)||radius<500||radius>15000||!Number.isInteger(cursor)||cursor<0||cursor>cap-4||cursor%4)return reply(400,{error:'Zoom in to search an area up to 15 km around the map center'});
  const base=env('SUPABASE_URL'),service=env('SUPABASE_SERVICE_ROLE_KEY'),google=env('GOOGLE_PLACES_API_KEY');if(!base||!service||!google)return reply(503,{error:'Discovery is unavailable'});
  const call=(path,options={})=>fetcher(base+path,{...options,signal:AbortSignal.timeout(10000)});
  const userResponse=await call('/auth/v1/user',{headers:{apikey:service,Authorization:auth}});if(!userResponse.ok)return reply(401,{error:'Sign in required'});const user=await userResponse.json();if(!user.id||user.is_anonymous)return reply(403,{error:'Sign in required'});
  const pro=await call('/rest/v1/rpc/has_tablerec_pro',{method:'POST',headers:{apikey:service,Authorization:auth,'Content-Type':'application/json'},body:'{}'});if(!pro.ok)return reply(503,{error:'Unable to check membership'});if(await pro.json()!==true)return reply(403,{error:'Pro access required'});
  const rpc=async(name,payload)=>{const r=await call('/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json'},body:JSON.stringify(payload)});if(!r.ok)throw Error('Storage unavailable');const text=await r.text();return text?JSON.parse(text):null;};
  const limit=async(limiter,caller,amount,seconds)=>{const r=await rpc('consume_edge_rate_limit',{p_limiter:limiter,p_caller_hash:await hash(caller),p_limit:amount,p_window_seconds:seconds});return (Array.isArray(r)?r[0]:r)?.allowed===true;};
  if(!await limit('happy-discovery-user',user.id,18,60))return reply(429,{error:'Please wait a minute before checking more venues',code:'user_rate_limit'});
  const center={latitude:Math.round(latitude*10000)/10000,longitude:Math.round(longitude*10000)/10000};
  // Identical viewports share a cache even if the map reports a slightly different center or property order.
  const areaKey=await hash('hh-discovery-v5:'+JSON.stringify(bounds?{bounds}:{center,radius}));
  let cached=await rpc('get_edge_cache',{p_cache_key:areaKey});
  if(!cached?.venues&&cursor!==0)return reply(409,{error:'This map search expired. Refresh the area to start again.',code:'search_expired'});
  if(!cached?.venues){
   cached=await coalesce(pendingAreas,areaKey,async()=>{
    const existing=await rpc('get_edge_cache',{p_cache_key:areaKey});if(existing?.venues)return existing;
    // Run independent quadrants concurrently for faster first results. No additional quadrants or pages.
    const sections=bounds?searchSections(bounds):[null];
    async function searchSection(section){
     try{
      const location=section?{locationRestriction:{rectangle:{low:{latitude:section.south,longitude:section.west},high:{latitude:section.north,longitude:section.east}}}}:{locationBias:{circle:{center,radius}}};
      for(let attempt=0;attempt<2;attempt++){
       if(!await limit('happy-discovery-provider','tablerec-global-provider-budget',100,3600))return {denied:'hourly_limit'};
       // Both the Happy Hour monthly/pause control and the general Places guard must allow each new request.
       // A missing control fails closed; cached results never spend a reservation.
       if(await rpc('reserve_happy_staging_monthly_request',{})!==true)return {denied:'monthly_limit_or_paused'};
       const gate=createPlacesGate({reserve:restPlacesReserve({url:base,service,fetcher}),checkPriority:async()=>true,fetcher});
       const r=await gate.fetch('https://places.googleapis.com/v1/places:searchText',{method:'POST',headers:{'Content-Type':'application/json','X-Goog-Api-Key':google,'X-Goog-FieldMask':'places.id,places.displayName,places.formattedAddress,places.location,places.websiteUri,places.businessStatus,places.attributions'},body:JSON.stringify({textQuery:'happy hour',pageSize:20,...location}),signal:AbortSignal.timeout(12000)});
       if(gate.denied)return {denied:'google_places_'+gate.denied};
       if(!r.ok){if(r.status>=500&&attempt===0)continue;return {failed:true};}
       const places=(await r.json()).places||[];
       if(!Array.isArray(places))return {failed:true};
       return {venues:places.filter(p=>p.businessStatus==='OPERATIONAL'&&typeof p.id==='string'&&p.id&&(bounds?inside(p.location,section):withinRadius(p.location,center,radius)))};
      }
      return {failed:true};
     }catch{return {failed:true};}
    }
    const groups=await Promise.all(sections.map(searchSection));
    const successes=groups.filter(g=>Array.isArray(g.venues)),failedSections=groups.length-successes.length;
    const denied=groups.find(g=>g.denied)?.denied;
    if(!successes.length)return {error:denied||'provider_unavailable',status:denied?(denied.startsWith('google_places_')?503:429):502};
    const seen=new Set(),venues=[];
    // First interleave geographic quadrants, then prefer candidates with official websites using a stable sort.
    for(let i=0;i<20;i++)for(const group of successes){const p=group.venues[i];if(p&&!seen.has(p.id)&&venues.length<cap){seen.add(p.id);venues.push(p);}}
    venues.sort((a,b)=>Number(!!websiteUrl(b.websiteUri))-Number(!!websiteUrl(a.websiteUri)));
    const result={venues,failed_sections:failedSections,search_pause:denied||null};
    await rpc('set_edge_cache',{p_cache_key:areaKey,p_payload:result,p_ttl_seconds:failedSections?90:600});
    return result;
   });
  }
  if(cached.error)return reply(cached.status,{error:cached.error==='provider_unavailable'?'Happy Hour search is temporarily unavailable. Please try again; this does not mean the area has no specials.':messageFor(cached.error),code:cached.error});
  const {venues}=cached,failedSections=cached.failed_sections||0;
  const results=await Promise.all(venues.slice(cursor,cursor+4).map(async p=>{
   const baseResult={place_id:p.id,name:p.displayName?.text||'Venue',address:p.formattedAddress||'',latitude:p.location.latitude,longitude:p.location.longitude,attributions:p.attributions||[],website_url:websiteUrl(p.websiteUri)};
   try{
    const key=await hash('hh-website-v3-day-time-deal:'+p.id+':'+p.websiteUri+':'+p.formattedAddress);
    const report=await coalesce(pendingReports,key,async()=>{
     const previous=await rpc('get_edge_cache',{p_cache_key:key});
     if(previous&&Date.parse(previous.valid_until)>Date.now())return previous;
     const checked=baseResult.website_url?await inspect(p):{status:'no_website',reason:'No official website supplied by the venue listing'};
     const ttl=['unreadable','partial','unconfirmed'].includes(checked.status)?300:21600;
     const fresh={...checked,checked_at:new Date().toISOString(),valid_until:new Date(Date.now()+ttl*1000).toISOString()};
     await rpc('set_edge_cache',{p_cache_key:key,p_payload:fresh,p_ttl_seconds:ttl});return fresh;
    });
    return {...baseResult,...report};
   }catch{return {...baseResult,status:'unconfirmed',reason:'Temporary website verification failure'};}
  }));
  return reply(200,{results,partial:failedSections>0,failed_sections:failedSections,search_pause:cached.search_pause||null,venues_found:venues.length,checked_from:cursor,checked_to:Math.min(cursor+4,venues.length),next_cursor:cursor+4<venues.length?cursor+4:null,limited:venues.length===cap,search_limit:cap,radius,attribution:'Venue information: Google Maps. Specials: linked venue websites.',coverage:'Checks up to '+cap+' venues in batches of four. Website text only; PDFs, images, social pages and blocked sites may remain unconfirmed. This is not an exhaustive search.'});
 }catch{return reply(503,{error:'Discovery could not finish. Your existing specials are still available'});}
 };
}
