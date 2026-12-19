CREATE OR REPLACE FUNCTION public.toggle_comment_dig(p_comment_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_me uuid := auth.uid();
  v_comment_author uuid;
  v_rating_id uuid;
  v_rating_owner uuid;
  v_actor_name text;
  v_added boolean;
  v_allowed boolean;
begin
  if v_me is null then
    raise exception 'Sign in required';
  end if;

  select allowed into v_allowed
  from public.consume_edge_rate_limit(
    'comment-digs',
    v_me::text,
    30,
    60
  );

  if not coalesce(v_allowed, false) then
    raise exception 'Comment Dig It rate limit exceeded. Please wait before trying again.';
  end if;

  select rc.user_id, rc.rating_id, r.user_id
    into v_comment_author, v_rating_id, v_rating_owner
  from public.rating_comments rc
  join public.ratings r on r.id = rc.rating_id
  where rc.id = p_comment_id;

  if v_comment_author is null then
    raise exception 'Comment not found';
  end if;

  if exists (
    select 1 from public.comment_digs
    where comment_id = p_comment_id and user_id = v_me
  ) then
    delete from public.comment_digs
    where comment_id = p_comment_id and user_id = v_me;
    v_added := false;
  else
    insert into public.comment_digs(comment_id,user_id)
    values(p_comment_id,v_me);
    v_added := true;

    select coalesce(nullif(trim(p.display_name),''),case when nullif(trim(p.username),'') is not null then '@'||p.username end,'Someone')
    into v_actor_name from public.profiles p where p.id=v_me;
    v_actor_name:=coalesce(v_actor_name,'Someone');

    if v_comment_author <> v_me then
      insert into public.notifications(user_id,type,title,body,metadata)
      values(v_comment_author,'comment_dig','New Dig It on your comment',v_actor_name || ' gave your comment a Dig It.',
        jsonb_build_object('rating_id',v_rating_id,'comment_id',p_comment_id,'actor_id',v_me));
    end if;

    if v_rating_owner is not null
       and v_rating_owner <> v_me
       and v_rating_owner <> v_comment_author then
      insert into public.notifications(user_id,type,title,body,metadata)
      values(v_rating_owner,'rating_activity','Activity on your rating',v_actor_name || ' gave a comment on your rating a Dig It.',
        jsonb_build_object('rating_id',v_rating_id,'comment_id',p_comment_id,'actor_id',v_me));
    end if;
  end if;

  return v_added;
end;
$function$;

-- Only signed-in viewers of an available comment may see its current diggers.
create or replace function public.get_comment_diggers(p_comment_id uuid,p_offset integer default 0,p_limit integer default 50)
returns table(id uuid,display_name text,username text,avatar_url text)
language sql stable security definer set search_path='' as $$
 select p.id,p.display_name,p.username,p.avatar_url
 from public.comment_digs d
 join public.rating_comments c on c.id=d.comment_id
 join public.ratings r on r.id=c.rating_id
 cross join lateral public.get_public_profile(d.user_id) p
 where auth.uid() is not null and d.comment_id=p_comment_id
   and private.tr_can_read_content(r.user_id)
   and private.tr_user_available(c.user_id)
   and private.tr_content_visible('rating',r.id)
   and private.tr_content_visible('comment',c.id)
 order by d.created_at desc,d.user_id
 limit least(greatest(coalesce(p_limit,50),1),50)
 offset greatest(coalesce(p_offset,0),0);
$$;
revoke all on function public.get_comment_diggers(uuid,integer,integer) from public,anon;
grant execute on function public.get_comment_diggers(uuid,integer,integer) to authenticated;

-- Server-only preview lookup. The dispatcher supplies a notification ID from its
-- authorized queue claim. Never return raw comment, rating or notification body text.
create or replace function public.tr_push_alert_preview(p_notification_id uuid)
returns table(event_type text,actor_name text)
language sql stable security definer set search_path='' as $$
 with event as (
   select n.type,n.user_id,
    case when n.type='follow_accepted' then n.metadata->>'following_id'
         when n.type in ('new_follower','follow_request') then n.metadata->>'follower_id'
         else coalesce(n.metadata->>'actor_id',n.metadata->>'author_id') end as actor_text
   from public.notifications n where n.id=p_notification_id
 ), actor as (
   select e.*,case when e.actor_text ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then e.actor_text::uuid end actor_id
   from event e
 )
 select a.type,
  case when p.id is not null and p.id<>a.user_id
    and not private.tr_suspended(p.id)
    and not private.tr_pair_blocked(a.user_id,p.id)
  then left(coalesce(nullif(trim(p.display_name),''),case when nullif(trim(p.username),'') is not null then '@'||p.username end),60) end
 from actor a left join public.profiles p on p.id=a.actor_id;
$$;
revoke all on function public.tr_push_alert_preview(uuid) from public,anon,authenticated;
grant execute on function public.tr_push_alert_preview(uuid) to service_role;
