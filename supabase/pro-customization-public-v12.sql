-- PRODUCTION-CANDIDATE ONLY: requires deployed account_marks, paid lease,
-- profiles and get_public_profile privacy/block contract. Not applied in staging
-- because staging has no profiles or social privacy schema. Review before release.
begin;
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
commit;
