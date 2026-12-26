-- Staging pilot: reviewed title/ingredient anchor list, original TableRec recipes, no automatic world-catalog fallback.
-- Original recipes are exposed only to the v2 client with correct attribution; older clients keep sourced recipes.
insert into public.pro_recipes(id,name,category,record) values
('tr-everyday-salsa-chicken-tacos','Salsa Chicken Tacos','Tex-Mex','{"id":"tr-everyday-salsa-chicken-tacos","name":"Salsa Chicken Tacos","category":"Tex-Mex","time_text":"25 min","servings_text":"4","ingredients":["1 lb boneless chicken breast","8 flour tortillas","1 cup salsa","1 cup shredded cheese","1 onion","2 cloves garlic","1 tbsp olive oil","1 tsp ground cumin","1/2 tsp salt","1 lime (optional)"],"steps":["Dice chicken and onion; mince garlic. Season chicken with cumin and salt.","Heat olive oil in a skillet over medium-high heat. Brown the chicken, then add onion and garlic and sauté until softened.","Stir in salsa and simmer until chicken is cooked through (165°F). Warm tortillas in a dry skillet.","Fill tortillas with salsa chicken and cheese. Finish with lime if available."],"source_kind":"table_rec_original","attribution":"TableRec original recipe · pilot collection","everyday":true}'::jsonb),
('tr-everyday-beef-tacos','Weeknight Beef Tacos','Tex-Mex','{"id":"tr-everyday-beef-tacos","name":"Weeknight Beef Tacos","category":"Tex-Mex","time_text":"20 min","servings_text":"4","ingredients":["1 lb ground beef","8 flour tortillas","1 onion","2 cloves garlic","1 tsp cumin","1 tsp chili powder","1 cup salsa","1 cup shredded cheese","1/2 tsp salt"],"steps":["Brown ground beef in a skillet over medium-high heat, breaking it up; cook to 160°F and drain excess fat.","Add diced onion and garlic, cumin, chili powder and salt. Cook until fragrant and onion is soft.","Stir in salsa and simmer 3 minutes. Warm tortillas and fill with beef and cheese."],"source_kind":"table_rec_original","attribution":"TableRec original recipe · pilot collection","everyday":true}'::jsonb),
('tr-everyday-chicken-quesadillas','Crispy Chicken Quesadillas','Tex-Mex','{"id":"tr-everyday-chicken-quesadillas","name":"Crispy Chicken Quesadillas","category":"Tex-Mex","time_text":"25 min","servings_text":"3","ingredients":["1 lb boneless chicken breast","6 flour tortillas","2 cups shredded cheese","1 onion","1 tbsp olive oil","1 tsp cumin","1/2 tsp salt","1/2 cup salsa"],"steps":["Cut chicken into small pieces and season with cumin and salt. Sauté in olive oil with sliced onion until chicken reaches 165°F.","Place cheese and cooked chicken on half of each tortilla; fold over.","Toast in a dry skillet over medium heat until golden and cheese melts, about 2–3 minutes each side. Cut into wedges and serve with salsa."],"source_kind":"table_rec_original","attribution":"TableRec original recipe · pilot collection","everyday":true}'::jsonb),
('tr-everyday-breakfast-tacos','Austin-Style Egg and Cheese Breakfast Tacos','Tex-Mex','{"id":"tr-everyday-breakfast-tacos","name":"Austin-Style Egg and Cheese Breakfast Tacos","category":"Tex-Mex","time_text":"15 min","servings_text":"2","ingredients":["4 eggs","4 flour tortillas","1/2 cup shredded cheese","1 tbsp butter","1/4 cup salsa","1/4 tsp salt","1/4 tsp black pepper"],"steps":["Whisk eggs with salt and black pepper.","Melt butter over medium-low heat, add eggs and stir gently until set and no liquid egg remains. Fold in cheese.","Warm tortillas, divide eggs among them and spoon salsa over each."],"source_kind":"table_rec_original","attribution":"TableRec original recipe · pilot collection","everyday":true}'::jsonb),
('tr-everyday-black-bean-quesadillas','Black Bean and Cheese Quesadillas','Tex-Mex','{"id":"tr-everyday-black-bean-quesadillas","name":"Black Bean and Cheese Quesadillas","category":"Tex-Mex","time_text":"15 min","servings_text":"2","ingredients":["1 can black beans","4 flour tortillas","1 cup shredded cheese","1/2 tsp cumin","1/2 cup salsa","1 tbsp olive oil"],"steps":["Drain beans and mash lightly with cumin and half the salsa.","Spread beans and cheese on two tortillas, top with remaining tortillas.","Heat oil in a skillet and toast each quesadilla until crisp and cheese melts; slice and serve with remaining salsa."],"source_kind":"table_rec_original","attribution":"TableRec original recipe · pilot collection","everyday":true}'::jsonb),
('tr-everyday-meat-sauce-pasta','Garlic Beef and Tomato Pasta','Italian-American','{"id":"tr-everyday-meat-sauce-pasta","name":"Garlic Beef and Tomato Pasta","category":"Italian-American","time_text":"30 min","servings_text":"4","ingredients":["12 oz pasta","1 lb ground beef","2 cups tomato sauce","1 onion","3 cloves garlic","1/2 cup Parmesan","1 tbsp olive oil","1 tsp salt","1/2 tsp black pepper","1 tsp dried oregano (optional)"],"steps":["Cook pasta until al dente in salted water; reserve a little cooking water and drain.","Brown beef in olive oil, breaking it up, until it reaches 160°F. Add diced onion and garlic and cook until soft.","Stir in tomato sauce, pepper and optional oregano. Simmer 10 minutes; add pasta and a splash of cooking water.","Toss with Parmesan and serve hot."],"source_kind":"table_rec_original","attribution":"TableRec original recipe · pilot collection","everyday":true}'::jsonb),
('tr-everyday-garlic-parmesan-pasta','Garlic Butter Parmesan Pasta','Italian-American','{"id":"tr-everyday-garlic-parmesan-pasta","name":"Garlic Butter Parmesan Pasta","category":"Italian-American","time_text":"20 min","servings_text":"3","ingredients":["12 oz pasta","3 tbsp butter","4 cloves garlic","3/4 cup Parmesan","1 tsp salt","1/2 tsp black pepper","1/4 tsp crushed red pepper (optional)"],"steps":["Cook pasta in salted water and reserve 1 cup cooking water before draining.","Melt butter over medium-low heat and gently cook sliced garlic until fragrant, without browning it.","Add pasta, Parmesan, pepper and a splash of cooking water. Toss vigorously until glossy; add more water as needed. Finish with optional red pepper."],"source_kind":"table_rec_original","attribution":"TableRec original recipe · pilot collection","everyday":true}'::jsonb),
('tr-everyday-chicken-alfredo','Creamy Garlic Chicken Alfredo','Italian-American','{"id":"tr-everyday-chicken-alfredo","name":"Creamy Garlic Chicken Alfredo","category":"Italian-American","time_text":"30 min","servings_text":"4","ingredients":["12 oz pasta","1 lb boneless chicken breast","1 cup heavy cream","3 cloves garlic","3/4 cup Parmesan","2 tbsp butter","1 tbsp olive oil","1 tsp salt","1/2 tsp black pepper"],"steps":["Cook pasta in salted water; reserve a small cup of cooking water.","Season chicken with salt and pepper; sear in olive oil until it reaches 165°F, then slice.","Melt butter in the same pan, add garlic, then cream and simmer gently. Stir in Parmesan off high heat.","Toss pasta and chicken in the sauce; loosen with reserved water if needed."],"source_kind":"table_rec_original","attribution":"TableRec original recipe · pilot collection","everyday":true}'::jsonb),
('tr-everyday-tomato-chickpea-curry','Tomato and Chickpea Curry','Indian-inspired','{"id":"tr-everyday-tomato-chickpea-curry","name":"Tomato and Chickpea Curry","category":"Indian-inspired","time_text":"25 min","servings_text":"3","ingredients":["2 cans chickpeas","2 tomatoes","1 onion","3 cloves garlic","1 tsp grated ginger","2 tsp garam masala","1 tsp cumin","2 tbsp olive oil","1/2 tsp salt","1/2 cup plain yogurt (optional)"],"steps":["Sauté diced onion in oil until golden. Add garlic, ginger, cumin and garam masala and stir for 30 seconds.","Add chopped tomatoes and salt; cook until they break down. Add drained chickpeas and a splash of water.","Simmer 10 minutes, mashing a few chickpeas to thicken. Stir in optional yogurt off heat."],"source_kind":"table_rec_original","attribution":"TableRec original recipe · pilot collection","everyday":true}'::jsonb),
('tr-everyday-tikka-rice','Creamy Chicken Tikka-Style Rice Bowls','Indian-inspired','{"id":"tr-everyday-tikka-rice","name":"Creamy Chicken Tikka-Style Rice Bowls","category":"Indian-inspired","time_text":"35 min","servings_text":"4","ingredients":["1 lb boneless chicken breast","1 cup rice","1 cup plain yogurt","1 onion","3 cloves garlic","1 tbsp grated ginger","2 tsp garam masala","1 tsp cumin","2 tomatoes","2 tbsp butter","1 tsp salt"],"steps":["Cook rice according to the package. Cut chicken into bite-size pieces and coat with half the yogurt and half the garam masala.","Melt butter in a skillet; cook diced onion until soft. Add garlic, ginger, cumin and remaining garam masala, then chopped tomatoes.","Simmer until tomatoes soften. Add chicken and cook through to 165°F, stirring occasionally.","Remove from high heat, stir in remaining yogurt gradually and serve over rice."],"source_kind":"table_rec_original","attribution":"TableRec original recipe · pilot collection","everyday":true}'::jsonb),
('tr-everyday-egg-fried-rice','Buttery Onion and Egg Fried Rice','East Asian-inspired','{"id":"tr-everyday-egg-fried-rice","name":"Buttery Onion and Egg Fried Rice","category":"East Asian-inspired","time_text":"20 min","servings_text":"2","ingredients":["2 cups cooked rice","3 eggs","1 onion","2 tbsp butter","1/2 tsp salt","1/2 tsp black pepper","1 tbsp soy sauce (optional)","1 clove garlic (optional)"],"steps":["Use refrigerated leftover rice that was stored safely, or freshly cooked rice spread out briefly to release steam.","Heat half the butter in a skillet. Scramble eggs until set, then transfer to a plate.","Add remaining butter and finely diced onion; cook until golden. Stir in rice and stir-fry until piping hot; add eggs, salt and pepper. Add optional garlic and soy sauce for more flavor."],"source_kind":"table_rec_original","attribution":"TableRec original recipe · pilot collection","everyday":true}'::jsonb),
('tr-everyday-chicken-fried-rice','Chicken and Egg Fried Rice','East Asian-inspired','{"id":"tr-everyday-chicken-fried-rice","name":"Chicken and Egg Fried Rice","category":"East Asian-inspired","time_text":"25 min","servings_text":"4","ingredients":["1 lb boneless chicken breast","3 cups cooked rice","3 eggs","1 onion","2 cloves garlic","2 tbsp soy sauce","2 tbsp vegetable oil","1/2 tsp black pepper"],"steps":["Dice chicken and onion. Heat half the oil, sauté chicken until it reaches 165°F, then transfer to a plate.","Scramble eggs until set; transfer to the same plate. Add remaining oil and sauté onion and garlic.","Add rice and stir-fry until piping hot. Return chicken and eggs, season with soy sauce and black pepper, and toss."],"source_kind":"table_rec_original","attribution":"TableRec original recipe · pilot collection","everyday":true}'::jsonb),
('tr-everyday-honey-garlic-chicken','Sticky Honey Garlic Chicken','American','{"id":"tr-everyday-honey-garlic-chicken","name":"Sticky Honey Garlic Chicken","category":"American","time_text":"25 min","servings_text":"3","ingredients":["1 lb boneless chicken breast","3 cloves garlic","3 tbsp honey","2 tbsp soy sauce","1 tbsp olive oil","1/2 tsp black pepper","1 tbsp lemon juice"],"steps":["Cut chicken into bite-size pieces and season with pepper. Sear in oil over medium-high heat until browned and cooked to 165°F.","Reduce heat and add minced garlic; stir 30 seconds. Add honey, soy sauce and lemon juice.","Simmer briefly until the sauce coats the chicken, tossing often to avoid burning."],"source_kind":"table_rec_original","attribution":"TableRec original recipe · pilot collection","everyday":true}'::jsonb),
('tr-everyday-lemon-salmon','Lemon Garlic Butter Salmon','American','{"id":"tr-everyday-lemon-salmon","name":"Lemon Garlic Butter Salmon","category":"American","time_text":"20 min","servings_text":"2","ingredients":["2 salmon fillets","2 tbsp butter","2 cloves garlic","1 lemon","1 tbsp olive oil","1/2 tsp salt","1/4 tsp black pepper"],"steps":["Pat salmon dry and season with salt and pepper.","Heat olive oil in a skillet, sear salmon skin-side down until crisp, then flip. Cook until the thickest part reaches 145°F.","Lower heat; add butter and garlic and spoon the melted butter over salmon. Squeeze lemon on top before serving."],"source_kind":"table_rec_original","attribution":"TableRec original recipe · pilot collection","everyday":true}'::jsonb),
('tr-everyday-garlic-shrimp-pasta','Garlic Lemon Shrimp Pasta','Italian-American','{"id":"tr-everyday-garlic-shrimp-pasta","name":"Garlic Lemon Shrimp Pasta","category":"Italian-American","time_text":"25 min","servings_text":"3","ingredients":["12 oz pasta","1 lb shrimp","3 tbsp butter","4 cloves garlic","1 lemon","1 tbsp olive oil","1/2 tsp salt","1/2 tsp black pepper","1/4 tsp crushed red pepper (optional)"],"steps":["Cook pasta in salted water; reserve a little cooking water.","Pat peeled shrimp dry. Heat oil, cook shrimp until firm and opaque, then remove from pan.","Melt butter and sauté garlic. Add lemon juice and pepper, then pasta and a splash of reserved water. Return shrimp and toss; add optional red pepper."],"source_kind":"table_rec_original","attribution":"TableRec original recipe · pilot collection","everyday":true}'::jsonb),
('tr-everyday-sloppy-joe','Smoky Skillet Sloppy Joes','American','{"id":"tr-everyday-sloppy-joe","name":"Smoky Skillet Sloppy Joes","category":"American","time_text":"25 min","servings_text":"4","ingredients":["1 lb ground beef","4 hamburger buns","1 onion","2 cloves garlic","1 cup tomato sauce","2 tbsp ketchup","1 tsp smoked paprika","1 tbsp brown sugar","1/2 tsp salt","1/2 tsp black pepper"],"steps":["Brown beef in a skillet to 160°F; drain excess fat.","Add diced onion and garlic and cook until soft. Stir in tomato sauce, ketchup, smoked paprika, sugar, salt and pepper.","Simmer uncovered until thick, about 10 minutes. Toast buns and spoon mixture onto them."],"source_kind":"table_rec_original","attribution":"TableRec original recipe · pilot collection","everyday":true}'::jsonb),
('tr-everyday-egg-potato-hash','Crispy Potato and Egg Breakfast Hash','American','{"id":"tr-everyday-egg-potato-hash","name":"Crispy Potato and Egg Breakfast Hash","category":"American","time_text":"25 min","servings_text":"2","ingredients":["2 potatoes","3 eggs","1 onion","2 tbsp olive oil","1/2 tsp smoked paprika","1/2 tsp salt","1/4 tsp black pepper"],"steps":["Dice potatoes small and cook in oil over medium heat, covered for the first 8 minutes, stirring occasionally.","Add diced onion, paprika, salt and pepper; uncover and cook until potatoes are tender and golden.","Make wells, crack eggs in and cover until whites and yolks are set. Serve immediately."],"source_kind":"table_rec_original","attribution":"TableRec original recipe · pilot collection","everyday":true}'::jsonb),
('tr-everyday-greek-chicken','Lemon Oregano Chicken Bowls','Mediterranean-inspired','{"id":"tr-everyday-greek-chicken","name":"Lemon Oregano Chicken Bowls","category":"Mediterranean-inspired","time_text":"30 min","servings_text":"3","ingredients":["1 lb boneless chicken breast","1 cup rice","1 lemon","3 cloves garlic","2 tbsp olive oil","1 tsp dried oregano","1/2 cup plain yogurt","1/2 tsp salt","1/4 tsp black pepper"],"steps":["Cook rice according to package directions.","Mix lemon juice, garlic, oil, oregano, salt and pepper. Coat sliced chicken, then sear until 165°F.","Divide rice and chicken into bowls. Spoon yogurt alongside and drizzle with the pan juices."],"source_kind":"table_rec_original","attribution":"TableRec original recipe · pilot collection","everyday":true}'::jsonb)
on conflict(id) do update set name=excluded.name,category=excluded.category,record=excluded.record;
CREATE OR REPLACE FUNCTION public.match_pro_pantry_recipes_v4(p_pantry text[], p_require_all boolean DEFAULT false, p_assume_staples boolean DEFAULT false, p_category text DEFAULT NULL::text, p_limit integer DEFAULT 20, p_collection text DEFAULT 'everyday'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare pantry text[]; available text[]; result jsonb;
begin
 if auth.uid() is null or coalesce(auth.jwt()->>'is_anonymous','false')='true' or not coalesce(public.has_tablerec_pro(),false) then raise exception 'Pro required' using errcode='42501';end if;
 if p_collection is null or p_collection not in ('everyday','all','everyday_fallback','everyday_v2') then raise exception 'Invalid recipe collection';end if;
 if p_pantry is null or cardinality(p_pantry)<1 or cardinality(p_pantry)>40 or p_limit is null or p_limit<1 or p_limit>30 or length(coalesce(p_category,''))>100
 or exists(select 1 from unnest(p_pantry) p where p is null or length(trim(p))<2 or length(p)>60 or trim(p) !~ '[A-Za-z]') then raise exception 'Enter 1 to 40 ingredients, each 2 to 60 characters';end if;
 select array_agg(distinct public.pro_ingredient_normalize(p)) into pantry from unnest(p_pantry) p;
 available:=pantry||case when p_assume_staples then array['water','salt','black pepper'] else '{}'::text[] end;
 with curated(id,anchors,is_original) as (values
('wb-59ca03dcc3e1b85c33cd',ARRAY['steak','bell pepper'],false),
('usda-myplate-red-bean-quesadilla',ARRAY['red bean','tortillas'],false),
('usda-myplate-simple-fish-tacos',ARRAY['fish','tortillas'],false),
('wb-e16e48caabeed787529a',ARRAY['cheese','tortillas'],false),
('wb-e13ca917ae1920476d41',ARRAY['tortillas','chile'],false),
('wb-39970b70a09265d40905',ARRAY['salmon'],false),
('wb-9eaa3d7592f4b77a864d',ARRAY['chicken','pasta'],false),
('wb-0db2b99fea2f7252375c',ARRAY['chicken','parmesan'],false),
('wb-5882074a9a881e09dbc0',ARRAY['shrimp','pasta'],false),
('wb-a9a74bad8fbfb589b2f8',ARRAY['chicken','pasta'],false),
('wb-38c94cb0e9b66ff96321',ARRAY['sausage','spaghetti'],false),
('wb-991c40ebeea31210c97c',ARRAY['spaghetti','garlic'],false),
('wb-943d6db1651da5d80f9a',ARRAY['macaroni','cheese'],false),
('wb-8eeafa05e62447519c06',ARRAY['chicken','tandoori masala'],false),
('wb-974ad6f5f0090a7097f0',ARRAY['chickpea','curry powder'],false),
('wb-8cb5431ccf53137af057',ARRAY['chicken','rice','ginger'],false),
('wb-dae9155dc5562909f361',ARRAY['cabbage','rice'],false),
('wb-abc432b1efdfd6de2286',ARRAY['beef','soy sauce'],false),
('wb-d4b09798bc3f89cc60a4',ARRAY['chicken','basil'],false),
('wb-508093f6faf54138f87c',ARRAY['chicken','peanut'],false),
('wb-12688731fc7a51c5b809',ARRAY['chicken','curry'],false),
('wb-f0b5c1d75b6e16ab60d8',ARRAY['chicken','lemon'],false),
('wb-f8f0d83d8418aacbaa3b',ARRAY['chicken','pita'],false),
('wb-ae82ae8910b2a86eca28',ARRAY['cucumber','tomato','feta'],false),
('wb-477a6028b310b0392b8d',ARRAY['pork chop','apple'],false),
('wb-ec0029e49f0016739869',ARRAY['beef roast','potato'],false),
('wb-a083213d802939b32c59',ARRAY['ground beef','bread'],false),
('wb-db8bee12c46522f2e04c',ARRAY['pork shoulder'],false),
('wb-b02a1f9bc6da074ac877',ARRAY['chicken','noodle'],false),
('wb-b8dcc0a5d6d5424265d9',ARRAY['banana','walnut'],false),
('wb-a782d2648007baf6fbd3',ARRAY['chocolate chip','flour'],false),
('tr-everyday-salsa-chicken-tacos',ARRAY['chicken','tortillas'],true),
('tr-everyday-beef-tacos',ARRAY['ground beef','tortillas'],true),
('tr-everyday-chicken-quesadillas',ARRAY['chicken','tortillas','cheese'],true),
('tr-everyday-breakfast-tacos',ARRAY['egg','tortillas'],true),
('tr-everyday-black-bean-quesadillas',ARRAY['black bean','tortillas','cheese'],true),
('tr-everyday-meat-sauce-pasta',ARRAY['ground beef','pasta'],true),
('tr-everyday-garlic-parmesan-pasta',ARRAY['pasta','garlic'],true),
('tr-everyday-chicken-alfredo',ARRAY['chicken','pasta'],true),
('tr-everyday-tomato-chickpea-curry',ARRAY['chickpea','tomato'],true),
('tr-everyday-tikka-rice',ARRAY['chicken','rice','garam masala'],true),
('tr-everyday-egg-fried-rice',ARRAY['rice','egg'],true),
('tr-everyday-chicken-fried-rice',ARRAY['chicken','rice','egg'],true),
('tr-everyday-honey-garlic-chicken',ARRAY['chicken','honey'],true),
('tr-everyday-lemon-salmon',ARRAY['salmon','lemon'],true),
('tr-everyday-garlic-shrimp-pasta',ARRAY['shrimp','pasta'],true),
('tr-everyday-sloppy-joe',ARRAY['ground beef','hamburger bun'],true),
('tr-everyday-egg-potato-hash',ARRAY['potato','egg'],true),
('tr-everyday-greek-chicken',ARRAY['chicken','rice','lemon'],true)
 ), raw_lines as materialized (
  select r.id,r.record,i.line,i.ord,public.pro_ingredient_normalize(i.line) as normalized
  from public.pro_recipes r left join curated c on c.id=r.id cross join lateral jsonb_array_elements_text(r.record->'ingredients') with ordinality i(line,ord)
  where (p_category is null or r.category=p_category)
    and ((p_collection='all' and not coalesce(c.is_original,false)) or (p_collection<>'all' and c.id is not null
      and (p_collection='everyday_v2' or not c.is_original)
      and not exists(select 1 from unnest(c.anchors) a where not exists(
        select 1 from unnest(pantry) p where public.pro_ingredient_name_matches(p,a)
          or (a='pasta' and p in ('spaghetti','penne','fettuccine','linguine','rigatoni','macaroni','noodles'))
          or (a='tortillas' and p in ('tortilla','flour tortilla','corn tortilla','flour tortillas','corn tortillas'))
      ))))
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
   from ranked where (p_collection='all' or (total-matched<=4 and 2*matched>=total)) and cardinality(used)>0 and (not coalesce(p_require_all,false) or cardinality(used)=cardinality(pantry))
 ), limited as (
  select * from candidates order by total-matched,matched desc,familiar desc,cardinality(used) desc,record->>'name',id limit p_limit
 ) select jsonb_build_object('collection',case when p_collection='everyday_fallback' then 'everyday' else p_collection end,'count',(select count(*) from candidates),'pantry',to_jsonb(pantry),'assumed_staples',case when p_assume_staples then jsonb_build_array('water','salt','black pepper') else '[]'::jsonb end,
 'matches',coalesce((select jsonb_agg(jsonb_build_object('recipe',record,'matched_count',matched,'required_count',total,'percent',percent,'match_tier',case when matched=total then 'ready' when 2*matched>=total then 'close' else 'shopping' end,'have',have,'missing',missing,'optional',optional,'used',used,'unused',array(select p from unnest(pantry) p where not(p=any(used)))) order by total-matched,matched desc,familiar desc,cardinality(used) desc,record->>'name',id) from limited),'[]'::jsonb)) into result;
 return result;
end;$function$;
