// Run It website lookup: dependency-injected for no-spend regression tests.
const PLACE_ID = /^[A-Za-z0-9_-]{1,255}$/;
const ALLOWED_ORIGINS = new Set(["https://tablerec.co","https://www.tablerec.co","https://ryanantjohnson.github.io","capacitor://localhost","http://localhost","https://localhost"]);
export function safeWebsite(value) {
  if(typeof value !== "string" || !value.trim()) return null;
  try {
    const url = new URL(value);
    return ["https:", "http:"].includes(url.protocol) && !url.username && !url.password && url.hostname ? url.href : null;
  } catch { return null; }
}
export function makeHandler({ authenticate, reserve, googleKey, enabled, googleFetch = fetch }) {
  return async function handle(req) {
    const origin = req.headers.get("origin");
    const headers = {"Content-Type":"application/json","Cache-Control":"no-store","Vary":"Origin","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS"};
    if(origin && ALLOWED_ORIGINS.has(origin)) headers["Access-Control-Allow-Origin"] = origin;
    const json = (data,status=200,extra={}) => new Response(JSON.stringify(data),{status,headers:{...headers,...extra}});
    if(origin && !ALLOWED_ORIGINS.has(origin)) return json({error:"Origin not allowed"},403);
    if(req.method === "OPTIONS") return new Response(null,{status:204,headers});
    if(req.method !== "POST") return json({error:"Method not allowed"},405);
    try {
      if(Number(req.headers.get("content-length") || 0) > 4096) return json({error:"Request too large"},413);
      const raw = await req.text();
      if(new TextEncoder().encode(raw).byteLength > 4096) return json({error:"Request too large"},413);
      let body;
      try { body=JSON.parse(raw); } catch { return json({error:"Invalid request"},400); }
      if(typeof body?.place_id !== "string" || !PLACE_ID.test(body.place_id)) return json({error:"A valid restaurant Place ID is required"},400);
      const user = await authenticate(req.headers.get("authorization"));
      if(!user || user.is_anonymous) return json({error:"Sign in to find a restaurant website"},401);
      if(!enabled || !googleKey) return json({error:"Website lookup is temporarily unavailable. Directions are still available."},503);
      // Atomic service-only reservation. A rejection or DB problem is always fail-closed.
      const allowed = await reserve(user.id);
      if(allowed !== true) return json({error:"Website lookups are temporarily limited. Directions are still available."},429,{"Retry-After":"60"});
      // Only this explicit click may cause one billed Place Details attempt. No retry or prefetch.
      const response = await googleFetch("https://places.googleapis.com/v1/places/"+encodeURIComponent(body.place_id),{
        method:"GET",headers:{"X-Goog-Api-Key":googleKey,"X-Goog-FieldMask":"websiteUri"},signal:AbortSignal.timeout(9000),redirect:"error"
      });
      if(!response.ok) return json({error:"Website lookup is temporarily unavailable. Directions are still available."},502);
      const result=await response.json();
      if(result===null || typeof result!=="object" || Array.isArray(result) || result.error) return json({error:"Website lookup is temporarily unavailable. Directions are still available."},502);
      const website=safeWebsite(result.websiteUri);
      // Do not persist Google website content. A successful empty response is distinct from failure.
      return json(website ? {status:"found",website} : {status:"not_listed",website:null});
    } catch {
      return json({error:"Website lookup is temporarily unavailable. Directions are still available."},503);
    }
  };
}
