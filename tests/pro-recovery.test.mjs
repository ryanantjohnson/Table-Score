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
