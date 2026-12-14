# Free-plan production backup and recovery

This procedure uses Supabase CLI logical exports, GnuPG and a disposable owner-controlled restore target. It needs no paid backup, PITR, or paid project. Do this before approving the Verified Visit migration. The production artifact must be made and restored from a trusted operator machine. A successful synthetic test is not evidence that a production archive exists or restores.

## Take an encrypted database backup

1. On a single-user workstation with encrypted storage, install the Supabase CLI and PostgreSQL clients compatible with the production major version, plus GnuPG and Docker. Use a private, non-synced directory outside all Git worktrees. Verify the fingerprint of a recovery recipient whose private key is recoverable from the owner's offline key backup. The recovery key and archive should be stored separately.
2. In the production dashboard confirm project reference `jyojnjkpwhwzgarfpepm`. Use its direct connection or **Session pooler** on port 5432 with TLS certificate verification, not the transaction pooler. Retrieve the database credential from your password manager into an isolated shell, without putting it in history or a file. On a shared machine process arguments could expose credentials, so use the single-user machine for the CLI commands below. No service-role key can substitute for the database credential.
3. Choose a quiet period. Record the UTC export time and capture the aggregate manifest before and after export. If scope or counts move, rerun in a quiet window and verify again. Run the Supabase CLI export under a private temporary directory on the encrypted volume. Run each block in Bash and stop on any failure. Set `SECURE_BACKUP_DIR` and `BACKUP_RECIPIENT_FPR` locally first. In the script, `RUNBOOK_DIR` is the absolute path to this directory in the backend checkout.

   ```bash
   set -euo pipefail
   umask 077
   cd "$SECURE_BACKUP_DIR"
   work_dir=$(mktemp -d "$PWD/tablerec-export.XXXXXXXX")
   read -r -s -p "Production connection URL (including verify-full TLS options): " prod_url
   printf '\n'
   psql -X --set=ON_ERROR_STOP=1 -At -d "$prod_url" \
     -f "$RUNBOOK_DIR/manual-backup-manifest.sql" > "$work_dir/manifest-before.txt"
   supabase db dump --db-url "$prod_url" --role-only -f "$work_dir/roles.sql"
   supabase db dump --db-url "$prod_url" -f "$work_dir/schema.sql"
   supabase db dump --db-url "$prod_url" --data-only --use-copy \
     -x 'storage.buckets_vectors' -x 'storage.vector_indexes' -f "$work_dir/data.sql"
   psql -X --set=ON_ERROR_STOP=1 -At -d "$prod_url" \
     -f "$RUNBOOK_DIR/manual-backup-manifest.sql" > "$work_dir/manifest.txt"
   unset prod_url
   cmp "$work_dir/manifest-before.txt" "$work_dir/manifest.txt"
   archive_name="tablerec-production-$(date -u +%Y%m%dT%H%M%SZ).tar.gpg"
   tar -C "$work_dir" -cf - roles.sql schema.sql data.sql manifest.txt |
     gpg --batch --recipient "$BACKUP_RECIPIENT_FPR" --encrypt --output "$archive_name"
   shasum -a 256 "$archive_name" > "$archive_name.sha256"
   shasum -a 256 -c "$archive_name.sha256"
   gpg --decrypt "$archive_name" | tar -tf - >/dev/null
   ```

   Confirm the archive exists, its checksum agrees, and the owner can decrypt it before removing the plaintext scratch files. Close the shell to clear connection variables. Retain two encrypted copies under owner control. Keep the checksum and UTC timestamp with each copy. Keep the pre-migration schema baseline in the same secure backup set. Add a separate export of migration history and custom auth/storage policies or triggers if needed for full project recovery. The Supabase guide documents both exports and the connection options. [Supabase backup and restore](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore)

