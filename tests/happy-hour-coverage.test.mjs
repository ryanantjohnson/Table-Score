import test from 'node:test';
import assert from 'node:assert/strict';
import model from '../app-pro-features.js';
import {auditCoverage,marketTarget} from '../scripts/happy-hour-coverage.mjs';
import {readFile} from 'node:fs/promises';
const date=new Date('2026-12-22T18:00:00Z');
const fixture={id:'houston-one',name:'Fixture',address:'100 Main Street, Houston TX',latitude:29.7604,longitude:-95.3698,timezone:'America/Chicago',active:true,checked_on:'2026-12-21',expires_on:'2026-12-28',source_url:'https://example.com/deals',offer:'Fixture',schedule:[{days:[1,2],start:900,end:1080}]};
test('metro selector covers Texas and other regions, accepts only exact predefined choices',()=>{
 assert(model.cities.length>=25);
 assert.deepEqual(model.cityPoint('Houston, TX'),{name:'Houston, TX',latitude:29.7604,longitude:-95.3698});
 assert.equal(model.cityPoint('Houston'),null);
 for(const c of model.cities)assert(model.validPoint(c));
});
test('coverage does not count duplicate addresses, expired or unreviewed offers or other metros',()=>{
 const rows=[fixture,{...fixture,id:'dup',address:'100 MAIN STREET, Houston TX'},{...fixture,id:'expired',address:'200 Main',expires_on:'2026-12-21'},{...fixture,id:'candidate',address:'300 Main',active:false},{...fixture,id:'future',address:'400 Main',checked_on:'2026-12-23'},{...fixture,id:'missing',address:'500 Main',schedule:[]}];
 const report=auditCoverage(rows,date,{cities:[model.cityPoint('Houston, TX'),model.cityPoint('Dallas–Fort Worth, TX')],target:2});
 assert.equal(report.metros[0].count,1);assert.equal(report.metros[0].shortfall,1);assert.equal(report.metros[1].count,0);assert.equal(report.ready,false);
});
test('real catalog audit flags weak metros, not a simulated national success',async()=>{
 const rows=JSON.parse(await readFile(new URL('../supabase/data/happy-hour-2026-12-22.json',import.meta.url),'utf8'));
 const report=auditCoverage(rows,date);
 assert.equal(report.ready,false);assert.equal(report.metros.find(c=>c.metro==='Phoenix, AZ').count,1);
 assert.equal(report.metros.find(c=>c.metro==='Waco, TX').count,0);
 assert.equal(report.metros.find(c=>c.metro==='San Antonio, TX').meets_target,false);
 assert.equal(auditCoverage(rows,new Date('2027-01-01T18:00:00Z')).reviewed_catalog_locations,0);
});
test('new source evidence and expiry are explicit; original catalog not rewritten',async()=>{
 const original=JSON.parse(await readFile(new URL('../supabase/data/happy-hour-2026-12-21.json',import.meta.url),'utf8'));
 const current=JSON.parse(await readFile(new URL('../supabase/data/happy-hour-2026-12-22.json',import.meta.url),'utf8'));
 assert.deepEqual(current.slice(0,original.length),original);
 assert.equal(current.length,59);assert.equal(new Set(current.map(r=>r.id)).size,current.length);
 const phoenix=current.at(-1);
 assert.equal(phoenix.id,'north-italia-phoenix-arcadia');assert.equal(phoenix.timezone,'America/Phoenix');
 assert.deepEqual(phoenix.closed_dates,['2026-12-25']);assert.equal(phoenix.checked_on,'2026-12-22');
 assert.match(phoenix.coordinate_source,/matched venue name, street, postcode, phone/);
 assert.deepEqual(model.scheduleLines(phoenix.schedule),['Mon, Tue, Wed, Thu, Fri · 3:00 PM–6:00 PM']);
});

test('market coverage goals use the higher Pro minimum and distinguish stretch and fallback tiers',()=>{
 assert.deepEqual(marketTarget('Austin, TX'),{minimum:200,stretch:500});
 assert.deepEqual(marketTarget('Dallas–Fort Worth, TX'),{minimum:200,stretch:500});
 assert.deepEqual(marketTarget('Nashville, TN'),{minimum:200,stretch:500});
 assert.deepEqual(marketTarget('Waco, TX'),{minimum:25,stretch:75});
 assert.deepEqual(marketTarget('Corpus Christi, TX'),{minimum:75,stretch:200});
 const report=auditCoverage([fixture],date,{cities:[model.cityPoint('Houston, TX'),model.cityPoint('Temple, TX')]});
 assert.equal(report.metros[0].target,200);assert.equal(report.metros[0].shortfall,199);
 assert.equal(report.metros[1].target,25);assert.equal(report.target_per_metro,null);
 assert.equal(report.ready,false);
});
