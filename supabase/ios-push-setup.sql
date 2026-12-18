-- Disabled by default. Apply only after review; no existing notifications are backfilled.
create schema if not exists tr_push;
revoke all on schema tr_push from public, anon, authenticated;
create table if not exists tr_push.control (
  singleton boolean primary key default true check(singleton),
  enabled boolean not null default false,
  founder_only boolean not null default true
);
insert into tr_push.control(singleton) values(true) on conflict do nothing;
create table if not exists tr_push.devices (
  installation_id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  session_id uuid not null,
  token text not null unique check(token ~ '^[0-9a-f]+ and length(token)%2=0),
  binding_id uuid not null default gen_random_uuid(),
  social boolean not null default true,
  engagement boolean not null default true,
  other boolean not null default true,
  active boolean not null default true,
  updated_at timestamptz not null default now()
);
create table if not exists tr_push.queue (
  id uuid primary key default gen_random_uuid(),
  notification_id uuid not null references public.notifications(id) on delete cascade,
  installation_id uuid not null references tr_push.devices(installation_id) on delete cascade,
  binding_id uuid not null,
  category text not null check(category in ('social','engagement','other')),
  created_at timestamptz not null,
  status text not null default 'pending',
  next_attempt timestamptz not null default now(),
  attempts integer not null default 0,
  lease uuid,
  unique(notification_id,installation_id)
);
create index if not exists tr_push_pending on tr_push.queue(next_attempt) where status='pending';
create index if not exists tr_push_devices_user on tr_push.devices(user_id) where active;
alter table tr_push.control enable row level security;
alter table tr_push.devices enable row level security;
alter table tr_push.queue enable row level security;
revoke all on all tables in schema tr_push from public, anon, authenticated;
create or replace function tr_push.eligible(p_user uuid,p_session uuid)
returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from tr_push.control c where c.enabled
    and (not c.founder_only or exists(select 1 from public.founder_control_access f where f.user_id=p_user)))
    and exists(select 1 from auth.sessions s where s.id=p_session and s.user_id=p_user
      and (s.not_after is null or s.not_after>now()));
$$;
-- Called only by a service-role Edge Function after validating the caller's auth token.
create or replace function public.tr_ios_push_device(p_action text,p_user uuid,p_session uuid,p_installation uuid,p_token text default null,p_prefs jsonb default '{}')
returns jsonb language plpgsql security definer set search_path='' as $$
declare allowed boolean; bound boolean;
begin
  if p_action='unbind' then
    update tr_push.devices set active=false,binding_id=gen_random_uuid() where installation_id=p_installation and user_id=p_user and session_id=p_session;
    return jsonb_build_object('status','disabled');
  end if;
  allowed:=tr_push.eligible(p_user,p_session);
  if not allowed then return jsonb_build_object('status','unavailable'); end if;
  if p_action='status' then
    select exists(select 1 from tr_push.devices where installation_id=p_installation and user_id=p_user and session_id=p_session and active) into bound;
    return jsonb_build_object('status',case when bound then 'enabled' else 'available' end);
  end if;
  if p_action<>'bind' or p_token is null or p_token !~ '^[0-9a-f]+ or length(p_token)%2<>0 then
    raise exception 'Invalid registration';
  end if;
  -- Serialize device registration including shared APNs-token replacement.
  perform pg_advisory_xact_lock(791311);
  delete from tr_push.devices where token=p_token and installation_id<>p_installation;
  insert into tr_push.devices as d(installation_id,user_id,session_id,token,social,engagement,other)
  values(p_installation,p_user,p_session,p_token,coalesce((p_prefs->>'social')::boolean,true),coalesce((p_prefs->>'engagement')::boolean,true),coalesce((p_prefs->>'other')::boolean,true))
  on conflict(installation_id) do update set
    binding_id=case when d.user_id=excluded.user_id and d.session_id=excluded.session_id and d.token=excluded.token and d.active then d.binding_id else gen_random_uuid() end,
    user_id=excluded.user_id,session_id=excluded.session_id,token=excluded.token,
    social=excluded.social,engagement=excluded.engagement,other=excluded.other,active=true,updated_at=now();
  return jsonb_build_object('status','enabled');
