begin;
insert into auth.users(id,instance_id,aud,role) values ('82000000-0000-4000-8000-000000000126','00000000-0000-0000-0000-000000000000','authenticated','authenticated');
insert into public.pro_access_grants(user_id,source,expires_at) values ('82000000-0000-4000-8000-000000000126','tester',now()+interval '1 hour');
set local role authenticated;
select set_config('request.jwt.claim.sub','82000000-0000-4000-8000-000000000126',true),set_config('request.jwt.claims','{"sub":"82000000-0000-4000-8000-000000000126","role":"authenticated","is_anonymous":false}',true);
with pantries(label,items) as (values ('Tex-Mex',array['chicken','tortillas','cheese','onion','garlic','salsa','olive oil','cumin']),('Italian',array['pasta','ground beef','tomato sauce','garlic','onion','parmesan','olive oil']),('Indian',array['chicken','rice','yogurt','onion','garlic','ginger','cumin','garam masala','tomato','butter']),('simple',array['rice','eggs','onion','butter']),('staples only',array['salt','oil','black pepper','water','sugar']),('seafood',array['salmon','lemon','garlic','butter','olive oil']),('legumes',array['chickpeas','tomatoes','onion','garlic','ginger','garam masala','cumin','olive oil'])) select label,(select jsonb_agg(jsonb_build_object('name',m->'recipe'->>'name','missing',m->'missing')) from (select m from jsonb_array_elements(public.match_pro_pantry_recipes_v4(items,false,true,null,8,'everyday_v2')->'matches') m) a) results from pantries;
do $$
declare row record; result jsonb; first_id text;
begin
for row in select * from (values
 ('Tex-Mex',array['chicken','tortillas','cheese','onion','garlic','salsa','olive oil','cumin'],'tr-everyday-salsa-chicken-tacos'),
 ('Italian',array['pasta','ground beef','tomato sauce','garlic','onion','parmesan','olive oil'],'tr-everyday-meat-sauce-pasta'),
 ('Indian',array['chicken','rice','yogurt','onion','garlic','ginger','cumin','garam masala','tomato','butter'],'tr-everyday-tikka-rice'),
 ('simple',array['rice','eggs','onion','butter'],'tr-everyday-egg-fried-rice'),
 ('seafood',array['salmon','lemon','garlic','butter','olive oil'],'tr-everyday-lemon-salmon'),
 ('legumes',array['chickpeas','tomatoes','onion','garlic','ginger','garam masala','cumin','olive oil'],'tr-everyday-tomato-chickpea-curry')
) as v(label,items,expected) loop
 result:=public.match_pro_pantry_recipes_v4(row.items,false,true,null,8,'everyday_v2');
 first_id:=result->'matches'->0->'recipe'->>'id';
 if first_id is distinct from row.expected or jsonb_array_length(result->'matches'->0->'missing')<>0 then raise exception 'Unexpected best match for %: %',row.label,first_id; end if;
 if exists(select 1 from jsonb_array_elements(result->'matches') m where jsonb_array_length(m->'missing')>4 or jsonb_array_length(m->'missing')<>(m->>'required_count')::int-(m->>'matched_count')::int) then raise exception 'Invalid ingredient match'; end if;
end loop;
result:=public.match_pro_pantry_recipes_v4(array['salt','oil','black pepper','water','sugar'],false,true,null,8,'everyday_v2');
if jsonb_array_length(result->'matches')<>0 or result?'collection_fallback' then raise exception 'Staples-only results or fallback'; end if;
result:=public.match_pro_pantry_recipes_v4(array['chicken','tortillas','cheese','onion','garlic','salsa','olive oil','cumin'],false,true,null,8,'everyday');
if exists(select 1 from jsonb_array_elements(result->'matches') m where m->'recipe'->>'source_kind'='table_rec_original') then raise exception 'Older client received original with wrong attribution'; end if;
begin perform * from public.pro_recipes limit 1; raise exception 'Direct read allowed'; exception when insufficient_privilege then null; end;
end $$;
select '6 expected complete meals, no staples results, legacy attribution isolation and direct-read restriction passed' as verification;
rollback;