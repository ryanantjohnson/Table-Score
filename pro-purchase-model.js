/* The store SDK product identifiers are checked independently of the server
 * entitlement's product IDs (Play's SDK identifier can include its base plan).
 * US launch: only the owner-approved $2.99 monthly, no-trial plan. */
(function(root){
'use strict';
function validMonthlyOffer(p,ids){
 const product=p?.product;
 if(!product||!Array.isArray(ids)||!ids.includes(product.identifier)||
    p.packageType!=='MONTHLY'||product.subscriptionPeriod!=='P1M'||
    product.currencyCode!=='USD'||typeof product.price!=='number'||Math.round(product.price*100)!==299||
    typeof product.priceString!=='string'||!product.priceString.trim()||
    product.introPrice!=null||product.installmentsInfo!=null)return false;
 // A Google Play offer or installment is not the approved ordinary base plan.
 const option=product.defaultOption;
 if(option!=null&&(option.isBasePlan!==true||option.freePhase!=null||option.introPhase!=null||option.installmentsInfo!=null))return false;
 return true;
}
function eligibleOffers(offerings,offering,ids){
 const plans=offerings?.all?.[offering]?.availablePackages;
 if(!Array.isArray(plans))return [];
 const verified=plans.filter(p=>validMonthlyOffer(p,ids));
 // Multiple qualifying packages indicate an ambiguous store configuration.
 return verified.length===1?verified:[];
}
function validStatus(data,id){
 return typeof id==='string'&&data?.user_id===id&&typeof data.active==='boolean'&&
  ['free','subscription','first_round','tester'].includes(data.source)&&data.active===(data.source!=='free')&&
  typeof data.purchases_enabled==='boolean'&&(data.restores_enabled===undefined||typeof data.restores_enabled==='boolean');
}
const api=Object.freeze({validMonthlyOffer,eligibleOffers,validStatus});
if(typeof module==='object'&&module.exports)module.exports=api;else root.TableRecProPurchase=api;
})(typeof window!=='undefined'?window:globalThis);
