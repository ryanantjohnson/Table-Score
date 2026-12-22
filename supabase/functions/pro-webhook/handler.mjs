import {monthlyMembership} from '../pro-status/policy.mjs';
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const EVENTS=new Set(['INITIAL_PURCHASE','RENEWAL','CANCELLATION','UNCANCELLATION','EXPIRATION','BILLING_ISSUE','PRODUCT_CHANGE','SUBSCRIPTION_PAUSED','SUBSCRIPTION_EXTENDED','REFUND_REVERSED','TRANSFER','NON_RENEWING_PURCHASE','TEMPORARY_ENTITLEMENT_GRANT']);
const json=(status,body)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
export function equalSecret(a,b){
 if(typeof a!=='string'||typeof b!=='string'||b.length<32||a.length!==b.length)return false;
 let diff=0;for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);return diff===0;
}
export function eventUsers(event){
 const list=event.type==='TRANSFER'?[...(Array.isArray(event.transferred_from)?event.transferred_from:[]),...(Array.isArray(event.transferred_to)?event.transferred_to:[])]:[event.app_user_id,event.original_app_user_id,...(Array.isArray(event.aliases)?event.aliases:[])];
 const ids=[...new Set(list.filter(id=>typeof id==='string'&&UUID.test(id)).map(id=>id.toLowerCase()))];
 if(ids.length>20)throw Error('Too many identities');return ids;
}
async function bodyLimit(req,max=65536){
 if(Number(req.headers.get('content-length'))>max)throw Error('body');
 if(!req.body)throw Error('body');
 const reader=req.body.getReader(),chunks=[];let bytes=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>max){await reader.cancel();throw Error('body');}chunks.push(value);}}finally{reader.releaseLock();}
 const result=new Uint8Array(bytes);let offset=0;for(const c of chunks){result.set(c,offset);offset+=c.byteLength;}
 return JSON.parse(new TextDecoder().decode(result));
}
// Dependencies are supplied only by the trusted Edge entrypoint. A webhook never
// grants from receipt fields, expiry fields, aliases or event ordering alone.
export function createWebhook({enabled,secret,apps,products,environment,claim,finish,retry,resolveUsers,fetchSubscriber,sync,now=()=>Date.now(),newAttempt=()=>crypto.randomUUID()}){
 return async req=>{
  if(req.method!=='POST')return json(405,{error:'method'});
  if(!enabled||!secret||secret.length<32||!apps?.length||!products?.length||!['SANDBOX','PRODUCTION'].includes(environment))return json(503,{error:'disabled'});
  if(!equalSecret(req.headers.get('authorization')||'',secret))return json(401,{error:'unauthorized'});
  let event;
  try{const data=await bodyLimit(req);if(data.api_version!=='1.0'||!data.event||typeof data.event!=='object')throw Error('format');event=data.event;}catch{return json(400,{error:'bad_event'});}
  if(event.type==='TEST')return json(200,{ok:true,test:true}); // never mutate membership from a dashboard test
  if(!EVENTS.has(event.type))return json(200,{ok:true,ignored:true});
  if(typeof event.id!=='string'||!event.id.length||event.id.length>160)return json(400,{error:'bad_event'});
  if(!apps.includes(event.app_id))return json(200,{ok:true,ignored:true});
  if(event.environment!==environment&&!(event.type==='TRANSFER'&&event.environment==null))return json(200,{ok:true,ignored:true});
  let candidates;try{candidates=eventUsers(event);}catch{return json(400,{error:'bad_event'});}
  if(!candidates.length)return json(200,{ok:true,ignored:true});
  const attempt=newAttempt();
  try{
   const claimed=await claim(event.id,attempt);
   if(claimed==='duplicate')return json(200,{ok:true,duplicate:true});
   if(claimed!=='claimed')return json(503,{error:'retry'});
   const users=await resolveUsers(candidates);
   if(!Array.isArray(users)||users.some(id=>!candidates.includes(id)))throw Error('identity');
   // All provider lookups must succeed before any write. Capture observation
   // before each lookup. Duplicate/late events still read CURRENT provider state.
   const observations=await Promise.all(users.map(async userId=>{
    const observedAt=new Date(now()).toISOString(),subscriber=await fetchSubscriber(userId);
    const state=monthlyMembership({userId,subscriber,products,allowSandbox:environment==='SANDBOX',sandboxOnly:environment==='SANDBOX',requireCanonical:true,now:now()});
    return {userId,observedAt,expiry:state.active?state.expires_at:null};
   }));
   for(const o of observations)await sync(o); // newer committed observations safely supersede older ones
   if(await finish(event.id,attempt)!==true)throw Error('finish');
   return json(200,{ok:true});
  }catch{
   try{await retry(event.id,attempt);}catch{/* retry lease eventually expires */}
   return json(503,{error:'retry'});
  }
 };
}
