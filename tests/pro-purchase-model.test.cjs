const test=require('node:test'),assert=require('node:assert/strict');
const {validMonthlyOffer,eligibleOffers,validStatus}=require('../pro-purchase-model');
const ids=['monthly-product'];
const packageFor=(p={},more={})=>({packageType:'MONTHLY',product:{identifier:ids[0],subscriptionPeriod:'P1M',currencyCode:'USD',price:2.99,priceString:'$2.99',...p},...more});
test('only exact approved ordinary $2.99/month products qualify',()=>{
 assert(validMonthlyOffer(packageFor(),ids));
 for(const p of [{identifier:'other'},{subscriptionPeriod:'P1Y'},{currencyCode:'CAD'},{price:3.99},{price:'2.99'},{introPrice:{}},{installmentsInfo:{}},{defaultOption:{isBasePlan:false}},{defaultOption:{isBasePlan:true,freePhase:{}}},{defaultOption:{isBasePlan:true,installmentsInfo:{}}}])assert(!validMonthlyOffer(packageFor(p),ids),JSON.stringify(p));
 assert(!validMonthlyOffer(packageFor(),[]));
 assert(!validMonthlyOffer(packageFor({}, {packageType:'ANNUAL'}),ids));
 assert(validMonthlyOffer(packageFor({defaultOption:{isBasePlan:true}}),ids));
});
test('offering must be configured and have exactly one matching package',()=>{
 const offers={all:{main:{availablePackages:[packageFor()]}}};
 assert.equal(eligibleOffers(offers,'main',ids).length,1);
 assert.equal(eligibleOffers(offers,'wrong',ids).length,0);
 offers.all.main.availablePackages.push(packageFor());
 assert.equal(eligibleOffers(offers,'main',ids).length,0);
});
test('status must match the signed-in account and agree with its source',()=>{
 const s={user_id:'123',active:true,source:'first_round',purchases_enabled:false,restores_enabled:false};
 assert(validStatus(s,'123'));
 for(const bad of [{user_id:'456'},{source:'free'},{active:false},{purchases_enabled:'true'},{restores_enabled:'true'}])assert(!validStatus({...s,...bad},'123'));
});
