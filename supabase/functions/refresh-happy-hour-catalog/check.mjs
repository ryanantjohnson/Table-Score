import {plainHTML, robotAllows, localEvidence} from './website.mjs';
export const simpleOffer='Bud Light $3; see the restaurant’s published menu for additional specials and restrictions.';
const richOffer='Selected beers from $3; house wine $5; classic margarita $7.';
export function checkOffer(row,html){
 const source=new URL(row.source_url);
 if(source.origin!=='https://www.chilis.com'||!/^\/locations\/us\/[a-z-]+\/[a-z-]+\/[a-z0-9-]+\/?$/.test(source.pathname)||source.search)return false;
 if(!localEvidence(html,row.address))return false;
 const s=row.schedule;
 if(!Array.isArray(s)||s.length!==1||s[0].start!==900||s[0].end!==1080||JSON.stringify(s[0].days)!=='[1,2,3,4,5]')return false;
 const t=plainHTML(html);
 const match=t.match(/Happy Hour\s+MONDAY\s*[-–—]\s*FRIDAY\s+3\s*PM\s*[-–—]\s*6\s*PM\s+\$3\s+Bud Light/i);
 if(!match)return false;
 if(row.offer===simpleOffer)return true;
 // Never extend richer historical offers unless all their claims are confirmed
 // inside the same published happy-hour price list.
 if(![richOffer,'Select beers from $3, house wine $5 and classic margarita $7.'].includes(row.offer))return false;
 const menu=t.slice(match.index,match.index+700).split(/\b(?:Other Specials|Menu Categories|Restaurant Hours|Order Now|Find a Chili)/i)[0];
 return /\$5\s+[^$]{0,100}\bHouse (?:Red & White )?Wines?\b/i.test(menu)&&/\$7\s+(?:Tequila )?Classic Marg(?:aritas?)?\b/i.test(menu);
}
// Host is fixed; never follow redirects to user-controlled destinations.
export async function readPublisher(raw,{allowRedirect=()=>true}={}){
 let u=new URL(raw);for(let i=0;i<3;i++){
  if(u.origin!=='https://www.chilis.com')throw Error('unexpected origin');
  const res=await fetch(u,{redirect:'manual',signal:AbortSignal.timeout(8000),headers:{'User-Agent':'TableRecSpecials/1.0 (+https://tablerec.co; support@tablerec.co)','Accept':'text/html,text/plain'}});
  if(res.status>=300&&res.status<400){const target=new URL(res.headers.get('location'),u);await res.body?.cancel();if(!allowRedirect(target))throw Error('redirect blocked');u=target;continue;}
  if(res.status!==200){await res.body?.cancel();return {status:res.status,text:''};}
  if(!/text\/(html|plain)/i.test(res.headers.get('content-type')||'')){await res.body?.cancel();throw Error('invalid type');}
  const reader=res.body.getReader();let size=0;const decoder=new TextDecoder();let text='';try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>1000000)throw Error('too large');text+=decoder.decode(value,{stream:true});}text+=decoder.decode();}finally{await reader.cancel();}
  return {status:200,text};
 }throw Error('too many redirects');
}
export async function checkBatch(rows,read=readPublisher){
 let robots;try{robots=await read('https://www.chilis.com/robots.txt');if(robots.status!==200&&robots.status!==404)throw Error('robots unavailable');}catch{return rows.map(row=>({id:row.id,status:'unreachable'}));}
 const allow=u=>u.origin==='https://www.chilis.com'&&robotAllows(robots.text,u.pathname+u.search);
 const results=[];
 for(const row of rows){
  let status='unconfirmed';
  try{const u=new URL(row.source_url);if(allow(u)&&/^\/locations\/us\/[a-z-]+\/[a-z-]+\/[a-z0-9-]+\/?$/.test(u.pathname)&&!u.search){const p=await read(u.href,{allowRedirect:allow});if(p.status===200&&checkOffer(row,p.text))status='confirmed';}}catch{status='unreachable';}
  results.push({id:row.id,status});
 }
 return results;
}