end; $$;
create or replace function tr_push.queue_notification() returns trigger language plpgsql security definer set search_path='' as $$
declare cat text;
begin
  if not exists(select 1 from tr_push.control where enabled) or new.created_at<now()-interval '5 minutes' then return new; end if;
  cat:=case when new.type ~* 'follow' then 'social' when new.type ~* 'dig|reaction|like|comment|mention|tag' then 'engagement' else 'other' end;
  insert into tr_push.queue(notification_id,installation_id,binding_id,category,created_at)
  select new.id,d.installation_id,d.binding_id,cat,new.created_at from tr_push.devices d
  where d.user_id=new.user_id and d.active and tr_push.eligible(d.user_id,d.session_id)
    and case cat when 'social' then d.social when 'engagement' then d.engagement else d.other end
  on conflict do nothing;
  return new;
exception when others then
  raise warning 'TableRec push enqueue failed';
  return new;
end; $$;
drop trigger if exists tr_ios_push_enqueue on public.notifications;
create trigger tr_ios_push_enqueue after insert on public.notifications for each row execute function tr_push.queue_notification();
create or replace function public.tr_ios_push_claim()
returns table(id uuid,lease uuid,notification_id uuid,created_at timestamptz,token text)
language plpgsql security definer set search_path='' as $$
begin
  delete from tr_push.queue q where q.created_at<now()-interval '1 day';
  update tr_push.queue q set status='expired' where q.status in ('pending','sending') and q.created_at<=now()-interval '5 minutes';
  update tr_push.queue q set status=case when q.attempts<3 then 'pending' else 'expired' end,lease=null where q.status='sending' and q.next_attempt<=now();
  return query
    with selected as (
      select q.id from tr_push.queue q join tr_push.devices d on d.installation_id=q.installation_id
      join public.notifications n on n.id=q.notification_id and n.user_id=d.user_id
      where q.status='pending' and q.next_attempt<=now() and q.attempts<3 and q.created_at>now()-interval '5 minutes'
      and d.active and d.binding_id=q.binding_id and tr_push.eligible(d.user_id,d.session_id)
      and case q.category when 'social' then d.social when 'engagement' then d.engagement else d.other end
      order by q.created_at limit 5 for update of q skip locked
    ), claimed as (
      update tr_push.queue q set status='sending',attempts=q.attempts+1,lease=gen_random_uuid(),next_attempt=now()+interval '90 seconds'
      from selected s where q.id=s.id returning q.*
    )
    select c.id,c.lease,c.notification_id,c.created_at,d.token from claimed c join tr_push.devices d on d.installation_id=c.installation_id;
end; $$;
create or replace function public.tr_ios_push_finish(p_id uuid,p_lease uuid,p_result text)
returns void language plpgsql security definer set search_path='' as $$
declare q tr_push.queue%rowtype;
begin
  select * into q from tr_push.queue where id=p_id and lease=p_lease and status='sending' for update;
  if not found then return; end if;
  if p_result='invalid_device' then
    update tr_push.devices set active=false,binding_id=gen_random_uuid() where installation_id=q.installation_id and binding_id=q.binding_id;
  end if;
  update tr_push.queue set status=case when p_result='accepted' then 'accepted' when p_result='retryable' and attempts<3 then 'pending' else 'closed' end,
    next_attempt=now()+interval '30 seconds',lease=null where id=p_id;
