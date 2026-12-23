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
5. Retain review reports and licensed inputs as private dated files, and enqueue candidate observations in the private staging review queue described below. Reconcile future batches by provider feature ID and address before promotion. Check official venue pages (respect access restrictions), exact pin/address, applicable location, days/times/prices, holiday changes. Promote only evidence-backed offers via the existing staged catalog workflow. Keep license and source references with approved coordinates. No bulk upsert into real ratings or restaurant records, no overwriting existing pins, no automated extension of checked dates. Run the existing source-review queue ahead of expirations. Reconcile historical coordinate provenance before any production migration.
6. Repeat as needed, not per user map movement. Existing user browse path calls the protected catalog RPC. The current staging Google discovery pause and 150 monthly reservation cap stay in place. This script never sends any network requests; it is not a hard cap on other app services, map loads or cloud bills.

## Persistent staging queue
The private `happy_hour_review_private` schema separates candidate identity/review state from immutable source observations. The service-role-only `public.enqueue_happy_hour_candidates_v12(p_rows jsonb)` RPC accepts bounded batches of at most 500 rows. Anonymous and signed-in app users cannot read or insert this data. Replaying identical evidence is a no-op; new evidence for the same ID is retained. No intake changes review state or creates published offers. Manual research records use normalized name/address identity; independent Overture records use provider feature IDs. Cross-source duplicate reconciliation remains manual. Overture provenance is preserved; manual leads never receive inferred coordinates.

Prepare the existing research leads or a licensed candidate report offline:
```sh
node scripts/happy-hour-candidate-queue.mjs venue-research supabase/data/happy-hour-review-candidates.json
node scripts/happy-hour-candidate-queue.mjs overture candidate-review.json
```
Submit each returned batch to the staging-only RPC using the service role in the trusted admin environment. Do not distribute service credentials or wire intake to user actions. Inspect pending candidates in trusted SQL by joining the two tables; multiple observations may exist per candidate. An operator can update the review state and note independently; even a reviewed candidate is not a published offer. Confirm and promote through the separate existing offer catalog workflow. Dated exports, license/attribution records and source evidence must remain available for audit.

## Status and remaining work
The staging queue has been installed and seeded with the 17 existing research leads on 2026-12-22. No new paid discovery or verified offers were added. The existing 59-offer staging catalog remains unchanged; there is still no real Overture export or recurring job. Next: obtain actual bounded metro exports with reviewed provenance, reconcile them with existing records, and expand confirmed coverage in Houston, DFW and San Antonio first. Keep Pro purchase flags off until coverage and finances are verified. No changes to the published app or Google budget.

Official sources:
- https://docs.overturemaps.org/guides/places/
- https://docs.overturemaps.org/getting-data/overturemaps-py/
- https://docs.overturemaps.org/schema/reference/places/place/

## Independent address-point reconciliation (USDOT NAD)
The US Department of Transportation's National Address Database (NAD) provides published address points from participating governments. The official NAD disclaimer states its data can be reused, subject to its disclaimer and state mailing-list restrictions; TableRec uses it only for restaurant address reconciliation. Coverage is incomplete. A point is not proof that a restaurant is open or that an offer exists. The current official web layer describes a September 30, 2026 compilation.

Generate narrowly scoped lookup URLs for the existing public business leads:
```sh
node scripts/happy-hour-nad-reconcile.mjs plan supabase/data/happy-hour-review-candidates.json
```
Keep the actual public USDOT JSON query responses and SHA-256-linked manifests. Only set source_reviewed after checking the actual official dataset, compilation date, disclaimer and response origin. A manifest shape (not an actual export approval):
```json
{
  "source": "https://services.arcgis.com/xOi1kZaI0eWDREZv/arcgis/rest/services/Address_Points_from_National_Address_Database_view/FeatureServer/0",
  "license_reference": "https://www.transportation.gov/mission/open/gis/national-address-database/national-address-database-nad-disclaimer",
  "compiled_on": "2026-09-30",
  "retrieved_on": "2026-12-22",
  "sha256": "REPLACE_WITH_EXACT_RESPONSE_SHA256",
  "source_reviewed": false
}
```
Run the offline matcher over the original Esri JSON responses:
```sh
node scripts/happy-hour-nad-reconcile.mjs reconcile supabase/data/happy-hour-review-candidates.json response.json manifest.json
```
The matcher requires exact number, normalized street, city, state, postcode and suite when present; rejects unsupported addresses, incomplete/truncated responses, ambiguous points, nonstructure placement and missing provenance. A matching address point still needs human venue review, especially in malls/shared buildings. It never approves or changes a catalog item. Do not alter source responses to force matches; use the provider's actual fields, consult source records, and retain source evidence. The script is offline and creates no recurring traffic or Google request.
The 17-lead plan generated 15 queries; two require manual address review. Live response retrieval could not be completed in this environment. The eight tests use fictional source records, not retrieved NAD data. No new offer was published.
Five revised menu/holiday observations are in `supabase/data/happy-hour-research-followup-2026-12-22.json` and were added to the private staging queue; existing evidence retained. The Henry Dallas's holiday event is specifically held until normal rooftop happy hour is confirmed.
Official NAD sources:
- https://www.transportation.gov/gis/national-address-database
- https://www.transportation.gov/mission/open/gis/national-address-database/national-address-database-nad-disclaimer
- https://services.arcgis.com/xOi1kZaI0eWDREZv/arcgis/rest/services/Address_Points_from_National_Address_Database_view/FeatureServer/layers

## December 22 national coverage update
Added 27 additional restaurant-published menu leads from Texas (DFW: 12; Houston: 9; San Antonio: 6), retained in the dated research batch and submitted to the private staging queue. The leads need independent address-point matching and final current schedule review; none are newly published or counted toward map coverage. Zero additional Google Places requests were used for this batch. The coverage audit now targets 200 current, distinct reviewed locations per large market with stretch goal 500, 75–200 for mid-size planning markets, and 25–75 for smaller markets such as Waco and Temple. These are internal quality goals, not claims of current availability. Coverage uses a 35-mile circle by default, rather than official metro boundaries. Explicit numerical target overrides remain available for diagnostics.
