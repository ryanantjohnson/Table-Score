import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {safeRunItWebsite,withRunItWebsites} from '../supabase/functions/where-to-eat/website-response.mjs';
const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
const code=html.match(/function whereEatWebsite\(r\)\{[\s\S]*?(?=function openWhereEatDirections)/)?.[0];
const render=html.match(/function renderWhereEatPick\(r,cuisineLabel\)\{[\s\S]*?(?=\nlet whereEatTableRecRestaurantId)/)?.[0];
assert.ok(code);assert.ok(render);
function fixture(row){
 const opens=[],result={innerHTML:''};
 const ctx={URL,whereEatPick:row,whereEatMode:'surprise',restaurantTypeLabel:()=>'',whereEatPriceText:()=>'',esc:s=>String(s),document:{getElementById:()=>result},hydrateWhereEatTableRecHistory:()=>{},hydrateSavePlaceButton:()=>{},window:{open:(...args)=>opens.push(args)},alert:()=>assert.fail('No alert for missing websites'),tableRecInvokeRestaurant:()=>assert.fail('No separate paid lookup')};
 vm.createContext(ctx);vm.runInContext(code+render,ctx);
 vm.runInContext('renderWhereEatPick(whereEatPick)',ctx);
 return {opens,result,ctx,click:()=>vm.runInContext('openWhereEatWebsite()',ctx),render:r=>{ctx.whereEatPick=r;vm.runInContext('renderWhereEatPick(whereEatPick)',ctx);}};
}
test('valid website appears immediately and opens on one tap without a lookup',()=>{
 const f=fixture({name:'Fixture',website:'https://restaurant.example/menu'});
 assert.match(f.result.innerHTML,/id="whereWebsiteBtn"/);f.click();assert.deepEqual(f.opens,[['https://restaurant.example/menu','_blank','noopener,noreferrer']]);
});
test('missing, invalid, or credential-bearing URL has no website button, no error, and other actions remain',()=>{
 for(const row of [{},{website:''},{website:'javascript:alert(1)'},{website:'https://user:pass@example.com'},{website:7},{website:'https://'}]){
  const f=fixture(row);assert.doesNotMatch(f.result.innerHTML,/whereWebsiteBtn|Find website|No website listed/);assert.match(f.result.innerHTML,/Directions/);assert.match(f.result.innerHTML,/Rate It/);assert.match(f.result.innerHTML,/Save/);f.click();assert.equal(f.opens.length,0);
 }
});
test('re-rendering another restaurant never leaves a stale website button',()=>{
 const f=fixture({website:'https://restaurant.example'});f.render({name:'Other'});assert.doesNotMatch(f.result.innerHTML,/whereWebsiteBtn/);f.click();assert.equal(f.opens.length,0);
 f.render({website_url:'https://other.example'});assert.match(f.result.innerHTML,/whereWebsiteBtn/);f.click();assert.equal(f.opens[0][0],'https://other.example/');
});
test('enrichment uses only already-returned place data and never mutates the cache payload',()=>{
 const payload={restaurants:[{place_id:'one'},{place_id:'two'},{place_id:'three'}],partial:true};
 const places=new Map([['one',{websiteUri:'https://restaurant.example'}],['three',{websiteUri:'javascript:alert(1)'}]]);
 const display=withRunItWebsites(payload,places);assert.deepEqual(display,{restaurants:[{place_id:'one',website:'https://restaurant.example/'},{place_id:'two'},{place_id:'three'}],partial:true});
 assert.deepEqual(payload,{restaurants:[{place_id:'one'},{place_id:'two'},{place_id:'three'}],partial:true});
 assert.equal(safeRunItWebsite('https://u:p@restaurant.example'),null);
});
test('server uses existing highest-tier search mask, not extra lookups; cache persists only base payload',()=>{
 const src=fs.readFileSync(new URL('../supabase/functions/where-to-eat/index.ts',import.meta.url),'utf8');
 assert.match(src,/const fieldMask="[^"]*places\.dineIn,places\.websiteUri"/);
 assert.match(src,/withRunItWebsites\(payload,places\)/);
 assert.match(src,/set_edge_cache",\{p_cache_key:cacheKey,p_payload:payload,/);
 assert.doesNotMatch(src,/places\.googleapis\.com\/v1\/places\//);
 assert.doesNotMatch(code,/tableRecInvokeRestaurant|fetch\(/);
});
