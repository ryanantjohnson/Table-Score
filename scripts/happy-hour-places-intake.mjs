// Offline intake of licensed Overture Places exports. Candidate-only, never published offers.
// No network, database credentials, or Google dependencies.
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import model from '../app-pro-features.js';
import {auditCoverage} from './happy-hour-coverage.mjs';

const arr=v=>Array.isArray(v)?v:[];
const clean=v=>typeof v==='string'?v.trim():'';
const key=v=>clean(v).normalize('NFKD').toLowerCase().replace(/[^a-z0-9]/g,'');
const date=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
const releases=/^\d{4}-\d{2}-\d{2}\.\d+$/;
const licenses=new Set(['CDLA-Permissive-2.0','Apache-2.0','CC0-1.0']);
const diningCategories=new Set(['restaurant','bar','pub','brewery','brewpub','wine_bar','cocktail_bar','sports_bar','tavern','bar_and_grill','gastropub']);
const eligibleCategory=v=>diningCategories.has(v)||/^[a-z0-9_]+_restaurant$/.test(v);
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const docs='https://docs.overturemaps.org/guides/places/';
const reject=(reason)=>({reason});

export function intakePlaces({bytes,manifest,catalog,now,cities=model.cities,radius=35,target=50}){
 if(!(bytes instanceof Uint8Array)||!(now instanceof Date)||!Number.isFinite(now.getTime())||
   !Array.isArray(catalog)||!Array.isArray(cities))throw Error('Invalid input');
 if(!manifest||manifest.provider!=='Overture Maps Foundation'||manifest.theme!=='places'||
   !releases.test(manifest.release||'')||!date(manifest.release.split('.')[0])||
   manifest.release.split('.')[0]>now.toISOString().slice(0,10)||
   manifest.sha256!==sha(bytes)||manifest.license_reviewed!==true||
   !date(manifest.reviewed_on)||manifest.reviewed_on>now.toISOString().slice(0,10)||
   manifest.reviewed_on<manifest.release.split('.')[0]||
   manifest.license_reference!==docs||!manifest.datasets||Object.getPrototypeOf(manifest.datasets)!==Object.prototype||
   !Object.keys(manifest.datasets).length||Object.values(manifest.datasets).some(v=>!licenses.has(v)))throw Error('Unapproved or mismatched source/license manifest');
 const input=JSON.parse(Buffer.from(bytes).toString('utf8'));
 if(input?.type!=='FeatureCollection'||!Array.isArray(input.features)||input.features.length>100000)throw Error('Expected bounded GeoJSON FeatureCollection (up to 100,000 features)');
 const coverage=auditCoverage(catalog,now,{radius,target,cities});
 const remaining=new Map(coverage.metros.map(m=>[m.metro,m.shortfall]));
 // Existing, expired or active, should be reviewed as existing venues rather than added again.
 const knownAddress=new Set(catalog.map(o=>key(o.address)).filter(Boolean));
 const candidates=[],counts={},ids=new Set(),addresses=new Set();
 const count=reason=>counts[reason]=(counts[reason]||0)+1;
 for(const f of input.features){
  const p=f?.properties;
  const candidate=(()=>{
   if(f?.type!=='Feature'||f.geometry?.type!=='Point'||!Array.isArray(f.geometry.coordinates)||f.geometry.coordinates.length<2||!p||p.theme!=='places'||p.type!=='place')return reject('invalid_feature');
   const [longitude,latitude]=f.geometry.coordinates,point={latitude,longitude};
   if(!model.validPoint(point))return reject('invalid_pin');
   const id=clean(p.id??f.id),name=clean(p.names?.primary),cat=clean(p.basic_category||p.taxonomy?.primary);
   if(!id||id.length>200||!name||name.length>300||!eligibleCategory(cat))return reject('not_eligible_dining');
   if(typeof p.confidence!=='number'||!Number.isFinite(p.confidence)||p.confidence<0.75||p.confidence>1||p.operating_status!=='open')return reject('low_confidence_or_not_open');
   const sources=arr(p.sources);
   // Preserve exact source labels and refuse unknown/unreviewed provider datasets.
   if(!sources.length||sources.some(s=>!clean(s?.dataset)||!Object.hasOwn(manifest.datasets,s.dataset)||(s.license!=null&&s.license!==manifest.datasets[s.dataset])))return reject('unknown_source');
   const a=arr(p.addresses).filter(x=>x?.country==='US'&&clean(x.freeform)&&clean(x.locality)&&/^[A-Z]{2}$/.test(x.region||'')&&/^\d{5}(-\d{4})?$/.test(x.postcode||''));
   if(a.length!==1)return reject('missing_or_ambiguous_us_address');
   const addr=a[0],address=[clean(addr.freeform),clean(addr.locality),clean(addr.region)+' '+clean(addr.postcode)].join(', ');
   if(address.length>400)return reject('invalid_address');
   const metro=cities.map(city=>({city,miles:model.distance(city,point)})).filter(m=>m.miles<=radius).sort((a,b)=>a.miles-b.miles||a.city.name.localeCompare(b.city.name))[0]?.city.name;
   if(!metro)return reject('outside_selected_metros');
   const website=arr(p.websites).map(model.safeLink).find(Boolean)??null;
   return {status:'needs_source_review',candidate_id:'overture:'+id,name,address,...point,metro,
      category:cat,confidence:p.confidence,venue_url_candidate:website,
      provenance:{provider:manifest.provider,release:manifest.release,feature_id:id,version:p.version??null,
       export_sha256:manifest.sha256,license_reference:manifest.license_reference,license_reviewed_on:manifest.reviewed_on,
       sources:sources.map(s=>({dataset:s.dataset,license:manifest.datasets[s.dataset],property:clean(s.property)||null,record_id:clean(s.record_id)||null,update_time:clean(s.update_time)||null}))},
      review_needed:['Confirm restaurant is open and exact address/pin','Confirm location-specific published happy hour days, times and deals','Review holidays and set actual verification and expiration dates']};
  })();
  if(candidate.reason){count(candidate.reason);continue;}
  // Group on exact normalized address AND name so co-located different venues aren't silently merged.
  // A matching existing catalog address is held for manual reconciliation, not counted as a new listing.
  const matchKey=key(candidate.name)+'|'+key(candidate.address);
  if(knownAddress.has(key(candidate.address))){count('existing_catalog_address');continue;}
  if(ids.has(candidate.candidate_id)||addresses.has(matchKey)){count('duplicate_candidate');continue;}
  ids.add(candidate.candidate_id);addresses.add(matchKey);candidates.push(candidate);
 }
 // Favor unserved metros, then official URL leads, then data confidence. No automatic publication.
 candidates.sort((a,b)=>(remaining.get(b.metro)||0)-(remaining.get(a.metro)||0)||
  Number(!!b.venue_url_candidate)-Number(!!a.venue_url_candidate)||b.confidence-a.confidence||a.candidate_id.localeCompare(b.candidate_id));
 return {reviewed_on:now.toISOString(),release:manifest.release,source_feature_count:input.features.length,
  candidate_count:candidates.length,rejected:counts,coverage,publication_allowed:false,
  google_requests:0,candidates};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const [exportPath,manifestPath,catalogPath,asOf]=process.argv.slice(2);
 if(!exportPath||!manifestPath||!catalogPath||!asOf)throw Error('Usage: node scripts/happy-hour-places-intake.mjs EXPORT.geojson LICENSE-MANIFEST.json CATALOG.json ISO_TIMESTAMP');
 const bytes=await readFile(exportPath);
 const manifest=JSON.parse(await readFile(manifestPath,'utf8')),catalog=JSON.parse(await readFile(catalogPath,'utf8'));
 console.log(JSON.stringify(intakePlaces({bytes,manifest,catalog,now:new Date(asOf)}),null,2));
}
