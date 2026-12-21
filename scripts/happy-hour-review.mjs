// Read-only review queue. Never updates verification dates, writes to a database,
// or calls a paid service. A human must approve every schedule and offer change.
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {readPublicPage,robotAllows,siteURL,publishedExcerpt} from '../supabase/functions/discover-happy-hours/website.mjs';
export function reviewQueue(rows,today,lead=3){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(today)||!Number.isInteger(lead)||lead<0||lead>30)throw Error('Invalid review date or lead');
 const cutoff=new Date(new Date(today+'T00:00:00Z').getTime()+lead*86400000).toISOString().slice(0,10);
 const groups=new Map();
 for(const r of rows){
  if(r.active!==true||r.expires_on>cutoff)continue;
  const url=siteURL(r.source_url).href;
  if(!groups.has(url))groups.set(url,{source_url:url,venues:[],earliest_expiration:r.expires_on});
  const g=groups.get(url);g.venues.push({id:r.id,name:r.name,address:r.address,venue_url:r.venue_url,expires_on:r.expires_on});
  if(r.expires_on<g.earliest_expiration)g.earliest_expiration=r.expires_on;
 }
 return [...groups.values()].sort((a,b)=>a.earliest_expiration.localeCompare(b.earliest_expiration)||a.source_url.localeCompare(b.source_url));
}
export async function inspectReview(entry,{read=readPublicPage}={}){
 try{
  const url=siteURL(entry.source_url),robots=await read(new URL('/robots.txt',url).href);
  if(robots.status!==404&&(robots.status!==200||!robotAllows(robots.text,url.pathname+url.search)))return {...entry,status:'manual_review_blocked'};
  const page=await read(url.href);
  if(page.status!==200)return {...entry,status:'manual_review_unavailable'};
  const final=siteURL(page.url||url.href);
  if(final.href!==url.href){
   const finalRobots=await read(new URL('/robots.txt',final).href);
   if(finalRobots.status!==404&&(finalRobots.status!==200||!robotAllows(finalRobots.text,final.pathname+final.search)))return {...entry,status:'manual_review_blocked'};
  }
  return {...entry,status:publishedExcerpt(page.text)?'manual_review_offer_text_found':'manual_review_no_detectable_offer'};
 }catch{return {...entry,status:'manual_review_unavailable'};}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const [path,today,flag]=process.argv.slice(2);
 if(!path||!today||flag&&flag!=='--check-sources')throw Error('Usage: node scripts/happy-hour-review.mjs CATALOG.json YYYY-MM-DD [--check-sources]');
 const queue=reviewQueue(JSON.parse(await readFile(path,'utf8')),today);
 const results=[];
 // Deliberately one URL at a time; no paid lookups. Default is offline.
 for(const entry of queue){results.push(flag?await inspectReview(entry):{...entry,status:'manual_review_due'});}
 console.log(JSON.stringify({today,source_count:results.length,venue_count:results.reduce((n,g)=>n+g.venues.length,0),results},null,2));
}
