-- Isolated synthetic fixture only. NEVER run on a production database.
-- All temporary social/entitlement relations and test rows rolled back.
begin;
-- Temporary fixture relations. Only run in an isolated staging database WITHOUT these production tables.
create table public.profiles(id uuid primary key, is_private boolean not null, unavailable boolean not null default false);
create table public.follows(follower_id uuid,following_id uuid,status text);
create table public.account_marks(user_id uuid,mark_type text,is_active boolean);
create table public.pro_subscription_state(user_id uuid,access_until timestamptz);
create function public.get_public_profile(p_user_id uuid) returns table(id uuid,is_private boolean) language sql stable security definer set search_path='' as $$select p.id,p.is_private from public.profiles p where p.id=p_user_id and not p.unavailable$$;
insert into auth.users(id,instance_id,aud,role) values
 ('82000000-0000-4000-8000-000000000032','00000000-0000-0000-0000-000000000000','authenticated','authenticated'),
 ('82000000-0000-4000-8000-000000000033','00000000-0000-0000-0000-000000000000','authenticated','authenticated');
insert into public.profiles values('82000000-0000-4000-8000-000000000032',true,false),('82000000-0000-4000-8000-000000000033',false,false);
insert into public.account_marks values('82000000-0000-4000-8000-000000000032','first_round',true);
-- PRODUCTION-CANDIDATE ONLY: requires deployed account_marks, paid lease,
-- profiles and get_public_profile privacy/block contract. Not applied in staging
-- because staging has no profiles or social privacy schema. Review before release.

create or replace function private.tr_has_pro_for_user_v12(p_user_id uuid) returns boolean
language sql stable security definer set search_path=''
as $$
 select p_user_id is not null and (
   exists(select 1 from public.pro_access_grants g where g.user_id=p_user_id and g.source='tester' and g.expires_at>now())
   or exists(select 1 from public.account_marks m where m.user_id=p_user_id and m.mark_type='first_round' and m.is_active)
   or exists(select 1 from public.pro_subscription_state s where s.user_id=p_user_id and s.access_until>now())
 );
$$;
revoke all on function private.tr_has_pro_for_user_v12(uuid) from public, anon, authenticated;
-- Shared eligibility check: own Pro and other members' visible styles agree.
create or replace function public.has_tablerec_pro() returns boolean
language sql stable security definer set search_path=''
as $$
 select auth.uid() is not null and coalesce(auth.jwt()->>'is_anonymous','false')<>'true'
 and private.tr_has_pro_for_user_v12(auth.uid());
$$;
-- Exposes only visible cosmetics; no personal theme, animation, billing source,
-- expiration or other account metadata. Existing get_public_profile already
-- applies blocked/deactivated account availability; private profiles also
-- require an accepted follow.
create function public.get_public_pro_customization_v12(p_user_id uuid) returns jsonb
language plpgsql stable security definer set search_path=''
as $$
declare viewer uuid:=auth.uid(); shown jsonb;
begin
 if viewer is null or coalesce(auth.jwt()->>'is_anonymous','false')='true' then return '{"active":false}'::jsonb; end if;
 if p_user_id is null or not exists(
   select 1 from public.get_public_profile(p_user_id) p
   where p.id=p_user_id and (p.id=viewer or not coalesce(p.is_private,true)
    or exists(select 1 from public.follows f where f.follower_id=viewer and f.following_id=p.id and f.status='accepted'))
 ) or not private.tr_has_pro_for_user_v12(p_user_id) then return '{"active":false}'::jsonb; end if;
 select jsonb_build_object('badge',c.badge,'title',c.title,'frame',c.frame,'show_pro',c.show_pro)
 into shown from public.pro_customization_v12 c where c.user_id=p_user_id
 and (c.badge<>'none' or c.title<>'none' or c.frame<>'none' or c.show_pro);
 if shown is null then return '{"active":false}'::jsonb; end if;
 return jsonb_build_object('active',true,'style',shown);
end;
$$;
revoke all on function public.get_public_pro_customization_v12(uuid) from public,anon,authenticated;
grant execute on function public.get_public_pro_customization_v12(uuid) to authenticated;

set local role authenticated;
select set_config('request.jwt.claim.sub','82000000-0000-4000-8000-000000000032',true),set_config('request.jwt.claims','{"sub":"82000000-0000-4000-8000-000000000032","role":"authenticated","is_anonymous":false}',true);
do $$ begin
 if not public.has_tablerec_pro() then raise exception 'First Round not entitled';end if;
 perform public.set_my_pro_customization_v12('{"badge":"royalty","title":"chief-taste","frame":"copper","accent":"sage","animation":"bounce","show_pro":false}');
end $$;
select set_config('request.jwt.claim.sub','82000000-0000-4000-8000-000000000033',true),set_config('request.jwt.claims','{"sub":"82000000-0000-4000-8000-000000000033","role":"authenticated","is_anonymous":false}',true);
do $$ begin
 if public.get_public_pro_customization_v12('82000000-0000-4000-8000-000000000032')->>'active'<>'false' then raise exception 'Private unaccepted viewer saw style';end if;
end $$;
reset role;
insert into public.follows values('82000000-0000-4000-8000-000000000033','82000000-0000-4000-8000-000000000032','accepted');
set local role authenticated;
do $$ declare r jsonb;begin
 r:=public.get_public_pro_customization_v12('82000000-0000-4000-8000-000000000032');
 if r->>'active'<>'true' or r->'style'->>'badge'<>'royalty' or r->'style'->>'show_pro'<>'false' or (r->'style')?'accent' or (r->'style')?'animation' then raise exception 'Public style shape incorrect';end if;
end $$;
reset role;
update public.profiles set unavailable=true where id='82000000-0000-4000-8000-000000000032';
set local role authenticated;
do $$ begin
 if public.get_public_pro_customization_v12('82000000-0000-4000-8000-000000000032')->>'active'<>'false' then raise exception 'Unavailable profile exposed';end if;
end $$;
reset role;
update public.profiles set unavailable=false where id='82000000-0000-4000-8000-000000000032';
update public.account_marks set is_active=false where user_id='82000000-0000-4000-8000-000000000032';
set local role authenticated;
do $$ begin
 if public.get_public_pro_customization_v12('82000000-0000-4000-8000-000000000032')->>'active'<>'false' then raise exception 'Expired public style exposed';end if;
end $$;
reset role;
insert into public.pro_subscription_state values('82000000-0000-4000-8000-000000000032',now()+interval '1 hour');
update public.pro_customization_v12 set badge='none',title='none',frame='none',show_pro=false where user_id='82000000-0000-4000-8000-000000000032';
set local role authenticated;
do $$ begin
 if public.get_public_pro_customization_v12('82000000-0000-4000-8000-000000000032')->>'active'<>'false' then raise exception 'Hidden membership disclosed';end if;
end $$;
rollback;
