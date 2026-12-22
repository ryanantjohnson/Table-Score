import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import model from '../app-pro-features.js';
import {reviewQueue,inspectReview} from '../scripts/happy-hour-review.mjs';
const rows=JSON.parse(await readFile(new URL('../supabase/data/happy-hour-2026-12-21.json',import.meta.url),'utf8'));
test('catalog source, pin, dates, unique venue and schedules are structurally valid',()=>{
 assert.equal(rows.length,58);
 assert.equal(new Set(rows.map(r=>r.id)).size,rows.length);
 assert.equal(new Set(rows.map(r=>r.address)).size,rows.length);
 assert.equal(model.catalogRows(rows.map(offer=>({offer})),new Date('2026-12-21T18:00:00Z')).length,58);
 for(const r of rows){
  assert.ok(model.safeLink(r.venue_url));assert.ok(r.review_note);assert.ok(r.coordinate_source);
  assert.ok(['brand_published','location_published'].includes(r.source_scope));
  assert.ok(r.expires_on>r.checked_on);assert.ok(r.expires_on<='2026-12-28');
  assert.equal(model.scheduleLines(r.schedule).length,r.schedule.length);
  if(r.phone)assert.ok(model.safePhone(r.phone));
 }
 assert.equal(model.catalogRows(rows.map(offer=>({offer})),new Date('2026-12-29T12:00:00Z')).length,0);
 assert.equal(model.distance({latitude:29.76,longitude:-95.37},rows.find(r=>r.id==='north-italia-woodlands'))<50,true);
});
test('contact actions and closure notices do not allow malformed input',()=>{
 assert.equal(model.safePhone('512-555-1234'),'tel:+15125551234');
 assert.equal(model.safePhone('javascript:alert(1)'),null);
 assert.equal(model.closureNote(rows.find(r=>r.id==='brewtorium-highland')),'Published closure: 2026-12-24, 2026-12-25');
});
test('due dates deduplicate sources, never extend expiration, and identify holiday early reviews',()=>{
 const original=JSON.stringify(rows);
 const due=reviewQueue(rows,'2026-12-21');
 assert.equal(due.length,0);
 const next=reviewQueue(rows,'2026-12-22');
 assert.deepEqual(next.map(g=>g.venues[0].id),['blue-corn-rr']);
 const all=reviewQueue(rows,'2026-12-25');
 assert.equal(all.reduce((n,g)=>n+g.venues.length,0),58);
 assert.ok(all.length<58);
 assert.equal(JSON.stringify(rows),original);
});
test('source-review result is always manual review; robots block reads and missing evidence does not renew',async()=>{
 const entry={source_url:'https://example.com/menu',venues:[{id:'a'}],earliest_expiration:'2026-12-22'};
 let count=0;
 const blocked=await inspectReview(entry,{read:async()=>{count++;return {status:200,text:'User-agent: *\nDisallow: /menu'};}});
 assert.equal(blocked.status,'manual_review_blocked');assert.equal(count,1);
 const found=await inspectReview(entry,{read:async u=>u.endsWith('robots.txt')?{status:404,text:''}:{status:200,url:u,text:'<h2>Happy Hour</h2> Weekdays 3 PM–6 PM $5 snacks'}});
 assert.equal(found.status,'manual_review_offer_text_found');assert.equal(found.earliest_expiration,entry.earliest_expiration);
 const missing=await inspectReview(entry,{read:async u=>u.endsWith('robots.txt')?{status:404,text:''}:{status:200,url:u,text:'No menu'}});
 assert.equal(missing.status,'manual_review_no_detectable_offer');
});
