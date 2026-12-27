CREATE OR REPLACE FUNCTION public.pro_recipe_course_v12(p_name text, p_category text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
with v as (select lower(coalesce(p_name,'')) n,lower(coalesce(p_category,'')) c)
select case
 when c ~ '^(sauce|condiment|dressing|marinade|spice mix|seasoning|spread|syrup|beverage|drink)s?$' or n ~ '(stock|broth|seasoning|dressing|marinade|sauce|syrup|spice mix)( from scratch)?$' then 'other'
 when c ~ '^(dessert|cake|cookie|confection|ice cream|candy)s?$' or n ~ '(cheesecake|brownie|cupcake|apple pie|pumpkin pie|pecan pie|chocolate cake|ice cream|pudding|sweet pie)' then 'desserts'
 when n ~ '(deviled eggs|stuffed mushrooms|chicken wings|buffalo wings|mozzarella sticks|spring rolls|egg rolls|nachos|bruschetta|hummus|guacamole|salsa|cheese dip|appetizer|jalape[nñ]o poppers)' or c ~ '^(appetizer|dip)s?$' then 'appetizers'
 when n ~ '(green bean casserole|sweet potato casserole|potato casserole|broccoli casserole|scalloped potato|mashed potato|potato gratin|baked potato|roasted potato|hash brown|potato pancake|garlic bread|coleslaw|cole slaw|pickled|creamed spinach|roasted vegetables|mac(aroni)? (and|&) cheese|macaroni and cheese)' and n !~ '(chicken|beef|pork|turkey|sausage|shrimp|salmon)' then 'sides'
 when n ~ '(pot pie|quiche|enchilada|lasagn|casserole|shepherd.s pie|cottage pie|baked ziti|stuffed (bell )?pepper|moussaka|pasta bake|tray bake|tamale pie|chicken pie|tuna bake|baked spaghetti)' then 'bakes'
 when n ~ '(pancake|waffle|french toast|scrambled egg|omelet|omelette|frittata|breakfast|oatmeal|granola|crepe|crêpe)' or c ~ '^(breakfast|pancake)$' then 'breakfast'
 when n ~ '(jambalaya|paella|biryani|fried rice|risotto|skillet|stir.fry|stir.fried|chicken and rice|chicken.*rice|rice.*chicken|arroz con pollo|one.pot|pilaf.*(chicken|beef|lamb)|curry|tikka masala|butter chicken)' then 'onepot'
 when n ~ '(soup|stew|chili|chowder|minestrone|gumbo|pozole)' or c in ('soup','stew') then 'soups'
 when n ~ '(pasta|spaghetti|fettuccine|linguine|penne|rigatoni|ravioli|tortellini|carbonara|alfredo|bolognese|stroganoff|noodles|macaroni)' or c='pasta' then 'pasta'
 when n ~ '(tacos?|fajitas?|burritos?|quesadillas?|pizza|burgers?|sandwich|meatloaf|pot roast|meatballs|steak|pulled pork|pork chop|fish and chips|stuffed zucchini|falafel wrap|chicken|salmon|tilapia|shrimp|turkey|beef|pork|tofu|lentil loaf)' or c in ('chicken','meat','pork','beef','fish','seafood','sandwich','main dish','entree','entrée','main course') then 'entrees'
 when c in ('salad','potato','vegetable','rice','bread','bean','side dish','side','fritter','flatbread') or n ~ '(salad|side dish|plain rice|bread|fries|cornbread|roasted carrots|green beans)' then 'sides'
 else 'other' end from v;
$function$
;
CREATE OR REPLACE FUNCTION public.match_pro_pantry_recipes_v5(p_pantry text[], p_require_all boolean DEFAULT false, p_assume_staples boolean DEFAULT false, p_category text DEFAULT 'meals'::text, p_limit integer DEFAULT 20, p_collection text DEFAULT 'everyday'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare pantry text[]; available text[]; result jsonb;
begin
 if not coalesce(public.has_tablerec_pro(),false) then raise exception 'Pro required' using errcode='42501';end if;
 if p_collection is null or p_collection not in ('everyday','all','everyday_fallback') then raise exception 'Invalid recipe collection';end if;
 if p_pantry is null or cardinality(p_pantry)<1 or cardinality(p_pantry)>40 or p_limit is null or p_limit<1 or p_limit>30 or length(coalesce(p_category,''))>100
 or exists(select 1 from unnest(p_pantry) p where p is null or length(trim(p))<2 or length(p)>60 or trim(p) !~ '[A-Za-z]') then raise exception 'Enter 1 to 40 ingredients, each 2 to 60 characters';end if;
 if coalesce(p_category,'meals') not in ('meals','entrees','bakes','onepot','pasta','soups','breakfast','sides','appetizers','desserts','all','other') then raise exception 'Invalid recipe course'; end if;
 select array_agg(distinct public.pro_ingredient_normalize(p)) into pantry from unnest(p_pantry) p;
 available:=pantry||case when p_assume_staples then array['water','salt','black pepper'] else '{}'::text[] end;
 with raw_lines as materialized (
  select r.id,r.record || jsonb_build_object('course',public.pro_recipe_course_v12(r.name,r.category)) as record,i.line,i.ord,public.pro_ingredient_normalize(i.line) as normalized
  from public.pro_recipes r cross join lateral jsonb_array_elements_text(r.record->'ingredients') with ordinality i(line,ord)
  where (coalesce(p_category,'meals')='all' or (coalesce(p_category,'meals')='meals' and public.pro_recipe_course_v12(r.name,r.category) in ('entrees','bakes','onepot','pasta','soups')) or public.pro_recipe_course_v12(r.name,r.category)=p_category)
    and (p_collection='all' or (lower(coalesce(r.category,'')) !~ '^(sauce|condiment|dressing|marinade|spice mix|seasoning|spread|dip|syrup)s?$'
      and r.name !~* '(pizza sauce|pasta sauce|salad dressing)( from scratch)?$'))
    and (p_collection in ('all','everyday_fallback') or r.record->'everyday'='true'::jsonb or public.pro_recipe_is_everyday(r.name) or r.name ~* '(pot pie|quiche|enchilada|lasagn|casserole|tacos?|fajita|burrito|quesadilla|jambalaya|fried rice|butter chicken|tikka masala|curry|chili|meatloaf|pot roast|chicken.*rice|arroz con pollo|frittata|aglio e olio|honey garlic chicken)')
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
   (select count(*) from jsonb_array_elements_text(missing) m(line) where m.line ~* '\m(chicken|turkey|beef|steak|pork|bacon|sausage|salmon|tilapia|shrimp|fish|lamb|ground meat|tofu|tuna|eggs?)\M' and m.line !~* '\m(stock|broth|bouillon|seasoning|sauce)\M') as missing_core,
   case when lower(coalesce(record->>'category','')) in ('nigerian','african','ethiopian','swallow') or record->>'name' ~* '\m(nigerian|ethiopian|ghanaian|somali|cameroonian)\M' then 1 else 0 end as regional,
   case when record->>'name' ~* '(taco|pizza|burger|meatloaf|pot roast|fried chicken|roast chicken|spaghetti|macaroni.*cheese|lasagna|chili|fajita|enchilada|quesadilla|grilled cheese|sandwich|chicken noodle|pot pie|pancake|waffle|french toast|biscuit|salmon|steak|carbonara|stir.fry|fried rice|pulled pork|stroganoff|chicken parmesan|chicken alfredo|baked potato|chicken tender|scrambled egg|omelet|mashed potato|crepe|crêpe)' then 1 else 0 end as familiar
   from ranked where cardinality(used)>0 and (not coalesce(p_require_all,false) or cardinality(used)=cardinality(pantry))
 ), limited as (
  select * from candidates order by case when total=matched then 0 when 2*matched>=total then 1 else 2 end,missing_core,case when p_collection='all' then 0 else regional end,case when p_collection='all' then 0 else familiar end desc,total-matched,matched desc,cardinality(used) desc,record->>'name',id limit p_limit
 ) select jsonb_build_object('collection',case when p_collection='everyday_fallback' then 'all' else p_collection end,'count',(select count(*) from candidates),'pantry',to_jsonb(pantry),'assumed_staples',case when p_assume_staples then jsonb_build_array('water','salt','black pepper') else '[]'::jsonb end,
 'matches',coalesce((select jsonb_agg(jsonb_build_object('recipe',record,'matched_count',matched,'required_count',total,'percent',percent,'match_tier',case when matched=total then 'ready' when 2*matched>=total then 'close' else 'shopping' end,'have',have,'missing',missing,'optional',optional,'used',used,'unused',array(select p from unnest(pantry) p where not(p=any(used)))) order by case when total=matched then 0 when 2*matched>=total then 1 else 2 end,missing_core,case when p_collection='all' then 0 else regional end,case when p_collection='all' then 0 else familiar end desc,total-matched,matched desc,cardinality(used) desc,record->>'name',id) from limited),'[]'::jsonb)) into result;
 if p_collection='everyday' and (result->>'count')::int=0 then
  result:=public.match_pro_pantry_recipes_v5(p_pantry,p_require_all,p_assume_staples,p_category,p_limit,'everyday_fallback')||jsonb_build_object('collection_fallback',true);
 end if;
 return result;
end;$function$
;
revoke execute on function public.pro_recipe_course_v12(text,text) from public, anon;
grant execute on function public.pro_recipe_course_v12(text,text) to authenticated;
revoke execute on function public.match_pro_pantry_recipes_v5(text[],boolean,boolean,text,integer,text) from public, anon;
grant execute on function public.match_pro_pantry_recipes_v5(text[],boolean,boolean,text,integer,text) to authenticated;

alter table public.happy_hour_offers add column if not exists venue_url text, add column if not exists phone text, add column if not exists source_scope text, add column if not exists closed_dates date[] default '{}'::date[];