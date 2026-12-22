-- PRODUCTION CANDIDATE ONLY: do not apply until sandbox acceptance and release approval.
-- Staging has a separate migration. No direct reads/writes from public clients.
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
grant select,insert,update,delete on public.pro_subscription_state to service_role;
-- First Round and manual tester grants remain independent of store billing.
create or replace function public.has_tablerec_pro() returns boolean
language sql stable security definer set search_path to ''
as $$
 select (select auth.uid()) is not null and coalesce((select auth.jwt())->>'is_anonymous','false') <> 'true' and (
  exists(select 1 from public.pro_access_grants g where g.user_id=(select auth.uid()) and g.source='tester' and g.expires_at>now())
  or exists(select 1 from public.account_marks m where m.user_id=(select auth.uid()) and m.mark_type='first_round' and m.is_active)
  or exists(select 1 from public.pro_subscription_state s where s.user_id=(select auth.uid()) and s.access_until>now())
 );
$$;
-- Caller-specific membership state, shared by pro-status and feature gates.
create or replace function public.get_my_pro_access_v12() returns jsonb
language plpgsql stable security definer set search_path=''
as $$
declare u uuid:=auth.uid(); lease timestamptz;
begin
 if u is null or coalesce(auth.jwt()->>'is_anonymous','false')='true' then
   raise exception 'Sign in required' using errcode='42501';
 end if;
 if exists(select 1 from public.account_marks m where m.user_id=u and m.mark_type='first_round' and m.is_active) then
   return jsonb_build_object('user_id',u,'active',true,'source','first_round','expires_at',null);
 end if;
 if exists(select 1 from public.pro_access_grants g where g.user_id=u and g.source='tester' and g.expires_at>now()) then
   return jsonb_build_object('user_id',u,'active',true,'source','tester','expires_at',null);
 end if;
 select provider_expires_at into lease from public.pro_subscription_state where user_id=u and access_until>now();
 return jsonb_build_object('user_id',u,'active',lease is not null,'source',case when lease is not null then 'subscription' else 'free' end,'expires_at',lease);
end;
$$;
revoke all on function public.get_my_pro_access_v12() from public,anon,authenticated;
grant execute on function public.get_my_pro_access_v12() to authenticated;
revoke all on function public.has_tablerec_pro() from public,anon,authenticated;
grant execute on function public.has_tablerec_pro() to authenticated;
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
