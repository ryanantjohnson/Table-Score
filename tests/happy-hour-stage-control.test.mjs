import test from 'node:test';
import assert from 'node:assert/strict';
import {createHandler} from '../supabase/functions/discover-happy-hours-staging/handler.mjs';
const json=x=>new Response(JSON.stringify(x));
test('staging reservation denial reads the actual v12 pause row, never calls Google',async()=>{
 for(const [paused,code] of [[true,'discovery_disabled'],[false,'provider_monthly_limit'],[null,'reservation_unavailable']]){
  let providerCalls=0,lookup=0;
  const env=k=>({SUPABASE_URL:'https://umebssapbiaitjlwnvtm.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'fixture',GOOGLE_PLACES_API_KEY:'fixture'})[k];
  const fetcher=async url=>{
   if(url.endsWith('/auth/v1/user'))return json({id:'fixture-member'});
   if(url.endsWith('/has_tablerec_pro'))return json(true);
   if(url.endsWith('/consume_edge_rate_limit'))return json([{allowed:true}]);
   if(url.endsWith('/get_edge_cache'))return json(null);
   if(url.endsWith('/reserve_happy_staging_monthly_request'))return json(false);
   if(url.includes('/happy_hour_provider_control_v12?singleton=eq.true&select=paused')){lookup++;return json(paused===null?[]:[{paused}]);}
   if(url.includes('places.googleapis.com'))providerCalls++;
   throw Error('Unexpected fixture request '+url);
  };
  const h=createHandler({env,fetcher});
  const r=await h(new Request('https://fixture.invalid',{method:'POST',headers:{Authorization:'Bearer fixture'},body:JSON.stringify({latitude:33.4484,longitude:-112.074})}));
  assert.equal(r.status,429);assert.equal((await r.json()).code,code);assert.equal(providerCalls,0);assert.equal(lookup,1);
 }
});
