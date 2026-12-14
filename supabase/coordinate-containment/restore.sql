-- Emergency schema reversal only. Run only with explicit approval.
-- Reinstating the original API grants restores the prior privacy exposure.
begin;
set local lock_timeout='5s';
lock table private.ratings in access exclusive mode;
drop view public.ratings;
drop function private.containment_submit_rating();
alter table private.ratings set schema public;
revoke select(id,user_id,restaurant_id,atmosphere,cleanliness,taste,quality,portions,price,service,
  overall_score,best_dish,would_return,quick_take,verified_visit,created_at,rating_count_before,
  unique_raters_before,community_score_before,discovery_snapshot_at) on public.ratings from anon,authenticated;
grant select on public.ratings to anon,authenticated;
-- Only the evidence source changes. Preserve the deployed RPC and its ACL.
do $contributor$
declare
  original text:=pg_get_functiondef('public.get_account_contributor_status(uuid[])'::regprocedure);
  revised text:=original;
begin
  if original is null or not exists(select 1 from pg_proc
    where oid='public.get_account_contributor_status(uuid[])'::regprocedure and prosecdef) then
    raise exception 'Expected production contributor RPC is missing';
  end if;
  revised := replace(revised, 'from private.ratings r join targets', 'from public.ratings r join targets');
  if revised=original or position('from public.ratings r join targets' in revised)=0 then
    raise exception 'Unexpected contributor RPC definition; abort containment';
  end if;
  execute revised;
end $contributor$;

notify pgrst,'reload schema';
commit;
