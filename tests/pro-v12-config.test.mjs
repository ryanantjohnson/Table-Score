import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {membership} from '../supabase/functions/pro-status/policy.mjs';
test('Pro launch switches remain off and all three feature groups are configured',()=>{
 const context={window:{}};runInNewContext(readFileSync(new URL('../pro-config.js',import.meta.url),'utf8'),context);
 const config=context.window.TableRecProConfig;
 assert.equal(config.showEntry,false);assert.equal(config.mapEnabled,false);assert.equal(config.purchasesEnabled,false);assert.deepEqual(Object.keys(config.features).sort(),['cookAtHome','customization','happyHour']);assert(Object.values(config.features).every(v=>!v));
 const app=readFileSync(new URL('../app-pro.js',import.meta.url),'utf8');
 assert.match(app,/<h3>Happy Hour Locator<\/h3>/);assert.match(app,/<h3>Cook at Home<\/h3>/);assert.match(app,/<h3>Pro customization<\/h3>/);
 assert(!/<h3>(Reservations|Recipe Wheel|Dining Needs)<\/h3>/.test(app));assert.match(app,/\$2\.99\/month/);const purchase=readFileSync(new URL('../pro-purchase-model.js',import.meta.url),'utf8');assert.match(purchase,/p\.packageType!=='MONTHLY'/);assert(!/p\.packageType==='ANNUAL'/.test(purchase));assert.match(app,/No free trial/);
});
test('First Round remains complimentary; unentitled free users and founder/OG alone are not upgraded',()=>{
 const u={userId:'fixture-user'};
 assert.equal(membership(u).active,false);assert.equal(membership({...u,marks:['og','chefs_table']}).active,false);
 const granted=membership({...u,marks:['first_round'],purchasesEnabled:true});assert.equal(granted.active,true);assert.equal(granted.source,'first_round');assert.equal(granted.purchases_enabled,false);
});