end; $$;
revoke all on function tr_push.eligible(uuid,uuid),tr_push.queue_notification() from public,anon,authenticated;
revoke all on function public.tr_ios_push_device(text,uuid,uuid,uuid,text,jsonb),public.tr_ios_push_claim(),public.tr_ios_push_finish(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.tr_ios_push_device(text,uuid,uuid,uuid,text,jsonb),public.tr_ios_push_claim(),public.tr_ios_push_finish(uuid,uuid,text) to service_role;
 and length(token) between 20 and 512 and length(token)%2=0),
  binding_id uuid not null default gen_random_uuid(),
  social boolean not null default true,
  engagement boolean not null default true,
  other boolean not null default true,
  active boolean not null default true,
  updated_at timestamptz not null default now()
);
create table if not exists tr_push.queue (
  id uuid primary key default gen_random_uuid(),
  notification_id uuid not null references public.notifications(id) on delete cascade,
  installation_id uuid not null references tr_push.devices(installation_id) on delete cascade,
  binding_id uuid not null,
  category text not null check(category in ('social','engagement','other')),
  created_at timestamptz not null,
  status text not null default 'pending',
  next_attempt timestamptz not null default now(),
  attempts integer not null default 0,
  lease uuid,
  unique(notification_id,installation_id)
);
create index if not exists tr_push_pending on tr_push.queue(next_attempt) where status='pending';
create index if not exists tr_push_devices_user on tr_push.devices(user_id) where active;
alter table tr_push.control enable row level security;
alter table tr_push.devices enable row level security;
alter table tr_push.queue enable row level security;
revoke all on all tables in schema tr_push from public, anon, authenticated;
create or replace function tr_push.eligible(p_user uuid,p_session uuid)
returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from tr_push.control c where c.enabled
    and (not c.founder_only or exists(select 1 from public.founder_control_access f where f.user_id=p_user)))
    and exists(select 1 from auth.sessions s where s.id=p_session and s.user_id=p_user
      and (s.not_after is null or s.not_after>now()));
$$;
-- Called only by a service-role Edge Function after validating the caller's auth token.
create or replace function public.tr_ios_push_device(p_action text,p_user uuid,p_session uuid,p_installation uuid,p_token text default null,p_prefs jsonb default '{}')
returns jsonb language plpgsql security definer set search_path='' as $$
declare allowed boolean; bound boolean;
begin
  if p_action='unbind' then
    update tr_push.devices set active=false,binding_id=gen_random_uuid() where installation_id=p_installation and user_id=p_user and session_id=p_session;
    return jsonb_build_object('status','disabled');
  end if;
  allowed:=tr_push.eligible(p_user,p_session);
  if not allowed then return jsonb_build_object('status','unavailable'); end if;
  if p_action='status' then
    select exists(select 1 from tr_push.devices where installation_id=p_installation and user_id=p_user and session_id=p_session and active) into bound;
    return jsonb_build_object('status',case when bound then 'enabled' else 'available' end);
  end if;
  if p_action<>'bind' or p_token is null or p_token !~ '^[0-9a-f]{20,512}$' or length(p_token)%2<>0 then
    raise exception 'Invalid registration';
  end if;
  -- Serialize device registration including shared APNs-token replacement.
  perform pg_advisory_xact_lock(791311);
  delete from tr_push.devices where token=p_token and installation_id<>p_installation;
  insert into tr_push.devices as d(installation_id,user_id,session_id,token,social,engagement,other)
  values(p_installation,p_user,p_session,p_token,coalesce((p_prefs->>'social')::boolean,true),coalesce((p_prefs->>'engagement')::boolean,true),coalesce((p_prefs->>'other')::boolean,true))
  on conflict(installation_id) do update set
    binding_id=case when d.user_id=excluded.user_id and d.session_id=excluded.session_id and d.token=excluded.token and d.active then d.binding_id else gen_random_uuid() end,
    user_id=excluded.user_id,session_id=excluded.session_id,token=excluded.token,
    social=excluded.social,engagement=excluded.engagement,other=excluded.other,active=true,updated_at=now();
  return jsonb_build_object('status','enabled');
