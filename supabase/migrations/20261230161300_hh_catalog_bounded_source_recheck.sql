-- Bounded catalog revalidation; no Google or AI calls. All RPCs service-only.
create table if not exists public.hh_catalog_recheck_log (
 offer_id text primary key, attempted_at timestamptz not null, status text not null,
 snapshot jsonb not null
);
alter table public.hh_catalog_recheck_log enable row level security;
revoke all on public.hh_catalog_recheck_log from public, anon, authenticated;
select vault.create_secret(encode(extensions.gen_random_bytes(32),'hex'),'tablerec_hh_recheck_key')
where not exists(select 1 from vault.secrets where name='tablerec_hh_recheck_key');
create or replace function public.hh_catalog_claim(p_token text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
 if not exists(select 1 from vault.decrypted_secrets where name='tablerec_hh_recheck_key' and decrypted_secret=p_token) then return null; end if;
 if not pg_try_advisory_xact_lock(67420519) then return '[]'::jsonb; end if;
 if exists(select 1 from public.hh_catalog_recheck_log where attempted_at > now()-interval '50 minutes') then return '[]'::jsonb; end if;
 with selected as (
  select o.id, jsonb_build_object('id',o.id,'source_url',o.source_url,'address',o.address,'schedule',o.schedule,'offer',o.offer,'checked_on',o.checked_on) snapshot
  from public.happy_hour_offers o left join public.hh_catalog_recheck_log l on l.offer_id=o.id
  where o.active and o.source_url ~ '^https://www\.chilis\.com/locations/us/[a-z-]+/[a-z-]+/[a-z0-9-]+/?$'
   and o.expires_on<=current_date+4 and (l.attempted_at is null or l.attempted_at<now()-interval '24 hours')
  order by o.expires_on asc, l.attempted_at nulls first, o.id limit 6
 ), claimed as (
  insert into public.hh_catalog_recheck_log(offer_id,attempted_at,status,snapshot)
  select id,now(),'claimed',snapshot from selected
  on conflict(offer_id) do update set attempted_at=excluded.attempted_at,status='claimed',snapshot=excluded.snapshot
  returning snapshot
 ) select coalesce(jsonb_agg(snapshot),'[]'::jsonb) into result from claimed;
 return result;
end $$;
create or replace function public.hh_catalog_finish(p_token text,p_results jsonb) returns boolean
language plpgsql security definer set search_path='' as $$
declare item jsonb; entry public.hh_catalog_recheck_log%rowtype;
begin
 if not exists(select 1 from vault.decrypted_secrets where name='tablerec_hh_recheck_key' and decrypted_secret=p_token) then return false; end if;
 if jsonb_typeof(p_results)<>'array' or jsonb_array_length(p_results)>6 then return false; end if;
 for item in select * from jsonb_array_elements(p_results) loop
  if item->>'status' not in ('confirmed','unconfirmed','unreachable') then continue; end if;
  select * into entry from public.hh_catalog_recheck_log where offer_id=item->>'id' and status='claimed' and attempted_at>now()-interval '10 minutes' for update;
  if not found then continue; end if;
  if item->>'status'='confirmed' then
   update public.happy_hour_offers set checked_on=current_date,expires_on=current_date+7
   where id=entry.offer_id and active and jsonb_build_object('id',id,'source_url',source_url,'address',address,'schedule',schedule,'offer',offer,'checked_on',checked_on)=entry.snapshot;
   if not found then item=jsonb_set(item,'{status}','"changed"'); end if;
  end if;
  update public.hh_catalog_recheck_log set status=item->>'status' where offer_id=entry.offer_id;
 end loop;
 return true;
end $$;
revoke all on function public.hh_catalog_claim(text) from public,anon,authenticated;
revoke all on function public.hh_catalog_finish(text,jsonb) from public,anon,authenticated;
grant execute on function public.hh_catalog_claim(text) to service_role;
grant execute on function public.hh_catalog_finish(text,jsonb) to service_role;

select cron.schedule('tablerec-hh-source-recheck','23 */4 * * *',$job$select net.http_post(url:='https://jyojnjkpwhwzgarfpepm.supabase.co/functions/v1/refresh-happy-hour-catalog',headers:=jsonb_build_object('Content-Type','application/json','x-catalog-key',(select decrypted_secret from vault.decrypted_secrets where name='tablerec_hh_recheck_key')),body:='{}'::jsonb,timeout_milliseconds:=70000);$job$);