import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {intakePlaces} from '../scripts/happy-hour-places-intake.mjs';
const catalog=JSON.parse(await readFile(new URL('../supabase/data/happy-hour-2026-12-22.json', import.meta.url),'utf8'));
const now=new Date('2026-12-22T18:00:00Z');
const a={freeform:'123 Fictional St',locality:'Houston',region:'TX',postcode:'77001',country:'US'};
const feature=(id,coord=[-95.36,29.76],props={})=>({type:'Feature',geometry:{type:'Point',coordinates:coord},properties:{id,theme:'places',type:'place',version:1,names:{primary:'Fixture Bistro'},basic_category:'restaurant',confidence:.9,operating_status:'open',sources:[{dataset:'Foursquare',property:'',record_id:'fixture-record'}],addresses:[a],websites:['https://example.com'],...props}});
const config=features=>{
 const bytes=Buffer.from(JSON.stringify({type:'FeatureCollection',features}));
 return {bytes,catalog,now,manifest:{provider:'Overture Maps Foundation',theme:'places',release:'2026-12-16.0',
  sha256:createHash('sha256').update(bytes).digest('hex'),license_reviewed:true,reviewed_on:'2026-12-22',
  license_reference:'https://docs.overturemaps.org/guides/places/',datasets:{Foursquare:'Apache-2.0'}}};
};
test('licensed intake retains source and exact coordinates as candidates, never invents specials or increases reviewed coverage',()=>{
 const input=config([feature('a'),feature('b',[-97.74,30.27],{addresses:[{...a,locality:'Austin',postcode:'78701'}]})]);
 const report=intakePlaces(input);
 assert.equal(report.candidate_count,2);assert.equal(report.google_requests,0);assert.equal(report.publication_allowed,false);
 assert.equal(report.candidates[0].metro,'Houston, TX');assert.equal(report.candidates[0].longitude,-95.36);
 assert.equal(report.candidates[0].provenance.sources[0].license,'Apache-2.0');
 assert.equal(report.candidates[0].status,'needs_source_review');assert.ok(!('offer' in report.candidates[0]));
 assert.equal(report.coverage.reviewed_catalog_locations,59);assert.equal(report.coverage.metros_meeting_target,0);
 assert.equal(report.candidates[0].provenance.export_sha256,input.manifest.sha256);
});
test('invalid address, closed venue, unknown source, duplicate, unknown provenance and bad category are excluded',()=>{
 const input=config([feature('a'),feature('a'),feature('duplicate'),feature('closed',undefined,{operating_status:'permanently_closed'}),feature('unknown',undefined,{sources:[{dataset:'Google'}]}),feature('badlicense',undefined,{sources:[{dataset:'Foursquare',license:'unknown'}]}),feature('badaddr',undefined,{addresses:[]}),feature('gym',undefined,{basic_category:'gym'}),feature('badpin',[0,0]),feature('low',undefined,{confidence:.2}),feature('outside',[-150,60])]);
 const r=intakePlaces(input);assert.equal(r.candidate_count,1);
 assert.deepEqual(r.rejected,{duplicate_candidate:2,low_confidence_or_not_open:2,unknown_source:2,missing_or_ambiguous_us_address:1,not_eligible_dining:1,invalid_pin:1,outside_selected_metros:1});
});
test('unapproved license, altered data or unknown license fail closed',()=>{
 for(const patch of [{license_reviewed:false},{sha256:'bad'},{datasets:{Foursquare:'unknown'}},{release:'2027-01-01.0'}]){
  const input=config([feature('a')]);Object.assign(input.manifest,patch);assert.throws(()=>intakePlaces(input),/manifest/);
 }
});
test('different venues at same address are held separately; already catalogued exact address is excluded',()=>{
 const row={...catalog[0],address:'123 Fictional St, Houston, TX 77001'};
 const input=config([feature('a'),feature('b',undefined,{names:{primary:'Other Fixture Bistro'}})]);
 assert.equal(intakePlaces(input).candidate_count,2);
 input.catalog=[row];assert.deepEqual(intakePlaces(input).rejected,{existing_catalog_address:2});
});
