import test from 'node:test';
import assert from 'node:assert/strict';
import {reviewShopListings} from '../scripts/merch-listing-review.mjs';
import shop from '../app-shop.js';
const v=(sku,patch={})=>({sku,currency:'USD',price_cents:2499,fulfillment_cents:1400,extra_print_cents:0,shipping_subsidy_cents:100,returns_reserve_cents:100,processing_fixed_cents:30,fee_base_extra_cents:800,processing_bps:290,target_contribution_cents:500,actual_costs_verified:true,sample_approved:true,artwork_approved:true,provider_listing_verified:true,...patch});
const listing=(patch={})=>({id:'classic-wordmark',url:'https://shop.tablerec.co/products/classic-wordmark',published:true,owner_approved:true,vendor_variant_roster_verified:true,expected_variant_skus:['small','xl'],variants:[v('small'),v('xl',{price_cents:2699,fulfillment_cents:1600})],...patch});
test('all actual size variants pass; only public fields are exported and launch switches remain off',()=>{
 const result=reviewShopListings([listing()]);
 assert.equal(result.ready_count,1);
 assert.equal(result.config.products['classic-wordmark'].priceCents,2499);
 assert.equal(result.config.showEntry,false);assert.equal(result.config.checkoutEnabled,false);
 assert(!JSON.stringify(result).includes('fulfillment_cents'));assert(!JSON.stringify(result).includes('"sku"'));
 assert.equal(shop.listingFor(result.config,'classic-wordmark'),null);
});
test('one missing large size, unapproved costs, unprofitable variant, unpublished listing or unverified roster blocks that product',()=>{
 for(const row of [listing({variants:[v('small')]}),listing({variants:[v('small'),v('xl',{fulfillment_cents:2200})]}),listing({variants:[v('small'),v('xl',{sample_approved:false})]}),listing({published:false}),listing({owner_approved:false}),listing({vendor_variant_roster_verified:false}),listing({url:'https://example.com/products/a'})]){
  const r=reviewShopListings([row]);assert.equal(r.ready_count,0);assert.deepEqual(r.config.products,{});
 }
});
test('unknown design, duplicate roster, SKU reused across products and reused URL fail closed',()=>{
 assert.throws(()=>reviewShopListings([listing({id:'unapproved'})]));
 assert.throws(()=>reviewShopListings([listing({expected_variant_skus:['small','small']})]));
 assert.throws(()=>reviewShopListings([listing(),listing({id:'matchbook'})]));
 assert.throws(()=>reviewShopListings([listing(),listing({id:'matchbook',expected_variant_skus:['other'],variants:[v('other')]})]));
});
