# TableRec push transport (development only)
Do not deploy from release/1.1 automatically. Keep Cloud Run IAM authentication required; no allUsers grant. Use dedicated tablerec-push runtime identity, min 0 max 1, request billing, PUSH_ENABLED=false. No Google private key. Transport uses metadata OAuth and FCM HTTP v1. Requires a separate authorized caller with Google-signed ID token and a Secret Manager-backed worker secret; no Supabase client or user can call it directly. Caller identity path is not implemented; evaluate a Google-hosted private outbox worker using short-lived credentials. Do not enable delivery until server-owned event and device binding, recipient privacy, consent, logout/token revocation, durable deduplication, retries, global budgets, and staging tests are implemented. Local 20/min limit is only defense in depth, not a durable spending cap. Generic lock-screen content avoids exposing private details. FCM acceptance is not proof of delivery. No production deployment or real sends. Run node --test server.test.mjs; Dockerfile runs tests at build time. Base image tag should be pinned to reviewed digest before deployment.

## Native integration gate (1.1)

Existing native builds generate fresh Capacitor 8 projects in CI. Do not install both Capacitor PushNotifications and Capacitor Firebase Messaging. The intended transport requires FCM registration tokens on both platforms; raw APNs tokens are not accepted. Keep the inactive app-platform registration adapter disconnected until a single SDK is selected, dependency and lockfile changes are reviewed, and the adapter is matched to its actual API.

Required configuration (same Firebase project as Cloud Run transport):
- Android application ID com.ryanantjohnson.tablerec; google-services.json injected into native/android/app during build; verify matching project and package.
- iOS bundle ID com.ryanantjohnson.tablerec; GoogleService-Info.plist included as an Xcode target resource; verify matching project and bundle.
- Apple Push Notifications capability and regenerated matching provisioning profile with aps-environment; APNs authentication key uploaded to Firebase console only. Never put a p8 key in repository or client assets.
- Disable automatic FCM token creation before opt-in; no registration on launch. Bind tokens only to authenticated, consenting accounts through a reviewed server endpoint. Verify logout, account switch, token rotation and revocation before delivery.
- Test both generated native projects and a signed internal device build; verify permission denial, opt-in, token type and privacy. Keep PUSH_ENABLED=false until outbox, budgets and revocation checks pass.

References: https://capacitorjs.com/docs/v8/guides/push-notifications-firebase ; https://capawesome.io/docs/sdks/capacitor/firebase/cloud-messaging/ .
