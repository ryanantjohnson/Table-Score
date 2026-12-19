import {createClient} from "jsr:@supabase/supabase-js@2";
import {createAPNsTransport} from "../_shared/apns-transport.mjs";
import {makeHandler} from "./handler.mjs";

const url=Deno.env.get("SUPABASE_URL")!;
const key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const admin=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
// The database control row is the authoritative opt-in gate; the optional environment switch can additionally disable delivery.
const enabled=Deno.env.get("TR_IOS_PUSH_ENABLED")!=="false";
let transport: ReturnType<typeof createAPNsTransport>|undefined;
if(enabled){
 try{
  const client=Deno.createHttpClient({http1:false,http2:true});
  transport=createAPNsTransport({
   teamId:Deno.env.get("TR_APNS_TEAM_ID"),keyId:Deno.env.get("TR_APNS_KEY_ID"),
   privateKey:Deno.env.get("TR_APNS_PRIVATE_KEY"),topic:"com.ryanantjohnson.tablerec",
   environment:"production",fetcher:(url: string,opts: RequestInit)=>fetch(url,{...opts,client})
  });
  if(!await transport.validate()){transport=undefined;console.error("APNs signing key invalid or missing");}
  else console.info("APNs production signing key initialized");
 }catch{console.error("APNs transport configuration unavailable");}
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
  return await rpc("tr_ios_push_authorize_dispatch",{p_time:time,p_signature:signature})===true;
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
 device:(args:Record<string,unknown>)=>rpc("tr_ios_push_device",args),
 claim:()=>rpc("tr_ios_push_claim"),
 preview:async (id:string)=>{const result=await rpc("tr_push_alert_preview",{p_notification_id:id});return Array.isArray(result)?result[0]:null;},
 finish:(args:Record<string,unknown>)=>rpc("tr_ios_push_finish",args),
 send:transport?job=>transport!.send(job):undefined
}));
