#!/usr/bin/env bash
# Synthetic-only offline rehearsal for the manual backup and restore procedure.
set -euo pipefail
umask 077
runbook_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
scratch=$(mktemp -d)
container=
cleanup() {
  if [[ -n $container ]]; then docker rm -f "$container" >/dev/null; fi
  rm -rf -- "$scratch"
}
trap cleanup EXIT
export GNUPGHOME="$scratch/gnupg"
mkdir -m 700 "$GNUPGHOME"
container=$(docker run --detach --network none --env POSTGRES_HOST_AUTH_METHOD=trust postgres:17)
db() { docker exec -i "$container" "$@"; }

for attempt in {1..30}; do
  if db pg_isready -h 127.0.0.1 -U postgres >/dev/null &&
     [[ $(db psql -XAt -U postgres -c 'select not pg_is_in_recovery()' 2>/dev/null) == t ]]; then
    break
  fi
  sleep 1
done
db psql -X -v ON_ERROR_STOP=1 -U postgres <<'SQL'
create database backup_source;
create database backup_restore;
create role synthetic_reader nologin;
SQL
db psql -X -v ON_ERROR_STOP=1 -U postgres -d backup_source <<'SQL'
create schema auth;
create schema storage;
create table storage.buckets(id text primary key);
create table storage.objects(id int primary key,bucket_id text references storage.buckets);
insert into storage.buckets values ('synthetic-bucket');
insert into storage.objects values (1,'synthetic-bucket');
create table auth.users(id uuid primary key);
create table public.restaurants(id int primary key, google_place_id text unique, latitude numeric, longitude numeric);
create table public.ratings(
  id int primary key, restaurant_id int not null references public.restaurants,
  user_id uuid not null references auth.users, visit_latitude numeric, visit_longitude numeric,
  verified_visit boolean not null, taste numeric not null, overall_score numeric generated always as (taste) stored
);
create table public.rating_photos(id int primary key, rating_id int not null references public.ratings, object_key text not null);
create table public.rating_comments(id int primary key, rating_id int not null references public.ratings, body text not null);
alter table public.ratings enable row level security;
grant select on public.ratings to synthetic_reader;
create policy synthetic_read on public.ratings for select to synthetic_reader using (id=1);
insert into auth.users values ('00000000-0000-0000-0000-000000000001');
insert into public.restaurants values (1,'synthetic-place-ready',30,-97),(2,'synthetic-place-incomplete',null,null);
insert into public.ratings values
  (1,1,'00000000-0000-0000-0000-000000000001',30,-97,true,8.5),
  (2,2,'00000000-0000-0000-0000-000000000001',30,-97,false,6.5);
insert into public.rating_photos values (1,1,'synthetic-photo');
insert into public.rating_comments values (1,1,'Synthetic comment');
SQL

mkdir "$scratch/export" "$scratch/decrypted"
# The role already exists on the isolated instance. Generate a standalone definition
# to exercise the roles/schema/data order without touching shared cluster roles.
printf '%s\n' 'create role synthetic_restored_reader nologin;' > "$scratch/export/roles.sql"
db pg_dump -U postgres --schema-only backup_source |
  sed 's/synthetic_reader/synthetic_restored_reader/g' > "$scratch/export/schema.sql"
db pg_dump -U postgres --data-only backup_source > "$scratch/export/data.sql"
gpg --batch --passphrase '' --quick-generate-key 'Synthetic backup drill' default default 1d 2>/dev/null
recipient=$(gpg --batch --with-colons --fingerprint 'Synthetic backup drill' | awk -F: '$1=="fpr" && !primary {print $10; primary=1}')
db psql -XAt -v ON_ERROR_STOP=1 -U postgres -d backup_source < "$runbook_dir/manual-backup-manifest.sql" > "$scratch/export/manifest.txt"
tar -C "$scratch/export" -cf - roles.sql schema.sql data.sql manifest.txt |
  gpg --batch --recipient "$recipient" --encrypt --output "$scratch/backup.tar.gpg"
(cd "$scratch" && sha256sum backup.tar.gpg > backup.tar.gpg.sha256 && sha256sum -c backup.tar.gpg.sha256)
gpg --batch --decrypt "$scratch/backup.tar.gpg" | tar -C "$scratch/decrypted" -xf -

restore_sql() {
  cat "$scratch/decrypted/roles.sql" "$scratch/decrypted/schema.sql"
  printf '%s\n' 'set session_replication_role = replica;'
  cat "$scratch/decrypted/data.sql"
  printf '%s\n' 'set session_replication_role = origin;' 'alter table public.ratings validate constraint ratings_restaurant_id_fkey;'
}
restore_sql | db psql -X --single-transaction -v ON_ERROR_STOP=1 -q -U postgres -d backup_restore > /dev/null
# Compare hashes of all restored synthetic rows without printing any row content.
snapshot_sql="select md5((select jsonb_agg(to_jsonb(r) order by id)::text from public.restaurants r)),
  md5((select jsonb_agg(to_jsonb(v) order by id)::text from public.ratings v)),
  md5((select jsonb_agg(to_jsonb(u) order by id)::text from auth.users u)),
  md5((select jsonb_agg(to_jsonb(p) order by id)::text from public.rating_photos p)),
  md5((select jsonb_agg(to_jsonb(c) order by id)::text from public.rating_comments c));"
source_hashes=$(db psql -XAt -U postgres -d backup_source -c "$snapshot_sql")
target_hashes=$(db psql -XAt -U postgres -d backup_restore -c "$snapshot_sql")
[[ $source_hashes == "$target_hashes" && -n $target_hashes ]]
db psql -XAt -v ON_ERROR_STOP=1 -U postgres -d backup_restore < "$runbook_dir/manual-backup-manifest.sql" > "$scratch/restored-manifest.txt"
cmp "$scratch/decrypted/manifest.txt" "$scratch/restored-manifest.txt"
visible=$(db psql -XAt -U postgres -d backup_restore -c 'set role synthetic_restored_reader; select count(*) from public.ratings;' | tail -n 1)
[[ $visible == 1 ]]
if printf '%s\n' 'create table public.no_partial_restore(id int);' 'select deliberately_invalid;' |
    db psql -X --single-transaction -v ON_ERROR_STOP=1 -q -U postgres -d backup_restore >/dev/null 2>&1; then
  printf '%s\n' 'Restore unexpectedly accepted broken SQL' >&2
  exit 1
fi
[[ $(db psql -XAt -U postgres -d backup_restore -c "select to_regclass('public.no_partial_restore') is null") == t ]]
printf '%s\n' 'PASS: encryption, checksum, decryption, atomic restore, row parity, and restored RLS'
