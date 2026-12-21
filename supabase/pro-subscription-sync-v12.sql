-- DEVELOPMENT MIGRATION: apply in isolated Pro staging only after reviewing the
-- existing grant schema. No direct reads/writes from public clients.
begin;
create table if not exists public.pro_subscription_state (
  user_id uuid primary key references auth.users(id) on delete cascade,
  observed_at timestamptz not null,
  provider_expires_at timestamptz,
  access_until timestamptz,
  constraint pro_subscription_state_lease check (
    (provider_expires_at is null and access_until is null) or
    (provider_expires_at is not null and access_until is not null
      and access_until <= provider_expires_at and access_until <= observed_at + interval '6 hours')
  )
);
alter table public.pro_subscription_state enable row level security;
revoke all on public.pro_subscription_state from public, anon, authenticated;
-- First Round and manual tester grants remain independent of store billing.
create or replace function public.has_tablerec_pro() returns boolean
language sql stable security definer set search_path to ''
as $$
 select (select auth.uid()) is not null and (
  exists(select 1 from public.pro_access_grants g where g.user_id=(select auth.uid()) and g.source='tester' and g.expires_at>now())
  or exists(select 1 from public.account_marks m where m.user_id=(select auth.uid()) and m.mark_type='first_round' and m.is_active)
  or exists(select 1 from public.pro_subscription_state s where s.user_id=(select auth.uid()) and s.access_until>now())
 );
$$;
-- Service-only write. Newer checks win; an old HTTP response cannot resurrect
-- refunded access. Missing/expired provider access writes a tombstone.
create or replace function public.sync_pro_subscription_v12(
  p_user_id uuid, p_observed_at timestamptz, p_expires_at timestamptz
) returns boolean
language plpgsql security definer set search_path to ''
as $$
declare affected integer;
begin
 if p_user_id is null or p_observed_at is null
   or p_observed_at < now()-interval '2 minutes'
   or p_observed_at > now()+interval '30 seconds'
   or (p_expires_at is not null and not isfinite(p_expires_at)) then
   raise exception 'Invalid subscription observation';
 end if;
 insert into public.pro_subscription_state(user_id,observed_at,provider_expires_at,access_until)
 values (p_user_id,p_observed_at,
   case when p_expires_at>now() then p_expires_at else null end,
   case when p_expires_at>now() then least(p_expires_at,p_observed_at+interval '6 hours') else null end)
 on conflict (user_id) do update set observed_at=excluded.observed_at,
   provider_expires_at=excluded.provider_expires_at,access_until=excluded.access_until
 where public.pro_subscription_state.observed_at < excluded.observed_at;
 get diagnostics affected = row_count;
 return affected=1;
end;
$$;
revoke all on function public.sync_pro_subscription_v12(uuid,timestamptz,timestamptz) from public, anon, authenticated;
grant execute on function public.sync_pro_subscription_v12(uuid,timestamptz,timestamptz) to service_role;
commit;
