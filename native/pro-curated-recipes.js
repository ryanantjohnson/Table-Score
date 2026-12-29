/* TableRec pilot: deliberately small, human-reviewed published recipe index.
   Ingredient names are factual search metadata; the publisher hosts measured
   ingredients, instructions and photos. No generated recipes or remote requests. */
(function(root){
'use strict';
const rows=[
['chicken-rice-casserole','Cheesy Chicken, Broccoli & Rice Casserole','bakes','cheesy-chicken-vegetable-rice-casserole',70,6,'chicken breast|rice|broccoli|cheddar','chicken breast|rice|water|salt|black pepper|olive oil|onion|carrot|butter|flour|chicken broth|milk|smoked paprika|garlic powder|onion powder|broccoli|cheddar|cooking spray'],
['enchiladas','Chicken Enchiladas','bakes','chicken-enchiladas',50,4,'cooked chicken|flour tortillas|enchilada sauce|mexican cheese blend','enchilada sauce|cooked chicken|cumin|garlic powder|salt|green chiles|flour tortillas|mexican cheese blend'],
['fajitas','Sheet-Pan Chicken Fajitas','entrees','oven-fajitas',55,4,'chicken breast|bell pepper|onion|tortillas','chili powder|paprika|onion powder|garlic powder|cumin|cayenne pepper|sugar|salt|onion|bell pepper|chicken breast|cooking oil|lime|tortillas'],
['fried-rice','Chicken Fried Rice','onepot','chicken-fried-rice',35,4,'chicken breast|rice|egg|peas','garlic|ginger|green onion|carrot|bell pepper|peas|chicken breast|egg|cooking oil|toasted sesame oil|soy sauce|rice'],
['stroganoff','Beef Stroganoff','pasta','beef-stroganoff',30,4,'ground beef|mushroom|egg noodles|sour cream','garlic|butter|ground beef|mushroom|black pepper|beef broth|worcestershire sauce|dijon mustard|egg noodles|sour cream'],
['pot-pie','Chicken Pot Pie','bakes','chicken-pot-pie',90,8,'chicken breast|mixed vegetables|flour|butter','flour|butter|water|chicken breast|cooking oil|onion|chicken broth|milk|thyme|rubbed sage|black pepper|salt|mixed vegetables'],
['chicken-parm','Chicken Parmesan','entrees','chicken-parmesan',22,4,'chicken breast|breadcrumbs|marinara sauce|mozzarella','chicken breast|breadcrumbs|parmesan|garlic powder|italian seasoning|salt|black pepper|egg|flour|cooking oil|marinara sauce|mozzarella'],
['baked-ziti','Baked Ziti','bakes','classic-baked-ziti',65,8,'italian sausage|ziti|ricotta|mozzarella','italian sausage|onion|tomato paste|crushed tomatoes|italian seasoning|water|ziti|salt|ricotta|italian cheese blend|black pepper|mozzarella'],
['meatloaf','Classic Meatloaf','entrees','classic-homemade-meatloaf',0,0,'ground beef|breadcrumbs|egg|ketchup','onion|egg|worcestershire sauce|italian seasoning|garlic powder|salt|black pepper|ground beef|breadcrumbs|milk|ketchup|brown sugar|yellow mustard'],
['butter-chicken','Butter Chicken','entrees','butter-chicken',95,4,'chicken breast|greek yogurt|tomato sauce|heavy cream','chicken breast|greek yogurt|lemon juice|ginger|garlic|garam masala|smoked paprika|turmeric|salt|cooking oil|butter|onion|cumin|tomato sauce|water|heavy cream'],
['quiche','Spinach & Mushroom Crustless Quiche','bakes','easy-crustless-quiche',65,6,'egg|spinach|mushroom|feta','spinach|mushroom|garlic|salt|cooking oil|feta|egg|parmesan|black pepper|milk|mozzarella'],
['orzo','Creamy Chicken & Orzo Skillet','onepot','creamy-chicken-and-orzo-skillet',45,4,'chicken thighs|orzo|heavy cream|parmesan','paprika|oregano|thyme|garlic powder|onion powder|salt|black pepper|chicken thighs|cooking oil|onion|garlic|orzo|vegetable broth|heavy cream|butter|parmesan'],
['chicken-rice','One-Pot Chicken & Rice','onepot','one-pot-chicken-and-rice',50,4,'chicken thighs|rice|onion|vegetable broth','paprika|oregano|thyme|garlic powder|onion powder|salt|black pepper|chicken thighs|cooking oil|onion|rice|vegetable broth'],
['chili','Classic Beef & Bean Chili','soups','basic-chili',50,6,'ground beef|kidney beans|black beans|diced tomatoes','olive oil|onion|garlic|ground beef|kidney beans|black beans|diced tomatoes|tomato paste|water|chili powder|cumin|cayenne pepper|garlic powder|onion powder|brown sugar|salt|black pepper'],
['chicken-soup','Homemade Chicken Noodle Soup','soups','chicken-noodle-soup',105,8,'chicken breast|egg noodles|carrot|celery','onion|garlic|carrot|celery|parsley|olive oil|basil|thyme|bay leaf|black pepper|salt|chicken breast|chicken broth|egg noodles'],
["stuffed-peppers","Italian Sausage Stuffed Bell Peppers","bakes","stuffed-bell-peppers",65,6,"bell pepper|italian sausage|rice|mozzarella","bell pepper|cooking oil|salt|black pepper|italian sausage|onion|garlic|italian seasoning|garlic powder|marinara sauce|rice|chicken broth|mozzarella"],
["chicken-alfredo","Creamy Chicken Alfredo","pasta","chicken-alfredo",40,4,"chicken breast|fettuccine|heavy cream|parmesan","chicken breast|italian seasoning|cooking oil|butter|garlic|heavy cream|parmesan|salt|black pepper|fettuccine"],
["cajun-sausage-rice","Cajun Sausage & Rice Skillet","onepot","cajun-sausage-and-rice-skillet",45,4,"andouille sausage|rice|bell pepper|fire roasted diced tomatoes","andouille sausage|cooking oil|bell pepper|smoked paprika|oregano|thyme|garlic powder|onion powder|cayenne pepper|black pepper|fire roasted diced tomatoes|rice|chicken broth|green onion"],
["sausage-white-bean","Italian Sausage & White Bean Skillet","onepot","italian-sausage-white-bean-skillet",25,4,"italian sausage|cannellini beans|spinach","italian sausage|olive oil|cannellini beans|spinach|black pepper"],
["vegetarian-shepherd-pie","Vegetarian Shepherd’s Pie","bakes","vegetarian-shepherds-pie",55,6,"mushroom|mashed potatoes|carrot|peas","garlic|onion|olive oil|carrot|celery|mushroom|salt|thyme|smoked paprika|black pepper|tomato paste|flour|vegetable broth|peas|mashed potatoes"],
['mashed-potatoes','Creamy Mashed Potatoes','sides','mashed-potatoes',0,0,'potato|butter|milk','potato|butter|milk|salt|black pepper|water'],
['spinach-dip','Spinach Artichoke Dip','appetizers','double-spinach-artichoke-dip',60,6,'spinach|artichoke hearts|cream cheese|mozzarella','spinach|artichoke hearts|mozzarella|parmesan|red pepper flakes|butter|garlic|cream cheese|sour cream|mayonnaise|hot sauce'],
['cookies','Chocolate Chip Cookies','desserts','chocolate-chip-cookies',0,0,'flour|butter|egg|chocolate chips','butter|sugar|brown sugar|egg|vanilla extract|flour|baking soda|salt|chocolate chips']
];
const aliases={ 'penne pasta':'penne','russet potato':'potato','canned diced tomatoes':'diced tomatoes','canned black beans':'black beans','canned kidney beans':'kidney beans','canned pinto beans':'pinto beans', 'andouille':'andouille sausage','canned cannellini beans':'cannellini beans','canned white kidney beans':'cannellini beans','fettuccine pasta':'fettuccine','long grain white rice':'rice','fire roasted tomatoes':'fire roasted diced tomatoes','fire roasted diced tomato':'fire roasted diced tomatoes','button mushrooms':'mushroom','prepared mashed potatoes':'mashed potatoes','yellow onions':'onion',
 eggs:'egg',onions:'onion','yellow onion':'onion','green onions':'green onion',carrots:'carrot',potatoes:'potato','russet potatoes':'potato',mushrooms:'mushroom','bell peppers':'bell pepper','red bell pepper':'bell pepper','green bell pepper':'bell pepper','yellow bell pepper':'bell pepper','chicken breasts':'chicken breast','chicken thigh':'chicken thighs','all purpose flour':'flour','white rice':'rice','jasmine rice':'rice','basmati rice':'rice','cooked rice':'rice','whole milk':'milk','cheddar cheese':'cheddar','shredded cheddar':'cheddar','mozzarella cheese':'mozzarella','shredded mozzarella':'mozzarella','parmesan cheese':'parmesan','shredded parmesan':'parmesan','grated parmesan':'parmesan','frozen broccoli':'broccoli','frozen peas':'peas','frozen spinach':'spinach','frozen mixed vegetables':'mixed vegetables','chicken stock':'chicken broth','beef stock':'beef broth','vegetable stock':'vegetable broth','granulated sugar':'sugar','white sugar':'sugar','vanilla':'vanilla extract','marinara':'marinara sauce','mayo':'mayonnaise','tortilla':'tortillas','flour tortilla':'flour tortillas','mexican blend cheese':'mexican cheese blend','mexican blend':'mexican cheese blend','italian blend cheese':'italian cheese blend','crushed red pepper':'red pepper flakes','pepper':'black pepper'
};
const clean=s=>String(s).toLowerCase().replace(/[-–]/g,' ').replace(/\s+/g,' ').trim();
const canonical=s=>aliases[clean(s)]||clean(s);
const meals=new Set(['entrees','bakes','onepot','pasta','soups','texmex']);
const titles={texmex:'Tex-Mex & tortilla dishes',entrees:'Entrée',bakes:'Casseroles & oven bakes',onepot:'Skillet & one-pot meal',pasta:'Pasta',soups:'Soups & stews',breakfast:'Breakfast',sides:'Side',appetizers:'Appetizer',desserts:'Dessert'};
const catalog=rows.map(([id,name,course,slug,time,servings,core,ingredients])=>({
 id:'curated-'+id,name,course,category:titles[course],source_kind:'public_recipe_reference',source_url:'https://www.budgetbytes.com/'+slug+'/',attribution:'Published by Budget Bytes',time_text:time?time+' min':'',servings_text:servings?String(servings):'',core:core.split('|'),ingredients:ingredients.split('|'),steps:[],
 notes:['Use the original recipe for exact quantities, required ingredient forms, preparation and directions.']
}));
// Original, measured TableRec recipes; not claimed to be kitchen-tested.
// Each is a distinct dish with explicit quantities and a reproducible method.
const originals=[
['smoky-chicken','Smoky Paprika Chicken with Roasted Potatoes','entrees',45,4,'chicken breast|potato|smoked paprika','chicken breast|potato|olive oil|smoked paprika|garlic|salt|black pepper',[
 'Heat oven to 425°F. Cut 1½ lb potatoes into 1-inch pieces; toss with 1 tbsp oil, ½ tsp salt and ½ tsp paprika. Roast 20 minutes.',
 'Rub 1½ lb chicken breasts with 1 tbsp oil, 2 minced garlic cloves, 1 tsp smoked paprika, ½ tsp salt and ¼ tsp pepper. Add to pan.',
 'Roast 18–25 minutes more, until chicken reaches 165°F internally and potatoes are tender. Rest chicken 5 minutes.']],
['cream-chicken','Garlic Parmesan Chicken with Broccoli','entrees',30,4,'chicken breast|broccoli|heavy cream|parmesan','chicken breast|broccoli|heavy cream|parmesan|butter|garlic|salt|black pepper',[
 'Cut 1½ lb chicken breast into cutlets; season with ½ tsp salt and ¼ tsp pepper. Sear in 2 tbsp butter 4–6 minutes per side until 165°F; set aside.',
 'Steam 3 cups broccoli until crisp-tender. In the skillet, sauté 3 minced garlic cloves for 30 seconds; add ¾ cup cream and simmer 3 minutes.',
 'Stir in ½ cup grated Parmesan off the heat. Return chicken and serve with broccoli and sauce.']],
['beef-patties','Salisbury-Style Beef Steaks & Onion Gravy','entrees',35,4,'ground beef|egg|breadcrumbs|onion','ground beef|egg|breadcrumbs|onion|worcestershire sauce|butter|chicken broth|salt|black pepper',[
 'Mix 1 lb ground beef, 1 egg, ⅓ cup breadcrumbs, 1 tsp Worcestershire, ½ tsp salt and ¼ tsp pepper. Shape 4 oval patties.',
 'Brown in 1 tbsp butter 4 minutes per side; remove. Cook 1 sliced onion in 1 tbsp butter until deeply golden.',
 'Add 1 cup broth and 1 tsp Worcestershire; simmer 5 minutes. Return patties and simmer until 160°F inside.']],
['stuffed-peppers-beef','Cheddar Beef & Rice Stuffed Peppers','entrees',55,4,'ground beef|bell pepper|rice|cheddar','ground beef|bell pepper|rice|cheddar|onion|diced tomatoes|garlic|olive oil|salt|black pepper',[
 'Heat oven to 375°F. Halve and seed 4 bell peppers. Cook ½ cup dry rice according to package.',
 'Sauté 1 diced onion and 2 minced garlic cloves in 1 tbsp oil. Brown 1 lb beef to 160°F; drain. Add 1 can (14.5 oz) diced tomatoes, cooked rice, ½ tsp salt and pepper.',
 'Fill peppers, top with 1 cup cheddar, cover and bake 25 minutes; uncover and bake 10 minutes.']],
['chicken-taco-bowls','Smoky Chicken & Black Bean Rice Bowls','entrees',35,4,'chicken breast|black beans|rice|bell pepper','chicken breast|black beans|rice|bell pepper|onion|smoked paprika|garlic|olive oil|cheddar|salt|black pepper',[
 'Cook 1 cup dry rice. Dice 1½ lb chicken and season with 2 tsp paprika, ½ tsp salt and ¼ tsp pepper.',
 'Heat 1 tbsp oil; cook 1 sliced pepper and 1 sliced onion 5 minutes. Add chicken and 2 minced garlic cloves; sauté until chicken reaches 165°F.',
 'Warm 1 drained 15 oz can black beans. Divide rice, beans and chicken among four bowls; top with ½ cup cheddar.']],
['crispy-parm-cutlets','Crispy Parmesan Chicken Cutlets','entrees',30,4,'chicken breast|egg|breadcrumbs|parmesan','chicken breast|egg|breadcrumbs|parmesan|italian seasoning|olive oil|salt|black pepper',[
 'Pound 1½ lb chicken cutlets to ½ inch. Beat 2 eggs in a bowl. Combine 1 cup breadcrumbs, ½ cup Parmesan, 1 tsp Italian seasoning, ½ tsp salt and pepper.',
 'Dip chicken in eggs and crumbs, pressing firmly. Heat 3 tbsp oil in a skillet over medium heat.',
 'Cook in batches 4–6 minutes per side, until golden and internal temperature is 165°F.']],
['beef-potato-bake','Beef, Cheddar & Potato Cottage Pie','bakes',55,4,'ground beef|potato|cheddar','ground beef|potato|cheddar|onion|diced tomatoes|milk|butter|worcestershire sauce|salt|black pepper',[
 'Heat oven to 400°F. Peel and boil 1½ lb potatoes until tender; mash with ¼ cup milk, 2 tbsp butter and salt.',
 'Brown 1 lb beef with 1 chopped onion to 160°F. Drain; add 1 can diced tomatoes, 1 tbsp Worcestershire and pepper; simmer 8 minutes.',
 'Transfer to baking dish, spread mash on top and sprinkle ¾ cup cheddar. Bake 20 minutes until bubbling.']],
['breakfast-bake','Bacon, Potato & Cheddar Breakfast Bake','bakes',55,6,'bacon|potato|egg|cheddar','bacon|potato|egg|cheddar|milk|onion|salt|black pepper',[
 'Heat oven to 375°F. Dice 1 lb potatoes and boil 8 minutes; drain. Cook 6 chopped bacon strips until crisp; remove excess fat.',
 'Sauté ½ diced onion in 1 tsp bacon fat; add potatoes. Transfer to greased 8-inch baking dish.',
 'Whisk 8 eggs, ½ cup milk, ½ tsp salt and pepper; stir in bacon and 1 cup cheddar. Pour over potatoes; bake 30–35 minutes until center reaches 160°F.']],
['spinach-quiche','Crustless Bacon, Spinach & Cheddar Quiche','bakes',45,6,'egg|bacon|spinach|cheddar','egg|bacon|spinach|cheddar|milk|onion|salt|black pepper',[
 'Heat oven to 375°F. Cook 6 chopped bacon strips; drain. Sauté ½ onion and 3 cups spinach until wilted, then squeeze off excess liquid.',
 'Whisk 6 eggs, ¾ cup milk, ½ tsp salt and ¼ tsp pepper. Stir in vegetables, bacon and 1 cup grated cheddar.',
 'Pour into greased 9-inch pie plate. Bake 30–35 minutes until set and 160°F in center; cool 10 minutes.']],
['beef-penne','Cheesy Beef & Tomato Penne Bake','bakes',45,6,'ground beef|penne|diced tomatoes|cheddar','ground beef|penne|diced tomatoes|cheddar|parmesan|garlic|onion|italian seasoning|olive oil|salt|black pepper',[
 'Heat oven to 400°F. Cook 12 oz penne until 2 minutes shy of al dente. Drain.',
 'Cook 1 diced onion and 3 minced garlic cloves in 1 tbsp oil; add 1 lb beef and brown to 160°F. Add two 14.5 oz cans diced tomatoes, 2 tsp Italian seasoning, salt and pepper; simmer 10 minutes.',
 'Toss with penne and ½ cup cheddar. Top with ½ cup cheddar and ¼ cup Parmesan; bake 15 minutes.']],
['chicken-penne','Creamy Garlic Chicken Penne','pasta',30,4,'chicken breast|penne|heavy cream|parmesan','chicken breast|penne|heavy cream|parmesan|butter|garlic|italian seasoning|salt|black pepper',[
 'Cook 12 oz penne; save ½ cup pasta water. Season 1 lb sliced chicken with 1 tsp Italian seasoning, salt and pepper.',
 'Sear chicken in 2 tbsp butter until 165°F. Remove. Sauté 3 minced garlic cloves in the pan, add 1 cup cream and simmer 3 minutes.',
 'Off heat stir in ¾ cup Parmesan; return chicken and penne, loosening with pasta water.']],
['bacon-spinach-pasta','Creamy Bacon & Spinach Penne','pasta',25,4,'bacon|spinach|penne|heavy cream','bacon|spinach|penne|heavy cream|parmesan|garlic|black pepper|salt',[
 'Cook 12 oz penne; reserve ½ cup pasta water. Cook 6 chopped bacon strips until crisp; drain all but 1 tbsp fat.',
 'Sauté 2 minced garlic cloves in fat for 30 seconds, add 4 cups spinach and wilt. Add ¾ cup cream and simmer.',
 'Stir in ½ cup Parmesan, penne and bacon. Add reserved water as needed; season to taste.']],
['black-bean-quesadilla','Black Bean, Pepper & Cheddar Quesadillas','texmex',25,4,'black beans|flour tortillas|cheddar|bell pepper','black beans|flour tortillas|cheddar|bell pepper|onion|smoked paprika|olive oil|salt',[
 'Sauté 1 diced pepper and ½ diced onion in 1 tbsp oil. Add 1 drained 15 oz can black beans, 1 tsp smoked paprika and salt; mash lightly.',
 'Divide filling and 1½ cups cheddar among four 8-inch tortillas and fold each in half.',
 'Toast in a dry skillet 2–3 minutes per side until crisp and cheese melts.']],
['beef-burritos','Skillet Beef, Bean & Rice Burritos','texmex',35,4,'ground beef|black beans|rice|flour tortillas','ground beef|black beans|rice|flour tortillas|cheddar|onion|smoked paprika|garlic|salt|black pepper',[
 'Cook ½ cup dry rice. Brown 1 lb ground beef and ½ chopped onion to 160°F; drain. Stir in 2 minced garlic cloves, 1 tsp smoked paprika, salt and pepper.',
 'Add 1 drained 15 oz can black beans and cooked rice; heat through. Warm four large flour tortillas.',
 'Fill with beef mixture and 1 cup cheddar, roll tightly, and toast seam-side down 2 minutes per side.']],
['chicken-fajita-wraps','Smoky Chicken Fajita Wraps','texmex',30,4,'chicken breast|flour tortillas|bell pepper|onion','chicken breast|flour tortillas|bell pepper|onion|smoked paprika|garlic|olive oil|cheddar|salt|black pepper',[
 'Slice 1½ lb chicken, 2 peppers and 1 onion. Toss with 2 tbsp oil, 2 tsp smoked paprika, 2 minced garlic cloves, salt and pepper.',
 'Sauté over medium-high heat in batches, until vegetables char at edges and chicken reaches 165°F.',
 'Warm four large flour tortillas; fill with chicken and vegetables, sprinkle ¾ cup cheddar and roll.']],
['chicken-rice-skillet','Smoky Chicken, Tomato & Rice Skillet','onepot',40,4,'chicken breast|rice|diced tomatoes|chicken broth','chicken breast|rice|diced tomatoes|chicken broth|onion|garlic|smoked paprika|olive oil|salt|black pepper',[
 'Season 1 lb cubed chicken with 1 tsp smoked paprika, salt and pepper; brown in 1 tbsp oil, then reserve.',
 'Sauté ½ diced onion and 2 minced garlic cloves. Stir in 1 cup uncooked long-grain rice, 1 can diced tomatoes with juice and 1¼ cups broth.',
 'Return chicken, cover and simmer gently 18–22 minutes until rice is tender and chicken reaches 165°F; rest covered 5 minutes.']],
['beef-rice-skillet','Cheesy Beef & Black Bean Rice Skillet','onepot',35,4,'ground beef|rice|black beans|cheddar','ground beef|rice|black beans|cheddar|diced tomatoes|onion|chicken broth|smoked paprika|salt|black pepper',[
 'Brown 1 lb beef and ½ diced onion to 160°F; drain. Add 1 tsp smoked paprika, salt and pepper.',
 'Stir in 1 cup long-grain rice, 1 can diced tomatoes and 1¼ cups broth. Cover and simmer 18–22 minutes until rice is tender.',
 'Stir in 1 drained can black beans, top with 1 cup cheddar, cover 3 minutes to melt.']],
['loaded-potato-soup','Loaded Bacon & Cheddar Potato Soup','soups',40,4,'potato|bacon|cheddar|milk','potato|bacon|cheddar|milk|chicken broth|onion|butter|salt|black pepper',[
 'Cook 6 chopped bacon strips until crisp. Set aside, drain fat. Sauté ½ diced onion in 1 tbsp butter.',
 'Add 1½ lb diced potatoes and 3 cups broth. Simmer 18–22 minutes until potatoes are tender; mash about half in the pot.',
 'Add 1 cup milk, warm gently, remove from heat and stir in 1 cup cheddar. Season and top with bacon.']]
];
for(const [id,name,course,time,servings,core,ingredients,steps] of originals)catalog.push({
 id:'tr-original-'+id,name,course,category:titles[course],source_kind:'tablerec_original',attribution:'TableRec original · not kitchen-tested',time_text:time+' min',servings_text:String(servings),core:core.split('|'),ingredients:ingredients.split('|'),steps,notes:['Read the measurements in the method before starting.']
});
function match(pantry,{category='meals',assumeStaples=false}={}){
 const input=[...new Set(pantry.map(canonical).filter(Boolean))];
 const have=new Set(input);
 if(assumeStaples)for(const x of ['water','salt','black pepper'])have.add(x);
 const matches=[];
 const neutral=['olive oil','oil','vegetable oil','canola oil','sunflower oil','avocado oil','cooking oil'];
 const has=x=>have.has(x)||(x==='cooking oil'&&neutral.some(y=>have.has(y)));
 const possible=x=>x==='chicken breast'||x==='chicken thighs'?have.has('chicken'):x==='flour tortillas'?have.has('tortillas'):false;
 for(const recipe of catalog){
  if(category!=='all'&&(category==='meals'?!meals.has(recipe.course):recipe.course!==category&&!(category==='breakfast'&&recipe.id==='curated-quiche')))continue;
  const matched=recipe.ingredients.filter(x=>has(x)),missing=recipe.ingredients.filter(x=>!has(x));
  const anchors=recipe.core.filter(x=>has(x)||possible(x)).length;
  if(anchors<Math.min(2,recipe.core.length)||anchors/recipe.core.length<.5||matched.length+missing.filter(possible).length<3)continue;
  const tier=missing.length===0?'ready':missing.length<=3?'close':'shopping';
  matches.push({recipe,matched_count:matched.length,required_count:recipe.ingredients.length,missing,have:matched,used:matched,unused:input.filter(x=>!recipe.ingredients.includes(x)&&!(neutral.includes(x)&&recipe.ingredients.includes('cooking oil'))&&!(x==='chicken'&&recipe.ingredients.some(possible))),match_tier:tier,anchors});
 }
 const rank={ready:0,close:1,shopping:2};
 return matches.sort((a,b)=>rank[a.match_tier]-rank[b.match_tier]||b.anchors/b.recipe.core.length-a.anchors/a.recipe.core.length||a.missing.length-b.missing.length||b.matched_count-a.matched_count).slice(0,24);
}
root.TableRecCuratedRecipes=Object.freeze({catalog,match});
})(typeof window!=='undefined'?window:globalThis);
