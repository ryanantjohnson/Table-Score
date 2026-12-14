-- Reversible containment only. No historical rating is updated or copied.
begin;
set local lock_timeout='5s';
lock table public.ratings in access exclusive mode;

-- This wrapper targets the existing verifier/table, and must be removed
-- before the permanent coordinate-storage migration is applied.
do $$
begin
  if to_regclass('private.ratings') is not null then raise exception 'Containment already installed'; end if;
  if exists (select 1 from pg_publication_tables where schemaname='public' and tablename='ratings') then
    raise exception 'Review Realtime publications before installing containment';
  end if;
  if not has_table_privilege('anon','public.ratings','SELECT')
    or not has_table_privilege('authenticated','public.ratings','SELECT') then
    raise exception 'Unexpected read grants; capture the current schema baseline before continuing';
  end if;
end $$;

alter table public.ratings set schema private;
revoke select on private.ratings from public,anon,authenticated;
revoke select(visit_latitude,visit_longitude) on private.ratings from public,anon,authenticated;
grant select(id,user_id,restaurant_id,atmosphere,cleanliness,taste,quality,portions,price,service,
  overall_score,best_dish,would_return,quick_take,verified_visit,created_at,rating_count_before,
  unique_raters_before,community_score_before,discovery_snapshot_at) on private.ratings to anon,authenticated;

create view public.ratings with (security_invoker=true) as
select id,user_id,restaurant_id,atmosphere,cleanliness,taste,quality,portions,price,service,
  overall_score,best_dish,would_return,quick_take,verified_visit,
  null::double precision as visit_latitude,null::double precision as visit_longitude,
  created_at,rating_count_before,unique_raters_before,community_score_before,discovery_snapshot_at
from private.ratings;
revoke all on public.ratings from public,anon,authenticated;
grant select on public.ratings to anon,authenticated;
grant insert,update,delete on public.ratings to authenticated;

-- Keep released clients' GPS write transport while returning only public
-- fields. Security invoker keeps the original table RLS/verification guards.
create function private.containment_submit_rating()
returns trigger language plpgsql security invoker set search_path='' as $$
begin
  insert into private.ratings as r
    (id,user_id,restaurant_id,atmosphere,cleanliness,taste,quality,portions,price,service,
     best_dish,would_return,quick_take,verified_visit,visit_latitude,visit_longitude,created_at)
  values
    (coalesce(new.id,gen_random_uuid()),new.user_id,new.restaurant_id,new.atmosphere,new.cleanliness,
     new.taste,new.quality,new.portions,new.price,new.service,new.best_dish,new.would_return,
     new.quick_take,coalesce(new.verified_visit,false),new.visit_latitude,new.visit_longitude,
     coalesce(new.created_at,now()))
  returning r.id,r.overall_score,r.verified_visit,r.created_at,r.rating_count_before,
    r.unique_raters_before,r.community_score_before,r.discovery_snapshot_at
  into new.id,new.overall_score,new.verified_visit,new.created_at,new.rating_count_before,
    new.unique_raters_before,new.community_score_before,new.discovery_snapshot_at;
  new.visit_latitude:=null;
  new.visit_longitude:=null;
  return new;
end $$;
revoke all on function private.containment_submit_rating() from public,anon,authenticated;
create trigger containment_submit_rating instead of insert on public.ratings
for each row execute function private.containment_submit_rating();

do $$
begin
  if has_column_privilege('anon','private.ratings','visit_latitude','SELECT')
    or has_column_privilege('anon','private.ratings','visit_longitude','SELECT')
    or has_column_privilege('authenticated','private.ratings','visit_latitude','SELECT')
    or has_column_privilege('authenticated','private.ratings','visit_longitude','SELECT') then
    raise exception 'A client still inherits the masked read grants; containment aborted';
  end if;
end $$;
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
  revised := replace(revised, 'from public.ratings r join targets', 'from private.ratings r join targets');
  if revised=original or position('from private.ratings r join targets' in revised)=0 then
    raise exception 'Unexpected contributor RPC definition; abort containment';
  end if;
  execute revised;
end $contributor$;

notify pgrst,'reload schema';
commit;
