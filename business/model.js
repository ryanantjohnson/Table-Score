/* TableRec Business draft — shared validation and analytics, no API calls. */
(function(root){
'use strict';
const PRICE_CENTS=4999;
const TYPES=Object.freeze(['Announcement','Special','Happy hour','Event','Team spotlight']);
const CATEGORIES=Object.freeze(['Atmosphere','Cleanliness','Taste','Quality','Portions','Price','Service']);
const ACCENTS=Object.freeze(['#db641e','#295848','#934632','#314a70','#694a83']);
function clean(value,max,required=false){if(typeof value!=='string')throw Error('Invalid text.');const result=value.trim();if(result.length>max||required&&!result)throw Error(required?'Enter text (up to '+max+' characters).':'Use up to '+max+' characters.');return result;}
function isoDay(v){if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v))throw Error('Choose a valid date.');const d=new Date(v+'T00:00:00Z');if(!Number.isFinite(+d)||d.toISOString().slice(0,10)!==v)throw Error('Choose a valid date.');return v;}
function localDay(now=new Date(),zone='America/Chicago'){const p=new Intl.DateTimeFormat('en-US',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now);const f=type=>p.find(x=>x.type===type).value;return `${f('year')}-${f('month')}-${f('day')}`;}
function validatePost(p){if(!TYPES.includes(p.type))throw Error('Choose a post type.');const start=isoDay(p.start),end=p.end?isoDay(p.end):null;if(end&&end<start)throw Error('End date must be on or after start date.');if(p.type!=='Announcement'&&!end)throw Error('Choose an end date for this type of post.');return {type:p.type,title:clean(p.title,80,true),body:clean(p.body,500,true),start,end,pinned:p.pinned===true};}
function stateOf(post,day){isoDay(day);if(post.archived===true)return 'Archived';if(post.start>day)return 'Scheduled';if(post.end&&post.end<day)return 'Expired';return 'Visible';}
function publicPosts(posts,day){return posts.filter(p=>stateOf(p,day)==='Visible').sort((a,b)=>Number(b.pinned)-Number(a.pinned)||b.start.localeCompare(a.start)||String(b.id).localeCompare(String(a.id)));}
function validateProfile(p){if(!ACCENTS.includes(p.accent))throw Error('Choose a supported accent.');return {bio:clean(p.bio,450),accent:p.accent};}
// Aggregates use distinct raters for sample suppression; each row counts as one rating.
// Never use private account details, exact location, or external Maps data here.
function analytics(rows,minRaters=5){if(!Number.isInteger(minRaters)||minRaters<5)throw Error('Minimum sample is five distinct raters.');const valid=rows.filter(r=>typeof r.rater==='string'&&r.rater&&CATEGORIES.every(c=>typeof r.scores?.[c]==='number'&&Number.isFinite(r.scores[c])&&r.scores[c]>=0&&r.scores[c]<=10));const unique=new Set(valid.map(r=>r.rater)).size;if(unique<minRaters)return {available:false,count:valid.length,unique};const round=n=>Math.round(n*100)/100;const categories=Object.fromEntries(CATEGORIES.map(c=>[c,round(valid.reduce((a,r)=>a+r.scores[c],0)/valid.length)]));const mean=round(valid.reduce((a,r)=>a+CATEGORIES.reduce((s,c)=>s+r.scores[c],0)/CATEGORIES.length,0)/valid.length);const responses=valid.filter(r=>['yes','maybe','no'].includes(r.return));return {available:true,count:valid.length,unique,mean,categories,returnYes: new Set(responses.map(r=>r.rater)).size>=minRaters?Math.round(responses.filter(r=>r.return==='yes').length/responses.length*100):null,lowest:CATEGORIES.reduce((a,c)=>categories[c]<categories[a]?c:a,CATEGORIES[0])};}
root.TableRecBusinessModel=Object.freeze({PRICE_CENTS,TYPES,CATEGORIES,ACCENTS,validatePost,validateProfile,stateOf,publicPosts,localDay,analytics});
if(typeof module==='object'&&module.exports)module.exports=root.TableRecBusinessModel;
})(typeof window==='object'?window:globalThis);
