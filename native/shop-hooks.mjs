// Change the native bundle only; fail if the reviewed settings/script location changes.
export function installShop(html){
 const script='<script src="app-pro.js"></script>';
 const settings='<div id="proEntry" class="card" hidden>';
 const replace=(a,b)=>{if(html.split(a).length!==2)throw Error('Shop integration anchor changed: '+a);html=html.replace(a,b);};
 replace(script,script+'\n<link rel="stylesheet" href="app-shop.css">\n<script src="shop-config.js"></script>\n<script defer src="app-shop.js"></script>');
 replace(settings,'<div id="trShopEntry" class="card" hidden><div class="section-title">TableRec Shop</div><p>Shop our apparel collection.</p><button type="button" class="secondary">Explore shop</button></div>'+settings);
 return html;
}