4. Copy the actual Storage objects for all backed-up buckets, including private buckets, into separate encrypted archives. The database dump captures metadata only. Use the project's existing authorized Storage interface to enumerate complete bucket inventories and download objects to owner-controlled encrypted scratch. Verify key counts and byte sizes or checksums against the inventory, keep bucket names and object paths, and spot-check a photo. Keep any credentials or signing keys only in the owner's secret manager. Record Edge Function versions and configuration separately. Vault ciphertext depends on the source project's encryption root key; keep the official root-key recovery procedure available for a full replacement or securely re-provision secrets there. Never use staging as the destination for these exports. [Supabase Storage migration and Vault recovery](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore)

## Verify actual recovery before approval

1. Use a new local Supabase stack or equivalent owner-controlled disposable recovery target on encrypted storage, with matching PostgreSQL major version and required platform extensions. Start it with network egress blocked and without live email, webhook, or app traffic. Verify its connection points at this offline target. Do not use the production or existing staging connection. The archived database contains private user data.
2. Check the archive checksum, decrypt it to private encrypted scratch, and use the Supabase restore order. Do not send dumps, passwords, or decrypted files to GitHub, chat, telemetry or the CLI project's deployment directories.

   ```bash
   shasum -a 256 -c "$archive_name.sha256"
   restore_files=$(mktemp -d "$SECURE_BACKUP_DIR/tablerec-restore.XXXXXXXX")
   gpg --decrypt "$archive_name" | tar -xf - -C "$restore_files"
   psql -X --single-transaction --set=ON_ERROR_STOP=1 \
     --file "$restore_files/roles.sql" --file "$restore_files/schema.sql" \
     --command 'SET session_replication_role = replica' \
     --file "$restore_files/data.sql" --dbname "$OFFLINE_RESTORE_DSN"
   psql -X --set=ON_ERROR_STOP=1 -At --dbname "$OFFLINE_RESTORE_DSN" \
     --file "$RUNBOOK_DIR/manual-backup-manifest.sql" > "$restore_files/restored-manifest.txt"
   cmp "$restore_files/manifest.txt" "$restore_files/restored-manifest.txt"
   ```

3. Confirm the schema, restoration of ratings and their ownership, restaurant pins, verification flags, photos/comments and relevant RLS using the offline copy. Check for orphan ratings, comments and photo links after using replica mode. Verify the Storage archive can recover at least one rating photo and reconcile object inventory. Verify the schema baseline is available and the targeted rollback remains runnable. Keep only the encrypted backups and an aggregate verification record. Discard decrypted scratch and the isolated restore instance after review.
4. Record UTC backup time, archive checksum, restore time, aggregate manifest comparison, Storage verification and who ran the drill. Scheduled backups and PITR are absent, so committed writes after the snapshot may be lost in a full restore. Use the narrow data rollback in `rollback-backfill.sql` first for a repair issue. A full restore is a last-resort recovery action that needs separate approval.

## Readiness evidence

- Compare the production inventory with the approved incomplete-restaurant and candidate-rating scope immediately before deployment. Confirm available Place Details per-minute headroom alongside normal traffic and confirm the daily quota can absorb the whole backfill. The 6/account, 16/maintenance and 50/global hourly database limits passed in staging. A credential canary as the database owner consumes one of the 16 hourly maintenance calls. Run the complete backfill in a fresh maintenance hour if the canary or another operation used that bucket.
- Staging also passed live exact-ID lookup, authentication controls, 152.4-meter geometry, expiry cleanup, refresh on the legacy rating path, and targeted data rollback. The production key is present but cannot be exercised from its database until the HTTP extension is authorized there. After explicit approval and migration, run a single credential canary on a public Place ID before backfill. Stop if it returns no exact pin.
- Run `supabase/verified-visit/manual-backup-drill.sh` for a no-network PostgreSQL 17 exercise with synthetic data. It checks encryption/decryption, SHA-256, roles/schema/data restore, all row values, RLS and transactional failure. It does not run production exports, validate managed Supabase settings, or restore real production data.
- Production remains gated on a successful production backup and offline restore check, provider per-minute quota evidence, location-specific 29.1 testing, and explicit approval. Do not dispatch builds or change Main or Pro for this repair.
