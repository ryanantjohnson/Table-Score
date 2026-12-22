import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {candidateBatches} from '../scripts/happy-hour-candidate-queue.mjs';
const manual={name:'Example Restaurant',address:'10 Main St, Houston, TX 77001',source_url:'https://example.com/happy-hour',review_needed:'Check exact pin',reviewed_on:'2026-12-22',phone:'555-0100'};
const feature={name:'Example Bar',address:'20 Main St, Houston, TX 77001',status:'needs_source_review',candidate_id:'overture:abc-123',latitude:29.7,longitude:-95.4,metro:'Houston',category:'bar',confidence:0.9,venue_url_candidate:'https://example.com',review_needed:['Check published offers'],provenance:{provider:'Overture Maps Foundation',release:'2026-12-16.0',feature_id:'abc-123',export_sha256:'a'.repeat(64),license_reviewed_on:'2026-12-22',license_reference:'https://docs.overturemaps.org/guides/places/',sources:[{dataset:'fixture',license:'CC0-1.0'}]}};
const report={publication_allowed:false,google_requests:0,reviewed_on:'2026-12-22T18:00:00Z',release:'2026-12-16.0',candidate_count:1,candidates:[feature]};
test('existing research creates 17 distinct candidate IDs without pins',()=>{
 const rows=JSON.parse(readFileSync(new URL('../supabase/data/happy-hour-review-candidates.json',import.meta.url)));
 const payload=candidateBatches(rows,'venue-research').flat();
 assert.equal(payload.length,17);assert.equal(new Set(payload.map(x=>x.candidate_id)).size,17);
 assert.ok(payload.every(x=>x.status==='needs_source_review'&&x.latitude===undefined&&x.longitude===undefined));
});
test('stable manual identity retains updated source evidence',()=>{
 const [a]=candidateBatches([manual],'venue-research').flat();
 const [b]=candidateBatches([{...manual,name:'EXAMPLE RESTAURANT',review_needed:'New check',reviewed_on:'2026-12-23'}],'venue-research').flat();
 assert.equal(a.candidate_id,b.candidate_id);assert.notDeepEqual(a,b);
});
test('manual evidence rejects missing URL and invalid date',()=>{
 for(const bad of [{source_url:'javascript:bad'},{source_url:''},{reviewed_on:'2026-02-30'},{review_needed:''}])assert.throws(()=>candidateBatches([{...manual,...bad}],'venue-research'));
});
test('batches are bounded',()=>{
 assert.deepEqual(candidateBatches(Array.from({length:1001},(_,i)=>({...manual,address:i+' Main St'})),'venue-research').map(x=>x.length),[500,500,1]);
});
test('Overture source, pin and review history preserved without approved listing',()=>{
 const [x]=candidateBatches(report,'overture').flat();
 assert.equal(x.status,'needs_source_review');assert.equal(x.candidate_id,feature.candidate_id);assert.equal(x.latitude,feature.latitude);assert.deepEqual(x.provenance,feature.provenance);
});
test('reject tampered reports and dubious evidence',()=>{
 for(const bad of [{publication_allowed:true},{google_requests:1},{candidate_count:2}])assert.throws(()=>candidateBatches({...report,...bad},'overture'));
 for(const bad of [{status:'approved'},{latitude:100},{candidate_id:'overture:wrong'},{provenance:{...feature.provenance,sources:[{dataset:'fixture',license:'unknown'}]}}])assert.throws(()=>candidateBatches({...report,candidates:[{...feature,...bad}]},'overture'));
});
