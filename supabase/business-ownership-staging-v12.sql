-- TableRec Business: isolated staging candidate. No payments, no real account provisioning.
-- Requires existing canonical public.restaurants(id uuid) and Supabase Auth.
create schema tr_business_v12;
revoke all on schema tr_business_v12 from public,anon,authenticated,service_role;
grant usage on schema tr_business_v12 to authenticated,service_role;

create table tr_business_v12.claims (
 id uuid primary key default gen_random_uuid(),
 restaurant_id uuid not null references public.restaurants(id) on delete restrict,
 account_id uuid not null references auth.users(id) on delete restrict,
 state text not null default 'pending' check(state in ('pending','approved','denied')),
 requested_at timestamptz not null default now(),
 reviewed_at timestamptz,
 review_case text check (review_case is null or length(btrim(review_case)) between 1 and 120),
 check ((state='pending' and reviewed_at is null and review_case is null) or (state<>'pending' and reviewed_at is not null and review_case is not null))
);
create unique index tr_business_one_pending_pair on tr_business_v12.claims(restaurant_id,account_id) where state='pending';
create index tr_business_claim_account on tr_business_v12.claims(account_id);
create index tr_business_claim_restaurant on tr_business_v12.claims(restaurant_id);

create table tr_business_v12.accounts (
 restaurant_id uuid primary key references public.restaurants(id) on delete restrict,
 account_id uuid not null unique references auth.users(id) on delete restrict,
 claim_id uuid not null unique references tr_business_v12.claims(id) on delete restrict,
 verified_at timestamptz not null default now(),
 suspended boolean not null default false,
 -- Written only by trusted service after provider verification or explicit founder pilot approval.
 access_kind text check(access_kind in ('subscription','complimentary','tester')),
 access_until timestamptz,
 sessions_valid_after timestamptz not null default '-infinity',
 check ((access_kind is null)=(access_until is null))
);
create table tr_business_v12.activity (
 id bigint generated always as identity primary key,
 restaurant_id uuid not null references public.restaurants(id) on delete restrict,
 account_id uuid not null,
 event text not null check(event in ('claim_approved','sessions_revoked')),
 occurred_at timestamptz not null default clock_timestamp()
);
create index tr_business_activity_location_time on tr_business_v12.activity(restaurant_id,occurred_at desc);

alter table tr_business_v12.claims enable row level security;
alter table tr_business_v12.accounts enable row level security;
alter table tr_business_v12.activity enable row level security;
revoke all privileges on all tables in schema tr_business_v12 from public,anon,authenticated,service_role;
revoke all privileges on all sequences in schema tr_business_v12 from public,anon,authenticated,service_role;
-- Service intake can only create pending claims; reviews and audit are functions below.
grant select on tr_business_v12.claims,tr_business_v12.accounts,tr_business_v12.activity to service_role;
grant insert(restaurant_id,account_id) on tr_business_v12.claims to service_role;
grant update(access_kind,access_until,suspended) on tr_business_v12.accounts to service_role;

-- Manual review must independently verify business control, not merely email or payment.
-- The case reference is a private non-secret support ticket identifier; no documents or credentials.
create function tr_business_v12.approve_claim(p_claim uuid,p_case text) returns uuid
language plpgsql security definer set search_path='' as $$
declare c tr_business_v12.claims%rowtype;
begin
 if p_case is null or length(btrim(p_case)) not between 1 and 120 then raise exception 'Verified review case required' using errcode='22023'; end if;
 select * into c from tr_business_v12.claims where id=p_claim for update;
 if not found or c.state<>'pending' then raise exception 'Pending claim required' using errcode='22023';end if;
 if not exists(select 1 from auth.users u where u.id=c.account_id and u.email_confirmed_at is not null and nullif(btrim(u.email),'') is not null and coalesce(u.is_anonymous,false)=false and u.raw_app_meta_data->>'tr_account_type'='business') then raise exception 'Dedicated confirmed business account required' using errcode='42501';end if;
 -- Primary key/unique constraints enforce one account per existing canonical location and vice versa, including concurrency.
 insert into tr_business_v12.accounts(restaurant_id,account_id,claim_id) values(c.restaurant_id,c.account_id,c.id);
 update tr_business_v12.claims set state='approved',reviewed_at=now(),review_case=btrim(p_case) where id=c.id;
 insert into tr_business_v12.activity(restaurant_id,account_id,event) values(c.restaurant_id,c.account_id,'claim_approved');
 return c.restaurant_id;