end; $$;
create or replace function tr_push.queue_notification() returns trigger language plpgsql security definer set search_path='' as $$
declare cat text;
begin
  if not exists(select 1 from tr_push.control where enabled) or new.created_at<now()-interval '5 minutes' then return new; end if;
  cat:=case when new.type ~* 'follow' then 'social' when new.type ~* 'dig|reaction|like|comment|mention|tag' then 'engagement' else 'other' end;
  insert into tr_push.queue(notification_id,installation_id,binding_id,category,created_at)
  select new.id,d.installation_id,d.binding_id,cat,new.created_at from tr_push.devices d
  where d.user_id=new.user_id and d.active and tr_push.eligible(d.user_id,d.session_id)
    and case cat when 'social' then d.social when 'engagement' then d.engagement else d.other end
  on conflict do nothing;
  return new;
exception when others then
  raise warning 'TableRec push enqueue failed';
  return new;
end; $$;
drop trigger if exists tr_ios_push_enqueue on public.notifications;
create trigger tr_ios_push_enqueue after insert on public.notifications for each row execute function tr_push.queue_notification();
create or replace function public.tr_ios_push_claim()
returns table(id uuid,lease uuid,notification_id uuid,created_at timestamptz,token text)
language plpgsql security definer set search_path='' as $$
begin
  delete from tr_push.queue q where q.created_at<now()-interval '1 day';
  update tr_push.queue q set status='expired' where q.status in ('pending','sending') and q.created_at<=now()-interval '5 minutes';
  update tr_push.queue q set status=case when q.attempts<3 then 'pending' else 'expired' end,lease=null where q.status='sending' and q.next_attempt<=now();
  return query
    with selected as (
      select q.id from tr_push.queue q join tr_push.devices d on d.installation_id=q.installation_id
      join public.notifications n on n.id=q.notification_id and n.user_id=d.user_id
      where q.status='pending' and q.next_attempt<=now() and q.attempts<3 and q.created_at>now()-interval '5 minutes'
      and d.active and d.binding_id=q.binding_id and tr_push.eligible(d.user_id,d.session_id)
      and case q.category when 'social' then d.social when 'engagement' then d.engagement else d.other end
      order by q.created_at limit 5 for update of q skip locked
    ), claimed as (
      update tr_push.queue q set status='sending',attempts=q.attempts+1,lease=gen_random_uuid(),next_attempt=now()+interval '90 seconds'
      from selected s where q.id=s.id returning q.*
    )
    select c.id,c.lease,c.notification_id,c.created_at,d.token from claimed c join tr_push.devices d on d.installation_id=c.installation_id;
end; $$;
create or replace function public.tr_ios_push_finish(p_id uuid,p_lease uuid,p_result text)
returns void language plpgsql security definer set search_path='' as $$
declare q tr_push.queue%rowtype;
begin
  select * into q from tr_push.queue where id=p_id and lease=p_lease and status='sending' for update;
  if not found then return; end if;
  if p_result='invalid_device' then
    update tr_push.devices set active=false,binding_id=gen_random_uuid() where installation_id=q.installation_id and binding_id=q.binding_id;
  end if;
  update tr_push.queue set status=case when p_result='accepted' then 'accepted' when p_result='retryable' and attempts<3 then 'pending' else 'closed' end,
    next_attempt=now()+interval '30 seconds',lease=null where id=p_id;
