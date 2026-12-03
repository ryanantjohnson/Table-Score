const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {PGlite} = require('@electric-sql/pglite');

(async () => {
 const db=new PGlite();
 try{
  await db.exec(`
   create role anon;
   create role authenticated;
   create table public.pro_recipes(id text primary key,name text,category text,record jsonb);
   create function public.has_tablerec_pro() returns boolean language sql
     as $$ select current_setting('tablerec.test_pro',true) = 'yes' $$;
   grant select on public.pro_recipes to authenticated;
  `);
  for(const name of ['pantry-matching','pantry-everyday','pantry-flexible','pantry-library','pantry-ranking-v4','pantry-library']){
   await db.exec(readFileSync('supabase/pro/'+name+'.sql','utf8'));
  }
  assert.equal((await db.query('select count(*)::int as n from public.pro_recipes')).rows[0].n,3,'Idempotent import');
  await db.query('insert into public.pro_recipes values ($1,$2,$3,$4)',[
   'existing-citrus','Citrus-Chicken','Chicken',{source_url:'https://www.myplate.gov/recipes/citrus-chicken?ref=archive'}
  ]);
  const myplate=readFileSync('supabase/pro/pantry-myplate.sql','utf8');
  await db.exec(myplate);await db.exec(myplate);
  const imported=(await db.query("select record from public.pro_recipes where id like 'usda-myplate-%'")).rows;
  assert.equal(imported.length,7,'Skip existing recipe and repeated imports');
  assert(imported.every(({record})=>record.source_url.startsWith('https://myplate.food/recipes/')&&record.original_source_url.includes('.usda.gov/recipes/')&&record.attribution.includes('USDA MyPlate Kitchen')&&record.everyday));
  await db.query("delete from public.pro_recipes where id='existing-citrus'");
  const fixtures=[
   ['potato-gratin','Potato Gratin','Potato',['potatoes','milk','butter','salt','pepper (optional)']],
   ['eggs','Basic Scrambled Eggs','Egg',['eggs','butter']],
   ['starch-eggs','Cornstarch Scrambled Eggs','Egg',['eggs','butter','cornstarch or potato starch']],
   ['short','Baked Potato','Potato',['potato','olive oil']],
   ['long','Chicken Casserole','Chicken',['chicken breast','onion','garlic','potato','shredded cheese','butter','broccoli','carrot']],
   ['compound','Chicken Pasta Casserole','Chicken',['pasta','cream of mushroom soup']],
   ['unrelated','Chickpea Salad','Salad',['chickpeas','lemon']],
   ['pizza-sauce','Pizza Sauce From Scratch','Sauce',['garlic','water','black pepper']]
  ];
  for(const [id,name,category,ingredients] of fixtures){
   await db.query('insert into public.pro_recipes values ($1,$2,$3,$4)',[id,name,category,{id,name,category,ingredients,steps:['See source.']}]);
  }
  await db.exec("set role authenticated; set tablerec.test_pro = 'yes'");
  const match=async(pantry,staples=false,category=null,collection='everyday')=>
   (await db.query('select public.match_pro_pantry_recipes_v4($1,false,$2,$3,20,$4) as result',[pantry,staples,category,collection])).rows[0].result;
  const pantry=['eggs','milk','butter','chicken breast','rice','pasta','potatoes','onions','garlic','shredded cheese'];
  const {matches}=await match(pantry,true);
  assert(!matches.some(m=>m.recipe.id==='pizza-sauce'));
  assert((await match(pantry,true,null,'all')).matches.some(m=>m.recipe.id==='pizza-sauce'));
  assert.equal((await match(['garlic','water','black pepper'],false,'Sauce','everyday')).matches.length,0);
  const selected=await match(['milk','flour','potatoes','margarine','onions','black pepper'],false,'Potato');
  assert(selected.matches.some(m=>m.recipe.id==='usda-myplate-scalloped-potatoes'&&m.missing.length===0));

  assert.deepEqual(matches.slice(0,2).map(m=>m.recipe.id),['potato-gratin','eggs']);
  assert(matches.findIndex(m=>m.recipe.id==='short')<matches.findIndex(m=>m.recipe.id==='long'));
  const gratin=matches[0];
  assert.deepEqual(gratin.optional,['pepper (optional)']);
  assert.deepEqual(matches.find(m=>m.recipe.id==='starch-eggs').missing,['cornstarch or potato starch']);
  assert.equal((await match([...pantry,'potato starch'],true)).matches.find(m=>m.recipe.id==='starch-eggs').missing.length,0);
  assert((await match(pantry,false)).matches.find(m=>m.recipe.id==='potato-gratin').missing.includes('salt'));
  assert((await match(pantry,true,'Potato')).matches.every(m=>m.recipe.category==='Potato'));
  assert.equal((await match(['eggs'])).matches[0].recipe.id,'eggs');
  const compound=(await match(['pasta','mushroom'],false,'Chicken','all')).matches.find(m=>m.recipe.id==='compound');
  assert.deepEqual(compound.missing,['cream of mushroom soup']);
  assert((await match(['chickpeas'])).collection_fallback);
  assert.equal((await match(['unlisted ingredient'])).matches.length,0);
  await assert.rejects(match([],false),/Enter 1 to 40/);
  await db.exec("set tablerec.test_pro = 'no'");
  await assert.rejects(match(pantry),/Pro required/);
  await db.exec('set role anon');
  await assert.rejects(match(pantry),/permission denied/);
  console.log('PASS: idempotent sourced pantry import, match ordering, staples, strict compounds, filters, fallback, and entitlement.');
 }finally{await db.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
