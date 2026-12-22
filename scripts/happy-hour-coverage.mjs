// Offline owner QA. Counts reviewed, unexpired, unique catalog locations only.
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import model from '../app-pro-features.js';
const addressKey=o=>String(o.address||'').toLowerCase().replace(/[^a-z0-9]/g,'');
export function auditCoverage(rows,now,{radius=35,target=50,cities=model.cities}={}){
 if(!Array.isArray(rows)||!(now instanceof Date)||!Number.isFinite(now.getTime())||!Number.isFinite(radius)||radius<1||radius>100||!Number.isSafeInteger(target)||target<1)throw Error('Invalid coverage review');
 const current=model.catalogRows(rows.map(offer=>({offer})),now);
 // Deduplicate addresses within each city. Never count candidate or discovery-only records.
 const reports=cities.map(city=>{
  const seen=new Set(),matching=[];
  for(const o of current){const key=addressKey(o);if(!key||seen.has(key)||model.distance(city,o)>radius)continue;seen.add(key);matching.push(o);}
  return {metro:city.name,count:matching.length,shortfall:Math.max(0,target-matching.length),meets_target:matching.length>=target,
   earliest_review:matching.map(o=>o.expires_on).sort()[0]??null};
 });
 return {checked_at:now.toISOString(),radius_miles:radius,target_per_metro:target,reviewed_catalog_locations:new Set(current.map(addressKey).filter(Boolean)).size,metros_meeting_target:reports.filter(r=>r.meets_target).length,metro_count:reports.length,ready:reports.length>0&&reports.every(r=>r.meets_target),metros:reports};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const [file,date,flag]=process.argv.slice(2);
 if(!file||!date||flag&&flag!=='--require-target')throw Error('Usage: node scripts/happy-hour-coverage.mjs CATALOG.json ISO_TIMESTAMP [--require-target]');
 const report=auditCoverage(JSON.parse(await readFile(file,'utf8')),new Date(date));
 console.log(JSON.stringify(report,null,2));if(flag&&!report.ready)process.exitCode=2;
}
