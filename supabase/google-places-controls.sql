-- Stage first; no new Google functionality or billing connection is enabled here.
-- Only the founder allowlist can see/change mode. Keep the UI locked until every
-- live Places caller has been deployed, smoke-tested, and ready set by an operator.
begin;
create table if not exists public.tr_google_places_control (
  id boolean primary key default true check(id),
  mode text not null default 'normal' check(mode in ('normal','conserve','paused')),
  enforcement_ready boolean not null default false,
  updated_at timestamptz not null default now()
);
insert into public.tr_google_places_control(id) values(true) on conflict do nothing;
create table if not exists public.tr_google_places_usage (
  month_start date primary key,
  attempts bigint not null default 0 check(attempts>=0),
  priority_attempts bigint not null default 0 check(priority_attempts between 0 and attempts)
);
alter table public.tr_google_places_control enable row level security;
alter table public.tr_google_places_usage enable row level security;
revoke all on public.tr_google_places_control, public.tr_google_places_usage from public, anon, authenticated, service_role;
grant select on public.tr_google_places_control,public.tr_google_places_usage to authenticated;
grant update(mode) on public.tr_google_places_control to authenticated;
grant select,update on public.tr_google_places_control to service_role;
grant select,insert,update on public.tr_google_places_usage to service_role;
drop policy if exists tr_places_owner_control_read on public.tr_google_places_control;
create policy tr_places_owner_control_read on public.tr_google_places_control for select to authenticated
using (coalesce((select auth.jwt())->>'is_anonymous','false') <> 'true' and exists(select 1 from public.founder_control_access f where f.user_id=(select auth.uid())));
drop policy if exists tr_places_owner_control_update on public.tr_google_places_control;
create policy tr_places_owner_control_update on public.tr_google_places_control for update to authenticated
using (enforcement_ready and coalesce((select auth.jwt())->>'is_anonymous','false') <> 'true' and exists(select 1 from public.founder_control_access f where f.user_id=(select auth.uid())))
with check (enforcement_ready and coalesce((select auth.jwt())->>'is_anonymous','false') <> 'true' and exists(select 1 from public.founder_control_access f where f.user_id=(select auth.uid())));
drop policy if exists tr_places_owner_usage_read on public.tr_google_places_usage;
create policy tr_places_owner_usage_read on public.tr_google_places_usage for select to authenticated
using (coalesce((select auth.jwt())->>'is_anonymous','false') <> 'true' and exists(select 1 from public.founder_control_access f where f.user_id=(select auth.uid())));
create or replace function public.tr_places_stamp_mode() returns trigger
language plpgsql security invoker set search_path='' as $$
begin new.updated_at=now(); return new; end;
$$;
revoke all on function public.tr_places_stamp_mode() from public,anon,authenticated;
drop trigger if exists tr_places_stamp_mode on public.tr_google_places_control;
create trigger tr_places_stamp_mode before update on public.tr_google_places_control
for each row execute function public.tr_places_stamp_mode();
-- Service-only RPC. Priority is supplied ONLY after backend validation of the caller's Pro access.
-- One reservation per outbound provider attempt, including retry. A reserved, already in-flight
-- attempt can complete after a pause; nothing can reserve after the mode change commits.
-- The count is usage from rollout, not billed dollars, and may include failed/unbilled attempts.
create or replace function public.reserve_tr_google_places_request(p_priority boolean default false)
returns text language plpgsql security invoker set search_path='' as $$
declare current_mode text; bucket date:=date_trunc('month',now() at time zone 'UTC')::date;
begin
  select c.mode into current_mode from public.tr_google_places_control c where c.id for share;
  if current_mode is null then return 'unavailable'; end if;
  if current_mode='paused' then return 'paused'; end if;
  if current_mode='conserve' and p_priority is not true then return 'conserve'; end if;
  insert into public.tr_google_places_usage as u(month_start,attempts,priority_attempts)
    values(bucket,1,case when p_priority is true then 1 else 0 end)
    on conflict(month_start) do update set attempts=u.attempts+1,priority_attempts=u.priority_attempts+excluded.priority_attempts;
  return 'allowed';
end;
$$;
revoke all on function public.reserve_tr_google_places_request(boolean) from public,anon,authenticated;
grant execute on function public.reserve_tr_google_places_request(boolean) to service_role;
commit;
