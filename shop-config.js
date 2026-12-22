/* Physical merchandise only. Preview and checkout are OFF in default builds.
 * Set showEntry in an isolated tester build; checkout requires owner-approved,
 * published products. No card, billing credential or cost data belongs here. */
window.TableRecShopConfig=Object.freeze({
  showEntry:false,
  checkoutEnabled:false,
  // Only public, verified physical-product listings at the dedicated shop.
  products:Object.freeze({})
});