end $$;
revoke all on function tr_business_v12.approve_claim(uuid,text) from public,anon,authenticated,service_role;
grant execute on function tr_business_v12.approve_claim(uuid,text) to service_role;

-- Do not trust the caller's metadata or a cached JWT alone. Require an active MFA session
-- belonging to auth.uid(), a verified factor, a dedicated account and confirmed email.
create function tr_business_v12.session_ok(p_cutoff timestamptz) returns boolean
language plpgsql stable security invoker set search_path='' as $$
declare sid text:=auth.jwt()->>'session_id'; uid uuid:=auth.uid();
begin
 if uid is null or auth.jwt()->>'aal' is distinct from 'aal2' or coalesce(auth.jwt()->>'is_anonymous','false')='true' or sid is null or sid !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return false; end if;
 return exists(select 1 from auth.sessions s join auth.users u on u.id=s.user_id where s.id=sid::uuid and s.user_id=uid and s.aal::text='aal2' and s.created_at>p_cutoff and (s.not_after is null or s.not_after>now()) and u.email_confirmed_at is not null and nullif(btrim(u.email),'') is not null and coalesce(u.is_anonymous,false)=false and u.raw_app_meta_data->>'tr_account_type'='business' and (u.banned_until is null or u.banned_until<=now()) and exists(select 1 from auth.mfa_factors f where f.user_id=uid and f.status='verified'));
end $$;
revoke all on function tr_business_v12.session_ok(timestamptz) from public,anon,authenticated,service_role;

-- Security-definer helpers are in a schema NOT exposed by the Data API.
-- All public wrappers are invoker-only and explicitly granted.
create function tr_business_v12.access_status(p_restaurant uuid) returns text
language plpgsql stable security definer set search_path='' as $$
declare a tr_business_v12.accounts%rowtype;
begin
 if auth.uid() is null then return 'denied'; end if;
 select * into a from tr_business_v12.accounts where restaurant_id=p_restaurant and account_id=auth.uid();
 if not found or a.suspended or not tr_business_v12.session_ok(a.sessions_valid_after) then return 'denied';end if;
 if a.access_until is null or a.access_until<=now() then return 'subscription_required';end if;
 -- Tester and complimentary grants are separately controlled; NEVER grant or auto-renew here.
 return 'active';
end $$;
revoke all on function tr_business_v12.access_status(uuid) from public,anon,authenticated,service_role;
grant execute on function tr_business_v12.access_status(uuid) to authenticated;
create function public.tr_business_access_v12(p_restaurant uuid) returns text
language sql stable security invoker set search_path='' as $$select tr_business_v12.access_status(p_restaurant)$$;
revoke all on function public.tr_business_access_v12(uuid) from public,anon,authenticated,service_role;
grant execute on function public.tr_business_access_v12(uuid) to authenticated;

-- Locks the single account before changing its cutoff. This blocks all existing
-- business sessions immediately, including unexpired JWTs; Auth global sign-out
-- must ALSO be wired by the real client. A new MFA sign-in can restore access.
-- Recovery/security control is available even without an active paid entitlement.
create function tr_business_v12.revoke_business_sessions(p_restaurant uuid) returns boolean
language plpgsql security definer set search_path='' as $$
declare a tr_business_v12.accounts%rowtype;
begin
 if auth.uid() is null then return false;end if;
 select * into a from tr_business_v12.accounts where restaurant_id=p_restaurant and account_id=auth.uid() for update;
 if not found or a.suspended or not tr_business_v12.session_ok(a.sessions_valid_after) then return false;end if;
 update tr_business_v12.accounts set sessions_valid_after=clock_timestamp() where restaurant_id=a.restaurant_id;
 insert into tr_business_v12.activity(restaurant_id,account_id,event) values(a.restaurant_id,a.account_id,'sessions_revoked');
 return true;
end $$;
revoke all on function tr_business_v12.revoke_business_sessions(uuid) from public,anon,authenticated,service_role;
grant execute on function tr_business_v12.revoke_business_sessions(uuid) to authenticated;
create function public.tr_business_revoke_sessions_v12(p_restaurant uuid) returns boolean
language sql security invoker set search_path='' as $$select tr_business_v12.revoke_business_sessions(p_restaurant)$$;
revoke all on function public.tr_business_revoke_sessions_v12(uuid) from public,anon,authenticated,service_role;
grant execute on function public.tr_business_revoke_sessions_v12(uuid) to authenticated;
