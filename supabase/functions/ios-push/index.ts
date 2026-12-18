import {createClient} from "jsr:@supabase/supabase-js@2";
import {createAPNsTransport} from "../_shared/apns-transport.mjs";
import {makeHandler} from "./handler.mjs";

const url=Deno.env.get("SUPABASE_URL")!;
const key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const admin=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
const enabled=Deno.env.get("TR_IOS_PUSH_ENABLED")==="true";
let transport: ReturnType<typeof createAPNsTransport>|undefined;
if(enabled){
 try{
  const client=Deno.createHttpClient({http1:false,http2:true});
  transport=createAPNsTransport({
   teamId:Deno.env.get("TR_APNS_TEAM_ID"),keyId:Deno.env.get("TR_APNS_KEY_ID"),
   privateKey:Deno.env.get("TR_APNS_PRIVATE_KEY"),topic:"com.ryanantjohnson.tablerec",
   environment:"production",fetcher:(url: string,opts: RequestInit)=>fetch(url,{...opts,client})
  });
 }catch{console.error("APNs transport configuration unavailable");}
}
async function rpc(name:string,args:Record<string,unknown>={}){
 const {data,error}=await admin.rpc(name,args);
 if(error)throw Error("Push operation unavailable");
 return data;
}
Deno.serve(makeHandler({
 enabled,dispatchSecret:Deno.env.get("TR_IOS_PUSH_DISPATCH_SECRET")||"",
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
 finish:(args:Record<string,unknown>)=>rpc("tr_ios_push_finish",args),
 send:transport?job=>transport!.send(job):undefined
}));
