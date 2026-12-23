// Native staging only. Production index and signed store release are unchanged.
export function installBusiness(html,{enabled=false}={}){
 if(!enabled)return html;
 if(!html.includes('const SUPABASE_URL="https://umebssapbiaitjlwnvtm.supabase.co";'))throw Error('Business development requires the isolated staging backend.');
 const replace=(a,b)=>{if(html.split(a).length!==2)throw Error('Business integration anchor changed: '+a.slice(0,90));html=html.replace(a,b);};
 replace('<script src="app-pro.js"></script>','<script src="app-pro.js"></script>\n<link rel="stylesheet" href="app-business.css">\n<script defer src="business/registration.js"></script>\n<script defer src="business/storefront-client.js"></script>\n<script defer src="app-business.js"></script>');
 replace('<div id="proEntry" class="card" hidden>','<div id="trBusinessEntry" class="card" hidden><div class="section-title">TableRec Business</div><p>Manage your restaurant.</p><button type="button" class="secondary">Restaurant management</button></div><div id="proEntry" class="card" hidden>');
 replace('  selectedRestaurantId=r.id;','  selectedRestaurantId=r.id;\n  window.TableRecBusiness?.loadGuest(r.id);');
 replace('<div id="rMeta" class="muted" style="font-size:12px;margin-top:4px">TableRec community ratings</div>','<div id="rMeta" class="muted" style="font-size:12px;margin-top:4px">TableRec community ratings</div><div id="trBusinessGuest" hidden></div>');
 return html;
}
