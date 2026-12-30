import { Purchases } from '@revenuecat/purchases-capacitor';
import { Capacitor } from '@capacitor/core';
let identity=null, configured=false, configuredKey=null, queue=Promise.resolve();
function serial(work){const result=queue.then(work);queue=result.catch(()=>{});return result;}
async function identify(userId, keys){
  if(!Capacitor.isNativePlatform()||!userId)throw Error('Open the installed app and sign in.');
  const config=window.TableRecProConfig;
  const ios=Capacitor.getPlatform()==='ios';
  const key=ios?(config.iosPublicKey||keys?.ios):(config.androidPublicKey||keys?.android);
  if(config.billingEnabled!==true||typeof key!=='string'||!(ios?/^appl_[A-Za-z0-9]+$/:/^goog_[A-Za-z0-9]+$/).test(key))throw Error('Store setup is not ready yet.');
  if(!configured){await Purchases.configure({apiKey:key,appUserID:userId});configured=true;configuredKey=key;}
  else if(configuredKey!==key)throw Error('Store configuration changed. Restart TableRec.');
  else if(identity!==userId)await Purchases.logIn({appUserID:userId});
  identity=userId;
}
function checkoutAllowed(){const c=window.TableRecProConfig;if(c.showEntry!==true||c.purchasesEnabled!==true||c.billingEnabled!==true)throw Error('Checkout disabled.');}
window.TableRecBilling={
  offerings:(userId,keys)=>serial(async()=>{checkoutAllowed();await identify(userId,keys);return Purchases.getOfferings();}),
  purchase:(userId,aPackage,ids,keys)=>serial(async()=>{checkoutAllowed();if(!window.TableRecProPurchase?.validMonthlyOffer(aPackage,ids))throw Error('Plan not approved.');await identify(userId,keys);return Purchases.purchasePackage({aPackage});}),
  restore:(userId,keys)=>serial(async()=>{await identify(userId,keys);return Purchases.restorePurchases();}),
  reset:()=>serial(async()=>{if(configured&&identity)await Purchases.logOut();identity=null;})
};
