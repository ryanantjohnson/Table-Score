# Private consumer Pro pilot (1.2)

This is an isolated internal iOS test branch, not a production release. Restaurant management and merchandise are deferred. No subscriptions or external paid lookups are enabled.

## Preconditions
- Confirm the actual tester controls the email and can receive forwarded mail.
- Create a separate staging Auth user in the staging dashboard (project umebssapbiaitjlwnvtm). Keep passwords private. Grant that confirmed user a temporary tester entitlement server-side. Never use production credentials or self-grant an entitlement.
- Check available Actions allowance and cost before running a macOS build. Use the TableRec iOS Release workflow on this exact branch only. Both signed_release and upload_to_apple must be true for an internal-only upload, or both false for compilation only. Do not select external groups or submit for App Store review.
- This build retains the existing bundle identifier for Apple signing. Installing it may replace the live app on the same device; restore the App Store build afterward. The staging webview host separates local storage. Password reset and sign-up email redirects are not supported in this pilot; use the dashboard to provision a confirmed staging account.
- Stage map and paid lookup integrations are deliberately disabled. The Happy Hour list uses reviewed staging offers; the actual native map requires a later separately budgeted validation.

## Real device pass/fail
1. Free user cannot unlock Pro merely via the UI or cached state; temporary tester access unlocks only the staging account.
2. Browse Happy Hour; search verified staged areas, inspect deals, times, and empty areas. Do not claim nationwide coverage.
3. Enter pantry ingredients in Cook at Home; compare exact and missing ingredient matches, Run It, and recipe detail.
4. Preview and save eligible profile cosmetics, titles, badges, and effects; reopen and check persistence. Verify ineligible selections cannot become public. Native icon switching is deferred.
5. Sign out and switch accounts; ensure Pro membership is isolated and revoked/expired grants lose access.
6. Later, separately configure and verify real Apple/Google sandbox subscription purchase, restore, cancellation, expiration, and complimentary First Round membership. Never initiate a real purchase for these checks.
7. Before production: full map coverage and performance, billing/revenue and cost audit, Android device validation, public profile permissions, regression tests, and deliberate approval.

Initial local tests: existing 52 automated Pro checks and three new isolation/access checks passed. No signed archive or actual device test has been completed. No live database migration or release was made.
