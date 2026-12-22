/* Public build configuration only. Secret RevenueCat keys belong on the server. */
window.TableRecProConfig = Object.freeze({
  showEntry: false,
  purchasesEnabled: false,
  billingEnabled: false, // Separate provider restore & renewal gate; no new purchase invitation.
  nativeIconsEnabled: false, // Requires packaged alternate assets and real-device checks.
  earlyAccessEnabled: false, // Requires staged preference and release QA.
  publicStylesEnabled: false, // Public cosmetics require the verified social-privacy RPC.
  mapEnabled: false, // Requires separately approved provider-budget and device QA.
  entitlement: 'tablerec_pro',
  offering: 'tablerec_pro',
  iosPublicKey: '',
  androidPublicKey: '',
  features: Object.freeze({happyHour: false, cookAtHome: false, customization: false})
});
