// 1.1 production bridge: the live project does not yet have the newer shared Places RPC.
// One isolated DB reservation per explicit click; fail closed without it.
import {makeHandler} from "./handler.mjs";
export function createLiveHandler({env=(key)=>Deno.env.get(key), fetcher=fetch}={}) {
  const url=env("SUPABASE_URL"), service=env("SUPABASE_SERVICE_ROLE_KEY");
  const googleKey=env("GOOGLE_PLACES_API_KEY")||env("GOOGLE_MAPS_API_KEY")||env("GOOGLE_API_KEY");
  const call=(path,init)=>fetcher(url+path,{...init,signal:AbortSignal.timeout(8000),redirect:"error"});
  return makeHandler({
    enabled:!!url&&!!service, googleKey,
    googleFetch:fetcher,
    async authenticate(header) {
      if(!url||!service||!/^Bearer [^\s]+$/i.test(header||""))return null;
      const res=await call("/auth/v1/user",{headers:{apikey:service,Authorization:header}});
      if(!res.ok)return null;
      const user=await res.json();
      return typeof user?.id==="string"&&/^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(user.id)&&user.is_anonymous!==true&&user.role==="authenticated"?user:null;
    },
    async reserve(userId) {
      if(!url||!service)return false;
      const res=await call("/rest/v1/rpc/reserve_run_it_website_live_lookup",{
        method:"POST",headers:{apikey:service,Authorization:"Bearer "+service,"Content-Type":"application/json"},body:JSON.stringify({p_user_id:userId})
      });
      if(!res.ok)throw Error("Website reservation unavailable");
      return await res.json()===true;
    }
  });
}
