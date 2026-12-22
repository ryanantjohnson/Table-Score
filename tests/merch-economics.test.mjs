import test from 'node:test';
import assert from 'node:assert/strict';
import {merchEconomics,reviewCollection} from '../scripts/merch-economics.mjs';
const q={sku:'a-s',currency:'USD',price_cents:2499,fulfillment_cents:1400,extra_print_cents:0,shipping_subsidy_cents:100,returns_reserve_cents:100,processing_fixed_cents:30,fee_base_extra_cents:800,processing_bps:290,target_contribution_cents:700};
test('calculates contribution conservatively and meets target only with actual quote and price',()=>{
 const r=merchEconomics(q);
 assert.equal(r.payment_fee_cents,126);assert.equal(r.contribution_cents,773);assert(r.meets_target);
 assert.equal(r.launch_review_pass,false);
 assert(r.suggested_price_cents>=r.minimum_price_cents);
 assert(merchEconomics({...q,price_cents:r.minimum_price_cents}).meets_target);
 assert(!merchEconomics({...q,price_cents:r.minimum_price_cents-1}).meets_target);
});
test('a more expensive size or print is blocked until its actual contribution is enough',()=>{
 assert(!merchEconomics({...q,extra_print_cents:400}).meets_target);
 const reviewed={...q,actual_costs_verified:true,sample_approved:true,artwork_approved:true,provider_listing_verified:true};
 assert(merchEconomics(reviewed).launch_review_pass);
 assert(!merchEconomics({...reviewed,price_cents:1999}).launch_review_pass);
 assert.throws(()=>merchEconomics({...reviewed,returns_reserve_cents:undefined}));
 assert.throws(()=>merchEconomics({...reviewed,processing_bps:-1}));
 assert.throws(()=>reviewCollection([reviewed,reviewed]));
});
