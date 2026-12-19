-- Daily contributor progress: 200 qualifying ratings, maximum two per
-- America/Chicago calendar day, at most one rating of the same restaurant per day.
-- Uses server-recorded timestamps. No diner GPS or Verified Visit flag is needed.
-- Additive RPC so installed older versions keep working until they update.
create or replace function private.tr_daily_contributor_status(p_user_ids uuid[])
returns table(user_id uuid, qualifying_ratings bigint, earned boolean, marks text[])
language sql stable security definer set search_path = '' as $$
 with targets as (
   select distinct p.id from public.profiles p
   where p.id = any((coalesce(p_user_ids,array[]::uuid[]))[1:100])
     and private.tr_user_available(p.id)
     and (p.id=auth.uid() or private.tr_can_read_content(p.id))
 ), places_by_day as (
   select distinct r.user_id,
     (r.created_at at time zone 'America/Chicago')::date as rating_day,
     coalesce('google:' || nullif(trim(rst.google_place_id),''), 'restaurant:' || r.restaurant_id::text) as place
   from private.ratings r join targets t on t.id=r.user_id
   join public.restaurants rst on rst.id=r.restaurant_id
   where r.created_at <= now()
     and private.tr_content_visible('rating',r.id)
 ), daily as (
   select user_id,rating_day,least(count(*),2)::bigint as credit
   from places_by_day group by user_id,rating_day
 ), totals as (
   select t.id,coalesce(sum(d.credit),0)::bigint as rating_count
   from targets t left join daily d on d.user_id=t.id group by t.id
 )
 select x.id,x.rating_count,(x.rating_count>=200),
   array(select am.mark_type from public.account_marks am
     where am.user_id=x.id and am.is_active and (
       am.mark_type='first_round' or
       (am.mark_type='og' and am.user_id='493a7069-d9df-4e16-906d-ef3279a6bfee'::uuid)
     ) order by am.mark_type)
 from totals x;
$$;
revoke all on function private.tr_daily_contributor_status(uuid[]) from public;
grant execute on function private.tr_daily_contributor_status(uuid[]) to anon,authenticated;

-- Public RPC invokes the narrowly scoped private helper under its existing visibility rules.
create or replace function public.get_account_daily_contributor_status(p_user_ids uuid[])
returns table(user_id uuid, qualifying_ratings bigint, earned boolean, marks text[])
language sql stable security invoker set search_path = '' as $$
 select * from private.tr_daily_contributor_status(p_user_ids);
$$;
revoke all on function public.get_account_daily_contributor_status(uuid[]) from public;
grant execute on function public.get_account_daily_contributor_status(uuid[]) to anon,authenticated;
