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
const aliases={ 'andouille':'andouille sausage','canned cannellini beans':'cannellini beans','canned white kidney beans':'cannellini beans','fettuccine pasta':'fettuccine','long grain white rice':'rice','fire roasted tomatoes':'fire roasted diced tomatoes','fire roasted diced tomato':'fire roasted diced tomatoes','button mushrooms':'mushroom','prepared mashed potatoes':'mashed potatoes','yellow onions':'onion',
 eggs:'egg',onions:'onion','yellow onion':'onion','green onions':'green onion',carrots:'carrot',potatoes:'potato','russet potatoes':'potato',mushrooms:'mushroom','bell peppers':'bell pepper','red bell pepper':'bell pepper','green bell pepper':'bell pepper','yellow bell pepper':'bell pepper','chicken breasts':'chicken breast','chicken thigh':'chicken thighs','all purpose flour':'flour','white rice':'rice','jasmine rice':'rice','basmati rice':'rice','cooked rice':'rice','whole milk':'milk','cheddar cheese':'cheddar','shredded cheddar':'cheddar','mozzarella cheese':'mozzarella','shredded mozzarella':'mozzarella','parmesan cheese':'parmesan','shredded parmesan':'parmesan','grated parmesan':'parmesan','frozen broccoli':'broccoli','frozen peas':'peas','frozen spinach':'spinach','frozen mixed vegetables':'mixed vegetables','chicken stock':'chicken broth','beef stock':'beef broth','vegetable stock':'vegetable broth','granulated sugar':'sugar','white sugar':'sugar','vanilla':'vanilla extract','marinara':'marinara sauce','mayo':'mayonnaise','tortilla':'tortillas','flour tortilla':'flour tortillas','mexican blend cheese':'mexican cheese blend','mexican blend':'mexican cheese blend','italian blend cheese':'italian cheese blend','crushed red pepper':'red pepper flakes','pepper':'black pepper'
};
const clean=s=>String(s).toLowerCase().replace(/[-–]/g,' ').replace(/\s+/g,' ').trim();
const canonical=s=>aliases[clean(s)]||clean(s);
const meals=new Set(['entrees','bakes','onepot','pasta','soups']);
const titles={entrees:'Entrée',bakes:'Casseroles & oven bakes',onepot:'Skillet & one-pot meal',pasta:'Pasta',soups:'Soups & stews',breakfast:'Breakfast',sides:'Side',appetizers:'Appetizer',desserts:'Dessert'};
const catalog=rows.map(([id,name,course,slug,time,servings,core,ingredients])=>({
 id:'curated-'+id,name,course,category:titles[course],source_kind:'public_recipe_reference',source_url:'https://www.budgetbytes.com/'+slug+'/',attribution:'Published by Budget Bytes',time_text:time?time+' min':'',servings_text:servings?String(servings):'',core:core.split('|'),ingredients:ingredients.split('|'),steps:[],
 notes:['Use the original recipe for exact quantities, required ingredient forms, preparation and directions.']
}));
function match(pantry,{category='meals',assumeStaples=false}={}){
 const input=[...new Set(pantry.map(canonical).filter(Boolean))];
 const have=new Set(input);
 if(assumeStaples)for(const x of ['water','salt','black pepper'])have.add(x);
 const matches=[];
 const neutral=['oil','vegetable oil','canola oil','sunflower oil','avocado oil','cooking oil'];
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
 return matches.sort((a,b)=>rank[a.match_tier]-rank[b.match_tier]||b.anchors/b.recipe.core.length-a.anchors/a.recipe.core.length||a.missing.length-b.missing.length||b.matched_count-a.matched_count).slice(0,12);
}
root.TableRecCuratedRecipes=Object.freeze({catalog,match});
})(typeof window!=='undefined'?window:globalThis);