end; $$;
revoke all on function tr_push.eligible(uuid,uuid),tr_push.queue_notification() from public,anon,authenticated;
revoke all on function public.tr_ios_push_device(text,uuid,uuid,uuid,text,jsonb),public.tr_ios_push_claim(),public.tr_ios_push_finish(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.tr_ios_push_device(text,uuid,uuid,uuid,text,jsonb),public.tr_ios_push_claim(),public.tr_ios_push_finish(uuid,uuid,text) to service_role;
 or length(p_token) not between 20 and 512 or length(p_token)%2<>0 then
    raise exception 'Invalid registration';
  end if;
  -- Serialize device registration including shared APNs-token replacement.
  perform pg_advisory_xact_lock(791311);
  delete from tr_push.devices where token=p_token and installation_id<>p_installation;
  insert into tr_push.devices as d(installation_id,user_id,session_id,token,social,engagement,other)
  values(p_installation,p_user,p_session,p_token,coalesce((p_prefs->>'social')::boolean,true),coalesce((p_prefs->>'engagement')::boolean,true),coalesce((p_prefs->>'other')::boolean,true))
  on conflict(installation_id) do update set
    binding_id=case when d.user_id=excluded.user_id and d.session_id=excluded.session_id and d.token=excluded.token and d.active then d.binding_id else gen_random_uuid() end,
    user_id=excluded.user_id,session_id=excluded.session_id,token=excluded.token,
    social=excluded.social,engagement=excluded.engagement,other=excluded.other,active=true,updated_at=now();
  return jsonb_build_object('status','enabled');
end; $$;
create or replace function tr_push.queue_notification() returns trigger language plpgsql security definer set search_path='' as $$
declare cat text;
begin
  if not exists(select 1 from tr_push.control where enabled) or new.created_at<now()-interval '5 minutes' then return new; end if;
  cat:=case when new.type ~* 'follow' then 'social' when new.type ~* 'dig|reaction|like|comment|mention|tag' then 'engagement' else 'other' end;
  insert into tr_push.queue(notification_id,installation_id,binding_id,category,created_at)
  select new.id,d.installation_id,d.binding_id,cat,new.created_at from tr_push.devices d
  where d.user_id=new.user_id and d.active and tr_push.eligible(d.user_id,d.session_id)
    and case cat when 'social' then d.social when 'engagement' then d.engagement else d.other end
  on conflict do nothing;
  return new;
exception when others then
  raise warning 'TableRec push enqueue failed';
  return new;
end; $$;
drop trigger if exists tr_ios_push_enqueue on public.notifications;
create trigger tr_ios_push_enqueue after insert on public.notifications for each row execute function tr_push.queue_notification();
create or replace function public.tr_ios_push_claim()
returns table(id uuid,lease uuid,notification_id uuid,created_at timestamptz,token text)
language plpgsql security definer set search_path='' as $$
begin
  delete from tr_push.queue q where q.created_at<now()-interval '1 day';
  update tr_push.queue q set status='expired' where q.status in ('pending','sending') and q.created_at<=now()-interval '5 minutes';
  update tr_push.queue q set status=case when q.attempts<3 then 'pending' else 'expired' end,lease=null where q.status='sending' and q.next_attempt<=now();
  return query
    with selected as (
      select q.id from tr_push.queue q join tr_push.devices d on d.installation_id=q.installation_id
      join public.notifications n on n.id=q.notification_id and n.user_id=d.user_id
      where q.status='pending' and q.next_attempt<=now() and q.attempts<3 and q.created_at>now()-interval '5 minutes'
      and d.active and d.binding_id=q.binding_id and tr_push.eligible(d.user_id,d.session_id)
      and case q.category when 'social' then d.social when 'engagement' then d.engagement else d.other end
      order by q.created_at limit 5 for update of q skip locked
    ), claimed as (
      update tr_push.queue q set status='sending',attempts=q.attempts+1,lease=gen_random_uuid(),next_attempt=now()+interval '90 seconds'
      from selected s where q.id=s.id returning q.*
    )
    select c.id,c.lease,c.notification_id,c.created_at,d.token from claimed c join tr_push.devices d on d.installation_id=c.installation_id;
end; $$;
create or replace function public.tr_ios_push_finish(p_id uuid,p_lease uuid,p_result text)
returns void language plpgsql security definer set search_path='' as $$
declare q tr_push.queue%rowtype;
begin
  select * into q from tr_push.queue where id=p_id and lease=p_lease and status='sending' for update;
  if not found then return; end if;
  if p_result='invalid_device' then
    update tr_push.devices set active=false,binding_id=gen_random_uuid() where installation_id=q.installation_id and binding_id=q.binding_id;
  end if;
  update tr_push.queue set status=case when p_result='accepted' then 'accepted' when p_result='retryable' and attempts<3 then 'pending' else 'closed' end,
    next_attempt=now()+interval '30 seconds',lease=null where id=p_id;
end; $$;
revoke all on function tr_push.eligible(uuid,uuid),tr_push.queue_notification() from public,anon,authenticated;
revoke all on function public.tr_ios_push_device(text,uuid,uuid,uuid,text,jsonb),public.tr_ios_push_claim(),public.tr_ios_push_finish(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.tr_ios_push_device(text,uuid,uuid,uuid,text,jsonb),public.tr_ios_push_claim(),public.tr_ios_push_finish(uuid,uuid,text) to service_role;
 and length(token) between 20 and 512 and length(token)%2=0),
  binding_id uuid not null default gen_random_uuid(),
  social boolean not null default true,
  engagement boolean not null default true,
  other boolean not null default true,
  active boolean not null default true,
  updated_at timestamptz not null default now()
);
create table if not exists tr_push.queue (
  id uuid primary key default gen_random_uuid(),
  notification_id uuid not null references public.notifications(id) on delete cascade,
  installation_id uuid not null references tr_push.devices(installation_id) on delete cascade,
  binding_id uuid not null,
  category text not null check(category in ('social','engagement','other')),
  created_at timestamptz not null,
  status text not null default 'pending',
  next_attempt timestamptz not null default now(),
  attempts integer not null default 0,
  lease uuid,
  unique(notification_id,installation_id)
);
create index if not exists tr_push_pending on tr_push.queue(next_attempt) where status='pending';
create index if not exists tr_push_devices_user on tr_push.devices(user_id) where active;
alter table tr_push.control enable row level security;
alter table tr_push.devices enable row level security;
alter table tr_push.queue enable row level security;
revoke all on all tables in schema tr_push from public, anon, authenticated;
create or replace function tr_push.eligible(p_user uuid,p_session uuid)
returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from tr_push.control c where c.enabled
    and (not c.founder_only or exists(select 1 from public.founder_control_access f where f.user_id=p_user)))
    and exists(select 1 from auth.sessions s where s.id=p_session and s.user_id=p_user
      and (s.not_after is null or s.not_after>now()));
