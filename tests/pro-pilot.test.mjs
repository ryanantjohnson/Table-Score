import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {isolatePilotHtml,pilotMode,PILOT_URL,PILOT_BRANCH} from '../native/pro-staging.mjs';
const src=readFileSync(new URL('../app-pro.js',import.meta.url),'utf8');
const purchase=readFileSync(new URL('../pro-purchase-model.js',import.meta.url),'utf8');
const env={TR_PRO_PILOT:'1',GITHUB_ACTIONS:'true',GITHUB_REF:PILOT_BRANCH,GITHUB_EVENT_NAME:'workflow_dispatch',TR_VERSION:'1.2'};
test('only manual isolated branch permits pilot',()=>{
 assert.equal(pilotMode({}),false);assert.equal(pilotMode(env),true);
 for(const other of [{GITHUB_REF:'refs/heads/main'},{GITHUB_EVENT_NAME:'push'},{TR_VERSION:'1.1'},{GITHUB_ACTIONS:'false'}])assert.throws(()=>pilotMode({...env,...other}));
});
test('actual app HTML switches the backend, disables paid Maps and adds network restrictions',async()=>{
 const original=readFileSync(process.env.TR_PILOT_FIXTURE||new URL('../index.html',import.meta.url),'utf8');
 const html=isolatePilotHtml(original);
 assert.match(html,/PRIVATE PRO TEST/);assert.match(html,/Content-Security-Policy/);assert.match(html,/const TABLESCORE_MAPS_BROWSER_KEY="";/);
 assert(!html.includes('jyojnjkpwhwzgarfpepm.supabase.co'));assert(!/AIza[\w-]{20,}/.test(html));
 assert.throws(()=>isolatePilotHtml(html));
 const script=html.match(/<script>\(\(\)=>\{const base=.*?<\/script>/s)[0].slice(8,-9);
 const calls=[],window={fetch:async(u)=>{calls.push(u);return 'ok'}};
 runInNewContext(script,{window,URL,location:new URL('https://pro-pilot.tablerec.invalid/')});
 for(const allowed of ['/auth/v1/token','/rest/v1/rpc/get_my_pro_access_v12','/storage/v1/object/test'])await window.fetch(PILOT_URL+allowed);
 for(const forbidden of [PILOT_URL+'/functions/v1/restaurant-contact','https://jyojnjkpwhwzgarfpepm.supabase.co/rest/v1/profiles','https://maps.googleapis.com/maps/api/place/details'])await assert.rejects(window.fetch(forbidden));
 assert.equal(calls.length,3);
});
function statusFixture({url=PILOT_URL,pilot=true,billing=false,active=true,source='tester',responseId='tester-id',userId='tester-id',rpcError=false}={}){
 const calls=[],win={TableRecProConfig:{showEntry:true,privatePilot:pilot,billingEnabled:billing,purchasesEnabled:false,features:{happyHour:true,cookAtHome:true,customization:true}}};
 const ctx={window:win,document:{addEventListener(){}},SUPABASE_URL:url,currentUser:{id:userId},db:{rpc:async n=>{calls.push(n);return {data:{user_id:responseId,active,source},error:rpcError?{}:null}},functions:{invoke:async n=>{calls.push(n);return {data:{user_id:responseId,active,source,purchases_enabled:false}}}}}};
 runInNewContext(purchase,ctx);runInNewContext(src,ctx);return {win,ctx,calls};
}
test('pilot membership reads actual server contract and never calls Edge or billing',async()=>{
 const f=statusFixture();assert.equal(await f.win.TableRecPro.hasAccess(),true);assert.deepEqual(f.calls,['get_my_pro_access_v12']);
 for(const opts of [{active:false,source:'free'},{responseId:'wrong'},{rpcError:true},{active:true,source:'free'}]){const f=statusFixture(opts);assert.equal(await f.win.TableRecPro.hasAccess(),false);}
 for(const opts of [{url:'https://jyojnjkpwhwzgarfpepm.supabase.co'},{billing:true}]){const f=statusFixture(opts);assert.equal(await f.win.TableRecPro.hasAccess(),false);assert.deepEqual(f.calls,[]);}
 const f2=statusFixture({pilot:false});assert.equal(await f2.win.TableRecPro.hasAccess(),true);assert.deepEqual(f2.calls,['pro-status']);
 const f3=statusFixture();f3.ctx.currentUser=null;assert.equal(await f3.win.TableRecPro.hasAccess(),false);assert.deepEqual(f3.calls,[]);
});
