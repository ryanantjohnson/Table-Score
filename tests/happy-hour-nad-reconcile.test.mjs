import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {NAD_LAYER,NAD_LICENSE,queryPlan,reconcile} from '../scripts/happy-hour-nad-reconcile.mjs';
const candidate={name:'Test Restaurant',address:'1700 Post Oak Boulevard, Suite 190, Houston, TX 77056',source_url:'https://example.com/menu',reviewed_on:'2026-12-22',review_needed:'Confirm address point and offer'};
const point={OBJECTID:1,UUID:'fixture-1',AddNo_Full:'1700',Add_Number:1700,StNam_Full:'Post Oak Blvd',Unit:'STE 190',Post_City:'Houston',State:'TX',Zip_Code:'77056',Longitude:-95.46,Latitude:29.74,Placement:'Structure - Interior',AddAuth:'Fixture City',DataSet_ID:'fixture'};
function pack(features,extra={}){
 const bytes=Buffer.from(JSON.stringify({features:features.map(attributes=>({attributes})),...extra}));
 return {bytes,manifest:{source:NAD_LAYER,license_reference:NAD_LICENSE,source_reviewed:true,compiled_on:'2026-09-30',retrieved_on:'2026-12-22',sha256:createHash('sha256').update(bytes).digest('hex')}};
}
test('real 17-lead plan has targeted public address lookups and no Google requests',()=>{
 const rows=JSON.parse(readFileSync(new URL('../supabase/data/happy-hour-review-candidates.json',import.meta.url)));
 const plan=queryPlan(rows);assert.equal(plan.groups.length,17);assert.equal(plan.google_requests,0);assert.equal(plan.publication_allowed,false);assert.equal(plan.groups.filter(x=>x.status==='address_query_ready').length,15);
 assert.ok(plan.groups.filter(x=>x.url).every(x=>x.url.startsWith(NAD_LAYER+'/query?')));
});
test('exact unit, city, zip, number, complete provenance and precise address evidence required',()=>{
 const result=reconcile([candidate],[pack([point])]);assert.equal(result.results[0].status,'address_point_needs_venue_review');assert.equal(result.publication_allowed,false);assert.equal(result.results[0].coordinate_evidence.record_id,point.UUID);
});
test('wrong or missing suite, street, city, number or postal code rejected',()=>{
 for(const bad of [{Unit:'191'},{Unit:null},{StNam_Full:'Post Oak Drive'},{Post_City:'Dallas'},{AddNo_Full:'1701'},{Zip_Code:'77057'},{Building:'Q'}])assert.equal(reconcile([candidate],[pack([{...point,...bad}])]).results[0].status,'no_exact_address_match');
});
test('parcel, interpolated and source-less points stay unapproved',()=>{
 for(const bad of [{Placement:'Parcel - Centroid'},{Placement:'Geocoded'},{DataSet_ID:''},{Latitude:0}])assert.equal(reconcile([candidate],[pack([{...point,...bad}])]).results[0].status,'insufficient_point_quality');
});
test('ambiguous points are not silently selected',()=>{
 assert.equal(reconcile([candidate],[pack([point,{...point,UUID:'fixture-2',Latitude:29.75}])]).results[0].status,'ambiguous_address_match');
});
test('replayed identical source points do not cause duplicate match',()=>{
 const e=pack([point]);assert.equal(reconcile([candidate],[e,e]).results[0].status,'address_point_needs_venue_review');
});
test('bad or truncated exports rejected',()=>{
 const e=pack([point]);assert.throws(()=>reconcile([candidate],[{...e,manifest:{...e.manifest,sha256:'wrong'}}]));assert.throws(()=>reconcile([candidate],[pack([point],{exceededTransferLimit:true})]));assert.throws(()=>reconcile([candidate],[pack([],{error:{message:'bad'}})]));
});
test('no suite guessing for complex addresses',()=>{
 assert.equal(queryPlan([{...candidate,address:'7000 E Mayo Blvd Bldg 27, Phoenix, AZ 85054'}]).groups[0].status,'manual_address_review');
});
