import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.57.4';
import { membership, monthlyMembership } from './policy.mjs';
import { productionFinancialGate } from './financial-review.mjs';
const origins=new Set(['https://tablerec.co','https://www.tablerec.co','https://ryanantjohnson.github.io','capacitor://localhost','http://localhost','https://localhost']);
Deno.serve(async request=>{
  const origin=request.headers.get('origin');
  const headers:Record<string,string>={'Content-Type':'application/json','Cache-Control':'no-store','Vary':'Origin','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Access-Control-Allow-Methods':'POST, OPTIONS'};
  if(origin&&origins.has(origin))headers['Access-Control-Allow-Origin']=origin;
  const reply=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers});
  if(origin&&!origins.has(origin))return reply({error:'origin'},403);
  if(request.method==='OPTIONS')return new Response(null,{status:204,headers});
  if(request.method!=='POST')return reply({error:'method'},405);
  const authorization=request.headers.get('authorization')||'';
  if(!authorization.startsWith('Bearer '))return reply({error:'sign_in_required'},401);
  // The caller cannot choose the target account; getUser validates the JWT remotely.
  const db=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_ANON_KEY')!,{global:{headers:{Authorization:authorization}},auth:{persistSession:false,autoRefreshToken:false}});
  const {data:{user},error}=await db.auth.getUser(authorization.slice(7));
  if(error||!user)return reply({error:'sign_in_required'},401);
  if(user.is_anonymous===true)return reply({error:'sign_in_required'},401);
  const {data:access,error:accessError}=await db.rpc('get_my_pro_access_v12');
  if(accessError||access?.user_id!==user.id||typeof access.active!=='boolean'||!['first_round','tester','subscription','free'].includes(access.source))return reply({error:'membership_unavailable'},503);
  if(access.active&&(access.source==='first_round'||access.source==='tester'))return reply({...access,purchases_enabled:false,restores_enabled:false,offer_product_ids:[]});
  const key=Deno.env.get('REVENUECAT_SECRET_KEY');
  const serviceKey=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const products=(Deno.env.get('PRO_MONTHLY_PRODUCT_IDS')||'').split(',').map(s=>s.trim()).filter(Boolean);
  const offerProductIds=(Deno.env.get('PRO_STORE_OFFER_PRODUCT_IDS')||'').split(',').map(s=>s.trim()).filter(Boolean);
  const project=new URL(Deno.env.get('SUPABASE_URL')!).hostname.split('.')[0];
  const staging=project==='umebssapbiaitjlwnvtm',production=project==='jyojnjkpwhwzgarfpepm';
  const sandbox=staging&&Deno.env.get('PRO_ALLOW_SANDBOX')==='true';
  const syncEnabled=(production||sandbox)&&Deno.env.get('PRO_ENTITLEMENT_SYNC_ENABLED')==='true'&&!!key&&!!serviceKey&&products.length>0;
  // Only platform-specific public SDK keys may be returned to the signed-in client.
  const iosSdk=Deno.env.get('PRO_IOS_PUBLIC_SDK_KEY')||'';
  const androidSdk=Deno.env.get('PRO_ANDROID_PUBLIC_SDK_KEY')||'';
  const storePublicKeys={ios:/^appl_[A-Za-z0-9]+$/.test(iosSdk)?iosSdk:'',android:/^goog_[A-Za-z0-9]+$/.test(androidSdk)?androidSdk:''};
  const enabled=syncEnabled&&(!!storePublicKeys.ios||!!storePublicKeys.android)&&offerProductIds.length>0&&Deno.env.get('PRO_PURCHASES_ENABLED')==='true'&&Deno.env.get('PRO_FEATURES_READY')==='true'&&Deno.env.get('PRO_WEBHOOK_ENABLED')==='true'
    &&productionFinancialGate({production,sandbox,review:Deno.env.get('PRO_FINANCIAL_REVIEW_V12')});
  if(!syncEnabled)return reply({...access,purchases_enabled:false,restores_enabled:false,offer_product_ids:[]});
  try{
    // Capture observation time before the provider request to prevent stale
    // in-flight checks overwriting a later revocation. Service-only write.
    const observedAt=new Date().toISOString();
    const response=await fetch('https://api.revenuecat.com/v1/subscribers/'+encodeURIComponent(user.id),{headers:{Authorization:'Bearer '+key},signal:AbortSignal.timeout(10000)});
    let subscriber=null;
    if(response.status!==404){
      if(!response.ok)throw Error('provider_unavailable');
      const body=await response.json();
      if(!body.subscriber||typeof body.subscriber.entitlements!=='object'||body.subscriber.entitlements===null)throw Error('invalid_provider_response');
      subscriber=body.subscriber;
    }
    const state=monthlyMembership({userId:user.id,subscriber,products,allowSandbox:sandbox,sandboxOnly:staging,requireCanonical:true,purchasesEnabled:enabled});
    const admin=createClient(Deno.env.get('SUPABASE_URL')!,serviceKey!,{auth:{persistSession:false,autoRefreshToken:false}});
    const {data:synced,error:syncError}=await admin.rpc('sync_pro_subscription_v12',{p_user_id:user.id,p_observed_at:observedAt,p_expires_at:state.active?state.expires_at:null});
    if(syncError||synced!==true)throw Error('membership_sync_unavailable');
    // Paid access is reported only after the database grant succeeds.
    return reply({...state,restores_enabled:true,offer_product_ids:enabled?offerProductIds:[],store_public_keys:storePublicKeys});
  }catch{
    // A temporary provider outage or stale observation must not erase an existing
    // unexpired server lease. Re-read the DB, never mint or extend a lease here.
    const current=await db.rpc('get_my_pro_access_v12');
    if(!current.error&&current.data?.user_id===user.id&&current.data.active===true&&current.data.source==='subscription')return reply({...current.data,purchases_enabled:false,restores_enabled:false,offer_product_ids:[]});
    return reply({error:'membership_unavailable'},503);
  }
});
