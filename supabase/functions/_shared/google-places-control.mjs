// Server-only Places guard. The client never supplies priority or mode.
export const PLACES_CONTROL_MESSAGE="New restaurant searches are temporarily limited. Existing TableRec listings, saved places and ratings are still available.";
export function createPlacesGate({reserve,checkPriority=async()=>false,fetcher=fetch}) {
  let priorityPromise, denied=null;
  return {
    get denied(){return denied;},
    async fetch(url,options) {
      try {
        let decision=await reserve(false);
        if(decision==="conserve") {
          priorityPromise??=Promise.resolve().then(checkPriority).catch(()=>false);
          if(await priorityPromise===true)decision=await reserve(true);
        }
        if(decision!=="allowed"){
          denied=decision==="paused"||decision==="conserve"?decision:"unavailable";
          return new Response(JSON.stringify({error:PLACES_CONTROL_MESSAGE,code:"google_places_"+denied}),{status:503});
        }
      } catch {denied="unavailable";return new Response(JSON.stringify({error:PLACES_CONTROL_MESSAGE,code:"google_places_unavailable"}),{status:503});}
      return fetcher(url,options);
    }
  };
}
// Existing authorization RPC uses caller JWT. Never accept a client-supplied membership flag.
export async function checkPlacesPriority({url,service,authorization,fetcher=fetch}) {
  if(!authorization?.startsWith("Bearer "))return false;
  const response=await fetcher(url+"/rest/v1/rpc/has_tablerec_pro",{method:"POST",headers:{apikey:service,Authorization:authorization,"Content-Type":"application/json"},body:"{}",signal:AbortSignal.timeout(5000)});
  return response.ok&&await response.json()===true;
}
export function restPlacesReserve({url,service,fetcher=fetch}){
  return async priority=>{
    const response=await fetcher(url+"/rest/v1/rpc/reserve_tr_google_places_request",{method:"POST",headers:{apikey:service,Authorization:"Bearer "+service,"Content-Type":"application/json"},body:JSON.stringify({p_priority:priority===true}),signal:AbortSignal.timeout(5000)});
    return response.ok?await response.json():"unavailable";
  };
}
