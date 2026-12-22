import {createPlacesGate,restPlacesReserve,checkPlacesPriority,PLACES_CONTROL_MESSAGE} from "../_shared/google-places-control.mjs";
import {inspectWebsite} from './website.mjs';
import {inspectDining} from './dining.mjs';
export function withinRadius(p,c,r){const rad=n=>n*Math.PI/180,dLat=rad(p.latitude-c.latitude),dLon=rad(p.longitude-c.longitude),a=Math.sin(dLat/2)**2+Math.cos(rad(c.latitude))*Math.cos(rad(p.latitude))*Math.sin(dLon/2)**2;return Number.isFinite(a)&&6371000*2*Math.asin(Math.sqrt(Math.min(1,a)))<=r;}
export function validBounds(b){return b&&Object.keys(b).length===4&&['north','south','east','west'].every(k=>typeof b[k]==='number'&&Number.isFinite(b[k]))&&b.north<=85&&b.south>=-85&&b.west>=-180&&b.east<=180&&b.north>b.south&&b.east>b.west&&b.north-b.south<=2&&b.east-b.west<=3;}
export function searchSections(b){const out=[];for(let row=0;row<3;row++)for(let col=0;col<3;col++){const south=b.south+(b.north-b.south)*row/3,north=b.south+(b.north-b.south)*(row+1)/3,west=b.west+(b.east-b.west)*col/3,east=b.west+(b.east-b.west)*(col+1)/3;out.push({north,south,west,east});}return out;}
const inside=(p,b)=>p.latitude>=b.south&&p.latitude<=b.north&&p.longitude>=b.west&&p.longitude<=b.east;
const pendingAreas=new Map();
const origins=new Set(['https://tablerec.co','https://www.tablerec.co','https://ryanantjohnson.github.io','capacitor://localhost','https://localhost','http://localhost']);
const hash=async s=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)))].map(n=>n.toString(16).padStart(2,'0')).join('');
export function createHandler({env=k=>Deno.env.get(k),fetcher=fetch,inspect=inspectWebsite,dining=inspectDining}={}){return async req=>{
 const origin=req.headers.get('origin'),headers={'Content-Type':'application/json','Cache-Control':'no-store','Access-Control-Allow-Headers':'authorization,apikey,content-type,x-client-info','Access-Control-Allow-Methods':'POST, OPTIONS','Vary':'Origin'};
 if(origins.has(origin))headers['Access-Control-Allow-Origin']=origin;const reply=(status,body)=>new Response(JSON.stringify(body),{status,headers});
 if(origin&&!origins.has(origin))return reply(403,{error:'Origin not allowed'});if(req.method==='OPTIONS')return new Response(null,{status:204,headers});if(req.method!=='POST')return reply(405,{error:'POST required'});
 const auth=req.headers.get('authorization')||'';if(!/^Bearer .+$/i.test(auth))return reply(401,{error:'Sign in required'});
 try{
  const raw=await req.text();if(raw.length>1024)return reply(413,{error:'Request too large'});let body;try{body=JSON.parse(raw);}catch{return reply(400,{error:'Invalid request'});}
  const diningRequest=body?.mode==='dining';
  if(diningRequest&&(!/^[A-Za-z0-9_-]{1,255}$/.test(body.place_id||'')||typeof body.place_id!=='string'||Object.keys(body).some(k=>!['mode','place_id'].includes(k))))return reply(400,{error:'Valid Place ID required'});
  if(!body||!diningRequest&&Object.keys(body).some(k=>!['latitude','longitude','radius','cursor','bounds'].includes(k)))return reply(400,{error:'Invalid search'});
  const bounds=body.bounds ? {north:body.bounds.north,south:body.bounds.south,east:body.bounds.east,west:body.bounds.west} : body.bounds;if(bounds!==undefined&&!validBounds(body.bounds))return reply(400,{error:'Zoom in to a city or metro area, then search again'});
  const cap=bounds?180:20;
  const {latitude,longitude}=body,radius=body.radius??5000,cursor=body.cursor??0;
  if(!diningRequest&&(typeof latitude!=='number'||!Number.isFinite(latitude)||Math.abs(latitude)>90||typeof longitude!=='number'||!Number.isFinite(longitude)||Math.abs(longitude)>180||!Number.isFinite(radius)||radius<500||radius>15000||!Number.isInteger(cursor)||cursor<0||cursor>cap-4||cursor%4))return reply(400,{error:'Zoom in to search an area up to 15 km around the map center'});
  const base=env('SUPABASE_URL'),service=env('SUPABASE_SERVICE_ROLE_KEY'),google=env('GOOGLE_PLACES_API_KEY');if(!base||!service||!google)return reply(503,{error:'Discovery is unavailable'});
  const call=(path,options={})=>fetcher(base+path,{...options,signal:AbortSignal.timeout(10000)});
  const [userResponse,pro]=await Promise.all([call('/auth/v1/user',{headers:{apikey:service,Authorization:auth}}),call('/rest/v1/rpc/has_tablerec_pro',{method:'POST',headers:{apikey:service,Authorization:auth,'Content-Type':'application/json'},body:'{}'})]);if(!userResponse.ok)return reply(401,{error:'Sign in required'});const user=await userResponse.json();if(!user.id||user.is_anonymous)return reply(403,{error:'Sign in required'});
  if(!pro.ok)return reply(503,{error:'Unable to check membership'});if(await pro.json()!==true)return reply(403,{error:'Pro access required'});
  const placesGate=createPlacesGate({reserve:restPlacesReserve({url:base,service,fetcher}),checkPriority:async()=>true,fetcher});
  const rpc=async(name,payload)=>{const r=await call('/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json'},body:JSON.stringify(payload)});if(!r.ok)throw Error('Storage unavailable');const text=await r.text();return text?JSON.parse(text):null;};
  const limiter=async(name,caller,amount,seconds)=>{
   const r=await rpc('consume_edge_rate_limit',{p_limiter:name,p_caller_hash:await hash(caller),p_limit:amount,p_window_seconds:seconds});
   return Array.isArray(r)?r[0]:r;
  };
  const limit=async(...args)=>(await limiter(...args))?.allowed===true;
  const rateDelay=(rate,otherwise)=>Math.max(1,Math.ceil((Date.parse(rate?.reset_at)-Date.now())/1000)||otherwise);
  let controlLookup;
  const reserveProvider=async()=>{
   const rate=await limiter('happy-discovery-provider','tablerec-global-provider-budget',100,3600);
   if(rate?.allowed!==true)return {code:'provider_hourly_limit',error:'The shared hourly discovery limit was reached. Search will resume when it resets.',retry_after_seconds:rateDelay(rate,60)};
   if(await rpc('reserve_happy_staging_monthly_request',{})===true)return null;
   controlLookup??=call('/rest/v1/happy_hour_provider_control_v12?singleton=eq.true&select=paused',{headers:{apikey:service,Authorization:'Bearer '+service}})
    .then(async response=>{if(!response.ok)return null;const paused=(await response.json())[0]?.paused;return typeof paused==='boolean'?!paused:null;}).catch(()=>null);
   const enabled=await controlLookup;
   return enabled===false?{code:'discovery_disabled',error:'Paid discovery is paused. Saved specials remain available.'}:
    enabled===true?{code:'provider_monthly_limit',error:'The monthly discovery limit was reached. Saved specials remain available.'}:
    {code:'reservation_unavailable',error:'Discovery reservations are currently unavailable.'};
  };
  if(diningRequest){
   if(!await limit('dining-evidence-user',user.id,12,60))return reply(429,{error:'Please wait before checking another menu'});
   const cacheKey=await hash('dining-evidence-v2:'+body.place_id);
   const cachedReport=await rpc('get_edge_cache',{p_cache_key:cacheKey});
   if(cachedReport)return reply(200,cachedReport);
   if(await reserveProvider())return reply(429,{error:'Menu lookups are temporarily paused'});
   const response=await placesGate.fetch('https://places.googleapis.com/v1/places/'+encodeURIComponent(body.place_id),{
    headers:{'X-Goog-Api-Key':google,'X-Goog-FieldMask':'id,formattedAddress,websiteUri,types,businessStatus'},
    signal:AbortSignal.timeout(10000)
   });
   if(placesGate.denied)return reply(503,{error:'New menu lookups are temporarily limited.',code:'google_places_'+placesGate.denied});
   if(!response.ok)return reply(502,{error:'Could not verify this location.'});
   const place=await response.json();
   if(place.id!==body.place_id||place.businessStatus!=='OPERATIONAL'||!place.types?.some(type=>type==='restaurant'||type==='cafe'||type.endsWith('_restaurant')))return reply(404,{error:'Restaurant location unavailable'});
   const evidence=await dining(place);
   const report={...evidence,place_id:place.id,checked_at:new Date().toISOString()};
   await rpc('set_edge_cache',{p_cache_key:cacheKey,p_payload:report,p_ttl_seconds:['unreadable','partial'].includes(report.status)?300:21600});
   return reply(200,report);
  }
  const userRate=await limiter('happy-discovery-user',user.id,60,60);
  if(userRate?.allowed!==true)return reply(429,{code:'user_rate_limit',error:'Too many venue checks. Search will resume shortly.',retry_after_seconds:rateDelay(userRate,60)});
  const center={latitude:Math.round(latitude*10000)/10000,longitude:Math.round(longitude*10000)/10000};
  const areaKey=await hash('hh-discovery-v14:'+JSON.stringify({...(bounds?{bounds}:{...center,radius})}));let cached=await rpc('get_edge_cache',{p_cache_key:areaKey}),venues=cached?.venues,failedSections=cached?.failed_sections||0,searchPause=cached?.search_pause||null;
  if(!venues){
   if(pendingAreas.has(areaKey)){await pendingAreas.get(areaKey);cached=await rpc('get_edge_cache',{p_cache_key:areaKey});venues=cached?.venues;failedSections=cached?.failed_sections||0;searchPause=cached?.search_pause||null;if(!venues)return reply(503,{error:'Discovery is temporarily unavailable'});}
  }
  if(!venues&&cursor>0)return reply(409,{error:'This venue list expired. Refresh the map to start a new search.'});
  if(!venues){
   let release;const pending=new Promise(resolve=>{release=resolve;});pendingAreas.set(areaKey,pending);
   try{
   const sections=bounds?searchSections(bounds):[null],groups=[];
   // Fetch independent map sections concurrently, but cap active provider requests.
   // Rate budget is consumed before each request, including retries.
   const tasks=sections.map(section=>({section}));
   let successful=0,budgetStop=null;
   async function fetchProviderPage(task,index){
    const denial=await reserveProvider();if(denial){budgetStop=denial;return;}
    const {section,token}=task;
    const location=section?{locationRestriction:{rectangle:{low:{latitude:section.south,longitude:section.west},high:{latitude:section.north,longitude:section.east}}}}:{locationBias:{circle:{center,radius}}};
    const r=await placesGate.fetch('https://places.googleapis.com/v1/places:searchText',{method:'POST',headers:{'Content-Type':'application/json','X-Goog-Api-Key':google,'X-Goog-FieldMask':'nextPageToken,places.id,places.displayName,places.formattedAddress,places.location,places.websiteUri,places.businessStatus,places.attributions'},body:JSON.stringify({textQuery:'happy hour',pageSize:20,...location,...(token?{pageToken:token}:{})}),signal:AbortSignal.timeout(8000)});
    if(placesGate.denied){budgetStop={code:'google_places_'+placesGate.denied,error:'New Happy Hour discovery is temporarily limited. Existing sourced specials remain available.'};return;}
    if(!r.ok)throw Error('Provider unavailable');
    const data=await r.json(),places=data.places||[];
    if(!Array.isArray(places))throw Error('Invalid venue response');
    successful++;
    groups[index]??=[];
    groups[index].push(...places.filter(p=>p.businessStatus==='OPERATIONAL'&&p.id&&p.location&&(bounds?inside(p.location,bounds):withinRadius(p.location,center,radius))));
    task.token=data.nextPageToken;
   }
   async function runPhase(indices){
    let next=0;
    async function worker(){
     while(next<indices.length&&!budgetStop&&!req.signal.aborted){
      const index=indices[next++];
      try{await fetchProviderPage(tasks[index],index);}catch{failedSections++;tasks[index].token=null;}
     }
    }
    await Promise.all(Array.from({length:Math.min(5,indices.length)},worker));
   }
   // Spend the first-page budget across the entire map before deepening dense sections.
   await runPhase(tasks.map((_,index)=>index));
   if(bounds&&new Set(groups.flatMap(group=>group.map(p=>p.id))).size<cap){
    await runPhase(tasks.flatMap((task,index)=>task.token?[index]:[]));
   }
   if(req.signal.aborted)return reply(499,{code:'search_cancelled',error:'The map search was cancelled.'});
   if(!successful&&budgetStop)return reply(429,budgetStop);
   if(budgetStop){failedSections++;searchPause=budgetStop;}
   if(!groups.length)return reply(502,{code:'provider_unavailable',error:'Happy Hour search is temporarily unavailable. Please try again; this does not mean the area has no specials.'});
   // Interleave sections so dense neighborhoods cannot crowd out the rest of the map.
   const seen=new Set();venues=[];for(let i=0;i<40;i++)for(const group of groups){const p=group?.[i];if(p&&!seen.has(p.id)&&venues.length<cap){seen.add(p.id);venues.push(p);}}
   // Preserve section order within each group, but check inspectable listings first.
   venues.sort((a,b)=>Number(!!b.websiteUri)-Number(!!a.websiteUri));
   await rpc('set_edge_cache',{p_cache_key:areaKey,p_payload:{venues,failed_sections:failedSections,search_pause:searchPause},p_ttl_seconds:failedSections?90:600});
   }finally{pendingAreas.delete(areaKey);release();}
  }
  const results=(await Promise.all(venues.slice(cursor,cursor+4).map(async p=>{try{
   const key=await hash('hh-website-v3:'+p.id+':'+p.websiteUri+':'+p.formattedAddress);let report=await rpc('get_edge_cache',{p_cache_key:key});
   if(!report){const checked= p.websiteUri?await inspect(p):{status:'no_website',reason:'No official website supplied by the venue listing'};report={...checked,checked_at:new Date().toISOString(),valid_until:new Date(Date.now()+6*3600000).toISOString()};await rpc('set_edge_cache',{p_cache_key:key,p_payload:report,p_ttl_seconds:21600});}
   return {place_id:p.id,name:p.displayName?.text||'Venue',address:p.formattedAddress||'',latitude:p.location.latitude,longitude:p.location.longitude,attributions:p.attributions||[],...report};
  }catch{return {place_id:p.id,name:p.displayName?.text||'Venue',status:'unconfirmed',reason:'Temporary website verification failure'};}}))).filter(Boolean);
  return reply(200,{results,search_pause:searchPause,partial:failedSections>0,failed_sections:failedSections,venues_found:venues.length,checked_from:cursor,checked_to:Math.min(cursor+4,venues.length),next_cursor:cursor+4<venues.length?cursor+4:null,limited:venues.length===cap,search_limit:cap,radius,attribution:'Venue information: Google Maps. Specials: linked venue websites.',coverage:'Checks up to ' + cap + ' venues in batches of four. Website text only; PDFs, images, social pages and blocked sites may remain unconfirmed. This is not an exhaustive search.'});
 }catch{return reply(503,{error:'Discovery could not finish. Your existing specials are still available'});}
};}

