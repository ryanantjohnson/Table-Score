# Temporary visit-coordinate containment

This is distinct from the permanent privacy change and the guest access and Verified Visit backfills. No historical coordinates are deleted, updated or copied. Within a short transaction, the original ratings table is moved to the private schema, keeping its object identity, foreign keys, row policies and triggers. The released client continues to use a public compatibility view. Its coordinate fields are typed nulls, including in `SELECT *`. Raw reads by guest and authenticated database roles are denied. The original table and verifier continue to receive submitted GPS values inside the database.

## Validation

- Run `NODE_PATH=/path/to/test/dependencies node supabase/coordinate-containment/fixture-test.cjs` with PGlite for table and existing-coordinate parity, role isolation, public feeds, near/far/no-fix inserts, edits, evidence preservation and schema reversal.
- The reviewed script was installed only on synthetic TableRec-Staging. Live PostgREST requests from the iOS and Android WebView origins exercised signed-out `SELECT *`, embedded restaurant reads, and signed-in rating submissions and edits. GPS values stayed hidden and the server confirmed a nearby visit. The staging privacy migration was already present, so the independent fixture test covers original stored-coordinate parity and the legacy verification layout. No physical-device test was performed.
- Production catalog has explicit table-level rating SELECT grants for anon/authenticated, no column-level grants, no ratings publication, and no dependent view referencing the coordinate columns directly. Reconfirm that baseline immediately before any authorized deployment. Retain the private schema baseline, incident log snapshot and a parity record outside GitHub.

## Approval and reversal

Apply only `apply.sql` to production after explicit approval and a current baseline check. Stop on lock timeout, ACL drift or an unexpected dependency. Validate guest feed and an authenticated legacy submission, and compare row totals and server-side evidence digests before and after. Recheck exposed RPCs and feeds. The release 29.1 native binaries remain unchanged.

`restore.sql` is a schema-only emergency reversal. It reopens the former read exposure, so it needs separate approval. Prefer a forward fix. When moving to the permanent privacy migration, use a reviewed single transaction to remove this view, restore the original table name and then install permanent protections. Do not publish an intermediate raw-coordinate table. This containment does not replace the owner-controlled backup required for the permanent migration.

See [WINDOWS-BACKUP.md](WINDOWS-BACKUP.md) for an owner-run encrypted export and offline verification from Windows. Do not use this export script against an already contained database without review: its public view intentionally returns null coordinate fields.
