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
notify pgrst,'reload schema';
commit;
