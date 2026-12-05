-- Stage with pantry-ranking-v4.sql. Existing catalog rows remain intact.
-- New records summarize factual ingredients and methods from USDA Team Nutrition.
with additions(id,name,category,slug,credit,minutes,ingredients,steps) as (values
 ('usda-team-nutrition-chicken-curry-casserole','Chicken Curry Casserole','Chicken',
  'ChickenCurryCasserole','Garfield Elementary School · USDA Team Nutrition','80 minutes',
  array['1 cup dry long-grain brown rice','2 ½ cups water','1 tablespoon canola oil','¼ cup low-sodium chicken broth','¾ cup celery','1 cup diced onion','1 ¼ cups peeled, shredded carrots','1 ½ teaspoons curry powder','1 teaspoon garlic powder','½ teaspoon black pepper','¾ teaspoon salt','½ cup plain low-fat yogurt','12 oz cooked fajita chicken strips, diced'],
  array['Heat the oven to 400°F. Bring the rice and water to a boil, cover, and cook over low heat until the water is absorbed, 30–40 minutes. Fluff the rice.',
        'Warm the oil and broth over medium heat for 2–3 minutes. Add celery, onion and carrots. Cook until tender, 5–7 minutes.',
        'Stir the spices and salt into the yogurt. Toss with the rice, vegetables and chicken.',
        'Spread in a 9-inch square nonstick pan. Bake uncovered for about 15 minutes, until the center reaches 165°F for at least 15 seconds. Serve hot.']),
 ('usda-team-nutrition-chicken-alfredo','Chicken Alfredo With a Twist','Chicken',
  'ChickenAlfredoWithaTwist','Van Buren Middle School · USDA Team Nutrition','30 minutes',
  array['10 oz dry whole-wheat rotini pasta','2 quarts water','Two 10 ¾ oz cans low-fat reduced-sodium cream of chicken soup','1 ⅓ cups fat-free half-and-half','¼ teaspoon ground white pepper','⅛ teaspoon garlic powder','⅓ cup grated Parmesan cheese','12 oz cooked diced chicken'],
  array['Boil the pasta in the water for 8–10 minutes, until tender. Drain it.',
        'Combine the soup, half-and-half, white pepper, garlic powder, Parmesan and cooked chicken. Stir frequently over medium heat until the sauce holds 165°F for at least 15 seconds.',
        'Toss the pasta with the hot sauce just before serving.']),
 ('usda-team-nutrition-green-fried-rice','Stir-Fried Green Rice, Eggs and Turkey Ham','Rice',
  'Stir-FryGreenRiceEggsandHam','McDougle Elementary and Culbreth Middle School · USDA Team Nutrition','80 minutes',
  array['1 ¾ cups dry long-grain brown rice','4 ½ cups water, plus 1 tablespoon','⅓ teaspoon salt','¾ cup thawed frozen chopped spinach','6 large eggs','1 tablespoon vegetable oil','½ cup diced extra-lean turkey ham','¼ cup diced green onions','1 teaspoon sesame oil','1 teaspoon low-sodium soy sauce','Nonstick cooking spray'],
  array['Bring the rice and 4 ½ cups water to a boil. Cover and cook on low for 30–40 minutes, until the water is absorbed. Fluff and stir in the salt.',
        'Squeeze the thawed spinach dry. Beat the eggs with the remaining tablespoon of water.',
        'Coat a nonstick skillet with spray and cook half the eggs. Set that portion aside and chop it when cool.',
        'Heat vegetable oil on high and brown the diced turkey ham for about 2 minutes. Reduce to medium heat, stir in the cooked rice, then add the remaining beaten eggs. Stir until the eggs are fully cooked, about 5 minutes.',
        'Mix in green onions, spinach, chopped eggs, sesame oil and soy sauce. Heat through and serve hot.'])
)
insert into public.pro_recipes (id,name,category,record)
select id,name,category,jsonb_build_object(
 'id',id,'name',name,'category',category,'servings_text','6','time_text',minutes,
 'ingredients',ingredients,'steps',steps,'attribution',credit,
 'source_url','https://www.fna.usda.gov/sites/default/files/resource-files/'||slug||'CACFPhomerecipe.pdf',
 'source_kind','public_recipe_reference',
 'notes',jsonb_build_array('TableRec summary of the published recipe. The linked recipe has the complete preparation and serving details.')
)
from additions
on conflict (id) do nothing;
