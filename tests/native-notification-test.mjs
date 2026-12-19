import {test} from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import {JSDOM} from "jsdom";
const html=fs.readFileSync("index.html","utf8");
const platform=fs.readFileSync("app-platform.js","utf8");
const workflow=fs.readFileSync(".github/workflows/tablerec-ios-release.yml","utf8");
const swift=fs.readFileSync("native/TableRecNotificationTest.swift","utf8");
const uiCode=html.match(/let trNativeAlertTestPending=false[\s\S]*?(?=async function requestBrowserNotifications)/)[0];
const markup=html.match(/<div id="trNativeAlertTestRow"[\s\S]*?<\/div>\s*<\/div>\s*<div class="card" data-account-only>/)[0].split('<div class="card" data-account-only>')[0];
test("local native alert adapter makes no request until explicitly invoked",async()=>{
 const calls=[],native={navigator:{},Capacitor:{isNativePlatform:()=>true,isPluginAvailable:name=>name==="TableRecNotificationTest",nativePromise:async(name,method,options)=>{calls.push({name,method,options});return method==="status"?{authorization:"authorized"}:{status:"scheduled",seconds:15};}}};
 vm.runInNewContext(platform,{window:native});
 assert.equal(calls.length,0);assert.equal(native.tableRecNativeAlertTest.available,true);
 assert.equal((await native.tableRecNativeAlertTest.status()).authorization,"authorized");
 assert.equal((await native.tableRecNativeAlertTest.schedule()).status,"scheduled");
 assert.deepEqual(calls.map(x=>x.method),["status","schedule"]);
 const web={navigator:{}};
 vm.runInNewContext(platform,{window:web});assert.equal(web.tableRecNativeAlertTest.available,false);
 await assert.rejects(()=>web.tableRecNativeAlertTest.schedule(),/unavailable/);
});
test("founder alone sees test, schedules on tap, sees honest local result",async()=>{
 const dom=new JSDOM("<body>"+markup+"</body>");
 const d=dom.window.document;
 const calls=[];
 const ctx={document:d,currentUser:{id:"founder"},isOGAccount:()=>ctx.currentUser?.id==="founder",window:{tableRecNativeAlertTest:{available:true,status:async()=>{calls.push("status");return {authorization:"authorized"};},schedule:async()=>{calls.push("schedule");return {status:"scheduled",seconds:15};}}}};
 vm.createContext(ctx);vm.runInContext(uiCode,ctx);
 ctx.currentUser={id:"member"};vm.runInContext("trUpdateNativeAlertTestUI()",ctx);
 assert(d.getElementById("trNativeAlertTestRow").classList.contains("hidden"));
 await vm.runInContext("trScheduleNativeAlertTest()",ctx);assert.deepEqual(calls,[]);
 ctx.currentUser={id:"founder"};vm.runInContext("trUpdateNativeAlertTestUI()",ctx);
 await new Promise(resolve=>setImmediate(resolve));
 assert(!d.getElementById("trNativeAlertTestRow").classList.contains("hidden"));assert.deepEqual(calls,["status"]);
 await vm.runInContext("trScheduleNativeAlertTest()",ctx);
 assert.deepEqual(calls,["status","schedule"]);
 assert.match(d.getElementById("trNativeAlertTestStatus").textContent,/15 seconds.*local test, not remote push/);
 ctx.window.tableRecNativeAlertTest.schedule=async()=>({status:"denied"});
 await vm.runInContext("trScheduleNativeAlertTest()",ctx);
 assert.match(d.getElementById("trNativeAlertTestStatus").textContent,/disabled.*iPhone Settings/);
 dom.window.close();
});
test("iOS workflow includes local-only Swift diagnostic and bridge registration",()=>{
 assert.match(workflow,/cp TableRecNotificationTest.swift ios\/App\/App\/TableRecNotificationTest.swift/);
 assert.match(workflow,/registerPluginInstance\(TableRecNotificationTestPlugin\(\)\)/);
 assert.match(workflow,/add_file_reference\(diagnostic, true\)/);
 assert.match(swift,/requestAuthorization\(options: \[\.alert, \.sound\]\)/);
 assert.match(swift,/UNTimeIntervalNotificationTrigger\(timeInterval: delay, repeats: false\)/);
 assert.match(swift,/private let delay: TimeInterval = 15/);
 assert.doesNotMatch(swift,/registerForRemoteNotifications|URLSession|Firebase/);
});

