import http from 'node:http';
import { timingSafeEqual } from 'node:crypto';
export function makeMessage(input) {
 if (!input || typeof input !== "object" || Array.isArray(input) || Object.keys(input).sort().join(",") !== "eventId,token") throw Error("invalid");
 if(typeof input.token !== "string" || !/^[A-Za-z0-9:_-]{20,4096}$/.test(input.token)) throw Error("invalid");
 if(typeof input.eventId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(input.eventId)) throw Error("invalid");
 return {message:{token:input.token,notification:{title:"TableRec",body:"You have a new notification."},data:{eventId:input.eventId},android:{ttl:"300s"},apns:{headers:{"apns-priority":"10"},payload:{aps:{sound:"default"}}}}};
}
const project='project-f29e7251-ab82-49c8-9b8';
async function deliver(payload) {
 const metadata=await fetch('http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token',{headers:{'Metadata-Flavor':'Google'},redirect:'error',signal:AbortSignal.timeout(5000)});
 if(!metadata.ok) throw Error('metadata');
 const {access_token}=await metadata.json();
 if(typeof access_token!=='string'||!access_token)throw Error('metadata');
 const result=await fetch('https://fcm.googleapis.com/v1/projects/'+project+'/messages:send',{method:'POST',headers:{Authorization:'Bearer '+access_token,'Content-Type':'application/json'},body:JSON.stringify(payload),redirect:'error',signal:AbortSignal.timeout(10000)});
 if(!result.ok) {
  const body=await result.json().catch(()=>null);
  if(body?.error?.details?.some(d=>d.errorCode==='UNREGISTERED'))return 'unregistered';
  return 'provider_error';
 }
 return 'accepted';
}
export function createServer({enabled=false,secret='',send=deliver}={}) {
 let windowStart=0,count=0;
 return http.createServer(async(req,res)=>{
  const reply=(status,body)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(body));};
  if(req.method==='GET'&&req.url==='/health')return reply(200,{ok:true,delivery:enabled&&secret.length>=32?'enabled':'disabled'});
  if(req.method!=='POST'||req.url!=='/v1/send')return reply(404,{error:'not_found'});
  if(!enabled||secret.length<32)return reply(503,{error:'disabled'});
  const provided=Buffer.from(String(req.headers['x-tablerec-worker-secret']||''));
  const expected=Buffer.from(secret);
  if(provided.length!==expected.length||!timingSafeEqual(provided,expected))return reply(401,{error:'unauthorized'});
  if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']||''))return reply(415,{error:'content_type'});
  if(Date.now()-windowStart>=60000){windowStart=Date.now();count=0;}
  if(count>=20)return reply(429,{error:'local_limit'});
  count++;
  try{
   let size=0;const chunks=[];
   for await(const chunk of req){size+=chunk.length;if(size>8192){reply(413,{error:'too_large'});return;}chunks.push(chunk);}
   let payload;
   try{payload=makeMessage(JSON.parse(Buffer.concat(chunks).toString('utf8')))}catch{return reply(400,{error:'invalid_payload'});}
   const result=await send(payload);
   return reply(result==='accepted'?200:result==='unregistered'?410:502,{status:result});
  }catch{return reply(502,{error:'delivery_failed'});}
 });
}
if(process.argv[1]&&import.meta.url===new URL('file://'+process.argv[1]).href){
 const server=createServer({enabled:process.env.PUSH_ENABLED==='true',secret:process.env.PUSH_WORKER_SECRET||''});
 server.requestTimeout=15000;server.headersTimeout=10000;server.listen(Number(process.env.PORT||8080),'0.0.0.0');
}
