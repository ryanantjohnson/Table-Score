// Offline reconciliation of official USDOT NAD address points against venue-research leads.
// A match is address evidence, never a verified restaurant or published Happy Hour.
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {candidateBatches} from './happy-hour-candidate-queue.mjs';

export const NAD_LAYER='https://services.arcgis.com/xOi1kZaI0eWDREZv/arcgis/rest/services/Address_Points_from_National_Address_Database_view/FeatureServer/0';
export const NAD_LICENSE='https://www.transportation.gov/mission/open/gis/national-address-database/national-address-database-nad-disclaimer';
const fields='OBJECTID,UUID,AddNo_Full,Add_Number,StNam_Full,Unit,Building,Floor,Room,Post_City,Inc_Muni,State,Zip_Code,Longitude,Latitude,Placement,AddAuth,DataSet_ID';
const clean=v=>typeof v==='string'?v.trim():'';
const sha=b=>createHash('sha256').update(b).digest('hex');
const d=v=>typeof v==='string'&&/^\d{4}-\d\d-\d\d$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
const synonyms={blvd:'boulevard',st:'street',rd:'road',ave:'avenue',pkwy:'parkway',dr:'drive',ln:'lane',ct:'court',hwy:'highway',n:'north',s:'south',e:'east',w:'west',ne:'northeast',nw:'northwest',se:'southeast',sw:'southwest'};
const norm=v=>clean(v).toLowerCase().replace(/&/g,' and ').replace(/[.]/g,'').replace(/\s+/g,' ').trim();
const street=v=>norm(v).split(' ').map(w=>synonyms[w]||w).join(' ');
const unit=v=>norm(v).replace(/^(?:suite|ste|unit)\s*[:#-]?\s*|^#\s*/,'').toUpperCase();
const quote=v=>"'"+String(v).replace(/'/g,"''")+"'";
function address(value){
 const m=clean(value).match(/^(.+),\s*([^,]+),\s*([A-Z]{2})\s+(\d{5})(?:-\d{4})?$/);
 if(!m)return null;
 let line=m[1].trim(),city=m[2].trim(),sub='';
 const u=line.match(/(?:,\s*|\s+)(?:suite|ste|unit|#)\s*#?\s*([A-Za-z0-9-]+)$/i);
 if(u){sub=unit(u[1]);line=line.slice(0,u.index).trim();}
 // Skip complex building, floor, dual, and international addresses instead of guessing.
 if(/[,#]|\b(?:bldg|building|floor|level|room|apt|apartment|suite|ste|unit)\b/i.test(line))return null;
 const a=line.match(/^(\d+)\s+(.+)$/);if(!a||!city||!a[2].trim())return null;
 return {number:a[1],street:street(a[2]),city:norm(city),state:m[3],zip:m[4],unit:sub};
}
const sourceCities=r=>[r.Post_City,r.Inc_Muni].map(norm).filter(Boolean);
function addressMatches(a,r){
 const number=clean(r.AddNo_Full)||String(r.Add_Number??'');
 return number===a.number&&street(r.StNam_Full)===a.street&&r.State===a.state&&String(r.Zip_Code??'').slice(0,5)===a.zip&&sourceCities(r).includes(a.city)&&
  unit(r.Unit)===a.unit&&!clean(r.Building)&&!clean(r.Floor)&&!clean(r.Room);
}
function precise(r){
 return ['Structure - Rooftop','Structure - Entrance','Structure - Interior'].includes(r.Placement)&&
  Number.isFinite(r.Latitude)&&Number.isFinite(r.Longitude)&&r.Latitude>=18&&r.Latitude<=72&&r.Longitude>=-180&&r.Longitude<=-60&&
  !!clean(r.UUID)&&!!clean(r.AddAuth)&&!!clean(r.DataSet_ID);
}
function leads(input){return candidateBatches(input,'venue-research').flat().map(r=>({candidate_id:r.candidate_id,name:r.name,address:r.address,parsed:address(r.address)}));}
export function queryPlan(input){
 const rows=leads(input),groups=[];
 // Query only known business street numbers and postal codes; no user location or address export.
 for(const r of rows){
  const a=r.parsed;if(!a){groups.push({candidate_id:r.candidate_id,status:'manual_address_review'});continue;}
  const units=a.unit?`UPPER(Unit) IN (${[a.unit,'STE '+a.unit,'SUITE '+a.unit,'UNIT '+a.unit,'#'+a.unit].map(quote).join(',')})`:"(Unit IS NULL OR Unit='')";
  const where=`State=${quote(a.state)} AND Zip_Code=${quote(a.zip)} AND Add_Number=${Number(a.number)} AND ${units}`;
  const query=new URLSearchParams({where,outFields:fields,returnGeometry:'false',resultRecordCount:'100',f:'pjson'});
  groups.push({candidate_id:r.candidate_id,status:'address_query_ready',url:NAD_LAYER+'/query?'+query});
 }
 return {publication_allowed:false,google_requests:0,groups};
}
export function reconcile(input,exports){
 if(!Array.isArray(exports)||exports.length>500)throw Error('Expected bounded saved NAD exports');
 const records=new Map();
 for(const x of exports){
  if(!(x.bytes instanceof Uint8Array)||!x.manifest||x.manifest.source!==NAD_LAYER||x.manifest.license_reference!==NAD_LICENSE||
    x.manifest.source_reviewed!==true||!d(x.manifest.compiled_on)||!d(x.manifest.retrieved_on)||x.manifest.compiled_on>x.manifest.retrieved_on||x.manifest.sha256!==sha(x.bytes))throw Error('Invalid source or export manifest');
  const f=JSON.parse(Buffer.from(x.bytes).toString());
  if(f.error||f.exceededTransferLimit===true||!Array.isArray(f.features)||f.features.length>10000)throw Error('Incomplete or failed NAD query');
  for(const feature of f.features){
   const r=feature?.attributes;if(!r||!clean(r.UUID))continue;
   const k=r.UUID+'|'+x.manifest.sha256;
   records.set(k,{r,manifest:x.manifest});
  }
 }
 const results=leads(input).map(row=>{
  if(!row.parsed)return {candidate_id:row.candidate_id,status:'manual_address_review'};
  const all=[...records.values()].filter(x=>addressMatches(row.parsed,x.r));
  const unique=new Map(all.map(x=>[x.r.UUID+'|'+x.r.Latitude+'|'+x.r.Longitude+'|'+x.r.Placement,x]));
  if(!unique.size)return {candidate_id:row.candidate_id,status:'no_exact_address_match'};
  if(unique.size!==1)return {candidate_id:row.candidate_id,status:'ambiguous_address_match',match_count:unique.size};
  const {r,manifest}=[...unique.values()][0];if(!precise(r))return {candidate_id:row.candidate_id,status:'insufficient_point_quality'};
  return {candidate_id:row.candidate_id,status:'address_point_needs_venue_review',name:row.name,address:row.address,coordinate_evidence:{latitude:r.Latitude,longitude:r.Longitude,placement:r.Placement,record_id:r.UUID,address_authority:r.AddAuth,dataset_id:r.DataSet_ID,...manifest}};
 });
 return {publication_allowed:false,google_requests:0,results};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const [mode,leadsPath,...paths]=process.argv.slice(2);
 if(!leadsPath||!['plan','reconcile'].includes(mode)||mode==='reconcile'&&(!paths.length||paths.length%2))throw Error('Usage: node scripts/happy-hour-nad-reconcile.mjs plan LEADS.json | reconcile LEADS.json EXPORT.json MANIFEST.json [EXPORT.json MANIFEST.json ...]');
 const candidates=JSON.parse(await readFile(leadsPath,'utf8'));
 const entries=[];for(let i=0;i<paths.length;i+=2)entries.push({bytes:await readFile(paths[i]),manifest:JSON.parse(await readFile(paths[i+1],'utf8'))});
 console.log(JSON.stringify(mode==='plan'?queryPlan(candidates):reconcile(candidates,entries),null,2));
}
