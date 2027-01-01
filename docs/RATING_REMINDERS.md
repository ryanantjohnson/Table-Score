# Rating reminders (iOS 1.1, opt-in)

Build path: development/1.2-pro-pilot, freshly generated Capacitor iOS project. No production database, Google API, Cloud Run or FCM change. This is a local iOS notification and can work without remote social push. No Google requests are made by the reminder; Apple MapKit looks up nearby restaurant, café, bakery, brewery and winery POIs only for eligible visits. There is no guarantee of exact 10-minute delivery; the OS controls arrival/departure events and wakeups. Force-quitting, disabled Background App Refresh, reduced accuracy, notification settings or unavailable/ambiguous Apple place data may prevent delivery. If iOS reports only a completed visit of at least 10 minutes, the app may remind within 20 minutes of departure. A geofence exit or reported departure cancels a pending reminder; region events are approximate, so an occasional late or inaccurate reminder is possible.

## Safeguards

- Off by default, user explicitly opts in in Settings > Notifications > Rating reminders.
- Obtain notification permission and Always/Precise location permission. Do not start continuous GPS or add the location background mode.
- Apple visits and one exit region; schedule only with a confident nearby food-place match and an inside-region result, no earlier than 10 minutes from reported arrival.
- No visit location history is sent to the TableRec backend. Apple receives the nearby-place query. Venue name can appear in a notification preview; local cooldown keeps only hashed venue keys. Never create a rating or Verified Visit.
- Device budget: four nearby Apple lookups daily, two scheduled reminders daily, 24-hour same-venue cooldown while opted in. Cancellation conservatively reserves the cap; daily limits survive account changes. Opt-out and signout stop monitoring, cancel pending reminders, and remove delivered rating reminders; account switches do not inherit consent.
- Tapping local alert opens TableRec; it does not automatically open or rate a venue. Use Rate to select the correct venue.

## Signed-device gate

The macOS workflow runs deterministic Swift policy tests before compilation. On TestFlight, first use the founder's local notification diagnostic to confirm lock-screen and banner display. Then enable Rating reminders on a consenting account, complete iOS permission dialogs, and confirm Always, Precise and notifications. Stay at an isolated food establishment for approximately 10 minutes with the app in the background (not force-quit). Check notification display; repeat with a short visit and a departure before 10 minutes to verify no alert. Check same-venue/day cap and turn off while one is pending. Test signout, permission revocation and a guest account before releasing broadly. Review App Store background location permission descriptions and privacy disclosures before production submission. Android reminder integration is not included in this iOS build.
