-- Individually reviewed recipes from the federal MyPlate Kitchen pages.
with reviewed(slug,name,category,servings,minutes,ingredients,steps) as (values
 ('scalloped-potatoes','Scalloped Potatoes','Potato','4','35 minutes',
  array['6 cups potatoes','2 tablespoons margarine','1 cup sliced onions','3 tablespoons flour','1/4 teaspoon black pepper','2 cups whole milk'],
  array['Wash your hands. Scrub, peel and thinly slice the potatoes.',
        'Melt half the margarine in a deep skillet. Take it off the heat and layer in half the potatoes, then the onion and half the flour and pepper.',
        'Add the rest of the potatoes, flour and pepper, and dot with the remaining margarine.',
        'Pour in the milk, bring to a boil, then cover and simmer over medium-low heat until tender, about 15 minutes.']),
 ('mediterranean-chicken-and-white-bean-salad','Mediterranean Chicken and White Bean Salad','Chicken','4','20 minutes',
  array['1 cup cooked skinless chicken, diced','1 can low-sodium white beans (15.5 oz), drained and rinsed','1 cucumber, peeled and diced','1/4 red or white onion, chopped','2 tablespoons vegetable oil','1/4 cup lemon juice','1 tablespoon dried basil or parsley leaves','1/4 teaspoon salt','1/4 teaspoon black pepper'],
  array['Combine the prepared ingredients in a bowl and toss gently.',
        'Serve immediately, or cover and refrigerate for up to two days.']),
 ('chicken-salad-and-peach-sandwich','Chicken Salad and Peach Sandwich','Chicken','2','5 minutes',
  array['4 slices whole-grain bread','1/2 cup cooked chicken, diced','1/2 cup canned sliced peaches, drained and diced','1 celery stalk','1/2 cup apples','1 small onion','1 1/2 tablespoons nonfat mayonnaise','1 tablespoon chopped walnuts'],
  array['Chop the celery, apples and onion. Stir them together with the chicken, peaches, walnuts and mayonnaise.',
        'Divide the filling between two slices of bread and close the sandwiches with the remaining slices.']),
 ('red-bean-quesadilla','Red Bean Quesadilla','Bean','4','40 minutes',
  array['1 can low-sodium red kidney beans (15.5 oz), drained and rinsed','Garlic powder or dry herbs (optional)','1 cup frozen spinach, thawed and squeezed dry','1/2 cup shredded Monterey Jack or Cheddar cheese','1 sliced avocado (optional)','4 whole-wheat tortillas (8-inch)'],
  array['Coarsely mash the beans with a fork and season if desired.',
        'Divide the beans, spinach, cheese and optional avocado between two tortillas. Top each with a second tortilla and press lightly.',
        'Warm a nonstick skillet over medium heat. Brown each quesadilla for 1–2 minutes per side, then quarter and serve warm.']),
 ('citrus-chicken','Citrus Chicken','Chicken','4','80 minutes',
  array['4 bone-in chicken thighs (6 oz each)','2 teaspoons dried oregano','1 teaspoon ground cumin','2 tablespoons fresh lime juice','1/2 teaspoon kosher salt','1/4 teaspoon black pepper','1 orange, sliced (optional)'],
  array['Heat the oven to 425°F and trim excess fat from the thighs.',
        'Coat the thighs with oregano, cumin, lime juice, salt and pepper. Bake in a pan for about an hour, until browned and cooked through. Check that the internal temperature reaches 165°F.',
        'Serve promptly with orange slices if desired.']),
 ('tasty-chicken-and-veggie-packets','Tasty Chicken and Veggie Packets','Chicken','4','About 20 minutes in the oven',
  array['4 boneless skinless chicken breasts','1/4 red onion, cut into thin strips','1 carrot, cut into thin strips','1 red bell pepper, cut into thin strips','1 celery stalk, cut into thin strips','1/2 zucchini, cut into thin strips','1 minced garlic clove','2 tablespoons chopped fresh basil','2 teaspoons olive oil','4 teaspoons fresh lemon juice','Salt (optional)','Pepper (optional)','Fresh thyme (optional)','Chopped parsley (optional)','Minced ginger (optional)'],
  array['Wash your hands and heat the oven to 400°F. Place one breast on each of four large sheets of foil or parchment.',
        'Divide the vegetables and seasonings among the sheets, then add 1/2 teaspoon oil and 1 teaspoon lemon juice to each.',
        'Fold and tightly crimp each packet. Transfer to a baking sheet and bake until the chicken reaches 165°F, about 20 minutes.']),
 ('lentil-minestrone','Lentil Minestrone','Soup','6','About 80 minutes',
  array['1 tablespoon olive oil or vegetable oil','1 chopped onion','2 minced garlic cloves','3 diced carrots','1 diced celery stalk','1 peeled and diced sweet potato','1 diced zucchini or 1 cup frozen zucchini','2 cups canned no-salt-added diced tomatoes or fresh tomatoes','1/2 cup brown or red lentils','8 cups water','1 cube low-sodium chicken bouillon','4 cups chopped kale'],
  array['Warm the oil in a soup pot over medium-high heat. Cook the onion and garlic until golden, about 7 minutes.',
        'Add the carrots, celery, sweet potato and zucchini. Cook about 10 minutes to soften them slightly.',
        'Add tomatoes, lentils, water and bouillon. Bring to a boil, cover and simmer on low for 40 minutes.',
        'Stir in the kale and cook 20 minutes more. Serve or refrigerate covered for up to three days.']),
 ('simple-fish-tacos','Simple Fish Tacos','Fish','6','Fish cooks in 4–5 minutes',
  array['1/2 cup fat-free sour cream','1/4 cup fat-free mayonnaise','1/2 cup chopped fresh cilantro','1/2 packet taco seasoning, divided','1 pound cod or other white fish, cut into 1-inch pieces','1 tablespoon olive oil or cooking oil','2 tablespoons lemon juice','12 warmed 6-inch corn tortillas','2 cups shredded red and green cabbage','2 cups diced tomatoes','Lime wedges (optional)','Taco sauce (optional)'],
  array['Wash your hands. Mix the sour cream, mayonnaise and cilantro with a portion of the taco seasoning.',
        'Toss the fish with the oil, lemon juice and remaining seasoning. Stir in a skillet over medium-high heat for 4–5 minutes, until the fish flakes easily.',
        'Divide the fish among the warm tortillas and add cabbage, tomatoes and cilantro cream. Serve with lime and taco sauce if desired.'])
), candidates as (
 select *, 'usda-myplate-'||slug as id,
        'https://myplate.food/recipes/'||slug as source_url,
        'https://myplate-stg.kwaps.platform.usda.gov/recipes/'||slug as original_source_url,
        regexp_replace(lower(name),'[^a-z0-9]+','','g') as title_key
 from reviewed
)
insert into public.pro_recipes (id,name,category,record)
select c.id,c.name,c.category,jsonb_build_object(
 'id',c.id,'name',c.name,'category',c.category,'servings_text',c.servings,'time_text',c.minutes,
 'ingredients',c.ingredients,'steps',c.steps,'source_url',c.source_url,'original_source_url',c.original_source_url,
 'attribution',case when c.slug='tasty-chicken-and-veggie-packets' then 'USDA MyPlate Kitchen · Food and Nutrition Information Center' when c.slug='simple-fish-tacos' then 'USDA MyPlate Kitchen · Centers for Disease Control and Prevention' else 'USDA MyPlate Kitchen · Center for Nutrition Policy and Promotion' end,
 'source_kind','public_recipe_reference','everyday',true,
 'notes',jsonb_build_array('TableRec summary of the USDA recipe. Follow the linked source for preparation details.')
)
from candidates c
where not exists (
 select 1 from public.pro_recipes r
 where regexp_replace(lower(r.name),'[^a-z0-9]+','','g')=c.title_key
    or regexp_replace(lower(coalesce(r.record->>'source_url','')),'[?#].*$','') ~
       ('/recipes/(supplemental-nutrition-assistance-program-snap/)?'||c.slug||'/?$')
)
on conflict (id) do nothing;
