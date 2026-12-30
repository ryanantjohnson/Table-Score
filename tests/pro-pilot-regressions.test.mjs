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

test('manual refresh synchronizes map, bypasses cached catalog and immediately starts discovery',async()=>{
 const code=source.slice(source.indexOf('async function discoverHappy('),source.indexOf('function happyView()'));
 let syncs=0,reads=0,cachedReads=0,checks=0,scheduled=0,paints=0;
 const area={south:30.6,north:30.62,west:-97.7,east:-97.68};
 const state={happyDiscovery:{message:'old'},happyDiscoveryBusy:false,happyDiscoveryRequest:0};
 const ctx={access:true,view:'happy',state,epoch:1,user:()=>({id:'founder'}),happyMapVersion:1,happyMap:{syncState:async()=>{syncs++;}},pilotFlight:null,pilotTimer:null,happyDiscoveryTimer:null,happyMapTimer:null,clearTimeout:()=>{},happyRequestBounds:()=>area,happyAreaKey:JSON.stringify,happyAreaTooWide:()=>false,happyCachedArea:()=>{cachedReads++;return {rows:[{id:'stale'}]};},happyCatalogRead:async()=>{reads++;return {rows:[{id:'fresh'}]};},client:()=>({}),DEALS:[],mergePilotRows:x=>x,filteredHappyDeals:()=>[{id:'fresh'}],paintHappyCatalog:()=>paints++,paintHappySearch:()=>paints++,updateHappyViewport:()=>{},schedulePilot:()=>scheduled++,canDiagnoseHappy:()=>true,pilotEligible:()=>true,pilotHappy:async manual=>{assert.equal(manual,true);checks++;},pilotGrid:()=>100,HAPPY_LIMIT:200};
 const api=new Script(code+';({refreshHappyArea,discoverHappy})').runInNewContext(ctx);
 await api.refreshHappyArea();assert.equal(syncs,1);assert.equal(reads,1);assert.equal(cachedReads,0);assert.equal(checks,1);assert.equal(scheduled,0);assert.equal(ctx.DEALS[0].id,'fresh');assert.equal(state.happyDiscoveryBusy,false);assert.ok(paints>=2);
 await api.discoverHappy(false);assert.equal(cachedReads,1);assert.equal(scheduled,1);assert.equal(checks,1);
});
test('duplicate native map events cannot cancel a pending search, zoom changes do',()=>{
 const code=source.slice(source.indexOf('function queueHappyViewport('),source.indexOf('async function mountHappyMap('));
 let area={south:30.6,north:30.62,west:-97.7,east:-97.68},clears=0,callbacks=[],updates=0,reads=0;
 const ctx={happyMapVersion:1,happyMap:{},view:'happy',screen:{querySelector:()=>({})},state:{happyBounds:area},happyBoundsFromMap:()=>area,happyAreaKey:JSON.stringify,pilotTimer:123,happyMapTimer:null,happyDiscoveryTimer:null,clearTimeout:()=>clears++,setTimeout:fn=>{callbacks.push(fn);return callbacks.length;},updateHappyViewport:()=>{updates++;ctx.state.happyBounds=area;},discoverHappy:()=>reads++};
 const api=new Script(code+';({queueHappyViewport})').runInNewContext(ctx);
 api.queueHappyViewport(1);assert.equal(clears,0);assert.equal(callbacks.length,0);
 area={...area,north:30.61};api.queueHappyViewport(1);assert.equal(callbacks.length,1);callbacks.shift()();assert.equal(updates,1);
 const previous=clears;api.queueHappyViewport(1);assert.equal(clears,previous);callbacks.shift()();assert.equal(reads,1);
});
