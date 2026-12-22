/* Public build configuration only. Secret RevenueCat keys belong on the server. */
window.TableRecProConfig = Object.freeze({
  showEntry: false,
  purchasesEnabled: false,
  publicStylesEnabled: false, // Public cosmetics require the verified social-privacy RPC.
  mapEnabled: false, // Requires separately approved provider-budget and device QA.
  entitlement: 'tablerec_pro',
  offering: 'tablerec_pro',
  iosPublicKey: '',
  androidPublicKey: '',
  features: Object.freeze({happyHour: false, cookAtHome: false, customization: false})
});