$$;
-- Called only by a service-role Edge Function after validating the caller's auth token.
create or replace function public.tr_ios_push_device(p_action text,p_user uuid,p_session uuid,p_installation uuid,p_token text default null,p_prefs jsonb default '{}')
returns jsonb language plpgsql security definer set search_path='' as $$
declare allowed boolean; bound boolean;
begin
  if p_action='unbind' then
    update tr_push.devices set active=false,binding_id=gen_random_uuid() where installation_id=p_installation and user_id=p_user and session_id=p_session;
    return jsonb_build_object('status','disabled');
  end if;
  allowed:=tr_push.eligible(p_user,p_session);
  if not allowed then return jsonb_build_object('status','unavailable'); end if;
  if p_action='status' then
    select exists(select 1 from tr_push.devices where installation_id=p_installation and user_id=p_user and session_id=p_session and active) into bound;
    return jsonb_build_object('status',case when bound then 'enabled' else 'available' end);
  end if;
  if p_action<>'bind' or p_token is null or p_token !~ '^[0-9a-f]{20,512}$' or length(p_token)%2<>0 then
    raise exception 'Invalid registration';
  end if;
  -- Serialize device registration including shared APNs-token replacement.
  perform pg_advisory_xact_lock(791311);
  delete from tr_push.devices where token=p_token and installation_id<>p_installation;
  insert into tr_push.devices as d(installation_id,user_id,session_id,token,social,engagement,other)
  values(p_installation,p_user,p_session,p_token,coalesce((p_prefs->>'social')::boolean,true),coalesce((p_prefs->>'engagement')::boolean,true),coalesce((p_prefs->>'other')::boolean,true))
  on conflict(installation_id) do update set
    binding_id=case when d.user_id=excluded.user_id and d.session_id=excluded.session_id and d.token=excluded.token and d.active then d.binding_id else gen_random_uuid() end,
    user_id=excluded.user_id,session_id=excluded.session_id,token=excluded.token,
    social=excluded.social,engagement=excluded.engagement,other=excluded.other,active=true,updated_at=now();
  return jsonb_build_object('status','enabled');
