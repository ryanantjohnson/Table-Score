begin;
insert into auth.users(id,instance_id,aud,role) values ('82000000-0000-4000-8000-000000000026','00000000-0000-0000-0000-000000000000','authenticated','authenticated'),('82000000-0000-4000-8000-000000000027','00000000-0000-0000-0000-000000000000','authenticated','authenticated');
insert into public.pro_access_grants(user_id,source,expires_at) values ('82000000-0000-4000-8000-000000000026','tester',now()+interval '1 hour');
set local role authenticated;
select set_config('request.jwt.claim.sub','82000000-0000-4000-8000-000000000026',true),set_config('request.jwt.claims','{"sub":"82000000-0000-4000-8000-000000000026","role":"authenticated","is_anonymous":false}',true);
do $$ declare r jsonb; start_time timestamptz:=clock_timestamp(); elapsed numeric; begin
r:=public.match_pro_pantry_recipes_v4(array['pasta','milk','cheese','marinara','beef','chicken','garlic','flour','sugar'],false,true,null,30,'everyday');
elapsed:=round(extract(epoch from clock_timestamp()-start_time)::numeric,3);
if jsonb_array_length(r->'matches')=0 then raise exception 'No real matches'; end if;
if exists(select 1 from jsonb_array_elements(r->'matches') m where jsonb_array_length(m->'missing')<>(m->>'required_count')::int-(m->>'matched_count')::int or (m->'recipe'->>'source_url' is null and m->'recipe'->>'original_source_url' is null)) then raise exception 'Invalid match shape'; end if;
if exists(select 1 from (select jsonb_array_length(m->'missing') n,lag(jsonb_array_length(m->'missing')) over(order by ord) prev from jsonb_array_elements(r->'matches') with ordinality as a(m,ord)) x where n<prev) then raise exception 'Ordering invalid'; end if;
perform set_config('tr.recipe_result',jsonb_build_object('matches',jsonb_array_length(r->'matches'),'complete',(select count(*) from jsonb_array_elements(r->'matches') m where jsonb_array_length(m->'missing')=0),'first_three',(select jsonb_agg(jsonb_build_object('name',m->'recipe'->>'name','missing',jsonb_array_length(m->'missing'))) from (select m from jsonb_array_elements(r->'matches') m limit 3) z),'sql_seconds',elapsed)::text,true);
begin perform * from public.pro_recipes limit 1;raise exception 'Direct raw catalog read allowed';exception when insufficient_privilege then null;end;
begin perform public.match_pro_pantry_recipes_v4(array[]::text[]);raise exception 'Empty pantry accepted';exception when raise_exception then if sqlerrm='Empty pantry accepted' then raise;end if;end;
end $$;
select set_config('request.jwt.claim.sub','82000000-0000-4000-8000-000000000027',true),set_config('request.jwt.claims','{"sub":"82000000-0000-4000-8000-000000000027","role":"authenticated","is_anonymous":false}',true);
do $$ begin begin perform public.match_pro_pantry_recipes_v4(array['chicken']);raise exception 'Free match accepted';exception when insufficient_privilege then null;end;end $$;
select current_setting('tr.recipe_result')::jsonb as results;
rollback;
