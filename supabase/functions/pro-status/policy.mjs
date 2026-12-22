// Pure server policy. Never import client profile fields or client receipt claims.
export function membership({userId,marks=[],subscriber=null,allowSandbox=false,purchasesEnabled=false,now=Date.now()}){
  if(marks.includes('first_round'))return {user_id:userId,active:true,source:'first_round',expires_at:null,purchases_enabled:false};
  const entitlement=subscriber?.entitlements?.tablerec_pro;
  const subscription=entitlement&&subscriber?.subscriptions?.[entitlement.product_identifier];
  const expires=entitlement?.expires_date;
  const expiry=expires===null?Infinity:Date.parse(expires||'');
  const grace=Date.parse(subscription?.grace_period_expires_date||'');
  const validDate=Number.isFinite(Date.parse(entitlement?.purchase_date||''));
  const sandbox=subscription?.is_sandbox===true;
  const active=!!(subscription&&validDate&&!subscription.refunded_at&&(allowSandbox||!sandbox)&&Math.max(expiry,Number.isFinite(grace)?grace:0)>now);
  return {user_id:userId,active,source:active?'subscription':'free',expires_at:active?(expiry===Infinity?null:new Date(Math.max(expiry,Number.isFinite(grace)?grace:0)).toISOString()):null,purchases_enabled:purchasesEnabled};
}

// Only specifically configured monthly store subscriptions can mint an access
// lease. Never allow a sandbox receipt to become a live membership.
export function monthlyMembership({userId,subscriber,products,allowSandbox=false,sandboxOnly=false,requireCanonical=false,purchasesEnabled=false,now=Date.now()}){
 const entitlement=subscriber?.entitlements?.tablerec_pro;
 const product=entitlement?.product_identifier;
 const subscription=subscriber?.subscriptions?.[product];
 const allowed=Array.isArray(products)&&products.length>0&&products.includes(product)
   && (!requireCanonical||(typeof subscriber?.original_app_user_id==='string'&&subscriber.original_app_user_id.toLowerCase()===userId.toLowerCase()))
   && typeof subscription?.is_sandbox==='boolean'
   && (!sandboxOnly||subscription.is_sandbox===true)
   && ['app_store','play_store'].includes(subscription?.store)
   && Number.isFinite(Date.parse(entitlement?.expires_date||''));
 return membership({userId,subscriber:allowed?subscriber:null,allowSandbox,purchasesEnabled,now});
}
