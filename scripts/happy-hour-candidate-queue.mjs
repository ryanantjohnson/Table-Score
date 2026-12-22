// Offline conversion only. Never publishes an offer, performs lookups, or requires credentials.
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
const trim=v=>typeof v==='string'?v.trim():'';
const key=v=>trim(v).normalize('NFKC').toLowerCase().replace(/[\p{P}\p{Z}\s]+/gu,' ').trim();
const hash=v=>createHash('sha256').update(v).digest('hex');
const date=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
const url=v=>{try{const u=new URL(v);return u.protocol==='https:'&&!u.username&&!u.password&&u.hostname&&v.length<=2000?v:null;}catch{return null;}};
const licenses=new Set(['CDLA-Permissive-2.0','Apache-2.0','CC0-1.0']);
function base(r,observed_on,review_note){
 const name=trim(r.name),address=trim(r.address);
 if(!name||name.length>300||!address||address.length>400||!date(observed_on)||!review_note||review_note.length>4000)throw Error('Incomplete candidate evidence');
 return {status:'needs_source_review',name,address,observed_on,review_note};
}
export function candidateBatches(input,kind){
 let records;
 if(kind==='venue-research'){
  if(!Array.isArray(input))throw Error('Expected venue research array');
  records=input.map(r=>{
   const evidence=base(r,r.reviewed_on,trim(r.review_needed)),source_url=url(trim(r.source_url));
   if(!source_url)throw Error('A venue research source URL is required');
   return {...evidence,candidate_id:'venue:'+hash(key(evidence.name)+'|'+key(evidence.address)),source_kind:'venue_research',
     source_url,phone:trim(r.phone)||null,provenance:{provider:'TableRec venue research',source_url}};
  });
 }else if(kind==='overture'){
  if(input?.publication_allowed!==false||input.google_requests!==0||!Array.isArray(input.candidates)||input.candidate_count!==input.candidates.length||typeof input.reviewed_on!=='string')throw Error('Expected candidate-only Overture intake report');
  records=input.candidates.map(r=>{
   const p=r.provenance;
   if(r.status!=='needs_source_review'||!p||p.provider!=='Overture Maps Foundation'||p.release!==input.release||
      !/^overture:[A-Za-z0-9_.:-]{1,200}$/.test(r.candidate_id)||r.candidate_id!=='overture:'+p.feature_id||
      !/^[0-9a-f]{64}$/.test(p.export_sha256)||!date(p.license_reviewed_on)||
      p.license_reference!=='https://docs.overturemaps.org/guides/places/'||!Array.isArray(p.sources)||!p.sources.length||
      p.sources.some(s=>!trim(s.dataset)||!licenses.has(s.license))||!Array.isArray(r.review_needed)||
      !Number.isFinite(r.latitude)||!Number.isFinite(r.longitude)||Math.abs(r.latitude)>90||Math.abs(r.longitude)>180||(!r.latitude&&!r.longitude))throw Error('Invalid Overture provenance or candidate');
   return {...base(r,input.reviewed_on.slice(0,10),r.review_needed.map(trim).filter(Boolean).join('; ')),candidate_id:r.candidate_id,source_kind:'overture',
     source_url:url(r.venue_url_candidate),latitude:r.latitude,longitude:r.longitude,metro:r.metro,category:r.category,confidence:r.confidence,provenance:p};
  });
 }else throw Error('Unknown source kind');
 // A report may be replayed safely; different observations for the same ID are retained.
 const batches=[];for(let i=0;i<records.length;i+=500)batches.push(records.slice(i,i+500));
 return batches;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const [kind,path]=process.argv.slice(2);if(!kind||!path)throw Error('Usage: node scripts/happy-hour-candidate-queue.mjs venue-research|overture INPUT.json');
 const batches=candidateBatches(JSON.parse(await readFile(path,'utf8')),kind);
 console.log(JSON.stringify({candidate_count:batches.flat().length,publication_allowed:false,batches},null,2));
}
