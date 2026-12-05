const assert=require('node:assert/strict');const {EventEmitter}=require('node:events');
(async()=>{
 const {inspectWebsite,publicIPv4,siteURL,robotAllows,readPublicPage,readPinnedDeno,decodeChunked}=await import('../supabase/functions/discover-happy-hours/website.mjs');
 for(const ip of ['127.0.0.1','10.1.1.1','169.254.169.254','172.16.1.1','192.168.1.1','100.64.0.1','0.0.0.0','224.1.1.1'])assert(!publicIPv4(ip),ip);assert(publicIPv4('8.8.8.8'));
 for(const url of ['http://example.com','https://127.0.0.1','https://2130706433','https://[::1]','https://user:pass@example.com','https://example.com:8443','https://metadata.google.internal'])assert.throws(()=>siteURL(url),url);
 assert(!robotAllows('User-agent: *\nDisallow: /','/'));assert(robotAllows('User-agent: *\nDisallow: /admin\nDisallow: /*?author=*','/happy-hour'));assert(!robotAllows('User-agent: *\nDisallow: /*?author=*','/?author=x'));assert(robotAllows('User-agent: *\nDisallow: /\nAllow: /happy','/happy-hour'));
 let requested=false;await assert.rejects(()=>readPublicPage('https://example.com',{resolve:async()=>[{address:'10.0.0.1'}],request:()=>{requested=true;}}));assert(!requested);
 let pinned;const fakeRequest=(u,options,cb)=>{pinned=u.hostname;assert.equal(options.servername,'example.com');assert.equal(options.headers.Host,'example.com');assert(!('lookup' in options));assert.equal(options.family,4);const req=new EventEmitter();req.setTimeout=()=>{};req.end=()=>{const res=new EventEmitter();res.statusCode=200;res.headers={'content-type':'text/html'};cb(res);res.emit('data',Buffer.from('ok'));res.emit('end');req.emit('close');};req.destroy=e=>req.emit('error',e);return req;};assert.equal((await readPublicPage('https://example.com',{resolve:async()=>[{address:'8.8.8.8'}],request:fakeRequest})).text,'ok');assert.equal(pinned,'8.8.8.8');
 assert.equal(decodeChunked(Buffer.from('4\r\nWiki\r\n5\r\npedia\r\n0\r\n\r\n')).toString(),'Wikipedia');
 for(const bad of ['z\r\nno','4\r\nx','4\r\nWikiXX0\r\n'])assert.throws(()=>decodeChunked(Buffer.from(bad)));
 let closed=0,dial,tlsOptions,written='';
 const socketFor=raw=>{let read=false;return {write:async b=>{written+=new TextDecoder().decode(b);return b.length;},read:async b=>{if(read)return null;read=true;const bytes=Buffer.from(raw);b.set(bytes);return bytes.length;},close:()=>closed++};};
 let socket=socketFor('HTTP/1.1 200 OK\r\nContent-Type: text/html\r\nTransfer-Encoding: chunked\r\n\r\n2\r\nok\r\n0\r\n\r\n');
 const runtime={connect:async o=>{dial=o;return socket;},startTls:async(c,o)=>{assert.equal(c,socket);tlsOptions=o;return c;}};
 let page=await readPinnedDeno(new URL('https://example.com/happy?q=1'),'8.8.8.8',runtime);assert.equal(page.text,'ok');assert.deepEqual(dial,{hostname:'8.8.8.8',port:443});assert.equal(tlsOptions.hostname,'example.com');assert(written.includes('Host: example.com'));assert(written.startsWith('GET /happy?q=1 HTTP/1.1'));assert(closed);
 socket=socketFor('HTTP/1.1 200 OK\r\nContent-Type: text/html\r\nContent-Length: 9\r\n\r\nok');await assert.rejects(()=>readPinnedDeno(new URL('https://example.com'),'8.8.8.8',runtime),/Incomplete body/);
 const beforeClose=closed;runtime.startTls=async()=>{throw Error('certificate mismatch');};await assert.rejects(()=>readPinnedDeno(new URL('https://example.com'),'8.8.8.8',runtime),/certificate mismatch/);assert(closed>beforeClose);
 const place={websiteUri:'https://venue.example.com',formattedAddress:'12 Main Street, Tiny Town, MI 48226'};
 const pages={'https://venue.example.com/robots.txt':{text:'User-agent: *\nDisallow: /admin'},'https://venue.example.com/':{text:'<address>12 Main Street Tiny Town MI 48226</address><a href="/happy-hour">Happy Hour</a>'},'https://venue.example.com/happy-hour':{text:'<h1>Happy Hour</h1><p>Monday to Friday 3pm–6pm. $5 beer, $2 off snacks.</p><script>bad()</script>'}};
 let r=await inspectWebsite(place,{read:async u=>({...pages[u],url:u})});assert.equal(r.status,'published');assert(r.source_url.endsWith('/happy-hour'));assert(!r.excerpt.includes('bad()'));
 r=await inspectWebsite({...place,formattedAddress:'999 Other Road, Elsewhere, TX 78628'},{read:async u=>({...pages[u],url:u})});assert.equal(r.status,'location_unconfirmed');
 r=await inspectWebsite(place,{read:async()=>({text:'User-agent: *\nDisallow: /'})});assert.equal(r.status,'blocked');
 const {createHandler,withinRadius,validBounds,searchSections}=await import('../supabase/functions/discover-happy-hours/handler.mjs');const cache=new Map();let pro=true,allowed=true,googleCalls=0,checks=0,providerFailures=0,secondPages=false,reservations=0,reservationCeiling=Infinity,metroFixture=null,deniedLimiter=null,discoveryEnabled=true;const calls=[];
 const handler=createHandler({env:k=>({SUPABASE_URL:'https://db.test',SUPABASE_SERVICE_ROLE_KEY:'server-key',GOOGLE_PLACES_API_KEY:'google-key'})[k],inspect:async p=>{checks++;return {status:(metroFixture?Number(p.id.slice(metroFixture.name.length))<metroFixture.published:p.id==='p0')?'published':'not_found',source_url:'https://venue.example.com/happy-hour',excerpt:'Happy Hour weekdays 3pm–6pm, $5 beer.'};},fetcher:async(url,options)=>{
  calls.push({url,options});const json=x=>new Response(JSON.stringify(x));if(url.includes('/rest/v1/happy_staging_control?'))return json([{enabled:discoveryEnabled}]);if(url.endsWith('/auth/v1/user'))return json({id:'tester'});if(url.endsWith('/has_tablerec_pro')){assert.equal(options.headers.Authorization,'Bearer user');return json(pro);}if(url.includes('/rpc/')){const body=JSON.parse(options.body);if(url.endsWith('/reserve_happy_staging_monthly_request'))return json(allowed&&++reservations<=reservationCeiling);if(url.endsWith('/consume_edge_rate_limit'))return json([{allowed:allowed&&body.p_limiter!==deniedLimiter,reset_at:new Date(Date.now()+90_000).toISOString()}]);if(url.endsWith('/get_edge_cache'))return json(cache.get(body.p_cache_key)||null);if(url.endsWith('/set_edge_cache')){cache.set(body.p_cache_key,body.p_payload);return new Response(null,{status:204});}}
  googleCalls++;if(providerFailures>0){providerFailures--;return new Response('{}',{status:500});}const body=JSON.parse(options.body);if(body.locationRestriction){assert(body.locationRestriction.rectangle.low);assert(body.locationRestriction.rectangle.high);}else assert.equal(body.locationBias.circle.center.latitude,42.3314);assert(['happy hour','drink specials','bar happy hour'].includes(body.textQuery));assert(url.endsWith('places:searchText'));assert(withinRadius({latitude:42.3314,longitude:-83.0458},{latitude:42.3314,longitude:-83.0458},5000));assert(!withinRadius({latitude:30,longitude:-97},{latitude:42.3314,longitude:-83.0458},5000));assert(!JSON.stringify(body).includes('Austin'));assert(options.signal);
  if(metroFixture)return json({places:Array.from({length:metroFixture.candidates},(_,i)=>({id:metroFixture.name+i,
   displayName:{text:'Fixture venue '+i},formattedAddress:'12 Main Street',
   location:{latitude:metroFixture.latitude,longitude:metroFixture.longitude},businessStatus:'OPERATIONAL',websiteUri:'https://venue.example.com/'}))});
  return json({...(secondPages&&!body.pageToken?{nextPageToken:'second-page'}:{}),places:Array.from({length:7},(_,i)=>({id:'p'+i,displayName:{text:'Venue '+i},formattedAddress:'12 Main Street Detroit MI 48226',location:{latitude:42.3314,longitude:-83.0458},businessStatus:'OPERATIONAL',websiteUri:'https://venue.example.com/'}))});
 }});
 const req=body=>new Request('https://function.test',{method:'POST',headers:{Authorization:'Bearer user',Origin:'capacitor://localhost'},body:JSON.stringify(body)}),area={latitude:42.3314,longitude:-83.0458,radius:5000};
 r=await handler(req(area));assert.equal(r.status,200);let data=await r.json();assert.equal(data.results.length,4);assert.equal(data.next_cursor,4);assert.equal(data.results[0].status,'published');assert.equal(googleCalls,1);assert.equal(checks,4);
 r=await handler(req({...area,cursor:4}));data=await r.json();assert.equal(data.results.length,3);assert.equal(data.next_cursor,null);assert.equal(googleCalls,1);assert.equal(checks,7);
 await handler(req(area));assert.equal(checks,7,'Reuse recent website reports');
 pro=false;r=await handler(req(area));assert.equal(r.status,403);pro=true;allowed=false;r=await handler(req(area));assert.equal(r.status,429);allowed=true;
 r=await handler(req({...area,latitude:null}));assert.equal(r.status,400);r=await handler(req({...area,cursor:99}));assert.equal(r.status,400);r=await handler(req({...area,url:'https://evil.test'}));assert.equal(r.status,400);
 const oldGoogleCalls=googleCalls; r=await handler(req({...area,longitude:-84,cursor:4}));assert.equal(r.status,409);assert.equal(googleCalls,oldGoogleCalls);
 const bounds={north:42.5,south:42.1,west:-83.3,east:-82.9};assert(validBounds(bounds));assert.equal(searchSections(bounds).length,9);assert(!validBounds({...bounds,north:90}));assert(!validBounds({...bounds,west:0}));
 const priorCalls=googleCalls;r=await handler(req({...area,bounds}));assert.equal(r.status,200);data=await r.json();assert.equal(googleCalls-priorCalls,9);assert.equal(data.venues_found,7,'Deduplicate overlapping sections');assert.equal(data.search_limit,180);r=await handler(req({...area,bounds:{...bounds,north:80}}));assert.equal(r.status,400);
 providerFailures=2;r=await handler(req({...area,bounds:{...bounds,north:42.51}}));assert.equal(r.status,200);data=await r.json();assert.equal(data.partial,true);assert(data.failed_sections>=1);assert.equal(data.venues_found,7);providerFailures=100;r=await handler(req({...area,bounds:{...bounds,north:42.52}}));assert.equal(r.status,502);providerFailures=0;
 secondPages=true;const baseline=googleCalls;let begin=reservations;
 r=await handler(req({...area,bounds:{...bounds,north:42.53}}));assert.equal(r.status,200);assert.equal(googleCalls-baseline,18);
 assert.equal(reservations-begin,18,'Reserve separately for every provider request');
 const recentlyMade=calls.filter(c=>c.url.endsWith('places:searchText')).slice(-18).map(c=>JSON.parse(c.options.body));
 assert(recentlyMade.slice(0,9).every(c=>!c.pageToken));assert(recentlyMade.slice(9).every(c=>c.pageToken==='second-page'));
 begin=reservations;reservationCeiling=begin+9;const guarded=googleCalls;
 r=await handler(req({...area,bounds:{...bounds,north:42.54}}));assert.equal(r.status,200);assert.equal((await r.json()).partial,true);
 assert.equal(googleCalls-guarded,9,'Denied second pages do not reach the provider');
 secondPages=false;reservationCeiling=Infinity;
 for(const [name,latitude,longitude,candidates,published] of [
  ['Austin',30.2672,-97.7431,16,6],['Houston',29.7604,-95.3698,20,7],
  ['DFW',32.85,-97.04,20,8],['San Antonio',29.4241,-98.4936,18,6],
  ['Waco',31.5493,-97.1467,8,3],['Temple',31.0982,-97.3428,6,2],['Denver',39.7392,-104.9903,18,5]
 ]){
  metroFixture={name,latitude,longitude,candidates,published};
  const bounds={north:latitude+.2,south:latitude-.2,east:longitude+.2,west:longitude-.2},input={latitude,longitude,bounds};
  async function measure(){
   const start=performance.now();let cursor=0,first=null,found=0,checks=0,candidateCount=0;
   do{
    const res=await handler(req({...input,cursor}));assert.equal(res.status,200);
    const page=await res.json();candidateCount=page.venues_found;
    const hits=page.results.filter(row=>row.status==='published').length;
    if(hits&&first===null)first=performance.now()-start;
    checks+=page.results.length;found+=hits;cursor=page.next_cursor;
   }while(cursor!==null);
   assert.equal(candidateCount,candidates);assert.equal(checks,candidates);assert.equal(found,published);
   return [Math.round(first),Math.round(performance.now()-start)];
  }
  const coldStart=googleCalls,cold=await measure(),beforeWarm=googleCalls,warm=await measure();
  assert.equal(googleCalls,beforeWarm,'Warm map reuses the candidate list');
  console.log(`FIXTURE ${name}: ${candidates} candidates, ${published} published, ${beforeWarm-coldStart}/0 cold/warm provider calls, first/full ms ${cold.join('/')}, ${warm.join('/')}`);
 }
 const cachedMetro={latitude:metroFixture.latitude,longitude:metroFixture.longitude,bounds:{north:metroFixture.latitude+.2,south:metroFixture.latitude-.2,east:metroFixture.longitude+.2,west:metroFixture.longitude-.2}};
 const paidBefore=googleCalls;
 assert.equal((await handler(req({...cachedMetro,latitude:cachedMetro.latitude+.001}))).status,200);
 assert.equal(googleCalls,paidBefore,'A center nudge within identical bounds does not create a paid lookup');
 const uncached={...cachedMetro,bounds:{...cachedMetro.bounds,north:cachedMetro.bounds.north+.02}};
 deniedLimiter='happy-discovery-provider';r=await handler(req(uncached));assert.equal(r.status,429);
 data=await r.json();assert.equal(data.code,'provider_hourly_limit');assert(data.retry_after_seconds>0);
 deniedLimiter='happy-discovery-user';r=await handler(req(uncached));assert.equal((await r.json()).code,'user_rate_limit');
 deniedLimiter=null;reservationCeiling=reservations;
 assert.equal((await (await handler(req(uncached))).json()).code,'provider_monthly_limit');
 discoveryEnabled=false;
 assert.equal((await (await handler(req(uncached))).json()).code,'discovery_disabled');
 assert.equal(googleCalls,paidBefore,'Rejected reservations never reach Places');
 assert(!JSON.stringify(data).includes('server-key'));console.log('PASS: nationwide coordinates, bounded discovery, batch continuation, cache, auth/budgets, robots, local identity, pinned public DNS, URL and content guards.');
})().catch(e=>{console.error(e);process.exit(1);});
