import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Script} from 'node:vm';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('recovered preview parses and uses the existing account plus a shared catalog',()=>{
const source=read('native/pro-preview.js');new Script(source);
assert.match(source,/has_tablerec_pro/);assert.match(source,/root\.loadGoogleMaps/);assert.match(source,/happy_hour_offers/);assert.match(source,/match_pro_pantry_recipes_v5/);assert.doesNotMatch(source,/functions\.invoke\(['"]discover-happy-hours/);assert.match(source,/recipeCache.clear/);
});
test('pilot bundle uses the original preview, not staging identity overrides',()=>{const source=read('native/prepare-web.mjs');assert.match(source,/TR_PRO_PILOT === '1'/);assert.match(source,/tableRecProPreviewEnabled=true/);assert.doesNotMatch(source,/pro-staging/);assert.match(source,/pro-happy-hour.webp/);});

test('recipe course defaults to full meals and excludes non-meal courses before display',()=>{const source=read('native/pro-preview.js');assert.match(source,/category:'meals'/);assert.match(source,/mealCourses=new Set\(\['entrees','bakes','onepot','pasta','soups'\]\)/);assert.match(source,/mealCourses.has\(m.recipe.course\)/);assert.match(source,/p_category:state.category/);});

test('national viewport catalog queries only visible geography and never downloads the global catalog',async()=>{
 const source=read('native/pro-preview.js');
 const logic=source.slice(source.indexOf('const HAPPY_LIMIT='),source.indexOf('function paintHappyCatalog()'));
 const api=new Script(logic+';({happyCatalogRead,happyCachedArea,happyAreaTooWide,happyPaddedArea,happyAreaContains,clearHappyCatalog})').runInNewContext({});
 const a={south:30.1,north:30.5,west:-98,east:-97.5},sa={south:29.2,north:29.6,west:-98.7,east:-98.2};
 const fakeRows=[{id:'a',latitude:30.3,longitude:-97.8},{id:'sa',latitude:29.4,longitude:-98.5},...Array.from({length:1300},(_,i)=>({id:'other'+i,latitude:40,longitude:-100}))];
 let calls=0;
 const db={from(table){assert.equal(table,'happy_hour_offers');calls++;let rows=fakeRows.slice();return {select(){return this},eq(){return this},gte(k,v){if(k!=='expires_on')rows=rows.filter(r=>r[k]>=v);return this},lte(k,v){rows=rows.filter(r=>r[k]<=v);return this},or(){throw Error('unexpected cross-dateline query')},order(){return this},limit(n){return Promise.resolve({data:rows.slice(0,n)})}}}};
 const first=await api.happyCatalogRead(db,a);assert.equal(first.rows[0].id,'a');
 const second=await api.happyCatalogRead(db,sa);assert.equal(second.rows[0].id,'sa');assert.equal(calls,2);
 assert.equal(api.happyCachedArea(a).rows[0].id,'a');assert.equal(calls,2);
 assert.equal(api.happyCachedArea(a,Date.now()+301000),null);
 assert.equal(api.happyAreaTooWide({south:20,north:50,west:-125,east:-60}),true);
 const wrap={south:50,north:51,west:179,east:-179};assert.equal(api.happyAreaContains(api.happyPaddedArea(wrap),wrap),true);
 assert.doesNotMatch(source.slice(source.indexOf('async function loadAccount'),source.indexOf('async function savePreferences')),/happy_hour_offers/);
});
