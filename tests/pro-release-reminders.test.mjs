import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('default upload stays internal; review-capable candidate packages billing and requires APNs',()=>{
 const w=read('.github/workflows/tablerec-ios-release.yml');
 assert.match(w,/release_candidate:\s*\n[^\n]*\n\s*type: boolean\n\s*default: false/);
 assert.match(w,/TR_PRO_BILLING_READY: \$\{\{ inputs.release_candidate && '1' \|\| '0' \}\}/);
 assert.match(w,/'testFlightInternalTestingOnly': os.environ\['TR_RELEASE_CANDIDATE'\] != 'true'/);
 assert.match(w,/Release candidate requires a production APNs signing profile/);
 assert.match(w,/TableRecRatingReminderService.shared.restore\(\)/);
 assert.match(w,/TableRecRatingRemindersPlugin\(\)/);
 assert.match(w,/swiftc -parse-as-library TableRecRatingReminderPolicy.swift tests\/RatingReminderPolicyTest.swift/);
 assert.match(w,/installLaunchDelegate\(force: true\)/);
});
test('native router shows foreground rating alerts without enabling remote push for pilot',()=>{
 const push=read('native/TableRecPush.swift'), reminders=read('native/TableRecRatingReminders.swift');
 assert.match(push,/id.hasPrefix\("tablerec.ratingReminder.notice."\)/);
 assert.match(push,/UNPushNotificationTrigger \|\| tableRecLocal/);
 assert.match(reminders,/private let prefix = "tablerec.ratingReminder."/);
 assert.match(reminders,/let id = prefix \+ "notice." \+ UUID\(\).uuidString/);
 assert.match(reminders,/UNTimeIntervalNotificationTrigger\(timeInterval: delay, repeats: false\)/);
 assert.match(reminders,/center.removePendingNotificationRequests/);
 assert.match(reminders,/manager.authorizationStatus == .authorizedAlways/);
 assert.match(reminders,/startMonitoringVisits\(\)/);
});
test('candidate can receive public SDK configuration later without shipping secrets',()=>{
 const prep=read('native/prepare-web.mjs'),adapter=read('native/pro-billing.mjs'),ui=read('native/pro-membership.js'),server=read('supabase/functions/pro-status/index.ts');
 assert.match(prep,/if \(billingEnabled\) \{/);
 assert.match(adapter,/config.iosPublicKey\|\|keys\?\.ios/);
 assert.match(adapter,/\^appl_/);
 assert.match(ui,/latest.store_public_keys/);
 assert.match(server,/store_public_keys:storePublicKeys/);
 assert.match(server,/PRO_PURCHASES_ENABLED.*PRO_FEATURES_READY.*PRO_WEBHOOK_ENABLED/);
 assert.match(server,/productionFinancialGate/);
});
