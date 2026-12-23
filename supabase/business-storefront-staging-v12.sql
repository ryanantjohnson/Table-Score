-- Staging-only persistent text storefront, after claim-intake migration.
-- No image uploads, billing, Google calls, consumer rating updates, or production rollout.
create table tr_business_v12.storefronts (
 restaurant_id uuid primary key references tr_business_v12.accounts(restaurant_id) on delete restrict,
 bio text not null default '' check(length(bio)<=450),
 accent text not null default '#db641e' check(accent in ('#db641e','#295848','#934632','#314a70','#694a83')),
 published boolean not null default false,
 revision integer not null default 1 check(revision>0),
 updated_at timestamptz not null default clock_timestamp()
);
create table tr_business_v12.posts (
 id uuid primary key default gen_random_uuid(),
 restaurant_id uuid not null references tr_business_v12.accounts(restaurant_id) on delete restrict,
 kind text not null check(kind in ('Announcement','Special','Happy hour','Event','Team spotlight')),
 title text not null check(length(btrim(title)) between 1 and 80),
 body text not null check(length(btrim(body)) between 1 and 500),
 starts_at timestamptz not null,
 ends_at timestamptz,
 archived boolean not null default false,
 pinned boolean not null default false,
 revision integer not null default 1 check(revision>0),
 updated_at timestamptz not null default clock_timestamp(),
 check(isfinite(starts_at) and (ends_at is null or (isfinite(ends_at) and ends_at>starts_at))),
 check(kind='Announcement' or ends_at is not null)
);
create index tr_business_posts_location_time on tr_business_v12.posts(restaurant_id,starts_at desc,id);
alter table tr_business_v12.storefronts enable row level security;
alter table tr_business_v12.posts enable row level security;
revoke all on tr_business_v12.storefronts,tr_business_v12.posts from public,anon,authenticated,service_role;
grant select on tr_business_v12.storefronts,tr_business_v12.posts to service_role;
alter table tr_business_v12.activity drop constraint activity_event_check;
alter table tr_business_v12.activity add constraint activity_event_check check(event in ('claim_requested','claim_approved','claim_denied','sessions_revoked','storefront_saved','post_saved'));

-- Serialize sensitive writes with session revocation and entitlement changes on the same account row.
create function tr_business_v12.require_active_write(p_restaurant uuid) returns void
language plpgsql security invoker set search_path='' as $$
declare a tr_business_v12.accounts%rowtype;
begin
 select * into a from tr_business_v12.accounts where restaurant_id=p_restaurant and account_id=auth.uid() for update;
 if not found or a.suspended or a.access_until is null or a.access_until<=clock_timestamp() or not tr_business_v12.session_ok(a.sessions_valid_after) then raise exception 'Active business access required' using errcode='42501';end if;
end$$;
revoke all on function tr_business_v12.require_active_write(uuid) from public,anon,authenticated,service_role;

