-- Isolated pantry catalog: original recipe records retain attribution/license and source links.
-- Only authenticated Pro users can invoke the matcher; no raw client table access.
begin;
create table public.pro_recipes(id text primary key,name text not null,category text not null,record jsonb not null,
 constraint pro_recipe_record check (jsonb_typeof(record)='object' and record->>'id'=id and record->>'name'=name and jsonb_typeof(record->'ingredients')='array'));
alter table public.pro_recipes enable row level security;
revoke all on public.pro_recipes from public,anon,authenticated;
grant select,insert,update,delete on public.pro_recipes to service_role;
create index pro_recipes_category_idx on public.pro_recipes(category);
CREATE OR REPLACE FUNCTION public.pro_ingredient_normalize(p_text text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
 select trim(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(
 lower(coalesce(p_text,'')), '\m(eggs)\M','egg','g'), '\m(tomatoes)\M','tomato','g'),
 '\m(potatoes)\M','potato','g'), '\m(chickpeas|garbanzo beans)\M','chickpea','g'),
 '\m(onion|carrot|pepper|bean|clove|breast|thigh)s\M','\1','g'),'[^a-z0-9]+',' ','g'))
$function$;

CREATE OR REPLACE FUNCTION public.pro_ingredient_name_matches(p_line text, p_item text)
 RETURNS boolean
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO ''
AS $function$
-- Internal callers supply normalized names; normalize recipe lines once per search.
declare line text:=p_line; item text:=p_item;
begin
 if length(item)<2 then return false;end if;
 if position(' '||item||' ' in ' '||line||' ')=0 then return false;end if;
 -- Do not silently substitute common derivatives, preparations or different foods.
 if item in ('chicken','beef','vegetable','fish') and line ~ '\m(broth|stock|bouillon|flavor|flavour|seasoning|rub|sauce|paste|powder|soup|salad)\M' then return false;end if;
 if item='egg' and line ~ '\m(noodle|noodles|substitute|powder|powdered)\M' then return false;end if;
 if item='rice' and line ~ '\m(flour|vinegar|wine|noodles|noodle|paper|syrup|milk)\M' then return false;end if;
 if item='milk' and line ~ '\m(coconut|almond|oat|soy|condensed|evaporated|powdered|dry|goat)\M' then return false;end if;
 if item='flour' and line ~ '\m(almond|coconut|rice|chickpea|rye|corn|self raising|self rising|bread)\M' then return false;end if;
 if item in ('garlic','onion') and line ~ '\m(powder|powdered|salt|dried|dehydrated|granulated)\M' then return false;end if;
 if item='tomato' and line ~ '\m(paste|sauce|puree|purée|juice|ketchup|soup|sundried)\M' then return false;end if;
 if item='butter' and line ~ '\m(peanut|almond|cashew|cocoa|apple|sunflower)\M' then return false;end if;
 return true;
end;$function$;

CREATE OR REPLACE FUNCTION public.pro_ingredient_line_matches(p_line text, p_items text[])
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
 select exists(
  select 1 from regexp_split_to_table(lower(p_line),'\s+or\s+') alternative
  where not exists(
   select 1 from regexp_split_to_table(alternative,'\s+and\s+') component
   where not exists(select 1 from unnest(p_items) item where public.pro_ingredient_name_matches(component,item))
  )
 )
$function$;

CREATE OR REPLACE FUNCTION public.pro_recipe_is_everyday(p_name text)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
 select split_part(lower(coalesce(p_name,'')),'(',1) ~ '(tacos?|pizza|burgers?|meatloaf|pot roast|fried chicken|roast chicken|spaghetti|macaroni|mac and cheese|lasagn[ae]|chili|fajita|enchilada|quesadilla|grilled cheese|sandwich|chicken noodle|pot pie|pancakes?|waffles?|french toast|biscuits?|salmon|steak|carbonara|stir.fry|fried rice|pulled pork|stroganoff|chicken parmesan|chicken alfredo|baked potato|chicken tenders?|scrambled eggs?|omelet|mashed potato|crepes?|crêpes?|casserole|chicken (and|with) rice|chicken soup|tomato soup|vegetable soup|beef stew|potato soup|grilled chicken|baked chicken|chicken wings|chicken nuggets|baked beans|cornbread|meatballs?|hot dogs?|fettuccine|alfredo|bolognese|pasta salad|caesar salad|chicken salad|tuna salad|potato salad|egg salad|french fries|hash browns|roasted vegetables|green beans|potato wedges|shepherd.s pie|sloppy joe|barbecue|bbq|chocolate chip|brownies?|banana bread|apple pie|chicken parmesan|chicken parmigiana)'
