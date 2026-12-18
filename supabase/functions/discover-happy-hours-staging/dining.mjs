import {menuLocation, menuWords, publishedHTMLMenu} from './menu-html.mjs';
import {readPublicPage, robotAllows, siteURL} from './website.mjs';

const texts = new Map([
 ['VeganDiet','Vegan'], ['VegetarianDiet','Vegetarian'], ['GlutenFreeDiet','Gluten-free'],
 ['HalalDiet','Halal'], ['KosherDiet','Kosher'], ['LowLactoseDiet','Low lactose']
]);
const allergenLabels=new Set([
 'peanut-free','milk-free','dairy-free','wheat-free','egg-free','soy-free','sesame-free',
 'tree nut-free','fish-free','shellfish-free','crustacean shellfish-free','mollusc-free',
 'mustard-free','celery-free','lupin-free','sulfite-free','pork-free','alcohol-free'
]);
const normalized = value => String(value ?? '').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const entries = value => Array.isArray(value) ? value : value == null ? [] : [value];
const schemaType = value => String(value).replace(/^https?:\/\/schema\.org\//,'');
const typed = (node,type) => entries(node?.['@type']).some(value=>schemaType(value)===type);

// Require a location-specific Restaurant → Menu → MenuItem relationship. A site's
// general marketing copy or the absence of an allergen never establishes a match.
export function publishedMenu(html, address) {
 const nodes=[];
 for(const script of html.matchAll(/<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)){
  try{const data=entries(JSON.parse(script[1]));nodes.push(...data.flatMap(node=>[node,...entries(node?.['@graph'])]));}catch{}
 }
 const ids=new Map(nodes.filter(node=>typeof node?.['@id']==='string').map(node=>[node['@id'],node]));
 const resolve=node=>typeof node==='string'?ids.get(node):ids.get(node?.['@id'])||node;
 const [street,city,regionPostal]=address.split(',').map(normalized);
 const region=regionPostal?.match(/^([a-z]{2}) (\d{5})(?: \d{4})?$/);
 if(!/^\d/.test(street)||!city||!region)return [];
 const dishes=new Map();
 function visit(value,depth){
  if(depth>4||dishes.size>=40)return;
  const node=resolve(value);
  if(typed(node,'MenuItem')&&typeof node.name==='string'&&node.name.trim()&&node.name.length<=160){
   const claims=entries(node.suitableForDiet).map(value=>texts.get(schemaType(value?.['@id']||value))).filter(Boolean);
   const disclosures=[];
   for(const field of entries(node.additionalProperty).slice(0,24)){
    if(!typed(field,'PropertyValue')||typeof field.value!=='string'||field.value.length>300)continue;
    const label=normalized(field.name);
    if(!['allergens','contains','may contain','cross contact','dietary labels'].includes(label))continue;
    if(label==='dietary labels'){
     claims.push(...field.value.split(/[,;]/).map(part=>part.trim().toLowerCase()).filter(part=>allergenLabels.has(part)));
    }else if(field.value.trim())disclosures.push({label:field.name,value:field.value.trim()});
   }
   if(claims.length||disclosures.length){
    const name=node.name.trim();
    const existing=dishes.get(normalized(name))||{name,claims:[],disclosures:[]};
    existing.claims=[...new Set([...existing.claims,...claims])];
    existing.disclosures=[...existing.disclosures,...disclosures].slice(0,12);
    dishes.set(normalized(name),existing);
   }
  }
  if(typed(node,'Menu')||typed(node,'MenuSection')){
   for(const child of [...entries(node.hasMenuSection),...entries(node.hasMenuItem)].slice(0,160))visit(child,depth+1);
  }
 }
 for(const node of nodes){
  const a=resolve(node?.address);
  if(typed(node,'Restaurant')&&normalized(a?.streetAddress)===street&&normalized(a?.addressLocality)===city&&normalized(a?.addressRegion)===region[1]&&normalized(a?.postalCode).split(' ')[0]===region[2]){
   for(const menu of entries(node.hasMenu).slice(0,8))visit(menu,0);
  }
 }
 return [...dishes.values()];
}

export async function inspectDining(place,{read=readPublicPage}={}){
 if(!place.websiteUri)return {status:'no_website',dishes:[]};
 try{
  const declared=new URL(place.websiteUri);
  if(declared.protocol==='http:')declared.protocol='https:';
  const official=siteURL(declared.href);
  const robots=await read(new URL('/robots.txt',official).href);
  const allowed=url=>robotAllows(robots.text,url.pathname+url.search);
  if(!allowed(official))return {status:'blocked',dishes:[],website:official.href};
  const home=await read(official.href,{allowRedirect:allowed});
  const page=siteURL(home.url||official.href);
  const targets=new Set();
  const homeMatches=menuLocation(home.text,place.formattedAddress);
  const city=menuWords(place.formattedAddress.split(',')[1]);
  const locationLinks=new Set();
  for(const link of home.text.matchAll(/<a\b[^>]*href=["']([^"']+)["'][^>]*>([^<]{0,80})/gi)){
   if(!/menu|allergen|dietary/i.test(link[1]+' '+link[2]))continue;
   try{
    const url=siteURL(link[1],page);
    if(url.origin!==page.origin||url.href===page.href||/\.pdf$/i.test(url.pathname)||!allowed(url))continue;
    targets.add(url.href);
    if(homeMatches&&city&&(' '+menuWords(url.pathname)+' ').includes(' '+city+' '))locationLinks.add(url.href);
   }catch{}
   if(targets.size===24)break;
  }
  const selected=[...new Set([...locationLinks,...targets])].slice(0,2);
  const readResults=await Promise.allSettled(selected.map(url=>read(url,{allowRedirect:allowed})));
  const pages=[home,...readResults.filter(result=>result.status==='fulfilled').map(result=>result.value)];
  const reports=new Map();
  for(const source of pages){
   const url=siteURL(source.url||page.href);
   if(url.origin!==page.origin||!allowed(url))continue;
   const structured=publishedMenu(source.text,place.formattedAddress);
   const matchesAddress=menuLocation(source.text,place.formattedAddress);
   const html=matchesAddress||locationLinks.has(url.href)?publishedHTMLMenu(source.text):[];
   if(!matchesAddress&&locationLinks.has(url.href))for(const dish of html)dish.location_url=page.href;
   for(const dish of [...structured,...html]){
    const key=normalized(dish.name);
    if(!reports.has(key))reports.set(key,{...dish,source_url:url.href});
   }
  }
  const dishes=[...reports.values()].slice(0,40);
  return {status:dishes.length?'published':readResults.some(result=>result.status==='rejected')?'partial':'unknown',website:page.href,dishes};
 }catch{return {status:'unreadable',dishes:[]};}
}
