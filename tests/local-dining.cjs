const assert = require('node:assert/strict');

(async () => {
 const {inspectDining,publishedMenu}=await import('../supabase/functions/discover-happy-hours/dining.mjs');
 const {createHandler}=await import('../supabase/functions/discover-happy-hours/handler.mjs');
 const place={id:'place-1',formattedAddress:'12 Main St, Detroit, MI 48226, USA',websiteUri:'https://venue.example.com',types:['restaurant'],businessStatus:'OPERATIONAL'};
 const item={'@type':'MenuItem',name:'Chickpea sandwich',suitableForDiet:'https://schema.org/VeganDiet',
  additionalProperty:[{'@type':'PropertyValue',name:'May contain',value:'Sesame; shared prep area'}]};
 const restaurant={'@type':'Restaurant',address:{streetAddress:'12 Main St',addressLocality:'Detroit',addressRegion:'MI',postalCode:'48226'},
  hasMenu:{'@type':'Menu',hasMenuSection:{'@type':'MenuSection',hasMenuItem:[item,{'@type':'MenuItem',name:'Potatoes',description:'Potatoes and oil'}]}}};
 const html='<script type="application/ld+json">'+JSON.stringify(restaurant)+'</script>';
 assert.deepEqual(publishedMenu(html,place.formattedAddress),[{name:item.name,claims:['Vegan'],disclosures:[{label:'May contain',value:'Sesame; shared prep area'}]}]);
 assert.deepEqual(publishedMenu(html,'82 Main St, Detroit, MI 48226, USA'),[]);
 assert.deepEqual(publishedMenu(html,'12 Main St, Detroit, TX 75436, USA'),[]);
 assert.deepEqual(publishedMenu('<script type="application/ld+json">'+JSON.stringify(item)+'</script>',place.formattedAddress),[]);
 let requests=[];
 const inspect=async p=>inspectDining(p,{read:async url=>{
  requests.push(url);
  return {url,text:url.endsWith('robots.txt')?'User-agent: *\nDisallow: /hidden':url.endsWith('/menu')?html:
   '<a href="/hidden">Menu</a><a href="https://another.example.com/menu">Menu</a><a href="/menu">Menu</a>'};
 }});
 const htmlAddress='<footer>12 Main Street, Detroit, MI 48226</footer>';
 const htmlItems='<section><h3>Chickpea plate</h3><p>Vegan, gluten free</p><p>May contain: sesame</p>'+
  '<h3>Rice bowl</h3><p>Rice and carrots</p><h3>Roast squash</h3><p>Can be made vegan</p></section>'+
  '<table><tr><th>Dish</th><th>Allergens</th><th>Cross-contact</th></tr><tr><td>Bread</td><td>Wheat</td><td>Shared fryer</td></tr></table>'+
  '<script><h3>Hidden dish</h3><p>Vegan</p></script>';
 const {publishedHTMLMenu,menuLocation}=await import('../supabase/functions/discover-happy-hours/menu-html.mjs');
 assert.deepEqual(publishedHTMLMenu(htmlItems).map(d=>d.name),['Chickpea plate','Bread']);
 assert.deepEqual(publishedHTMLMenu(htmlItems)[0].claims,['Vegan','Gluten-free']);
 assert.match(publishedHTMLMenu(htmlItems)[1].disclosures[1].value,/Shared fryer/);
 assert(menuLocation(htmlAddress,place.formattedAddress));
 assert(!menuLocation(htmlAddress,'12 Main St, Detroit, MI 48227, USA'));
 const readHTML=async url=>({url,text:url.endsWith('robots.txt')?'':url.endsWith('detroit-menu')?htmlItems:
  htmlAddress+'<a href="/detroit-menu">Detroit menu</a>'});
 assert.equal((await inspectDining(place,{read:readHTML})).dishes.length,2);
 assert.equal((await inspectDining({...place,formattedAddress:'12 Main St, Detroit, MI 48227, USA'},{read:readHTML})).status,'unknown');
 const report=await inspect(place);
 assert.equal(report.status,'published');
 assert.equal(report.dishes[0].source_url,'https://venue.example.com/menu');
 assert.equal(requests.length,3);
 assert.equal((await inspectDining(place,{read:async()=>({text:'User-agent: *\nDisallow: /'})})).status,'blocked');
 assert.equal((await inspectDining(place,{read:async()=>{throw Error('Timeout');}})).status,'unreadable');
 const cache=new Map();
 let provider=0,entitled=true,monthly=true;
 const fetcher=async (url,opts)=>{
  const json=x=>new Response(JSON.stringify(x));
  if(url.includes('/rest/v1/happy_staging_control?'))return json([{enabled:true}]);
  if(url.endsWith('/auth/v1/user'))return json({id:'tester'});
  if(url.endsWith('/has_tablerec_pro'))return json(entitled);
  if(url.endsWith('/consume_edge_rate_limit'))return json([{allowed:true}]);
  if(url.endsWith('/reserve_happy_staging_monthly_request'))return json(monthly);
  if(url.endsWith('/get_edge_cache'))return json(cache.get(JSON.parse(opts.body).p_cache_key)||null);
  if(url.endsWith('/set_edge_cache')){const {p_cache_key,p_payload}=JSON.parse(opts.body);cache.set(p_cache_key,p_payload);return new Response(null,{status:204});}
  assert.equal(url,'https://places.googleapis.com/v1/places/place-1');
  provider++;
  return json(place);
 };
 const handler=createHandler({fetcher,dining:inspect,env:()=> 'https://api.example.com'});
 const check=(extra={})=>handler(new Request('https://function.example.com',{method:'POST',headers:{Authorization:'Bearer account'},
  body:JSON.stringify({mode:'dining',place_id:place.id,...extra})}));
 assert.equal((await check({needs:['Peanut']})).status,400);
 entitled=false;assert.equal((await check()).status,403);entitled=true;
 monthly=false;assert.equal((await check()).status,429);monthly=true;
 const response=await check();assert.equal(response.status,200);
 assert.equal((await response.json()).place_id,place.id);
 assert.equal((await check()).status,200);
 assert.equal(provider,1);
 console.log('PASS: scoped local menu evidence, allergen disclosures, unknowns, robots, auth, budgets, and caching.');
})().catch(error=>{console.error(error);process.exitCode=1;});
