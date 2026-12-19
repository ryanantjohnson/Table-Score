// Firebase HTTP v1. No credential or token is logged.
export const validFCMDeviceToken=t=>typeof t==="string"&&t.length>=20&&t.length<=4096&&/^[A-Za-z0-9:_-]+$/.test(t);
const enc=new TextEncoder(), b64=v=>btoa(String.fromCharCode(...v)).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
const json=v=>b64(enc.encode(JSON.stringify(v)));
const UUID=/^[0-9a-f-]{36}$/i;
export function createFCMTransport({credential,project,fetcher=fetch,clock=Date.now}){
 const c=JSON.parse(credential||"{}");
 if(c.type!=="service_account"||c.project_id!==project||!c.client_email?.endsWith(".iam.gserviceaccount.com")||!c.private_key?.startsWith("-----BEGIN PRIVATE KEY-----"))throw Error("Invalid FCM credential");
 let key, cached, pending;
 async function validate(){
  try{key=await crypto.subtle.importKey("pkcs8",Uint8Array.from(atob(c.private_key.replace(/-----[^-]+-----|\s/g,"")),x=>x.charCodeAt(0)),{name:"RSASSA-PKCS1-v1_5",hash:"SHA-256"},false,["sign"]);return true;}catch{return false;}
 }
 async function access(){
  if(cached&&cached.until>clock())return cached.token;
  if(!pending)pending=(async()=>{
   if(!key&&!await validate())throw Error("Invalid signing key");
   const now=Math.floor(clock()/1000);
   const base=json({alg:"RS256",typ:"JWT"})+"."+json({iss:c.client_email,scope:"https://www.googleapis.com/auth/firebase.messaging",aud:"https://oauth2.googleapis.com/token",iat:now,exp:now+3600});
   const assertion=base+"."+b64(new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5",key,enc.encode(base))));
   const r=await fetcher("https://oauth2.googleapis.com/token",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({grant_type:"urn:ietf:params:oauth:grant-type:jwt-bearer",assertion}),signal:AbortSignal.timeout(8000)});
   if(!r.ok)throw Error("FCM authentication failed");
   const d=await r.json();if(!d.access_token)throw Error("FCM authentication failed");
   cached={token:d.access_token,until:clock()+Math.max(0,Math.min(3000,Number(d.expires_in)-60))*1000};return cached.token;
  })().finally(()=>pending=null);
  return pending;
 }
 async function send({deviceToken,notificationId,userId,createdAt,category}){
  const age=clock()-Date.parse(createdAt);
  if(!validFCMDeviceToken(deviceToken)||!UUID.test(notificationId)||!UUID.test(userId)||!["social","engagement","other"].includes(category)||!Number.isFinite(age)||age>300000||age<-60000)return {status:"closed"};
  try{
   const r=await fetcher("https://fcm.googleapis.com/v1/projects/"+project+"/messages:send",{method:"POST",headers:{"Authorization":"Bearer "+await access(),"Content-Type":"application/json"},body:JSON.stringify({message:{token:deviceToken,data:{notification_id:notificationId,user_id:userId,category},android:{priority:"HIGH",ttl:Math.max(1,Math.floor((300000-Math.max(age,0))/1000))+"s"}}}),signal:AbortSignal.timeout(8000)});
   if(r.ok)return {status:"accepted"};
   const e=await r.json().catch(()=>({}));if(e.error?.details?.some(x=>x.errorCode==="UNREGISTERED"))return {status:"invalid_device"};
   if(r.status===401)cached=null;
   return {status:r.status===429||r.status>=500||r.status===401?"retryable":"closed"};
  }catch{return {status:"retryable"};}
 }
 return {validate,send};
}
