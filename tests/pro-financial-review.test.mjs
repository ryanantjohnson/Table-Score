import test from 'node:test';
import assert from 'node:assert/strict';
import {estimateProEconomics,financialReviewGate,productionFinancialGate} from '../supabase/functions/pro-status/financial-review.mjs';
const now=Date.parse('2026-12-21T20:00:00Z');
const review={approved:true,actual_costs_verified:true,store_price_verified:true,production_limits_verified:true,reviewed_on:'2026-12-21',currency:'USD',monthly_price_cents:299,projected_paying_members:100,direct_monthly_budget_cents:2000,fixed_monthly_cost_cents:10000,apple_small_business_confirmed:true};
const eligible=(changes={})=>financialReviewGate(JSON.stringify({...review,...changes}),{now});
test('conservative financial model explicitly reserves one percent and 15 or 30 percent store fee',()=>{
 const e=estimateProEconomics(review);assert.equal(e.gross_cents,29900);assert.equal(e.store_proceeds_cents,25400);assert.equal(e.revenuecat_reserve_cents,299);assert.equal(e.projected_surplus_cents,13101);assert.equal(e.meets_margin,true);
 assert.equal(estimateProEconomics({...review,apple_small_business_confirmed:false}).store_proceeds_cents,20900);
 assert.equal(e.break_even_members,48);
});
test('requires reviewed real cost inputs, production limit verification and an explicitly approved price',()=>{
 assert.equal(eligible(),true);
 for(const key of ['approved','actual_costs_verified','store_price_verified','production_limits_verified'])assert.equal(eligible({[key]:false}),false,key);
 for(const v of [undefined,null,'', '{}','garbage'])assert.equal(financialReviewGate(v,{now}),false);
 assert.equal(eligible({monthly_price_cents:399}),false);
 assert.equal(eligible({currency:'EUR'}),false);
});
test('deny stale review, future dates, invalid dates and unsafe estimates',()=>{
 for(const reviewed_on of ['2026-11-20','2026-12-22','2026-02-30','2026-12-21T00:00:00Z',null])assert.equal(eligible({reviewed_on}),false);
 assert.equal(eligible({reviewed_on:'2026-11-21'}),true);
 for(const n of [0,-1,1.5,1000001,'100'])assert.equal(eligible({projected_paying_members:n}),false);
 for(const key of ['direct_monthly_budget_cents','fixed_monthly_cost_cents'])assert.equal(eligible({[key]:-1}),false);
});
test('insufficient margin and negative projected surplus fail independently',()=>{
 assert.equal(eligible({direct_monthly_budget_cents:8000}),false);
 assert.equal(eligible({fixed_monthly_cost_cents:50000}),false);
 assert.equal(eligible({direct_monthly_budget_cents:7200,apple_small_business_confirmed:true}),true);
 assert.equal(eligible({direct_monthly_budget_cents:7200,apple_small_business_confirmed:false}),false);
});
test('sandbox stays testable, unknown project denied, and production needs a review',()=>{
 assert.equal(productionFinancialGate({production:false,sandbox:true,now}),true);
 assert.equal(productionFinancialGate({production:false,sandbox:false,review:JSON.stringify(review),now}),false);
 assert.equal(productionFinancialGate({production:true,sandbox:true,now}),false);
 assert.equal(productionFinancialGate({production:true,sandbox:false,review:JSON.stringify(review),now}),true);
});
