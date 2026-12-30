import {inspectWebsite} from './website.mjs';
const origins=new Set(['capacitor://localhost','https://localhost','http://localhost']);
// Existing SQL accepts two signed four-digit integers. Reserve disjoint
// namespaces for coarse/fine tiles without changing budgets or schema.
export function viewportTile(body){
 const {latitude,longitude,south,west,north,east}=body||{};
 if(!body||Object.keys(body).length!==6||![latitude,longitude,south,west,north,east].every(Number.isFinite)||south<18||north>72||west< -180||east> -60||north<=south||east<=west||north-south>.5||east-west>.6||latitude<south||latitude>=north||longitude<west||longitude>=east)return null;
 const scale=Math.max(north-south,east-west)<=.035?100:20;
 const row=Math.floor((latitude-18)*scale+1e-8),col=Math.floor((longitude+180)*scale+1e-8);
 const flat=row*(120*scale+1)+col;
 const key=(scale===100?1000:8000)+Math.floor(flat/10000)+':'+flat%10000;
 return {key,low:{latitude:18+row/scale,longitude:-180+col/scale},high:{latitude:18+(row+1)/scale,longitude:-180+(col+1)/scale}};
}
export function createHandler({env=k=>Deno.env.get(k),fetcher=fetch,inspect=inspectWebsite}={}){return async req=>{
 const origin=req.headers.get('origin'),headers={'Content-Type':'application/json','Cache-Control':'no-store','Access-Control-Allow-Headers':'authorization,apikey,content-type,x-client-info','Access-Control-Allow-Methods':'POST, OPTIONS','Vary':'Origin'};
 if(origins.has(origin))headers['Access-Control-Allow-Origin']=origin;
 const reply=(status,body)=>new Response(JSON.stringify(body),{status,headers});
 if(origin&&!origins.has(origin))return reply(403,{error:'Origin not allowed'});
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
 if(req.method!=='POST')return reply(405,{error:'POST required'});
 const auth=req.headers.get('authorization')||'';
 if(!/^Bearer .+$/i.test(auth))return reply(401,{error:'Sign in required'});
 try{
  const raw=await req.text();if(raw.length>1024)return reply(413,{error:'Request too large'});
  let body;try{body=JSON.parse(raw);}catch{return reply(400,{error:'Invalid search'});}
  const {latitude,longitude}=body||{};
  const tile=viewportTile(body),legacy=body&&Object.keys(body).length===2;
  if(!body||(!legacy&&!tile)||!Number.isFinite(latitude)||!Number.isFinite(longitude)||latitude<18||latitude>72||longitude<-180||longitude>-60)return reply(400,{error:'Choose a US city or neighborhood'});
  const base=env('SUPABASE_URL'),service=env('SUPABASE_SERVICE_ROLE_KEY'),google=env('GOOGLE_PLACES_API_KEY');
  if(!base||!service||!google)return reply(503,{error:'Discovery unavailable'});
  const call=(path,options={})=>fetcher(base+path,{...options,signal:AbortSignal.timeout(8000)});
  const admin={apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json'};
  const ur=await call('/auth/v1/user',{headers:{apikey:service,Authorization:auth}});
  if(!ur.ok)return reply(401,{error:'Sign in required'});
  const user=await ur.json();
  if(!user.id||user.is_anonymous)return reply(403,{error:'Founder access required'});
  const owner=await call('/rest/v1/founder_control_access?user_id=eq.'+encodeURIComponent(user.id)+'&select=user_id',{headers:admin});
  if(!owner.ok||!(await owner.json()).some(x=>x.user_id===user.id))return reply(403,{error:'Founder access required'});
  const pro=await call('/rest/v1/rpc/has_tablerec_pro',{method:'POST',headers:{...admin,Authorization:auth},body:'{}'});
  if(!pro.ok||await pro.json()!==true)return reply(403,{error:'Pro access required'});
  const latCell=Math.round(latitude*10),lonCell=Math.round(longitude*10),cell=tile?.key||latCell+':'+lonCell;
  if(tile){
   const recent=await call('/rest/v1/happy_hour_private_pilot_cells_v12?cell=eq.'+encodeURIComponent(cell)+'&select=reserved_at',{headers:admin});
   if(recent.ok&&(await recent.json()).some(x=>Date.parse(x.reserved_at)>Date.now()-86400000))return reply(200,{status:'recently_checked',results:[],venues_checked:0});
  }
  const reservation=await call('/rest/v1/rpc/reserve_happy_private_pilot_request_v12',{method:'POST',headers:admin,body:JSON.stringify({p_user_id:user.id,p_cell:cell})});
  if(!reservation.ok||await reservation.json()!==true)return reply(429,{error:'Search paused, budget reached, or this neighborhood was checked in the last 24 hours. Saved specials remain available.'});
  // No retries, pagination or paid detail lookups. Do not store Google content in the database.
  const center={latitude:latCell/10,longitude:lonCell/10},radius=10000;
  const places=await fetcher('https://places.googleapis.com/v1/places:searchText',{method:'POST',headers:{'Content-Type':'application/json','X-Goog-Api-Key':google,'X-Goog-FieldMask':'places.id,places.displayName,places.formattedAddress,places.location,places.websiteUri,places.businessStatus,places.attributions'},body:JSON.stringify({textQuery:'restaurants and bars with happy hour',pageSize:20,...(tile?{locationRestriction:{rectangle:{low:tile.low,high:tile.high}}}:{locationBias:{circle:{center,radius}}})}),signal:AbortSignal.timeout(10000)});
  if(!places.ok)return reply(502,{error:'Provider unavailable. No automatic retry.'});
  const data=await places.json();
  const seen=new Set(),candidates=(data.places||[]).filter(p=>p.id&&p.websiteUri&&p.businessStatus==='OPERATIONAL'&&p.location&&(tile?p.location.latitude>=tile.low.latitude&&p.location.latitude<=tile.high.latitude&&p.location.longitude>=tile.low.longitude&&p.location.longitude<=tile.high.longitude:Math.abs(p.location.latitude-center.latitude)<.095&&Math.abs(p.location.longitude-center.longitude)<.16)&&!seen.has(p.id)&&seen.add(p.id)).slice(0,tile?20:12);
  const results=[];let next=0,deadline=Date.now()+40000;
  const summary=()=>({results,venues_checked:next,attribution:'Venue information: Google Maps. Specials: linked restaurant websites.'});
  let emit=()=>{},cancelled=false;
  async function worker(){while(!cancelled&&next<candidates.length&&Date.now()<deadline){const p=candidates[next++];try{
   const report=await inspect(p);
   if(report.status==='published'&&report.source_url&&report.excerpt){results.push({place_id:p.id,name:p.displayName?.text||'Restaurant',address:p.formattedAddress||'',latitude:p.location.latitude,longitude:p.location.longitude,attributions:p.attributions||[],excerpt:report.excerpt,source_url:report.source_url});emit({row:results.at(-1)});}
  }catch{}}}
  const run=()=>Promise.all(Array.from({length:Math.min(tile?5:4,candidates.length)},worker));
  if(req.headers.get('accept')==='text/event-stream'){
   const encoder=new TextEncoder();
   const stream=new ReadableStream({
    async start(controller){
     emit=value=>{if(!cancelled)controller.enqueue(encoder.encode('data: '+JSON.stringify(value)+'\n\n'));};
     emit({started:true});
     await run();
     if(!cancelled){emit({done:summary()});controller.close();}
    },
    cancel(){cancelled=true;}
   });
   return new Response(stream,{headers:{...headers,'Content-Type':'text/event-stream','X-Accel-Buffering':'no'}});
  }
  await run();
  return reply(200,summary());
 }catch{return reply(503,{error:'Discovery unavailable. No automatic retry.'});}
};}
