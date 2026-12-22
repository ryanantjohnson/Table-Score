// Production checkout gate only. An operator reviews actual invoices and provider
// controls; this model does not read real billing accounts or predict demand.
// Currency is integer US cents; all monetary estimates are conservative.
const DAY=86400000;
const TARGET_PRICE=299;
const MAX_AGE_DAYS=31;
const safeInt=(value,min,max)=>Number.isSafeInteger(value)&&value>=min&&value<=max;
function dateOnly(value){
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return NaN;
 const ms=Date.parse(value+'T00:00:00Z');
 return Number.isFinite(ms)&&new Date(ms).toISOString().slice(0,10)===value?ms:NaN;
}
export function estimateProEconomics(review){
 if(!review||review.currency!=='USD'||review.monthly_price_cents!==TARGET_PRICE||
  !safeInt(review.projected_paying_members,1,1000000)||
  !safeInt(review.direct_monthly_budget_cents,0,10000000000)||
  !safeInt(review.fixed_monthly_cost_cents,0,10000000000)||
  typeof review.apple_small_business_confirmed!=='boolean')return null;
 const members=review.projected_paying_members;
 // Model every sale at the higher Apple first-year rate unless 15% is verified.
 // Round down proceeds per sale and reserve a full 1% gross for RevenueCat even
 // below its current free threshold. No assumption of free Google quotas.
 const storeFeeBps=review.apple_small_business_confirmed?1500:3000;
 const gross=TARGET_PRICE*members;
 const storeNetPerMember=Math.floor(TARGET_PRICE*(10000-storeFeeBps)/10000);
 const proceeds=storeNetPerMember*members;
 const rcReserve=Math.ceil(gross/100);
 const direct=review.direct_monthly_budget_cents+rcReserve;
 const fixed=review.fixed_monthly_cost_cents;
 const remaining=proceeds-direct-fixed;
 // Conservative break-even uses floor net and ceil RC fee per subscriber.
 const unitNet=storeNetPerMember-Math.ceil(TARGET_PRICE/100);
 const breakEvenMembers=Math.ceil((review.direct_monthly_budget_cents+fixed)/unitNet);
 const minimumMarginMembers=Math.ceil(review.direct_monthly_budget_cents/(storeNetPerMember*.3-Math.ceil(TARGET_PRICE/100)));
 return {members,gross_cents:gross,store_fee_bps:storeFeeBps,store_proceeds_cents:proceeds,
  revenuecat_reserve_cents:rcReserve,direct_budget_cents:direct,
  fixed_cost_cents:fixed,projected_surplus_cents:remaining,
  direct_margin_bps:Math.floor((proceeds-direct)*10000/proceeds),
  break_even_members:breakEvenMembers,minimum_margin_members:minimumMarginMembers,
  meets_margin:direct*10<=proceeds*3,meets_break_even:remaining>=0};
}
export function financialReviewGate(raw,{now=Date.now()}={}){
 let review;
 try{review=typeof raw==='string'&&raw.length<=16000?JSON.parse(raw):null;}catch{return false;}
 if(!review||review.approved!==true||review.actual_costs_verified!==true||
  review.store_price_verified!==true||review.production_limits_verified!==true)return false;
 const ms=dateOnly(review.reviewed_on);
 const today=Math.floor(now/DAY)*DAY;
 if(!Number.isFinite(ms)||!Number.isFinite(today)||ms>today||today-ms>=MAX_AGE_DAYS*DAY)return false;
 const model=estimateProEconomics(review);
 return !!(model&&model.meets_margin&&model.meets_break_even);
}
// Do not prevent sandbox testing or revoke purchased/granted access. Unknown
// projects must not invite a purchase even if an approval is present.
export function productionFinancialGate({production,sandbox,review,now=Date.now()}){
 return production===true?financialReviewGate(review,{now}):sandbox===true;
}
