import {plainHTML} from './website.mjs';

const aliases={'avenue':'ave','street':'st','road':'rd','boulevard':'blvd','drive':'dr','north':'n','south':'s','east':'e','west':'w'};
export const menuWords=value=>plainHTML(String(value??'')).toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()
 .split(' ').map(word=>aliases[word]||word).join(' ');
const visible=html=>html.replace(/<!--[\s\S]*?-->/g,'').replace(/<(script|style|noscript|template|nav)\b[^>]*>[\s\S]*?<\/\1>/gi,' ');
export function menuLocation(html,address){
 const [street,city,regionPostal]=address.split(',').map(menuWords);
 const region=regionPostal?.match(/^([a-z]{2}) (\d{5})(?: \d{4})?$/);
 if(!/^\d+ [a-z0-9]/.test(street)||!city||!region)return false;
 const text=' '+menuWords(visible(html))+' ';
 const scope=street+' '+city+' '+region[1];
 for(const match of text.matchAll(new RegExp(' '+scope+' (\\d{5}(?: |$))?','g'))){
  if(!match[1]||match[1].trim()===region[2])return true;
 }
 return false;
}

const diets=new Map([
 ['vegan','Vegan'],['vegetarian','Vegetarian'],['gluten free','Gluten-free'],['peanut free','Peanut-free'],
 ['nut free','Nut-free'],['tree nut free','Tree nut-free'],['soy free','Soy-free'],['dairy free','Dairy-free'],
 ['milk free','Milk-free'],['wheat free','Wheat-free'],['egg free','Egg-free'],['sesame free','Sesame-free'],
 ['fish free','Fish-free'],['shellfish free','Shellfish-free'],['halal','Halal'],['kosher','Kosher'],
 ['pescatarian','Pescatarian'],['pork free','Pork-free'],['alcohol free','Alcohol-free']
]);
const allergen=/(?:peanuts?|nuts?|almonds?|walnuts?|pecans?|cashews?|milk|dairy|wheat|gluten|eggs?|soy(?:beans?)?|sesame|fish|shellfish|crustaceans?|molluscs?|mustard|celery|lupin|sulfites?)/i;
function evidence(name,lines){
 name=plainHTML(name).replace(/^[.\s]+|[.\s]+$/g,'');
 if(!/[a-z]/i.test(name)||name.length>160||/^(?:menu|allergens?|dietary labels|cross.contact|ingredients|notes|legend|menu key|disclaimer)\b/i.test(name))return null;
 const claims=new Set(),disclosures=[];
 for(const line of lines){
  if(!line||line.length>300)continue;
  const tags=line.replace(/^(?:everything is\s+|dietary labels?:\s*)/i,'').split(/[,;|]/).map(menuWords);
  if(tags.length&&tags.every(tag=>diets.has(tag)))for(const tag of tags)claims.add(diets.get(tag));
  const disclosure=line.match(/(?:^|\*\s*)(allergens?|may contain|contains|cross[- ]contact|shared (?:fryer|equipment|kitchen))\s*:?\s+(.+)$/i);
  if(disclosure&&(/^(?:cross|shared)/i.test(disclosure[1])||allergen.test(disclosure[2])))disclosures.push({label:disclosure[1],value:disclosure[2]});
 }
 return claims.size||disclosures.length?{name,claims:[...claims],disclosures}:null;
}
function linesFor(markup){
 return markup.replace(/<(?:br)\b[^>]*>|<\/(?:p|li|div)>/gi,'\n').split(/\r?\n/).map(plainHTML).filter(Boolean);
}

// Heading-delimited menu items and tables with explicitly named evidence columns.
// A food description, abbreviation or missing ingredient never implies suitability.
export function publishedHTMLMenu(html){
 const content=visible(html),reports=[];
 const headings=[...content.matchAll(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/gi)];
 for(const [index,heading] of headings.entries()){
  if(!['3','4','5','6'].includes(heading[1]))continue;
  const start=heading.index+heading[0].length;
  const body=content.slice(start,headings[index+1]?.index??content.length);
  // Ignore non-item sections, including unrelated footer notices.
  if(body.length>14000||/<table\b/i.test(body))continue;
  const fenced=body.split(/<\/(?:section|article|footer)>|<footer\b/i)[0];
  const report=evidence(heading[2],linesFor(fenced));
  if(report)reports.push(report);
 }
 for(const table of content.matchAll(/<table\b[^>]*>([\s\S]*?)<\/table>/gi)){
  const rows=[...table[1].matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)];
  const head=[...(rows[0]?.[1]||'').matchAll(/<th\b[^>]*>([\s\S]*?)<\/th>/gi)].map(cell=>menuWords(cell[1]));
  const dish=head.findIndex(label=>['dish','menu item','item'].includes(label));
  if(dish<0)continue;
  for(const row of rows.slice(1,81)){
   const cells=[...row[1].matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi)].map(cell=>plainHTML(cell[1]));
   if(cells.length!==head.length)continue;
   const labels=head.flatMap((label,index)=>{
    if(!cells[index])return [];
    if(['dietary labels','dietary information','dietary'].includes(label))return [cells[index]];
    if(['allergens','contains','may contain','cross contact'].includes(label))return [label+': '+cells[index]];
    return [];
   });
   const report=evidence(cells[dish],labels);
   if(report)reports.push(report);
  }
 }
 return reports.slice(0,40);
}