const pushCode=html.match(/const trAlertCategories=[\s\S]*?(?=async function trUnbindPushOnSignOut)/)[0];
function pushHarness({authorization="authorized",opt=null,prefs=null,registration="registered",holdFirstBind=false}={}){
 const status={textContent:""},classes=new Set(),button={textContent:"",disabled:false,onclick:null,classList:{add:k=>classes.add(k),toggle:(k,on)=>on?classes.add(k):classes.delete(k),contains:k=>classes.has(k)}};
 const storage=new Map(),calls=[];if(opt)storage.set("tr_ios_push_opt_member",opt);if(prefs)storage.set("tr_alert_prefs_member",JSON.stringify(prefs));
 let finishBind=null;
 const ctx={document:{getElementById:id=>id==="browserNotificationStatus"?status:button},currentUser:{id:"member"},window:{Capacitor:{isNativePlatform:()=>true},tableRecPush:{available:true,status:async()=>({entitled:true,authorization,installation_id:"device"}),register:async prompt=>{calls.push({action:"register",prompt});return {status:registration,installation_id:"device",token:"test-token"};}}},localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)},db:{functions:{invoke:async(_name,{body})=>{
  calls.push(JSON.parse(JSON.stringify(body)));
  if(body.action==="bind"&&holdFirstBind&&!finishBind) return new Promise(resolve=>{finishBind=()=>resolve({data:{status:"enabled"},error:null});});
  return {data:{status:body.action==="status"?"available":body.action==="unbind"?"disabled":"enabled"},error:null};
 }}},console};
 vm.createContext(ctx);vm.runInContext(pushCode,ctx);
 return {status,button,calls,storage,run:expr=>vm.runInContext(expr,ctx),finishBind:()=>finishBind()};
}
const pushTick=()=>new Promise(resolve=>setImmediate(resolve));
test("connected iPhone shows category switches as the control, no master disable button",async()=>{
 const h=pushHarness();
 await h.run("trRefreshPush()");
 assert.match(h.status.textContent,/Notifications are on/);
 assert(h.button.classList.contains("hidden"));
 assert.equal(h.button.onclick,null);
 assert.deepEqual(h.calls.find(c=>c.action==="bind").prefs,{social:true,engagement:true,other:true});
 h.run('trSetAlertPreference("engagement",false)');await pushTick();
 assert.deepEqual(h.calls.filter(c=>c.action==="bind").at(-1).prefs,{social:true,engagement:false,other:true});
 assert(h.button.classList.contains("hidden"));
});
test("all categories off does not turn on any alerts or change device permission",async()=>{
 const h=pushHarness({prefs:{social:false,engagement:false,other:false}});
 await h.run("trRefreshPush()");
 assert.match(h.status.textContent,/All alert categories are off/);
 assert.deepEqual(h.calls.find(c=>c.action==="bind").prefs,{social:false,engagement:false,other:false});
 assert.equal(h.calls.find(c=>c.action==="register").prompt,false);
 assert(h.button.classList.contains("hidden"));
});
test("resume remains available for previous explicit opt-outs",async()=>{
 const h=pushHarness({opt:"no"});
 await h.run("trRefreshPush()");
 assert.equal(h.calls.length,0);
 assert(!h.button.classList.contains("hidden"));
 assert.equal(h.button.textContent,"Resume notifications");
 h.button.onclick();await pushTick();
 assert.equal(h.storage.get("tr_ios_push_opt_member"),"yes");
 assert(h.button.classList.contains("hidden"));
});
test("failed connection offers retry, denied system permission gives settings guidance",async()=>{
 const failed=pushHarness({registration:"failed"});await failed.run("trRefreshPush()");
 assert(!failed.button.classList.contains("hidden"));assert.equal(failed.button.textContent,"Retry connection");
 const denied=pushHarness({authorization:"denied"});await denied.run("trRefreshPush()");
 assert.match(denied.status.textContent,/iPhone Settings/);assert(denied.button.classList.contains("hidden"));
 assert(!denied.calls.some(c=>c.action==="bind"||c.action==="register"));
});
test("rapid changes during a pending push bind sync the final category preferences",async()=>{
 const h=pushHarness({holdFirstBind:true});
 const first=h.run("trRefreshPush()");await pushTick();
 h.run('trSetAlertPreference("social",false)');h.run('trSetAlertPreference("other",false)');h.run('trSetAlertPreference("engagement",false)');
 h.finishBind();await first;await pushTick();
 assert.deepEqual(h.calls.filter(c=>c.action==="bind").map(c=>c.prefs),[{social:true,engagement:true,other:true},{social:false,engagement:false,other:false}]);
 assert.match(h.status.textContent,/All alert categories are off/);assert(h.button.classList.contains("hidden"));
});
