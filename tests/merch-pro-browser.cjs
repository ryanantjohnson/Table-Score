/* Offline mobile Chromium fixture. No real provider requests or checkout. */
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const path=require('node:path');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox','--disable-dev-shm-usage']});
 try{
 const p=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
 const errors=[];p.on('pageerror',e=>errors.push(e.message));
 const fixture='<html><head><style>*{box-sizing:border-box}body{margin:0;font:16px system-ui;background:#fff7ec;color:#201b17}button{font:inherit;cursor:pointer}.modal{position:fixed;inset:0;background:#0005;display:grid;place-items:center;padding:12px}.sheet{width:100%;max-width:560px;background:#fff9ee;border-radius:22px;padding:18px}.hidden,[hidden]{display:none!important}.secondary,.primary{padding:12px;border-radius:12px;background:#f9ebdb;border:1px solid #c8b8a5;font-weight:700}.primary{background:#ed7327;color:white}.muted{font-size:13px;color:#766454}.card{padding:12px;border:1px solid #d7cbbf;border-radius:12px}h2,h3{margin:0 0 8px}.section-head{display:flex;justify-content:space-between;align-items:center}p{line-height:1.4}</style></head><body><div id="settingsModal"><div id="trShopEntry" hidden><button>Explore shop</button></div></div></body></html>';
 await p.route('https://tablerec.test/**',route=>{
  const pathname=new URL(route.request().url()).pathname;
  if(pathname==='/')return route.fulfill({contentType:'text/html',body:fixture});
  if(/^\/merch\/assets\/(classic-wordmark|matchbook|trust-your-detours|one-more-bite)\.jpg$/.test(pathname))return route.fulfill({contentType:'image/jpeg',body:readFileSync(path.join(process.cwd(),pathname.slice(1)))});
  return route.abort();
 });
 await p.goto('https://tablerec.test/');
 await p.addStyleTag({path:path.resolve('app-shop.css')});
 await p.evaluate(()=>{
  window.TableRecShopConfig={showEntry:true,checkoutEnabled:false,products:{}};
  window.closeSettings=()=>document.querySelector('#settingsModal').classList.add('hidden');
  window.openSettings=()=>document.querySelector('#settingsModal').classList.remove('hidden');
 });
 await p.addScriptTag({path:path.resolve('app-shop.js')});
 await p.getByText('Explore shop').click();
 assert.equal(await p.locator('.tr-shop-card').count(),4);
 await p.waitForFunction(()=>[...document.querySelectorAll('.tr-shop-photo')].every(x=>x.complete&&x.naturalWidth>0));
 assert(await p.evaluate(()=>document.querySelector('.tr-shop-sheet').getBoundingClientRect().width<=innerWidth));
 await p.getByRole('button',{name:'View Matchbook'}).click();
 assert(await p.getByRole('button',{name:'Not available yet'}).isDisabled());
 assert.equal(await p.locator('#trShopModal a[href]').count(),0);
 await p.keyboard.press('Escape');assert.equal(await p.locator('.tr-shop-card').count(),4);
 await p.keyboard.press('Escape');assert(await p.getByText('Explore shop').isVisible());
 // Current approved plan; only fixture calls. The user never sees a live store.
 await p.evaluate(()=>{
  window.currentUser={id:'u'};window.storeCalls=[];window.allowed=true;window.active=false;
  window.TableRecProConfig={showEntry:true,billingEnabled:true,purchasesEnabled:true,offering:'main',features:{happyHour:true,cookAtHome:true,customization:true},publicStylesEnabled:true,nativeIconsEnabled:true,earlyAccessEnabled:true};
  window.db={functions:{invoke:async()=>({data:{user_id:currentUser.id,source:active?'first_round':'free',active,purchases_enabled:allowed&&!active,restores_enabled:!active,offer_product_ids:['monthly']}})},auth:{onAuthStateChange:()=>{}}};
  window.TableRecBilling={offerings:async()=>({all:{main:{availablePackages:[{packageType:'MONTHLY',product:{identifier:'monthly',price:2.99,priceString:'$2.99',currencyCode:'USD',subscriptionPeriod:'P1M'}}]}}}),purchase:async()=>{storeCalls.push('purchase')},restore:async()=>{storeCalls.push('restore')}};
 });
 await p.addScriptTag({path:path.resolve('pro-purchase-model.js')});
 await p.addScriptTag({path:path.resolve('app-pro.js')});
 await p.evaluate(()=>TableRecPro.open());
 await p.getByRole('button',{name:'Monthly · $2.99'}).click();
 assert(await p.getByRole('button',{name:'Continue with Pro'}).isEnabled());
 await p.evaluate(()=>allowed=false);
 await p.getByRole('button',{name:'Continue with Pro'}).click();
 await p.waitForFunction(()=>document.querySelector('#proStatus').textContent.includes('No purchase was started'));
 assert.deepEqual(await p.evaluate(()=>storeCalls),[]);
 await p.getByRole('button',{name:'Restore purchases'}).click();
 await p.waitForFunction(()=>storeCalls.includes('restore'));
 await p.waitForFunction(()=>!document.querySelector('#proRefresh').disabled);
 await p.evaluate(()=>active=true);
 await p.getByRole('button',{name:'Refresh status'}).click();
 await p.waitForFunction(()=>document.querySelector('#proStatusPill').textContent.includes('Complimentary'));
 assert(await p.locator('#proSubscribe').isHidden());
 assert(await p.locator('#proRestore').isHidden());
 assert.deepEqual(errors,[]);
 console.log('PASS mobile Chromium fixture: all four actual concept images, detail, disabled checkout, back navigation, no overflow, refreshed Pro gate, restore without new checkout, complimentary access.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1)});
