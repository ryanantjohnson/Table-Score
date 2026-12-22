# TableRec Pro — cost review before paid launch (2026-12-21)

The intended launch price is USD $2.99/month, no trial, with First Round complimentary access preserved. Ryan approved a target of retaining at least 70% of after-store proceeds after direct Pro costs (before fixed costs and taxes). Break-even must also be feasible at the reviewed paid subscriber estimate. Nothing can guarantee sales volume or profit, and estimates are not actual payouts or accounting profit.

## Cost evidence still needed
- Apple Business → Paid Apps and Small Business Program approval. Until approval is confirmed use 30% store commission for the conservative forecast. With approval, the model uses 15%. Google Play Billing standard US subscription charges total 15% as of Dec 21, 2026.
- Google Cloud Billing → Reports and SKU-level cost for last full month/current month. Capture existing base discovery costs separately from Pro map/discovery spending; include free/complimentary traffic, map loads, details, retries and shared billing usage. Do not treat GCP budget alerts as hard stops.
- Supabase billing actual plan/compute/storage/egress/invocation costs for production and any paid staging project. Allocate fixed expenses and incremental Pro traffic without double counting.
- RevenueCat pricing: free below $2,500 monthly tracked revenue; 1% of tracked gross at/above threshold. Forecast conservatively reserves 1% regardless of threshold.
- Add domain, business tools, developer program, customer support, refunds/chargeback/tax reserves, marketing and other direct/fixed expenses as appropriate. Do not upload secret keys or personally identifying payment details into this file or the repository.
- Current Happy Hour handler requests Text Search New including places.websiteUri, which is Enterprise ($35/1,000 standard first paid tier, ignoring free quotas). A 150-attempt limit implies $5.25 in that SKU alone at that unit rate, only if the limit is actually enforced. Not a cap on ALL Google or TableRec charges. Staging's 150 cap is deliberately paused and tested. Production has legacy 1,000 monthly reservation and already used 544 in the read-only December audit. Do not reset its ledger or modify production without approval. Reconcile production, shared Places gate, map loads and all direct Google paths before checkout. Maintain cached sourced deals and existing entitlements even when discovery is paused. Do not retain Google data beyond authorized terms.

Official references:
- https://developer.apple.com/app-store/small-business-program/
- https://developer.apple.com/help/app-store-connect/measure-app-performance/view-subscription-data/
- https://support.google.com/googleplay/android-developer/answer/112622
- https://www.revenuecat.com/pricing
- https://developers.google.com/maps/billing-and-pricing/pricing
- https://developers.google.com/maps/documentation/places/web-service/data-fields

## Checkout decision
The development candidate pro-status Edge Function now requires a recent, operator-approved financial review for **new production purchase invitations** in addition to all existing billing, readiness and webhook flags. Sandbox purchases remain testable; membership status, restore, legitimate existing subscription renewal/access, First Round and tester grants are not revoked by this new gate. It does not automatically stop store-side purchases/renewals or enforce expenses at providers. Separate production reservation limits and store listing state still matter.

The private environment value PRO_FINANCIAL_REVIEW_V12 is absent by default and not committed. Missing/invalid amounts, stale (31 days or more) or future dates, missing approvals, failed direct margin, or negative projected surplus fail closed for production purchase invitation. The model rounds proceeds down, reserves 1% of gross, uses 30% Apple unless 15% enrollment is verified, and includes direct and fixed costs. Inputs must be verified by the owner; the code cannot certify a bill or a forecast. Review monthly or whenever actual price, usage or expenses change. If actual paid count is below modeled break-even, do not imply the business is profitable.

Use the local calculator with a private JSON review file outside the repo:
node scripts/pro-financial-review.mjs /path/to/private-review.json

Review structure (fictional example, NOT approved or configured):
```json
{
  "approved": false,
  "actual_costs_verified": false,
  "store_price_verified": false,
  "production_limits_verified": false,
  "reviewed_on": "2026-12-21",
  "currency": "USD",
  "monthly_price_cents": 299,
  "projected_paying_members": 100,
  "direct_monthly_budget_cents": 2000,
  "fixed_monthly_cost_cents": 10000,
  "apple_small_business_confirmed": false
}
```
The direct budget excludes the separately calculated RevenueCat reserve and covers the monthly Pro operating budget including complimentary/tester usage, any allocated shared costs and applicable refund reserve. Fixed costs cover separate monthly overhead; record them once. The calculator derives projected gross, store proceeds, reserve, direct margin, estimated break-even count and projected surplus. No real invoices or secrets are captured. The founder dashboard can expose an owner-only financial summary after actual payout and billing data are connected. A forecast with 100 paid members is not proof of demand.

No production deployment, provider request, subscription setup, price change or financial activation performed.