create function tr_business_v12.owner_workspace(p_restaurant uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare v jsonb; rows jsonb;
begin
 if tr_business_v12.access_status(p_restaurant)<>'active' then raise exception 'Active business access required' using errcode='42501';end if;
 select to_jsonb(s)-'restaurant_id' into v from tr_business_v12.storefronts s where restaurant_id=p_restaurant;
 select coalesce(jsonb_agg(to_jsonb(p)-'restaurant_id' order by p.updated_at desc,p.id),'[]') into rows from tr_business_v12.posts p where restaurant_id=p_restaurant;
 return jsonb_build_object('profile',coalesce(v,jsonb_build_object('bio','','accent','#db641e','published',false,'revision',0)),'posts',rows);
end$$;
revoke all on function tr_business_v12.owner_workspace(uuid) from public,anon,authenticated,service_role;
grant execute on function tr_business_v12.owner_workspace(uuid) to authenticated;
create function public.tr_business_workspace_v12(p_restaurant uuid) returns jsonb
language sql stable security invoker set search_path='' as $$select tr_business_v12.owner_workspace(p_restaurant)$$;
revoke all on function public.tr_business_workspace_v12(uuid) from public,anon,authenticated,service_role;
grant execute on function public.tr_business_workspace_v12(uuid) to authenticated;

create function tr_business_v12.save_profile(p_restaurant uuid,p_bio text,p_accent text,p_published boolean,p_revision integer) returns jsonb
language plpgsql security definer set search_path='' as $$
declare v tr_business_v12.storefronts%rowtype;
begin
 perform tr_business_v12.require_active_write(p_restaurant);
 if p_bio is null or length(btrim(p_bio))>450 or p_accent is null or p_accent not in ('#db641e','#295848','#934632','#314a70','#694a83') or p_published is null or p_revision is null or p_revision<0 then raise exception 'Invalid page settings' using errcode='22023';end if;
 if p_revision=0 then
  insert into tr_business_v12.storefronts(restaurant_id,bio,accent,published)
  values(p_restaurant,btrim(p_bio),p_accent,p_published) on conflict do nothing returning * into v;
 else
  update tr_business_v12.storefronts set bio=btrim(p_bio),accent=p_accent,published=p_published,revision=revision+1,updated_at=clock_timestamp() where restaurant_id=p_restaurant and revision=p_revision returning * into v;
 end if;
 if not found then raise exception 'Page changed; refresh before saving' using errcode='40001';end if;
 insert into tr_business_v12.activity(restaurant_id,account_id,event) values(p_restaurant,auth.uid(),'storefront_saved');
 return to_jsonb(v)-'restaurant_id';
end$$;
revoke all on function tr_business_v12.save_profile(uuid,text,text,boolean,integer) from public,anon,authenticated,service_role;
grant execute on function tr_business_v12.save_profile(uuid,text,text,boolean,integer) to authenticated;
create function public.tr_business_save_profile_v12(p_restaurant uuid,p_bio text,p_accent text,p_published boolean,p_revision integer) returns jsonb
language sql security invoker set search_path='' as $$select tr_business_v12.save_profile(p_restaurant,p_bio,p_accent,p_published,p_revision)$$;
revoke all on function public.tr_business_save_profile_v12(uuid,text,text,boolean,integer) from public,anon,authenticated,service_role;
grant execute on function public.tr_business_save_profile_v12(uuid,text,text,boolean,integer) to authenticated;

-- Client-generated ID protects create retries; an update requires the latest server revision.
create function tr_business_v12.save_post(p_restaurant uuid,p_id uuid,p_kind text,p_title text,p_body text,p_starts_at timestamptz,p_ends_at timestamptz,p_pinned boolean,p_archived boolean,p_revision integer) returns jsonb
language plpgsql security definer set search_path='' as $$
declare v tr_business_v12.posts%rowtype;
begin
 perform tr_business_v12.require_active_write(p_restaurant);
 if p_id is null or p_revision is null or p_revision<0 then raise exception 'Invalid post revision' using errcode='22023';end if;
 if p_revision=0 then
  if (select count(*) from tr_business_v12.posts where restaurant_id=p_restaurant)>=200 then raise exception 'Post limit reached; contact support' using errcode='22023';end if;
  insert into tr_business_v12.posts(id,restaurant_id,kind,title,body,starts_at,ends_at,pinned,archived)
  values(p_id,p_restaurant,p_kind,btrim(p_title),btrim(p_body),p_starts_at,p_ends_at,p_pinned,p_archived) on conflict do nothing returning * into v;
 else
  update tr_business_v12.posts set kind=p_kind,title=btrim(p_title),body=btrim(p_body),starts_at=p_starts_at,ends_at=p_ends_at,pinned=p_pinned,archived=p_archived,revision=revision+1,updated_at=clock_timestamp()
  where restaurant_id=p_restaurant and id=p_id and revision=p_revision returning * into v;
 end if;
 if not found then raise exception 'Post already exists or changed; refresh before saving' using errcode='40001';end if;
 insert into tr_business_v12.activity(restaurant_id,account_id,event) values(p_restaurant,auth.uid(),'post_saved');
 return to_jsonb(v)-'restaurant_id';
end$$;
revoke all on function tr_business_v12.save_post(uuid,uuid,text,text,text,timestamptz,timestamptz,boolean,boolean,integer) from public,anon,authenticated,service_role;
grant execute on function tr_business_v12.save_post(uuid,uuid,text,text,text,timestamptz,timestamptz,boolean,boolean,integer) to authenticated;
create function public.tr_business_save_post_v12(p_restaurant uuid,p_id uuid,p_kind text,p_title text,p_body text,p_starts_at timestamptz,p_ends_at timestamptz,p_pinned boolean,p_archived boolean,p_revision integer) returns jsonb
language sql security invoker set search_path='' as $$select tr_business_v12.save_post(p_restaurant,p_id,p_kind,p_title,p_body,p_starts_at,p_ends_at,p_pinned,p_archived,p_revision)$$;
revoke all on function public.tr_business_save_post_v12(uuid,uuid,text,text,text,timestamptz,timestamptz,boolean,boolean,integer) from public,anon,authenticated,service_role;
grant execute on function public.tr_business_save_post_v12(uuid,uuid,text,text,text,timestamptz,timestamptz,boolean,boolean,integer) to authenticated;

-- Only guest-safe fields from published, active storefronts. No access to private claims,
-- unpublished and archived content, account IDs, revision or audit records.
create function tr_business_v12.guest_storefront(p_restaurant uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare v jsonb; rows jsonb;
begin
 select jsonb_build_object('bio',s.bio,'accent',s.accent) into v
 from tr_business_v12.storefronts s join tr_business_v12.accounts a using(restaurant_id)
 where s.restaurant_id=p_restaurant and s.published and not a.suspended and a.access_until>now();
 if not found then return null;end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'kind',p.kind,'title',p.title,'body',p.body,'starts_at',p.starts_at,'ends_at',p.ends_at,'pinned',p.pinned) order by p.pinned desc,p.starts_at desc,p.id),'[]') into rows
 from (select * from tr_business_v12.posts where restaurant_id=p_restaurant and not archived and starts_at<=now() and (ends_at is null or ends_at>now()) order by pinned desc,starts_at desc,id limit 50) p;
 return v||jsonb_build_object('posts',rows);
end$$;
revoke all on function tr_business_v12.guest_storefront(uuid) from public,anon,authenticated,service_role;
grant usage on schema tr_business_v12 to anon;
grant execute on function tr_business_v12.guest_storefront(uuid) to anon,authenticated;
create function public.tr_business_guest_storefront_v12(p_restaurant uuid) returns jsonb
language sql stable security invoker set search_path='' as $$select tr_business_v12.guest_storefront(p_restaurant)$$;
revoke all on function public.tr_business_guest_storefront_v12(uuid) from public,anon,authenticated,service_role;
grant execute on function public.tr_business_guest_storefront_v12(uuid) to anon,authenticated;
