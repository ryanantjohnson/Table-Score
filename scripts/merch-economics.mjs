/* Private input file only: do not put supplier quotes or business bills in app config. */
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
const integer=(v,min=0,max=1000000)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
const keys=['fulfillment_cents','extra_print_cents','shipping_subsidy_cents','returns_reserve_cents','processing_fixed_cents','fee_base_extra_cents'];
function inputs(q){
 if(!q||q.currency!=='USD'||!keys.every(k=>integer(q[k]))||!integer(q.processing_bps,0,10000-1)||!integer(q.price_cents,1,1000000)||!integer(q.target_contribution_cents,500,1000000))throw Error('Use verified USD integer cents, explicit fees and a target contribution of at least $5.');
}
export function merchEconomics(q){
 inputs(q);
 const direct=q.fulfillment_cents+q.extra_print_cents+q.shipping_subsidy_cents+q.returns_reserve_cents+q.processing_fixed_cents;
 const payment=Math.ceil((q.price_cents+q.fee_base_extra_cents)*q.processing_bps/10000);
 const contribution=q.price_cents-direct-payment;
 // Integer round-up, including percentage fees on other customer-paid amounts.
 const minPrice=Math.ceil(((q.target_contribution_cents+direct)*10000+q.fee_base_extra_cents*q.processing_bps)/(10000-q.processing_bps));
 const retail=Math.ceil((minPrice+1)/100)*100-1;
 return {price_cents:q.price_cents,payment_fee_cents:payment+q.processing_fixed_cents,contribution_cents:contribution,
   minimum_price_cents:minPrice,suggested_price_cents:retail,meets_target:contribution>=q.target_contribution_cents,
   launch_review_pass:q.actual_costs_verified===true&&q.sample_approved===true&&q.artwork_approved===true&&q.provider_listing_verified===true&&contribution>=q.target_contribution_cents};
}
export function reviewCollection(rows){
 if(!Array.isArray(rows)||!rows.length)throw Error('Review every sellable variant separately.');
 const seen=new Set();
 return rows.map(q=>{
  if(typeof q.sku!=='string'||!q.sku.trim()||seen.has(q.sku))throw Error('Unique SKU required for every variant.');
  seen.add(q.sku);return {sku:q.sku,...merchEconomics(q)};
 });
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{if(!process.argv[2])throw Error('Usage: node scripts/merch-economics.mjs /path/to/private-variant-quotes.json');
 const result=reviewCollection(JSON.parse(readFileSync(process.argv[2],'utf8')));
 console.log(JSON.stringify(result,null,2));if(!result.every(r=>r.launch_review_pass))process.exitCode=2;
 }catch(e){console.error(e.message);process.exitCode=1;}
}
