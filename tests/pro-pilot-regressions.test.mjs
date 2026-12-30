import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Script} from 'node:vm';
import {installProCustomization} from '../native/pro-customization-hooks.mjs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const source=read('native/pro-preview.js');
test('viewport discovery prioritizes local tiles and narrows on zoom, even with results elsewhere',()=>{
 const code=source.slice(source.indexOf('function pilotGrid'),source.indexOf('function happyDiscoveryView'));
 const state={happyCenter:{latitude:29.42,longitude:-98.49},happyDiscovery:{},happyDiscoveryBusy:false};
 const happyCompletedAreas=new Map();
 let bounds={north:29.5,south:29.3,west:-98.6,east:-98.4};
 const ctx={state,happyCompletedAreas,access:true,canDiagnoseHappy:()=>true,view:'happy',filteredHappyDeals:()=>[],locationPoint:x=>x,browseCoords:()=>null,happyRequestBounds:()=>bounds,happyAreaValid:()=>true,pilotFlight:null};
 const api=new Script(code+';({pilotAreaKey,pilotEligible,pilotTarget,mergePilotRows})').runInNewContext(ctx);
 const coarse=api.pilotAreaKey(state.happyCenter);
 assert.ok(coarse.startsWith('20:'));assert.ok(api.pilotEligible());
 ctx.canDiagnoseHappy=()=>false;assert.equal(api.pilotEligible(),false);
 ctx.canDiagnoseHappy=()=>true;const first=api.pilotAreaKey(api.pilotTarget());
 happyCompletedAreas.set(first,{rows:[{id:'pilot:x',place_id:'x',discovered:true,checked_on:new Date().toISOString().slice(0,10)}]});
 assert.ok(api.pilotEligible());assert.notEqual(api.pilotAreaKey(api.pilotTarget()),first);
 const rows=api.mergePilotRows([{id:'saved-x',place_id:'x'}]);assert.equal(rows.length,1);assert.equal(rows[0].id,'saved-x');
 ctx.filteredHappyDeals=()=>Array.from({length:12},()=>({latitude:29.49,longitude:-98.41}));assert.ok(api.pilotEligible());
 bounds={north:29.43,south:29.41,west:-98.50,east:-98.48};
 assert.ok(api.pilotAreaKey(state.happyCenter).startsWith('100:'));assert.notEqual(api.pilotAreaKey(state.happyCenter),coarse);
 const t=api.pilotTarget();assert.ok(t.latitude>=bounds.south&&t.latitude<bounds.north&&t.longitude>=bounds.west&&t.longitude<bounds.east);
});
test('nearby selection recenters without trapping the screen',()=>{
 const code=source.slice(source.indexOf('let happySnapshotTrigger='),source.indexOf('function renderHappySnapshot'));
 let center,rendered=0,scrolled=0;
 const d={id:'a',latitude:30.4,longitude:-97.6};const state={happyBounds:{}};
 const ctx={access:true,view:'happy',DEALS:[d],state,document:{activeElement:{}},happyMap:{setCenter:x=>center=x},withinHappyBounds:()=>false,renderHappySnapshot:()=>rendered++,screen:{querySelector:()=>({scrollIntoView:()=>scrolled++})}};
 const api=new Script(code+';({openHappySnapshot})').runInNewContext(ctx);api.openHappySnapshot('a');
 assert.equal(center.lat,30.4);assert.equal(center.lng,-97.6);assert.equal(rendered,1);assert.equal(scrolled,1);assert.equal(state.happySelected,'a');
 assert.doesNotMatch(source.slice(source.indexOf('let happySnapshotTrigger='),source.indexOf('function disposeHappyMap')),/setAttribute\('inert'|body\.style\.overflow|aria-modal/);
});
test('native mounts put Pro rewards inside existing sections, not another dropdown',()=>{
 const html=installProCustomization(read('index.html'));
 assert.match(html,/<div id="trProfileTitleHint"[^>]*><\/div><div id="trProTitles" hidden><\/div><\/section>/);
 assert.match(html,/<div id="badgePicker"><\/div><div id="trProBadges" hidden><\/div><\/section>/);
 const js=read('app-pro-customize.js');assert.match(js,/badgeNode\(id\)/);assert.doesNotMatch(js,/tr-pro-accent-swatch/);assert.match(js,/delete html.dataset.trProAccent/);
 assert.doesNotMatch(js.slice(js.indexOf('function renderEditor'),js.indexOf('async function openEditor')),/el\('select'/);
});
test('founder controls mount into the existing owner modal',()=>{
 const block=source.slice(source.indexOf('async function mountFounder'),source.indexOf('const founderStyle'));
 assert.match(block,/ownerTableModal/);assert.match(block,/ownerMetricsGrid/);assert.match(block,/ownerHappyCalls/);assert.doesNotMatch(block,/showModal|settingsModal/);
});
