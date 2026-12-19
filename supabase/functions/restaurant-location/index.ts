import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { resolveLocation } from "./handler.mjs";
const origins=new Set(["https://ryanantjohnson.github.io","https://tablerec.co","https://www.tablerec.co","capacitor://localhost","http://localhost","https://localhost"]);
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
Deno.serve(async req=>{
  const origin=req.headers.get("origin");
  const cors={"Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Access-Control-Allow-Origin":origin&&origins.has(origin)?origin:"https://ryanantjohnson.github.io","Vary":"Origin"};
  const reply=(status:number,body:unknown)=>new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json","Cache-Control":"no-store"}});
  if(origin&&!origins.has(origin))return reply(403,{status:"unavailable"});
  if(req.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
  if(req.method!=="POST")return reply(405,{status:"unavailable"});
  try{
    const token=req.headers.get("authorization")?.match(/^Bearer (.+)$/i)?.[1];
    if(!token)return reply(401,{status:"unavailable"});
    const url=Deno.env.get("SUPABASE_URL")!,key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const admin=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
    const {data:{user},error:authError}=await admin.auth.getUser(token);
    if(authError||!user||user.is_anonymous)return reply(401,{status:"unavailable"});
    const raw=await req.text();
    if(raw.length>1024)return reply(413,{status:"unavailable"});
    let body;try{body=JSON.parse(raw)}catch{return reply(400,{status:"unavailable"})}
    if(!uuid.test(body?.restaurant_id??""))return reply(400,{status:"unavailable"});
    // Read the canonical restaurant as the caller (including RLS), not a client-specified place ID.
    const caller=createClient(url,key,{global:{headers:{Authorization:"Bearer "+token}},auth:{persistSession:false,autoRefreshToken:false}});
    const {data:restaurant,error}=await caller.from("restaurants").select("id,google_place_id,latitude,longitude").eq("id",body.restaurant_id).maybeSingle();
    if(error)return reply(503,{status:"unavailable"});
    const hash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(user.id)))).map(b=>b.toString(16).padStart(2,"0")).join("");
    const {data:rate,error:rateError}=await admin.rpc("consume_edge_rate_limit",{p_limiter:"restaurant-location",p_caller_hash:hash,p_limit:12,p_window_seconds:60});
    if(rateError||rate?.[0]?.allowed!==true)return reply(200,{status:"limited"});
    const apiKey=Deno.env.get("GOOGLE_PLACES_API_KEY");
    const result=await resolveLocation({
      restaurant,
      async readCache(placeId:string){
        const {data,error}=await admin.from("tr_restaurant_location_cache").select("latitude,longitude,expires_at").eq("place_id",placeId).gt("expires_at",new Date().toISOString()).maybeSingle();
        if(error)throw error;return data;
      },
      async reserve(){
        if(!apiKey)return false;
        const {data,error}=await admin.rpc("reserve_tr_restaurant_location_request");
        return !error&&data===true;
      },
      async lookup(placeId:string){
        const r=await fetch("https://places.googleapis.com/v1/places/"+encodeURIComponent(placeId),{headers:{"X-Goog-Api-Key":apiKey!,"X-Goog-FieldMask":"id,location"},signal:AbortSignal.timeout(8000),redirect:"error"});
        return r.ok?await r.json():null;
      },
      async writeCache(placeId:string,coords:{latitude:number,longitude:number}){
        const {error}=await admin.from("tr_restaurant_location_cache").upsert({place_id:placeId,...coords,expires_at:new Date(Date.now()+6*86400000).toISOString()});
        if(error)throw error;
      }
    });
    return reply(200,result);
  }catch(err){console.warn("restaurant location recovery failed");return reply(503,{status:"unavailable"});}
});
