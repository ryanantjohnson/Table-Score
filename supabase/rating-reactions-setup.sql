-- Apply to a reviewed target only; never run automatically from the iOS build.
-- Staging and production applied and verified on 2026-12-17 with founder approval.
-- Production verification preserved all 158 prior Dig It records; all six choices,
-- switching, removal, and rejection of an invalid choice passed a rollback test.
begin;
alter table public.rating_digs add column if not exists reaction_type text not null default 'dig' check (reaction_type in ('dig','yum','love','fire','need','gem'));
do $$ begin
 if not exists (select 1 from pg_index i where i.indrelid='public.rating_digs'::regclass and i.indisunique and i.indpred is null and i.indexprs is null and i.indnkeyatts=2 and (select array_agg(a.attname::text order by a.attname::text) from unnest(i.indkey::smallint[]) with ordinality k(attnum,ord) join pg_attribute a on a.attrelid=i.indrelid and a.attnum=k.attnum where k.ord<=i.indnkeyatts)=array['rating_id','user_id']) then
  create unique index rating_digs_rating_user_unique on public.rating_digs(rating_id,user_id);
 end if;
end $$;
-- Preserve existing read and insert policies, constraints and notification triggers.
drop policy if exists "tr_reaction_update_own" on public.rating_digs;
create policy "tr_reaction_update_own" on public.rating_digs for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()) and not coalesce((auth.jwt()->>'is_anonymous')::boolean,false) and exists(select 1 from private.ratings r where r.id = rating_id));
drop policy if exists "tr_reaction_delete_own" on public.rating_digs;
create policy "tr_reaction_delete_own" on public.rating_digs for delete to authenticated using (user_id = (select auth.uid()));
revoke update on public.rating_digs from authenticated,anon;
grant update(reaction_type) on public.rating_digs to authenticated;
-- Preserve the existing production moderation and rate-limit checks on updates.
do $$ begin
 if exists(select 1 from pg_trigger where tgrelid='public.rating_digs'::regclass and tgname='tr_safety_rating_digs') and not exists(select 1 from pg_trigger where tgrelid='public.rating_digs'::regclass and tgname='tr_safety_rating_reaction_update') then
  create trigger tr_safety_rating_reaction_update before update of reaction_type on public.rating_digs for each row execute function private.tr_interaction_guard();
 end if;
 if exists(select 1 from pg_trigger where tgrelid='public.rating_digs'::regclass and tgname='enforce_rating_dig_insert_rate_limit') and not exists(select 1 from pg_trigger where tgrelid='public.rating_digs'::regclass and tgname='enforce_rating_reaction_update_rate_limit') then
  create trigger enforce_rating_reaction_update_rate_limit before update of reaction_type on public.rating_digs for each row execute function public.enforce_rating_dig_insert_rate_limit();
 end if;
end $$;
create or replace function public.set_rating_reaction(p_rating_id uuid,p_reaction text) returns void language plpgsql security invoker set search_path = '' as $$
declare actor uuid := auth.uid();
begin
 if actor is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) then raise exception 'Sign in required' using errcode='42501'; end if;
 if p_reaction is null then
   delete from public.rating_digs where rating_id=p_rating_id and user_id=actor;
 elsif p_reaction in ('dig','yum','love','fire','need','gem') then
   update public.rating_digs set reaction_type=p_reaction where rating_id=p_rating_id and user_id=actor;
   if not found then
     insert into public.rating_digs(rating_id,user_id,reaction_type) values(p_rating_id,actor,p_reaction)
      on conflict(rating_id,user_id) do update set reaction_type=excluded.reaction_type;
   end if;
 else raise exception 'Invalid reaction' using errcode='22023'; end if;
end; $$;
revoke all on function public.set_rating_reaction(uuid,text) from public,anon;
grant execute on function public.set_rating_reaction(uuid,text) to authenticated;
commit;