end; $$;
create or replace function tr_push.queue_notification() returns trigger language plpgsql security definer set search_path='' as $$
declare cat text;
begin
  if not exists(select 1 from tr_push.control where enabled) or new.created_at<now()-interval '5 minutes' then return new; end if;
  cat:=case when new.type ~* 'follow' then 'social' when new.type ~* 'dig|reaction|like|comment|mention|tag' then 'engagement' else 'other' end;
  insert into tr_push.queue(notification_id,installation_id,binding_id,category,created_at)
  select new.id,d.installation_id,d.binding_id,cat,new.created_at from tr_push.devices d
  where d.user_id=new.user_id and d.active and tr_push.eligible(d.user_id,d.session_id)
    and case cat when 'social' then d.social when 'engagement' then d.engagement else d.other end
  on conflict do nothing;
  return new;
exception when others then
  raise warning 'TableRec push enqueue failed';
  return new;
end; $$;
drop trigger if exists tr_ios_push_enqueue on public.notifications;
create trigger tr_ios_push_enqueue after insert on public.notifications for each row execute function tr_push.queue_notification();
create or replace function public.tr_ios_push_claim()
returns table(id uuid,lease uuid,notification_id uuid,created_at timestamptz,token text)
language plpgsql security definer set search_path='' as $$
begin
  delete from tr_push.queue q where q.created_at<now()-interval '1 day';
  update tr_push.queue q set status='expired' where q.status in ('pending','sending') and q.created_at<=now()-interval '5 minutes';
  update tr_push.queue q set status=case when q.attempts<3 then 'pending' else 'expired' end,lease=null where q.status='sending' and q.next_attempt<=now();
  return query
    with selected as (
      select q.id from tr_push.queue q join tr_push.devices d on d.installation_id=q.installation_id
      join public.notifications n on n.id=q.notification_id and n.user_id=d.user_id
      where q.status='pending' and q.next_attempt<=now() and q.attempts<3 and q.created_at>now()-interval '5 minutes'
      and d.active and d.binding_id=q.binding_id and tr_push.eligible(d.user_id,d.session_id)
      and case q.category when 'social' then d.social when 'engagement' then d.engagement else d.other end
      order by q.created_at limit 5 for update of q skip locked
    ), claimed as (
      update tr_push.queue q set status='sending',attempts=q.attempts+1,lease=gen_random_uuid(),next_attempt=now()+interval '90 seconds'
      from selected s where q.id=s.id returning q.*
    )
    select c.id,c.lease,c.notification_id,c.created_at,d.token from claimed c join tr_push.devices d on d.installation_id=c.installation_id;
end; $$;
create or replace function public.tr_ios_push_finish(p_id uuid,p_lease uuid,p_result text)
returns void language plpgsql security definer set search_path='' as $$
declare q tr_push.queue%rowtype;
begin
  select * into q from tr_push.queue where id=p_id and lease=p_lease and status='sending' for update;
  if not found then return; end if;
  if p_result='invalid_device' then
    update tr_push.devices set active=false,binding_id=gen_random_uuid() where installation_id=q.installation_id and binding_id=q.binding_id;
  end if;
  update tr_push.queue set status=case when p_result='accepted' then 'accepted' when p_result='retryable' and attempts<3 then 'pending' else 'closed' end,
    next_attempt=now()+interval '30 seconds',lease=null where id=p_id;
end; $$;
revoke all on function tr_push.eligible(uuid,uuid),tr_push.queue_notification() from public,anon,authenticated;
revoke all on function public.tr_ios_push_device(text,uuid,uuid,uuid,text,jsonb),public.tr_ios_push_claim(),public.tr_ios_push_finish(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.tr_ios_push_device(text,uuid,uuid,uuid,text,jsonb),public.tr_ios_push_claim(),public.tr_ios_push_finish(uuid,uuid,text) to service_role;
