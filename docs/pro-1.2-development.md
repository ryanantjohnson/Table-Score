# TableRec 1.2 — Pro development checkpoint (2026-12-21)

## Release isolation
Start from the tested 1.1 application and its subsequent legal-page-only main commit. This branch is for development, not publication. Do not merge into main, release/1.1, Android release branches, or the marketing website branch before targeted acceptance. Purchases, Pro entry, and both feature readiness flags remain off. No live database writes, store submission, Google requests, or paid checkout were performed for this checkpoint.

## Locked product scope
- $2.99/month planned consumer price, no free trial; only a monthly offer is selectable. Actual store price must be verified in sandbox before enabling.
- Happy Hour Locator and Cook at Home are the two Pro features. No reservations, dietary needs, trip planning, or unrelated paid features.
- First Round keeps complimentary Pro. Free restaurant Run It and base application stay free.
- Keep server authorization for all feature data; public UI flags are not entitlements. Billing remains disabled.

## Read-only audit of existing services
Production has 3,807 recipe records and the existing match_pro_pantry_recipes_v4 function. Its existing has_tablerec_pro function grants access from unexpired pro_access_grants or active First Round marks. This is not yet evidence that paid RevenueCat status updates grants or that app-pro's pro-status endpoint is deployed. The production Edge Function listing does not show pro-status. The separate TableRec-Staging project lacked Pro recipes, happy-hour catalog, matching RPC and Pro access RPC at audit time. Stage and verify these before testing with a device.

Production happy_hour_offers has 57 catalog rows and zero active unexpired offers as of the audit. This is an expiry/freshness problem, not evidence that there are zero Happy Hours in Austin or nationally. Refresh sources instead of extending dates on old, unverified specials. The existing staging-named discovery control within production was enabled; its December usage ledger had 544 requests and its existing reservation function uses a 1,000 monthly ceiling. The owner previously wanted a 150 monthly cap. Do not enable additional paid requests or reset the ledger; reconcile the cost limit, pause switch, and environment with the owner before any hosted trial. The production database did not expose reserve_tr_google_places_request at the audit, although the migration exists in supabase/google-places-controls.sql. Confirm and test migration isolation before deploying this handler. Keep missing controls fail-closed.

## First development changes
- Happy Hour discovery checks the same four metro quadrants concurrently rather than sequentially; the existing cap of 60 candidates and four reports per page is unchanged. Retries consume independent budget reservations.
- Same viewport uses identical cache key regardless of minor center movement or property order. Same-runtime concurrent area and report requests coalesce; cross-runtime cache remains the database cache. Expired continuation asks to refresh rather than spending paid requests.
- Each uncached new Places request must pass hourly, Happy Hour monthly/pause, and shared Places control checks. Cache hits retain availability without consuming provider requests. Sections and individual website failures preserve valid partial results.
- Source promotion requires explicit day, time, and deal evidence plus exact-location evidence. Hours-only and vague mentions are distinct. No invented offers. Existing website HTTP, DNS, robots, redirect and source validation protections are retained. Candidate listing website links are carried separately from the evidence source.
- Pro preview describes the two approved features and a planned monthly-only subscription. No purchase or restore action in disabled preview.
- Reused the earlier locally tested pantry ingredient parser and tests rather than rebuilding or introducing an AI recipe service. It is not yet reconnected to the 1.1 app UI.

## Test and release gates
Local Node fixture tests validate geographic coverage across Austin, Houston, DFW, San Antonio, Waco, Temple and Denver, concurrency, cache reuse, authorization, pause/budget controls, expired cursor, partial failure, evidence strength, and product flags. Geographic fixtures are not verified live listings or actual device speed. Run:
```
node --test tests/happy-hour-v12.test.mjs tests/pro-v12-config.test.mjs
node tests/pantry-input.cjs
```
Next: establish isolated Pro staging services and reconcile cost limits; restore a fresh source-backed catalog and develop scheduled refresh with source/change review; port only the two feature interfaces from the earlier Pro branch into the latest app; test map/list idle updates and stale-response handling, time-to-first useful results, sourced day/time/deal snapshot, website/phone links within an approved Places field/cost budget, pantry matching/prioritization and visible recipe Run It animation. Confirm real data separately from fixtures. Target 50+ sourced venues in large metros where evidence supports it; do not equate 60 candidates with 50 confirmed offers. Only then test monthly billing in Apple/Google sandbox, complimentary access, restore, cancellation and entitlement revocation; submit a private tester build only when ready. 
