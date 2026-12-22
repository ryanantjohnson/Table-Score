import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const reply=(code:number, data:unknown)=>new Response(JSON.stringify(data),{status:code,headers:{"Content-Type":"application/json","Cache-Control":"no-store"}});
Deno.serve(async req=>{
  if(req.method!=="POST")return reply(405,{ok:false});
  try {
    const raw=await req.text();
    if(raw.length>1024)return reply(413,{ok:false});
    const {ticket}=JSON.parse(raw);
    if(typeof ticket!=="string"||!/^[a-f0-9-]{72}$/i.test(ticket))return reply(401,{ok:false});
    const key=Deno.env.get("GOOGLE_PLACES_API_KEY");
    if(!key)return reply(503,{ok:false,reason:"provider_unavailable"});
    const admin=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,{auth:{persistSession:false,autoRefreshToken:false}});
    const {data:rows,error}=await admin.rpc("claim_tr_location_repair_batch",{p_ticket:ticket});
    if(error)return reply(503,{ok:false,reason:"claim_failed"});
    if(!Array.isArray(rows)||!rows.length)return reply(401,{ok:false});
    let attempted=0,resolved=0,limited=0,failed=0;
    for(let i=0;i<rows.length;i+=4){
      await Promise.all(rows.slice(i,i+4).map(async ({place_id}: {place_id:string})=>{
        try {
          if(typeof place_id!=="string"||!place_id.trim()||place_id.length>512){failed++;return;}
          const {data:allowed,error:reserveError}=await admin.rpc("reserve_tr_restaurant_location_request");
          if(reserveError||allowed!==true){limited++;return;}
          attempted++;
          const result=await fetch("https://places.googleapis.com/v1/places/"+encodeURIComponent(place_id),{headers:{"X-Goog-Api-Key":key,"X-Goog-FieldMask":"id,location"},signal:AbortSignal.timeout(8000),redirect:"error"});
          if(!result.ok){failed++;return;}
          const data=await result.json(),lat=data?.location?.latitude,lng=data?.location?.longitude;
          if(data?.id!==place_id||typeof lat!=="number"||typeof lng!=="number"||!Number.isFinite(lat)||!Number.isFinite(lng)||Math.abs(lat)>90||Math.abs(lng)>180||(lat===0&&lng===0)){failed++;return;}
          const {error:writeError}=await admin.from("tr_restaurant_location_cache").upsert({place_id,latitude:lat,longitude:lng,expires_at:new Date(Date.now()+28*86400000).toISOString()});
          if(writeError){failed++;return;}
          resolved++;
        }catch{failed++;}
      }));
    }
    return reply(200,{ok:true,claimed:rows.length,attempted,resolved,limited,failed});
  }catch{return reply(400,{ok:false});}
});
