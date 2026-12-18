-- Additive, read-only founder overview. No writes to application/user data.
-- Deploy only to a project with the existing founder allowlist and dashboard tables.
-- The API role cannot read auth.users or private.ratings directly.
create or replace function public.get_owner_table_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  current_month date := date_trunc('month',now() at time zone 'UTC')::date;
begin
  if caller is null or not exists(select 1 from public.founder_control_access f where f.user_id=caller)
     or coalesce(auth.jwt()->>'is_anonymous','false')='true'
     or not exists(select 1 from auth.users u where u.id=caller and not coalesce(u.is_anonymous,false) and u.email_confirmed_at is not null) then
    raise exception 'Founder access required' using errcode='42501';
  end if;
  return jsonb_build_object(
    'captured_at',now(),
    'registered_accounts',(select count(*) from auth.users u where not coalesce(u.is_anonymous,false)),
    'confirmed_accounts',(select count(*) from auth.users u where not coalesce(u.is_anonymous,false) and u.email_confirmed_at is not null),
    'signed_in_30d',(select count(*) from auth.users u where not coalesce(u.is_anonymous,false) and u.last_sign_in_at>=now()-interval '30 days'),
    'new_7d',(select count(*) from auth.users u where not coalesce(u.is_anonymous,false) and u.created_at>=now()-interval '7 days'),
    'first_round_members',(select count(distinct a.user_id) from public.account_marks a where a.mark_type='first_round' and a.is_active),
    'active_pro_grants',(select count(distinct g.user_id) from public.pro_access_grants g where g.expires_at is null or g.expires_at>now()),
    'ratings',(select count(*) from private.ratings),
    'verified_visits',(select count(*) from private.ratings where verified_visit is true),
    'restaurants',(select count(*) from public.restaurants),
    'happy_staging_enabled',(select enabled from public.happy_staging_control where id=true),
    'happy_staging_requests',(select coalesce(sum(request_count),0) from public.happy_staging_monthly_budget where month_start=current_month),
    'google_billing_connected',false
  );
end;
$$;
revoke all on function public.get_owner_table_overview() from public, anon, authenticated;
grant execute on function public.get_owner_table_overview() to authenticated;
