-- TableRec-Staging only. Intake is private, candidate-only, and has no provider side effects.
begin;
create schema happy_hour_review_private;
revoke all on schema happy_hour_review_private from public,anon,authenticated;
grant usage on schema happy_hour_review_private to service_role;
create table happy_hour_review_private.candidates(
 candidate_id text primary key check(length(candidate_id) between 10 and 250),
 first_seen_at timestamptz not null default now(),
 review_state text not null default 'pending' check(review_state in ('pending','needs_recheck','dismissed','reviewed')),
 review_state_note text,
 review_state_at timestamptz
);
create table happy_hour_review_private.observations(
 candidate_id text not null references happy_hour_review_private.candidates(candidate_id),
 fingerprint text not null,
 observed_on date not null,
 received_at timestamptz not null default now(),
 evidence jsonb not null,
 primary key(candidate_id,fingerprint)
);
create index review_observations_recent_idx on happy_hour_review_private.observations(candidate_id,observed_on desc,received_at desc);
alter table happy_hour_review_private.candidates enable row level security;
alter table happy_hour_review_private.observations enable row level security;
revoke all on all tables in schema happy_hour_review_private from public,anon,authenticated,service_role;
grant select,insert on happy_hour_review_private.candidates,happy_hour_review_private.observations to service_role;
grant update(review_state,review_state_note,review_state_at) on happy_hour_review_private.candidates to service_role;
create function public.enqueue_happy_hour_candidates_v12(p_rows jsonb) returns integer
language plpgsql security invoker set search_path=''
as $$
declare r jsonb; kind text; cid text; seen date; n integer; inserted integer:=0;
begin
 if p_rows is null or jsonb_typeof(p_rows) is distinct from 'array' then
  raise exception 'Expected candidate array';
 end if;
 if jsonb_array_length(p_rows) not between 1 and 500 or octet_length(p_rows::text)>4000000 then
  raise exception 'Candidate batch exceeds bounds';
 end if;
 for r in select value from jsonb_array_elements(p_rows) loop
  kind:=r->>'source_kind';cid:=r->>'candidate_id';
  if jsonb_typeof(r) is distinct from 'object'
    or kind is null or kind not in ('venue_research','overture')
    or jsonb_typeof(r->'candidate_id') is distinct from 'string'
    or cid is null or not ((kind='venue_research' and cid ~ '^venue:[0-9a-f]{64}$') or (kind='overture' and cid ~ '^overture:[A-Za-z0-9_.:-]{1,200}$'))
    or jsonb_typeof(r->'name') is distinct from 'string'
    or length(btrim(r->>'name')) not between 1 and 300
    or jsonb_typeof(r->'address') is distinct from 'string'
    or length(btrim(r->>'address')) not between 1 and 400
    or jsonb_typeof(r->'observed_on') is distinct from 'string'
    or (r->>'observed_on') !~ '^\d{4}-\d{2}-\d{2}$'
    or jsonb_typeof(r->'review_note') is distinct from 'string'
    or length(btrim(r->>'review_note')) not between 1 and 4000
    or jsonb_typeof(r->'provenance') is distinct from 'object'
    or r->>'status' is distinct from 'needs_source_review'
    or (r->>'source_url' is not null and ((r->>'source_url') !~ '^https://[^[:space:]]+$' or length(r->>'source_url')>2000))
    or (kind='venue_research' and (r->>'source_url' is null or r->>'latitude' is not null or r->>'longitude' is not null))
    or (kind='overture' and (r->'provenance'->>'provider' is distinct from 'Overture Maps Foundation' or r->'provenance'->>'feature_id' is distinct from substring(cid from 10) or coalesce(r->'provenance'->>'export_sha256','') !~ '^[0-9a-f]{64}$' or coalesce(r->'provenance'->>'license_reference','') = '' or jsonb_typeof(r->'provenance'->'sources') is distinct from 'array' or jsonb_typeof(r->'latitude') is distinct from 'number' or jsonb_typeof(r->'longitude') is distinct from 'number'))
    then raise exception 'Invalid candidate evidence'; end if;
  seen:=(r->>'observed_on')::date;
  if kind='overture' and ((r->>'latitude')::numeric not between -90 and 90 or (r->>'longitude')::numeric not between -180 and 180 or ((r->>'latitude')::numeric=0 and (r->>'longitude')::numeric=0)) then raise exception 'Invalid candidate coordinates'; end if;
  insert into happy_hour_review_private.candidates(candidate_id) values(cid) on conflict do nothing;
  insert into happy_hour_review_private.observations(candidate_id,fingerprint,observed_on,evidence)
   values(cid,encode(sha256(convert_to(r::text,'UTF8')),'hex'),seen,r) on conflict do nothing;
  get diagnostics n=row_count;
  inserted:=inserted+n;
 end loop;
 return inserted;
end;
$$;
revoke all on function public.enqueue_happy_hour_candidates_v12(jsonb) from public,anon,authenticated;
grant execute on function public.enqueue_happy_hour_candidates_v12(jsonb) to service_role;
commit;
