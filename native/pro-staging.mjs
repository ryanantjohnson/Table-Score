import {readFile,writeFile} from 'node:fs/promises';
export const PILOT_URL='https://umebssapbiaitjlwnvtm.supabase.co';
const PUBLIC_KEY="sb_publishable_EYNYC6exFEn-S-NSAkAuFg_ATKDcx94";
export const PILOT_BRANCH='refs/heads/development/1.2-pro-pilot';
export function pilotMode(env){
 if(env.TR_PRO_PILOT!=='1')return false;
 if(env.GITHUB_ACTIONS!=='true'||env.GITHUB_REF!==PILOT_BRANCH||env.GITHUB_EVENT_NAME!=='workflow_dispatch'||env.TR_VERSION!=='1.2')throw Error('Private Pro pilot must use its dedicated internal-only iOS workflow.');
 return true;
}
export function isolatePilotHtml(html){
 function one(pattern,replacement){const m=html.match(pattern);if(!m||m.length!==1)throw Error('Pilot configuration anchor changed: '+pattern.source.slice(0,75));html=html.replace(pattern,replacement);}
 one(/const SUPABASE_URL="https:\/\/jyojnjkpwhwzgarfpepm\.supabase\.co";/g,'const SUPABASE_URL="'+PILOT_URL+'";');
 one(/const SUPABASE_PUBLISHABLE_KEY="sb_publishable_[\w-]+";/g,'const SUPABASE_PUBLISHABLE_KEY="'+PUBLIC_KEY+'";');
 one(/const TABLESCORE_MAPS_BROWSER_KEY="[^"]*";/g,'const TABLESCORE_MAPS_BROWSER_KEY="";');
 one(/const TABLE_REC_AUTH_REDIRECT="[^"]*";/g,'const TABLE_REC_AUTH_REDIRECT="https://pro-pilot.tablerec.invalid/";');
 if(html.includes('jyojnjkpwhwzgarfpepm.supabase.co')||/AIza[\w-]{20,}/.test(html))throw Error('Live backend or Maps credential found in pilot.');
 const csp="default-src 'self' data: blob:; script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: "+PILOT_URL+"/storage/v1/; connect-src 'self' "+PILOT_URL+"/auth/v1/ "+PILOT_URL+"/rest/v1/ "+PILOT_URL+"/storage/v1/; font-src 'self' data:; frame-src 'none'; object-src 'none'; base-uri 'none'";
 const guard="<script>(()=>{const base="+JSON.stringify(PILOT_URL)+",original=window.fetch.bind(window);window.fetch=(input,init)=>{const u=new URL(typeof input==='string'||input instanceof URL?input:input.url,location.href);if(u.origin===base&&/^\\/(auth|rest|storage)\\/v1\\//.test(u.pathname))return original(input,init);if(u.protocol===location.protocol&&u.host===location.host)return original(input,init);return Promise.reject(new Error('External services disabled in this private test.'));};})();</script>";
 one(/<head>/g,'<head>\n<meta http-equiv="Content-Security-Policy" content="'+csp+'">\n'+guard);
 one(/^<body class="booting">/gm,m=>m+'<div style="background:#663300;color:white;text-align:center;padding:5px;font-weight:bold">PRIVATE PRO TEST · No payments</div>');
 return html;
}
// Only generated native files are changed. Never enable real billing in the test.
export async function preparePilot({webDirectory,nativeDirectory,resolve}){
 const target=resolve(webDirectory,'index.html');
 await writeFile(target,isolatePilotHtml(await readFile(target,'utf8')));
 const cfg={showEntry:true,privatePilot:true,purchasesEnabled:false,billingEnabled:false,nativeIconsEnabled:false,earlyAccessEnabled:true,publicStylesEnabled:false,mapEnabled:false,entitlement:'tablerec_pro',offering:'tablerec_pro',iosPublicKey:'',androidPublicKey:'',features:{happyHour:true,cookAtHome:true,customization:true}};
 await writeFile(resolve(webDirectory,'pro-config.js'),'window.TableRecProConfig=Object.freeze('+JSON.stringify(cfg)+');\n');
 const path=resolve(nativeDirectory,'capacitor.config.json'),config=JSON.parse(await readFile(path,'utf8'));
 if(config.appId!=='com.ryanantjohnson.tablerec')throw Error('Unexpected bundle ID');
 config.appName='TableRec Pro Test';config.server={hostname:'pro-pilot.tablerec.invalid',iosScheme:'capacitor'};
 config.plugins={...config.plugins,CapacitorHttp:{enabled:false}};
 await writeFile(path,JSON.stringify(config,null,2)+'\n');
}
