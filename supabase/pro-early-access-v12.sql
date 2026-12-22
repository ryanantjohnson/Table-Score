-- Explicit, private opt-in; does not itself activate any experiment.
begin;
create table public.pro_early_access_v12 (
 user_id uuid primary key references auth.users(id) on delete cascade,
 opted_in boolean not null default false
);
alter table public.pro_early_access_v12 enable row level security;
revoke all on public.pro_early_access_v12 from public,anon,authenticated;
grant select,insert on public.pro_early_access_v12 to authenticated;
grant update(opted_in) on public.pro_early_access_v12 to authenticated;
grant select,insert,update,delete on public.pro_early_access_v12 to service_role;
create policy early_read_own on public.pro_early_access_v12 for select to authenticated
 using ((select auth.uid())=user_id and coalesce((select auth.jwt())->>'is_anonymous','false')<>'true');
create policy early_insert_own on public.pro_early_access_v12 for insert to authenticated
 with check ((select auth.uid())=user_id and coalesce((select auth.jwt())->>'is_anonymous','false')<>'true'
 and (not opted_in or coalesce((select public.has_tablerec_pro()),false)));
create policy early_update_own on public.pro_early_access_v12 for update to authenticated
 using ((select auth.uid())=user_id and coalesce((select auth.jwt())->>'is_anonymous','false')<>'true')
 with check ((select auth.uid())=user_id and coalesce((select auth.jwt())->>'is_anonymous','false')<>'true'
 and (not opted_in or coalesce((select public.has_tablerec_pro()),false)));
create function public.get_my_pro_early_access_v12() returns jsonb
language plpgsql stable security invoker set search_path=''
as $$
declare u uuid:=auth.uid(); enabled boolean; active boolean;
begin
 if u is null or coalesce(auth.jwt()->>'is_anonymous','false')='true' then raise exception 'Sign in required' using errcode='42501'; end if;
 select opted_in into enabled from public.pro_early_access_v12 where user_id=u;
 active:=coalesce(public.has_tablerec_pro(),false);
 return jsonb_build_object('user_id',u,'active',active,'opted_in',coalesce(enabled,false),'eligible',active and coalesce(enabled,false));
end;
$$;
create function public.set_my_pro_early_access_v12(p_enabled boolean) returns jsonb
language plpgsql security invoker set search_path=''
as $$
declare u uuid:=auth.uid();
begin
 if u is null or coalesce(auth.jwt()->>'is_anonymous','false')='true' then raise exception 'Sign in required' using errcode='42501'; end if;
 if p_enabled is null then raise exception 'Choice required' using errcode='22023'; end if;
 if p_enabled and not coalesce(public.has_tablerec_pro(),false) then raise exception 'Pro required' using errcode='42501';end if;
 insert into public.pro_early_access_v12(user_id,opted_in) values(u,p_enabled)
 on conflict(user_id) do update set opted_in=excluded.opted_in;
 return public.get_my_pro_early_access_v12();
end;
$$;
revoke all on function public.get_my_pro_early_access_v12(),public.set_my_pro_early_access_v12(boolean) from public,anon,authenticated;
grant execute on function public.get_my_pro_early_access_v12(),public.set_my_pro_early_access_v12(boolean) to authenticated;
commit;
