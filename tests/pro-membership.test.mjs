import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const root=new URL('../',import.meta.url);
const read=p=>fs.readFileSync(new URL(p,root),'utf8');
const ctx=vm.createContext({});
vm.runInContext(read('pro-purchase-model.js'),ctx);
vm.runInContext(read('native/pro-membership.js'),ctx);
const can=ctx.TableRecProMembership.canPurchase;
const id='user-a',cfg={billingEnabled:true,purchasesEnabled:true};
const status={user_id:id,active:false,source:'free',purchases_enabled:true,offer_product_ids:['tablerec.monthly']};
const pkg={packageType:'MONTHLY',product:{identifier:'tablerec.monthly',subscriptionPeriod:'P1M',currencyCode:'USD',price:2.99,priceString:'$2.99'}};
test('only approved monthly plan can be purchased by current free account',()=>{
 assert.equal(can(cfg,status,pkg,id),true);
 for(const c of [{...cfg,billingEnabled:false},{...cfg,purchasesEnabled:false}])assert.equal(can(c,status,pkg,id),false);
 for(const s of [{...status,user_id:'someone-else'},{...status,purchases_enabled:false},{...status,active:true,source:'first_round'},{...status,active:true,source:'tester'},{...status,active:true,source:'subscription'}])assert.equal(can(cfg,s,pkg,id),false);
 for(const product of [{...pkg.product,price:3.99},{...pkg.product,introPrice:{}},{...pkg.product,subscriptionPeriod:'P1Y'},{...pkg.product,identifier:'unknown'},{...pkg.product,currencyCode:'EUR'},{...pkg.product,defaultOption:{isBasePlan:false}}])assert.equal(can(cfg,status,{...pkg,product},id),false);
});
test('standard pilot remains closed, and server revalidates before purchase',()=>{
 const prep=read('native/prepare-web.mjs'),ui=read('native/pro-membership.js');
 assert.match(prep,/TR_PRO_BILLING_READY === '1'/);
 assert.match(prep,/purchasesEnabled:billingEnabled/);
 assert.match(ui,/const latest=await readStatus\(\)/);
 assert.match(ui,/canPurchase\(config,latest,plan,id\)/);
 assert.match(ui,/pendingVerification\.has\(id\)/);
 const adapter=read('native/pro-billing.mjs');
 assert.match(adapter,/validMonthlyOffer\(aPackage,ids\)/);
});
