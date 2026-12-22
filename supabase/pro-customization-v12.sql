-- Shared Pro cosmetics storage and self-service RPCs.
-- Requires the canonical public.has_tablerec_pro() to be installed first.
-- No changes to profiles, earned reward definitions, ratings or account_marks.
begin;
create table public.pro_customization_v12 (
 user_id uuid primary key references auth.users(id) on delete cascade,
 badge text not null default 'none' check (badge in ('none','royalty','connoisseur','fine-taste','flavor-chaser','taste-explorer','vip-table')),
 title text not null default 'none' check (title in ('none','professional-foodie','menu-explorer','the-usual','chief-taste','table-enthusiast','always-hungry','food-snob')),
 frame text not null default 'none' check (frame in ('none','copper','midnight','pearl','sunset')),
 accent text not null default 'none' check (accent in ('none','sage','berry','ocean','espresso')),
 animation text not null default 'none' check (animation in ('none','bounce','slide','glow')),
 show_pro boolean not null default false,
 updated_at timestamptz not null default now()
);
alter table public.pro_customization_v12 enable row level security;
revoke all on public.pro_customization_v12 from public, anon, authenticated;
grant select,insert,update,delete on public.pro_customization_v12 to service_role;
-- These security-definer RPCs are the only authenticated access path. They
-- derive user identity from auth.uid(); no client can choose the writing user.
create function public.get_my_pro_customization_v12() returns jsonb
language plpgsql stable security definer set search_path=''
as $$
declare u uuid:=auth.uid(); allowed boolean; s jsonb;
begin
 if u is null or coalesce(auth.jwt()->>'is_anonymous','false')='true' then raise exception 'Sign in required' using errcode='42501'; end if;
 allowed:=coalesce(public.has_tablerec_pro(),false);
 if allowed then
   select to_jsonb(c)-'user_id'-'updated_at' into s from public.pro_customization_v12 c where c.user_id=u;
 end if;
 return jsonb_build_object('user_id',u,'active',allowed,'style',coalesce(s,'{"badge":"none","title":"none","frame":"none","accent":"none","animation":"none","show_pro":false}'::jsonb));
end;
$$;
create function public.set_my_pro_customization_v12(p_style jsonb) returns jsonb
language plpgsql security definer set search_path=''
as $$
declare u uuid:=auth.uid();
begin
 if u is null or coalesce(auth.jwt()->>'is_anonymous','false')='true' or not coalesce(public.has_tablerec_pro(),false) then raise exception 'Pro access required' using errcode='42501'; end if;
 if p_style is null or jsonb_typeof(p_style)<>'object' then raise exception 'Invalid style' using errcode='22023'; end if;
 if (select count(*) from jsonb_object_keys(p_style))<>6 or not (p_style ?& array['badge','title','frame','accent','animation','show_pro'])
  or jsonb_typeof(p_style->'badge')<>'string' or jsonb_typeof(p_style->'title')<>'string'
  or jsonb_typeof(p_style->'frame')<>'string' or jsonb_typeof(p_style->'accent')<>'string'
  or jsonb_typeof(p_style->'animation')<>'string' or jsonb_typeof(p_style->'show_pro')<>'boolean'
 then raise exception 'Invalid style' using errcode='22023'; end if;
 insert into public.pro_customization_v12(user_id,badge,title,frame,accent,animation,show_pro)
 values(u,p_style->>'badge',p_style->>'title',p_style->>'frame',p_style->>'accent',p_style->>'animation',(p_style->>'show_pro')::boolean)
 on conflict(user_id) do update set badge=excluded.badge,title=excluded.title,frame=excluded.frame,accent=excluded.accent,animation=excluded.animation,show_pro=excluded.show_pro,updated_at=now();
 return public.get_my_pro_customization_v12();
end;
$$;
revoke all on function public.get_my_pro_customization_v12() from public, anon, authenticated;
revoke all on function public.set_my_pro_customization_v12(jsonb) from public, anon, authenticated;
grant execute on function public.get_my_pro_customization_v12(),public.set_my_pro_customization_v12(jsonb) to authenticated;
commit;
