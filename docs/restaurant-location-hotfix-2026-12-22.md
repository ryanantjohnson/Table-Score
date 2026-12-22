# Restaurant coordinate recovery (2026-12-22)
Production recovery completed: 24 of 24 missing coordinates restored, including 29 ratings. 146 restaurant records have valid coordinate pairs and all 129 ratings remain intact. 5 reused exact-ID cached coordinates; 19 exact-ID provider calls succeeded. December location request ledger: 24 of 100. No native build or Pro activation required.
 
## Operation
The cache-mirror trigger updates only missing or previously cache-managed coordinates for the exact same stored place ID. Existing valid coordinates are unchanged. Expiring cache rows clear only coordinates they own; existing hourly cache cleanup remains enabled. The maintenance worker refreshes cached locations near expiry and recovers missing pairs subject to the preexisting hard 100-request monthly limit and an additional per-place 24-hour retry cooldown. New Google-linked inserts require valid paired coordinates, which the current client already requires.
 
Migration SQL and function source applied to stage and production. The SQL fixture tests were run against stage in rollback transactions; no live customer ratings were added or changed. The worker endpoint has its own authentication: a single-use, five-minute, random database-generated ticket, only claimable by the service role. Do not expose or reuse any ticket. The worker verifies exact returned Google Place IDs and uses only the id/location mask.
 
Production schedule (already applied; do not run stage against real Google credentials):
```sql
select cron.schedule('tr-restaurant-location-maintenance','*/15 * * * *',
  $job$select private.tr_dispatch_location_repair('https://jyojnjkpwhwzgarfpepm.supabase.co',4,true);$job$);
```
 
Initial backfill was dispatched once, not a recurring 19-call request. Current scheduling runs only when eligible records exist; the quota may delay some future refreshes. A user can still rate an existing restaurant without valid coordinates; the repair does not gate existing ratings. Merge or cherry-pick this branch's changes into the next development/main release, rather than redeploying migrations already recorded in production without checking migration history.
