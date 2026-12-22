// Run locally against a PRIVATE vendor listing/quote export; never commit that input.
// Output is a disabled app config candidate containing public fields only.
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import shop from '../app-shop.js';
import {reviewCollection} from './merch-economics.mjs';
const skuKey=s=>typeof s==='string'&&s.trim()===s&&s.length>0&&s.length<=120;
const unique=a=>new Set(a).size===a.length;
export function reviewShopListings(input){
 if(!Array.isArray(input)||!input.length)throw Error('Provide one review per actual vendor product.');
 const productIds=new Set(),skuIds=new Set(),urls=new Set();
 const products={},reviews=[];
 for(const listing of input){
  if(!listing||!shop.products.some(p=>p.id===listing.id)||productIds.has(listing.id))throw Error('Unknown or duplicate approved design ID.');
  productIds.add(listing.id);
  const expected=listing.expected_variant_skus;
  const variants=listing.variants;
  if(!Array.isArray(expected)||!expected.length||expected.length>200||!expected.every(skuKey)||!unique(expected)||!Array.isArray(variants)||variants.length>200)throw Error('A vendor-verified complete variant roster is required.');
  const actual=variants.map(v=>v?.sku);
  if(!actual.every(skuKey)||!unique(actual)||actual.some(sku=>skuIds.has(sku)))throw Error('Variant SKUs must be unique across the shop.');
  actual.forEach(sku=>skuIds.add(sku));
  const rosterComplete=expected.length===actual.length&&expected.every(sku=>actual.includes(sku));
  const url=shop.safeProductUrl(listing.url);
  if(url&&urls.has(url))throw Error('One distinct product listing per approved design.');
  if(url)urls.add(url);
  const results=actual.length?reviewCollection(variants):[];
  const allVariantReviews=rosterComplete&&results.every(r=>r.launch_review_pass);
  const ready=!!url&&listing.published===true&&listing.owner_approved===true&&listing.vendor_variant_roster_verified===true&&allVariantReviews;
  const priceCents=actual.length?Math.min(...variants.map(v=>v.price_cents)):null;
  if(ready&&(priceCents<1||priceCents>100000))throw Error('Listing price outside app display limits.');
  if(ready)products[listing.id]={published:true,costsReviewed:true,artworkApproved:true,sampleApproved:true,currency:'USD',priceCents,url};
  reviews.push({id:listing.id,variant_count:actual.length,expected_count:expected.length,roster_complete:rosterComplete,all_variants_pass:allVariantReviews,
   owner_approved:listing.owner_approved===true,listing_verified:!!url&&listing.published===true&&listing.vendor_variant_roster_verified===true,ready,
   under_target_or_unreviewed:results.filter(r=>!r.launch_review_pass).length});
 }
 // Intentionally disabled even when a listing passes. Launch requires a separate owner decision.
 return {reviews,ready_count:reviews.filter(r=>r.ready).length,config:{showEntry:false,checkoutEnabled:false,products}};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{
  if(!process.argv[2])throw Error('Usage: node scripts/merch-listing-review.mjs /path/to/private-listing-review.json');
  const report=reviewShopListings(JSON.parse(readFileSync(process.argv[2],'utf8')));
  console.log(JSON.stringify(report,null,2));
  if(!report.reviews.every(r=>r.ready))process.exitCode=2;
 }catch(e){console.error(e.message);process.exitCode=1;}
}
