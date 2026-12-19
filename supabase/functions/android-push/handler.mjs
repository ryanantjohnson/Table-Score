import {validFCMDeviceToken} from "../_shared/fcm-transport.mjs";
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CORS={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS"};
const response=(status,data)=>new Response(JSON.stringify(data),{status,headers:{...CORS,"Content-Type":"application/json","Cache-Control":"no-store"}});
const equal=(a,b)=>{if(typeof a!=="string"||typeof b!=="string"||a.length!==b.length)return false;let diff=0;for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);return diff===0;};
export function makeHandler({enabled=false,dispatchSecret="",authorizeDispatcher,verifyUser,device,claim,finish,send}){
 return async request=>{
  if(request.method==="OPTIONS")return new Response(null,{status:204,headers:CORS});
  if(request.method!=="POST")return response(405,{status:"invalid"});
  let body;
  try{const raw=await request.text();if(raw.length>8192)return response(413,{status:"invalid"});body=JSON.parse(raw);}catch{return response(400,{status:"invalid"});}
  try{
   if(body?.action==="dispatch"||body?.action==="diagnostics"){
    if(!(authorizeDispatcher ? await authorizeDispatcher(request.headers.get("x-tr-push-time"),request.headers.get("x-tr-push-dispatch")) : dispatchSecret.length>=32&&equal(request.headers.get("x-tr-push-dispatch"),dispatchSecret)))return response(403,{status:"forbidden"});
    if(body.action==="diagnostics")return response(200,{status:enabled&&send?"configured":"unavailable"});
    if(!enabled||!send)return response(200,{status:"unavailable"});
    const jobs=await claim();let accepted=0;
    for(const job of jobs){
     const result=await send({deviceToken:job.token,notificationId:job.notification_id,createdAt:job.created_at,userId:job.user_id,category:job.category});
     await finish({p_id:job.id,p_lease:job.lease,p_result:result.status});
     if(result.status==="accepted")accepted++;
    }
    return response(200,{status:"complete",accepted});
   }
   if(!["status","bind","unbind"].includes(body?.action)||!UUID.test(body.installation_id))return response(400,{status:"invalid"});
   const user=await verifyUser(request.headers.get("authorization"));
   if(!user||user.anonymous||!UUID.test(user.id)||!UUID.test(user.session))return response(401,{status:"unauthorized"});
   if(body.action!=="unbind"&&(!enabled||!send))return response(200,{status:"unavailable"});
   if(body.action==="bind"&&!validFCMDeviceToken(body.token))return response(400,{status:"invalid"});
   const prefs={};
   for(const key of ["social","engagement","other"])prefs[key]=body.prefs?.[key]!==false;
   const result=await device({p_action:body.action,p_user:user.id,p_session:user.session,p_installation:body.installation_id,p_token:body.action==="bind"?body.token:null,p_prefs:prefs});
   return response(200,result);
  }catch{return response(503,{status:"unavailable"});}
 };
}
