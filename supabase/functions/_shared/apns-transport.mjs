// iOS APNs transport; private key stays in the provider environment.
const base64url=bytes=>btoa(String.fromCharCode(...bytes)).replace(/=/g,"").replace(/\+/g,"-").replace(/\//g,"_");
const utf8=value=>new TextEncoder().encode(value);
const segment=value=>base64url(utf8(JSON.stringify(value)));
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function validAPNsDeviceToken(value){return typeof value==="string"&&/^[0-9a-f]{20,512}$/i.test(value)&&value.length%2===0;}
function keyBytes(pem){
 if(typeof pem!=="string"||!pem.trim().startsWith("-----BEGIN PRIVATE KEY-----")||!pem.trim().endsWith("-----END PRIVATE KEY-----"))throw Error("APNs signing key is not configured");
 const encoded=pem.replace("-----BEGIN PRIVATE KEY-----","").replace("-----END PRIVATE KEY-----","").replace(/\s/g,"");
 return Uint8Array.from(atob(encoded),ch=>ch.charCodeAt(0));
}
export function createAPNsTransport({teamId,keyId,privateKey,topic,environment,fetcher,clock=Date.now}){
 if(!/^[A-Z0-9]{10}$/.test(teamId)||!/^[A-Z0-9]{10}$/.test(keyId)||!/^([a-zA-Z0-9-]+\.)+[a-zA-Z0-9-]+$/.test(topic)||!["production","sandbox"].includes(environment)||typeof fetcher!=="function")throw Error("APNs configuration is incomplete");
 const host=environment==="production"?"https://api.push.apple.com":"https://api.sandbox.push.apple.com";
 let signingKey,tokenPromise,issuedAt=0;
 async function providerToken(){
  const now=Math.floor(clock()/1000);
  if(tokenPromise&&now-issuedAt>=0&&now-issuedAt<45*60)return tokenPromise;
  issuedAt=now;
  tokenPromise=(async()=>{
   signingKey??=crypto.subtle.importKey("pkcs8",keyBytes(privateKey),{name:"ECDSA",namedCurve:"P-256"},false,["sign"]);
   const unsigned=segment({alg:"ES256",kid:keyId})+"."+segment({iss:teamId,iat:now});
   const signature=await crypto.subtle.sign({name:"ECDSA",hash:"SHA-256"},await signingKey,utf8(unsigned));
   if(signature.byteLength!==64)throw Error("Unexpected APNs signing format");
   return unsigned+"."+base64url(new Uint8Array(signature));
  })().catch(error=>{tokenPromise=undefined;throw error;});
  return tokenPromise;
 }
 return {
  async validate(){try{await providerToken();return true;}catch{return false;}},
  async send({deviceToken,notificationId,createdAt,alert}) {
   if(!validAPNsDeviceToken(deviceToken)||!UUID.test(notificationId))return {status:"invalid_input"};
   const now=Math.floor(clock()/1000),created=Math.floor(Date.parse(createdAt)/1000);
   if(!Number.isFinite(created)||created>now+60||now-created>=300)return {status:"expired"};
   let authorization;
   try{authorization="bearer "+await providerToken();}catch{return {status:"configuration_error"};}
   // The authorized dispatcher generates event-specific copy without raw comment or rating text.
   const title=typeof alert?.title==="string"&&alert.title.trim()?alert.title.slice(0,100):"TableRec";
   const body=typeof alert?.body==="string"&&alert.body.trim()?alert.body.slice(0,240):"You have a new notification.";
   const payload={aps:{alert:{title,body},sound:"default"},notification_id:notificationId};
   let response;
   try{
    response=await fetcher(host+"/3/device/"+deviceToken.toLowerCase(),{method:"POST",headers:{authorization,"apns-topic":topic,"apns-push-type":"alert","apns-priority":"10","apns-expiration":String(created+300),"apns-collapse-id":notificationId,"content-type":"application/json"},body:JSON.stringify(payload),signal:AbortSignal.timeout(10000),redirect:"error"});
   }catch{return {status:"retryable"};}
   if(response.status===200)return {status:"accepted"};
   let reason;
   try{reason=(await response.json()).reason;}catch{}
   if(response.status===410||reason==="BadDeviceToken"||reason==="DeviceTokenNotForTopic")return {status:"invalid_device"};
   if(response.status===429||response.status>=500)return {status:"retryable"};
   if(response.status===403||reason==="BadTopic"||reason==="TopicDisallowed")return {status:"configuration_error"};
   return {status:"rejected"};
  }
 };
}
