-- Staging only, after business-ownership-staging-v12.sql.
-- Claim intake works only for a server-provisioned dedicated business login with verified MFA.
-- The private review case is a support ticket reference, not a document or secret.
create unique index tr_business_one_pending_account on tr_business_v12.claims(account_id) where state='pending';
revoke insert(restaurant_id,account_id) on tr_business_v12.claims from service_role;
alter table tr_business_v12.activity drop constraint activity_event_check;
alter table tr_business_v12.activity add constraint activity_event_check check(event in ('claim_requested','claim_approved','claim_denied','sessions_revoked'));

create function tr_business_v12.request_claim(p_restaurant uuid) returns text
language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); pending uuid; last_denial timestamptz;
begin
 if not tr_business_v12.session_ok('-infinity'::timestamptz) then return 'denied';end if;
 -- Serialize requests from one login (even across simultaneous devices).
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(uid::text,12004999));
 -- Wait for any in-flight manual disposition of this account's pending request.
 select restaurant_id into pending from tr_business_v12.claims where account_id=uid and state='pending' for update;
 if exists(select 1 from tr_business_v12.accounts where account_id=uid) then return 'already_linked';end if;
 if pending is not null then
   if pending=p_restaurant then return 'pending'; else return 'pending_elsewhere';end if;
 end if;
 select max(reviewed_at) into last_denial from tr_business_v12.claims where account_id=uid and state='denied';
 if last_denial>now()-interval '24 hours' then return 'retry_later';end if;
 if p_restaurant is null or not exists(select 1 from public.restaurants where id=p_restaurant) then return 'location_unavailable';end if;
 -- Do not expose whether another account has claimed this location. Review resolves disputes privately.
 insert into tr_business_v12.claims(restaurant_id,account_id) values(p_restaurant,uid);
 insert into tr_business_v12.activity(restaurant_id,account_id,event) values(p_restaurant,uid,'claim_requested');
 return 'pending';
end $$;
revoke all on function tr_business_v12.request_claim(uuid) from public,anon,authenticated,service_role;
grant execute on function tr_business_v12.request_claim(uuid) to authenticated;
create function public.tr_business_request_claim_v12(p_restaurant uuid) returns text
language sql security invoker set search_path='' as $$select tr_business_v12.request_claim(p_restaurant)$$;
revoke all on function public.tr_business_request_claim_v12(uuid) from public,anon,authenticated,service_role;
grant execute on function public.tr_business_request_claim_v12(uuid) to authenticated;

create function tr_business_v12.claim_status() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=auth.uid(); a tr_business_v12.accounts%rowtype; c tr_business_v12.claims%rowtype;
begin
 if not tr_business_v12.session_ok('-infinity'::timestamptz) then return jsonb_build_object('state','denied');end if;
 select * into a from tr_business_v12.accounts where account_id=uid;
 if found then
   -- Avoid exposing any linked-location details to revoked or suspended sessions.
   if a.suspended or not tr_business_v12.session_ok(a.sessions_valid_after) then return jsonb_build_object('state','denied');end if;
   return jsonb_build_object('state','approved','restaurant_id',a.restaurant_id,'access',tr_business_v12.access_status(a.restaurant_id));
 end if;
 select * into c from tr_business_v12.claims where account_id=uid order by requested_at desc,id desc limit 1;
 if not found then return jsonb_build_object('state','not_started');end if;
 return jsonb_build_object('state',c.state,'restaurant_id',c.restaurant_id,'requested_at',c.requested_at,'can_retry',c.state='denied' and c.reviewed_at<=now()-interval '24 hours');
end $$;
revoke all on function tr_business_v12.claim_status() from public,anon,authenticated,service_role;
grant execute on function tr_business_v12.claim_status() to authenticated;
create function public.tr_business_claim_status_v12() returns jsonb
language sql stable security invoker set search_path='' as $$select tr_business_v12.claim_status()$$;
revoke all on function public.tr_business_claim_status_v12() from public,anon,authenticated,service_role;
grant execute on function public.tr_business_claim_status_v12() to authenticated;

create function tr_business_v12.deny_claim(p_claim uuid,p_case text) returns boolean
language plpgsql security definer set search_path='' as $$
declare c tr_business_v12.claims%rowtype;
begin
 if p_case is null or length(btrim(p_case)) not between 1 and 120 then raise exception 'Review case required' using errcode='22023';end if;
 select * into c from tr_business_v12.claims where id=p_claim for update;
 if not found or c.state<>'pending' then return false;end if;
 update tr_business_v12.claims set state='denied',reviewed_at=now(),review_case=btrim(p_case) where id=c.id;
 insert into tr_business_v12.activity(restaurant_id,account_id,event) values(c.restaurant_id,c.account_id,'claim_denied');
 return true;
end $$;
revoke all on function tr_business_v12.deny_claim(uuid,text) from public,anon,authenticated,service_role;
grant execute on function tr_business_v12.deny_claim(uuid,text) to service_role;