$function$;

CREATE OR REPLACE FUNCTION public.match_pro_pantry_recipes_v4(p_pantry text[], p_require_all boolean DEFAULT false, p_assume_staples boolean DEFAULT false, p_category text DEFAULT NULL::text, p_limit integer DEFAULT 20, p_collection text DEFAULT 'everyday'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare pantry text[]; available text[]; result jsonb;
begin
 if auth.uid() is null or coalesce(auth.jwt()->>'is_anonymous','false')='true' or not coalesce(public.has_tablerec_pro(),false) then raise exception 'Pro required' using errcode='42501';end if;
 if p_collection is null or p_collection not in ('everyday','all','everyday_fallback') then raise exception 'Invalid recipe collection';end if;
 if p_pantry is null or cardinality(p_pantry)<1 or cardinality(p_pantry)>40 or p_limit is null or p_limit<1 or p_limit>30 or length(coalesce(p_category,''))>100
 or exists(select 1 from unnest(p_pantry) p where p is null or length(trim(p))<2 or length(p)>60 or trim(p) !~ '[A-Za-z]') then raise exception 'Enter 1 to 40 ingredients, each 2 to 60 characters';end if;
 select array_agg(distinct public.pro_ingredient_normalize(p)) into pantry from unnest(p_pantry) p;
 available:=pantry||case when p_assume_staples then array['water','salt','black pepper'] else '{}'::text[] end;
 with raw_lines as materialized (
  select r.id,r.record,i.line,i.ord,public.pro_ingredient_normalize(i.line) as normalized
  from public.pro_recipes r cross join lateral jsonb_array_elements_text(r.record->'ingredients') with ordinality i(line,ord)
  where (p_category is null or r.category=p_category)
    and (p_collection='all' or (lower(coalesce(r.category,'')) !~ '^(sauce|condiment|dressing|marinade|spice mix|seasoning|spread|dip|syrup)s?$'
      and r.name !~* '(pizza sauce|pasta sauce|salad dressing)( from scratch)?$'))
    and (p_collection in ('all','everyday_fallback') or r.record->'everyday'='true'::jsonb or public.pro_recipe_is_everyday(r.name) or r.name ~* '(frittata|potato gratin|potato pancakes?|tortilla espa[nñ]ola|aglio e olio|honey garlic chicken|kale and garlic pasta|stir.fried green rice)')
 ), ingredient_lines as materialized (
  select r.id,r.record,r.line,r.ord,
   r.line ~* '\moptional\M' as optional,
   (public.pro_ingredient_line_matches(replace(replace(replace(r.normalized,'potato starch','potato-starch'),'potato flour','potato-flour'),'sweet potato','sweet-potato'),array(select replace(replace(replace(a,'potato starch','potato-starch'),'potato flour','potato-flour'),'sweet potato','sweet-potato') from unnest(available) a)) or ('black pepper'=any(available) and r.normalized ~ '^(?:[0-9¼½¾⅛⅓⅔⅜⅝⅞. /-]+ )?(?:(?:teaspoon|tablespoon|tsp|tbsp|pinch|dash)s? (?:of )?)?(?:ground |freshly ground )?pepper(?: to taste)?$')) and not (
    r.normalized ~ '\mcream of\M' and
    not exists(select 1 from unnest(available) a where a ~ '\mcream of\M' and public.pro_ingredient_name_matches(r.normalized,a))
   ) as matched,
   array(select p from unnest(pantry) p where public.pro_ingredient_name_matches(replace(replace(replace(r.normalized,'potato starch','potato-starch'),'potato flour','potato-flour'),'sweet potato','sweet-potato'),replace(replace(replace(p,'potato starch','potato-starch'),'potato flour','potato-flour'),'sweet potato','sweet-potato')) or (p='black pepper' and r.normalized ~ '^(?:[0-9¼½¾⅛⅓⅔⅜⅝⅞. /-]+ )?(?:(?:teaspoon|tablespoon|tsp|tbsp|pinch|dash)s? (?:of )?)?(?:ground |freshly ground )?pepper(?: to taste)?$')) as provided
  from raw_lines r
 ), scored as (
  select id,record,count(*) filter(where not optional)::int as total,
   count(*) filter(where matched and not optional)::int as matched,
   coalesce(jsonb_agg(line order by ord) filter(where matched and not optional),'[]'::jsonb) as have,
   coalesce(jsonb_agg(line order by ord) filter(where not matched and not optional),'[]'::jsonb) as missing,
   coalesce(jsonb_agg(line order by ord) filter(where optional),'[]'::jsonb) as optional
  from ingredient_lines group by id,record
 ), used_items as (
  select i.id,array_agg(distinct p) as used from ingredient_lines i cross join lateral unnest(i.provided) p where i.matched and not i.optional group by i.id
 ), ranked as (
  select s.*,u.used from scored s join used_items u using(id) where total>0 and matched>0 and (2*matched>=total or (total-matched<=3 and exists(select 1 from unnest(u.used) p where p not in ('water','salt','black pepper','sugar','oil'))))
 ), candidates as (
  select *,round(100.0*matched/total)::int as percent,
   case when record->>'name' ~* '(taco|pizza|burger|meatloaf|pot roast|fried chicken|roast chicken|spaghetti|macaroni.*cheese|lasagna|chili|fajita|enchilada|quesadilla|grilled cheese|sandwich|chicken noodle|pot pie|pancake|waffle|french toast|biscuit|salmon|steak|carbonara|stir.fry|fried rice|pulled pork|stroganoff|chicken parmesan|chicken alfredo|baked potato|chicken tender|scrambled egg|omelet|mashed potato|crepe|crêpe)' then 1 else 0 end as familiar
   from ranked where cardinality(used)>0 and (not coalesce(p_require_all,false) or cardinality(used)=cardinality(pantry))
 ), limited as (
  select * from candidates order by total-matched,matched desc,familiar desc,cardinality(used) desc,record->>'name',id limit p_limit
 ) select jsonb_build_object('collection',case when p_collection='everyday_fallback' then 'all' else p_collection end,'count',(select count(*) from candidates),'pantry',to_jsonb(pantry),'assumed_staples',case when p_assume_staples then jsonb_build_array('water','salt','black pepper') else '[]'::jsonb end,
 'matches',coalesce((select jsonb_agg(jsonb_build_object('recipe',record,'matched_count',matched,'required_count',total,'percent',percent,'match_tier',case when matched=total then 'ready' when 2*matched>=total then 'close' else 'shopping' end,'have',have,'missing',missing,'optional',optional,'used',used,'unused',array(select p from unnest(pantry) p where not(p=any(used)))) order by total-matched,matched desc,familiar desc,cardinality(used) desc,record->>'name',id) from limited),'[]'::jsonb)) into result;
 if p_collection='everyday' and (result->>'count')::int=0 then
  result:=public.match_pro_pantry_recipes_v4(p_pantry,p_require_all,p_assume_staples,p_category,p_limit,'everyday_fallback')||jsonb_build_object('collection_fallback',true);
 end if;
 return result;
end;$function$;
revoke all on function public.match_pro_pantry_recipes_v4(text[],boolean,boolean,text,integer,text) from public,anon,authenticated;
grant execute on function public.match_pro_pantry_recipes_v4(text[],boolean,boolean,text,integer,text) to authenticated;
commit;
