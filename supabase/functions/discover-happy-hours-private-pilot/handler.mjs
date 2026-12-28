import {inspectWebsite} from './website.mjs';
const origins=new Set(['capacitor://localhost','https://localhost','http://localhost']);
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
  if(!body||Object.keys(body).length!==2||!Number.isFinite(latitude)||!Number.isFinite(longitude)||latitude<18||latitude>72||longitude<-180||longitude>-60)return reply(400,{error:'Choose a US city or neighborhood'});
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
  const latCell=Math.round(latitude*10),lonCell=Math.round(longitude*10),cell=latCell+':'+lonCell;
  const reservation=await call('/rest/v1/rpc/reserve_happy_private_pilot_request_v12',{method:'POST',headers:admin,body:JSON.stringify({p_user_id:user.id,p_cell:cell})});
  if(!reservation.ok||await reservation.json()!==true)return reply(429,{error:'Search paused, budget reached, or this neighborhood was checked in the last 24 hours. Saved specials remain available.'});
  // No retries, pagination or paid detail lookups. Do not store Google content in the database.
  const center={latitude:latCell/10,longitude:lonCell/10},radius=10000;
  const places=await fetcher('https://places.googleapis.com/v1/places:searchText',{method:'POST',headers:{'Content-Type':'application/json','X-Goog-Api-Key':google,'X-Goog-FieldMask':'places.id,places.displayName,places.formattedAddress,places.location,places.websiteUri,places.businessStatus,places.attributions'},body:JSON.stringify({textQuery:'restaurants and bars with happy hour',pageSize:20,locationBias:{circle:{center,radius}}}),signal:AbortSignal.timeout(10000)});
  if(!places.ok)return reply(502,{error:'Provider unavailable. No automatic retry.'});
  const data=await places.json();
  const seen=new Set(),candidates=(data.places||[]).filter(p=>p.id&&p.websiteUri&&p.businessStatus==='OPERATIONAL'&&p.location&&Math.abs(p.location.latitude-center.latitude)<.095&&Math.abs(p.location.longitude-center.longitude)<.16&&!seen.has(p.id)&&seen.add(p.id)).slice(0,12);
  const results=[];let next=0,deadline=Date.now()+40000;
  async function worker(){while(next<candidates.length&&Date.now()<deadline){const p=candidates[next++];try{
   const report=await inspect(p);
   if(report.status==='published'&&report.source_url&&report.excerpt)results.push({place_id:p.id,name:p.displayName?.text||'Restaurant',address:p.formattedAddress||'',latitude:p.location.latitude,longitude:p.location.longitude,attributions:p.attributions||[],excerpt:report.excerpt,source_url:report.source_url});
  }catch{}}}
  await Promise.all(Array.from({length:Math.min(4,candidates.length)},worker));
  return reply(200,{results,venues_checked:next,attribution:'Venue information: Google Maps. Specials: linked restaurant websites.'});
 }catch{return reply(503,{error:'Discovery unavailable. No automatic retry.'});}
};}
