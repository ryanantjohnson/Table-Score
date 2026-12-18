import {createPlacesGate,restPlacesReserve,checkPlacesPriority,PLACES_CONTROL_MESSAGE} from "../_shared/google-places-control.mjs";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";
import { makeHandler } from "./handler.mjs";

const url=Deno.env.get("SUPABASE_URL");
const service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const sb=url && service ? createClient(url,service,{
  auth:{persistSession:false,autoRefreshToken:false},
  global:{fetch:(input,init)=>fetch(input,{...init,signal:AbortSignal.timeout(8000)})}
}) : null;
Deno.serve(req=>{
const gate=createPlacesGate({reserve:restPlacesReserve({url:url||'',service:service||''}),checkPriority:()=>checkPlacesPriority({url:url||'',service:service||'',authorization:req.headers.get('authorization')})});
return makeHandler({
  googleFetch:(input:string,init:RequestInit)=>gate.fetch(input,init),
  enabled:Deno.env.get("RUN_IT_WEBSITE_LOOKUP_ENABLED")==="true",
  googleKey:Deno.env.get("GOOGLE_PLACES_API_KEY") || Deno.env.get("GOOGLE_MAPS_API_KEY") || Deno.env.get("GOOGLE_API_KEY"),
  async authenticate(header: string|null) {
    if(!sb || !header?.startsWith("Bearer ")) return null;
    const {data,error}=await sb.auth.getUser(header.slice(7));
    return error ? null : data.user;
  },
  async reserve(userId: string) {
    if(!sb) return false;
    const {data,error}=await sb.rpc("reserve_run_it_website_lookup",{p_user_id:userId});
    if(error) throw new Error("Website budget reservation unavailable");
    return data===true;
  }
})(req);
});
