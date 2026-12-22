import {createClient} from 'https://esm.sh/@supabase/supabase-js@2.57.4';
import {createWebhook} from './handler.mjs';
const url=Deno.env.get('SUPABASE_URL')||'';
const service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')||'';
const provider=Deno.env.get('REVENUECAT_SECRET_KEY')||'';
const secret=Deno.env.get('REVENUECAT_WEBHOOK_AUTHORIZATION')||'';
const values=(name:string)=>(Deno.env.get(name)||'').split(',').map(s=>s.trim()).filter(Boolean);
const products=values('PRO_MONTHLY_PRODUCT_IDS'),apps=values('PRO_REVENUECAT_APP_IDS');
const project=url?new URL(url).hostname.split('.')[0]:'';
const staging=project==='umebssapbiaitjlwnvtm';
const production=project==='jyojnjkpwhwzgarfpepm';
const environment=staging?'SANDBOX':'PRODUCTION';
const enabled=(staging||production)&&Deno.env.get('PRO_WEBHOOK_ENABLED')==='true'&&Deno.env.get('PRO_ENTITLEMENT_SYNC_ENABLED')==='true'&&!!service&&!!provider&&(!staging||Deno.env.get('PRO_ALLOW_SANDBOX')==='true');
async function rpc(name:string,args:Record<string,unknown>){
 const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data,error}=await admin.rpc(name,args);if(error)throw Error('db');return data;
}
Deno.serve(createWebhook({enabled,secret,apps,products,environment,
 claim:(p_event_id:string,p_attempt:string)=>rpc('claim_pro_webhook_v12',{p_event_id,p_attempt}),
 finish:(p_event_id:string,p_attempt:string)=>rpc('finish_pro_webhook_v12',{p_event_id,p_attempt}),
 retry:(p_event_id:string,p_attempt:string)=>rpc('retry_pro_webhook_v12',{p_event_id,p_attempt}),
 resolveUsers:(p_ids:string[])=>rpc('resolve_pro_webhook_users_v12',{p_ids}),
 async fetchSubscriber(userId:string){
  const response=await fetch('https://api.revenuecat.com/v1/subscribers/'+encodeURIComponent(userId),{headers:{Authorization:'Bearer '+provider},signal:AbortSignal.timeout(8000)});
  if(response.status===404)return null;if(!response.ok)throw Error('provider');
  const body=await response.json();if(!body.subscriber||typeof body.subscriber.entitlements!=='object'||body.subscriber.entitlements===null)throw Error('provider response');return body.subscriber;
 },
 sync:({userId,observedAt,expiry}:{userId:string,observedAt:string,expiry:string|null})=>rpc('sync_pro_subscription_v12',{p_user_id:userId,p_observed_at:observedAt,p_expires_at:expiry})
}));
