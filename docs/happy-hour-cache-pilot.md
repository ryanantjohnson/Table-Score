# Happy Hour: cache-first private pilot (2026-12-26)

The member-facing feature reads `nearby_happy_hours` from our shared, independently sourced offer catalog. It never starts paid restaurant discovery. The pilot disables external maps and the city picker uses built-in metro coordinates. No external geocoding on text searches. Paid discovery remains paused; the existing monthly reservation cap of 150 is a request limit, not a dollar cap.

## Browse behavior
- Positive query results: five-minute in-memory cache, up to eight entries, scoped to current signed-in account and open feature view.
- Empty results: one-minute cache; network failures are not cached.
- Fetch a buffered radius, up to 100 miles. Reuse the buffer only when it completely covers the requested radius and results were not truncated. Recalculate distance and venue-local date validity on every reuse.
- Identical concurrent reads coalesce. Ignore late results after sign-out or closing the view.
- Refresh offers forces a database reread, never a provider search. Map movement (when enabled in a future build) is debounced by 650 ms. Map billing is separate from catalog reads.

## Maintenance (trusted operator only)
Run this read-only query against the staging database daily to batch sources due for review within a week. It groups many restaurant branches sharing one offer source; verify each location's continued applicability before renewing it. Never extend seasonal offers merely to avoid expiry.
```sql
select source_url,count(*) as venue_count,min(expires_on) as first_expiry,array_agg(id order by id) as offer_ids from public.happy_hour_offers where active and expires_on <= current_date+7 group by source_url order by first_expiry,venue_count desc,source_url;
```
Confirm the exact offer text, days, time windows, address, holiday exceptions, and source evidence. Update checked_on and expiry only on review; keep expired offers hidden. Use venue-owned pages and the existing independent candidate intake workflow. Review cadence is not automated yet; runtime does not depend on search results or live discovery. No Google response caching is involved.

## Cost and release gates
Pro remains $2.99/month, no free trial, Happy Hour plus Cook at Home. Proposed initial target: marginal Pro infrastructure/provider costs under $0.25 per monthly active paying member, separately reconcile store fees, applicable tax, refunds, fixed overhead and labor. This is a target, not measured profitability. Instrument requests and review provider billing before enabling charged discovery or paid maps. Keep a provider kill switch; no discovery on user interactions. Do not enable purchasing or release nationally until device tests, catalog maintenance, meaningful metro coverage and billing are verified.

## Test checklist
Run `node --test tests/pro-feature-model.test.cjs`. Use isolated iOS workflow branch `development/1.2-pro-pilot` only. Test on a staging-granted account and a non-Pro staging account. Browse Austin, change radius, repeat search, refresh, browse another metro, close and reopen, sign out, confirm no cross-account results. Confirm empty state, stale rows hidden, provider paused and budget unchanged. Native map and paid subscriptions are intentionally not part of this pilot. No production rollout.
