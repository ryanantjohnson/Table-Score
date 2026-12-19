import {createClient} from "jsr:@supabase/supabase-js@2";
import {createFCMTransport} from "../_shared/fcm-transport.mjs";
import {makeHandler} from "./handler.mjs";

const url=Deno.env.get("SUPABASE_URL")!;
const key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const admin=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
// The database control row is the authoritative opt-in gate; the optional environment switch can additionally disable delivery.
const enabled=Deno.env.get("TR_ANDROID_PUSH_ENABLED")!=="false";
let transport: ReturnType<typeof createFCMTransport>|undefined;
if(enabled){
 try{
  transport=createFCMTransport({credential:Deno.env.get("TR_FCM_SERVICE_ACCOUNT_JSON"),project:"project-f29e7251-ab82-49c8-9b8",fetcher:fetch});
  if(!await transport.validate()){transport=undefined;console.error("FCM credential missing or invalid");}
  else console.info("FCM signing credential initialized");
 }catch{console.error("FCM transport configuration unavailable");}
}
async function rpc(name:string,args:Record<string,unknown>={}){
 const {data,error}=await admin.rpc(name,args);
 if(error)throw Error("Push operation unavailable");
 return data;
}
Deno.serve(makeHandler({
 enabled,
 async authorizeDispatcher(time:string|null, signature:string|null){
  if(!time||!/^\d{10}$/.test(time)||!signature||!/^[0-9a-f]{64}$/.test(signature))return false;
  return await rpc("tr_android_push_authorize_dispatch",{p_time:time,p_signature:signature})===true;
 },
 async verifyUser(authorization:string|null){
  if(!authorization?.startsWith("Bearer "))return null;
  const token=authorization.slice(7);
  const {data,error}=await admin.auth.getUser(token);
  if(error||!data.user)return null;
  // Decode only AFTER the auth service validates the signed JWT.
  const payload=token.split(".")[1];
  if(!payload)return null;
  const normalized=payload.replace(/-/g,"+").replace(/_/g,"/");
  const claims=JSON.parse(atob(normalized.padEnd(Math.ceil(normalized.length/4)*4,"=")));
  if(claims.sub!==data.user.id)return null;
  return {id:data.user.id,session:claims.session_id,anonymous:data.user.is_anonymous===true};
 },
 device:(args:Record<string,unknown>)=>rpc("tr_android_push_device",args),
 claim:()=>rpc("tr_android_push_claim"),
 finish:(args:Record<string,unknown>)=>rpc("tr_android_push_finish",args),
 send:transport?job=>transport!.send(job):undefined
}));
