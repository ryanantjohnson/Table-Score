# TableRec 1.2 — independent restaurant candidate intake
## Expand without paid discovery
1. Export a bounded metro region directly from the Overture Maps Places release using the official Overture Explorer or CLI. The December 16, 2026 release uses the v2 Places schema (`basic_category`, `taxonomy`; earlier `categories` removed). Start with Houston, DFW and San Antonio, then other priority cities. Do not export the entire planet or call Google to collect candidate records.
2. Keep the original export, release ID, download date, license and attribution notices. Review exact `sources[].dataset` labels against the release's official license and attribution documentation; include applicable license/notice text before distributing data. A provider label alone isn't evidence of licensing. Do not mix fields from Google responses into this export. The intake refuses missing or unapproved source labels, conflicting source licenses, or an export whose SHA-256 differs from the manifest.
3. Create a local manifest beside the exact GeoJSON FeatureCollection. Example shape only (NOT a real approval):
```json
{
  "provider": "Overture Maps Foundation",
  "theme": "places",
  "release": "2026-12-16.0",
  "sha256": "REPLACE_WITH_SHA256_OF_ORIGINAL_EXPORT",
  "license_reviewed": false,
  "reviewed_on": "2026-12-22",
  "license_reference": "https://docs.overturemaps.org/guides/places/",
  "datasets": {"meta": "CDLA-Permissive-2.0"}
}
```
Use `sha256sum export.geojson` and set the approval only after reviewing the actual data and sources. Labels vary; do not guess. Original export and attribution notices should remain with the audit evidence. Each input is limited to 100,000 features; split large regions at export by area. The official download tool's actual network, transfer and storage costs are separate from Google Places charges.
4. Run offline from repo root:
```sh
node scripts/happy-hour-places-intake.mjs export.geojson license-manifest.json supabase/data/happy-hour-2026-12-22.json 2026-12-22T18:00:00Z > candidate-review.json
```
The script accepts only United States dining candidates with a single complete address, open status, high data confidence (at least 0.75), an exact source point, and reviewed provenance. It does not validate whether a venue has a happy hour. It ranks leads in less-covered metros first, then website links and confidence. Exact ID and normalized name/address duplicates within the intake are removed; addresses already in the historical catalog are held for review instead of creating another location. Similar names, abbreviated/suite addresses, moved/closed venues and duplicates across different exports require human reconciliation. The current rules deliberately favor precision over recall, and skip incomplete data.
5. Retain review reports and licensed inputs as private dated files; reconcile future batches by provider feature ID and address before promotion. Check official venue pages (respect access restrictions), exact pin/address, applicable location, days/times/prices, holiday changes. Promote only evidence-backed offers via the existing staged catalog workflow. Keep license and source references with approved coordinates. No bulk upsert into real ratings or restaurant records, no overwriting existing pins, no automated extension of checked dates. Run the existing source-review queue ahead of expirations. Reconcile historical coordinate provenance before any production migration.
6. Repeat as needed, not per user map movement. Existing user browse path calls the protected catalog RPC. The current staging Google discovery pause and 150 monthly reservation cap stay in place. This script never sends any network requests; it is not a hard cap on other app services, map loads or cloud bills.

## Status and remaining work
The importer is local/offline and generates candidate reports, not a hosted candidate table, recurring job, or production import. No real export has been downloaded or ingested in this checkpoint. The test dataset uses fictional fixtures with the actual existing 59-venue catalog for coverage validation. Next: obtain the first actual metro exports with reviewed provenance; add persistent staging candidate storage/approval and review flow; reconcile against real location and source records; expand the live-ready catalog and measure actual real-device browsing costs. Keep Pro purchase flags off until coverage and finances are verified. No changes to the published app or Google budget.

Official sources:
- https://docs.overturemaps.org/guides/places/
- https://docs.overturemaps.org/getting-data/overturemaps-py/
- https://docs.overturemaps.org/schema/reference/places/place/
