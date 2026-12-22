const test=require('node:test'),assert=require('node:assert/strict');
const {readFileSync,existsSync}=require('node:fs');
const vm=require('node:vm');
const {products,listingFor,safeProductUrl,money}=require('../app-shop.js');
const approved={published:true,costsReviewed:true,artworkApproved:true,sampleApproved:true,currency:'USD',priceCents:2499,url:'https://shop.tablerec.co/products/classic-wordmark'};
const cfg={showEntry:true,checkoutEnabled:true,products:{'classic-wordmark':approved}};
test('preview uses original approved concept assets; launch flags remain off',()=>{
 assert.deepEqual(products.map(p=>p.catalog),[1,3,15,6]);
 for(const p of products)assert(existsSync(p.image));
 const context={window:{}};vm.runInNewContext(readFileSync('shop-config.js','utf8'),context);
 assert.equal(context.window.TableRecShopConfig.showEntry,false);
 assert.equal(context.window.TableRecShopConfig.checkoutEnabled,false);
 assert.deepEqual(Object.keys(context.window.TableRecShopConfig.products),[]);
});
test('strict shop-host and physical product URL allowlist',()=>{
 assert.equal(safeProductUrl(approved.url),approved.url);
 for(const url of ['https://tablerec.co/products/a','https://shop.tablerec.co.evil.test/products/a','https://user@shop.tablerec.co/products/a','https://shop.tablerec.co:444/products/a','https://shop.tablerec.co/products/a?q=redirect','https://shop.tablerec.co/products/a#pay','https://shop.tablerec.co/memberships/pro','http://shop.tablerec.co/products/a','javascript:alert(1)'])assert.equal(safeProductUrl(url),null,url);
});
test('checkout requires explicit global and per-listing review decisions; no Pro/account gate',()=>{
 assert.equal(listingFor(cfg,'classic-wordmark').priceCents,2499);assert.equal(money(2499),'$24.99');
 assert.equal(listingFor(cfg,'matchbook'),null);assert.equal(listingFor(cfg,'constructor'),null);
 for(const key of ['published','costsReviewed','artworkApproved','sampleApproved'])assert.equal(listingFor({...cfg,products:{'classic-wordmark':{...approved,[key]:false}}},'classic-wordmark'),null);
 assert.equal(listingFor({...cfg,checkoutEnabled:false},'classic-wordmark'),null);
 assert.equal(listingFor({...cfg,showEntry:false},'classic-wordmark'),null);
});
test('native-only injection uses unique settings and script anchors, failing closed on drift',async()=>{
 const {installShop}=await import('../native/shop-hooks.mjs');
 const stub='<div id="proEntry" class="card" hidden></div><script src="app-pro.js"></script>';
 const result=installShop(stub);
 assert.match(result,/id="trShopEntry"/);
 assert.match(result,/app-shop\.css/);
 assert.match(result,/shop-config\.js/);
 assert.match(result,/app-shop\.js/);
 assert.throws(()=>installShop(stub+stub));
 assert.throws(()=>installShop('<html></html>'));
});
