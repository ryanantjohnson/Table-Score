import {test} from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import {resolveLocation,validCoordinates} from "../supabase/functions/restaurant-location/handler.mjs";
const restaurant={id:"existing",google_place_id:"Place_Existing",latitude:null,longitude:null};
const future=new Date(Date.now()+60000).toISOString();
function scenario(overrides={}){
  const calls=[];
  const deps={restaurant,readCache:async id=>{calls.push(["read",id]);return null;},reserve:async()=>{calls.push(["reserve"]);return true;},lookup:async id=>{calls.push(["lookup",id]);return {id,location:{latitude:34,longitude:-84}};},writeCache:async(id,coords)=>calls.push(["write",id,coords]),...overrides};
  return {calls,deps};
}
test("existing coordinates need no provider call; zero or missing is not valid",async()=>{
  assert.equal(validCoordinates(null,null),false);assert.equal(validCoordinates(0,0),false);
  const {calls,deps}=scenario({restaurant:{...restaurant,latitude:34,longitude:-84}});
  assert.equal((await resolveLocation(deps)).status,"resolved");assert.deepEqual(calls,[]);
});
test("cached exact place resolves without spend",async()=>{
  const {calls,deps}=scenario({readCache:async()=>({latitude:34,longitude:-84,expires_at:future})});
  assert.equal((await resolveLocation(deps)).status,"resolved");assert.deepEqual(calls,[]);
});
test("missing coordinate recovery uses exact place ID, never a name/address search",async()=>{
  const {calls,deps}=scenario();const result=await resolveLocation(deps);
  assert.deepEqual(result,{status:"resolved",restaurant_id:"existing",google_place_id:"Place_Existing",latitude:34,longitude:-84});
  assert.deepEqual(calls.map(x=>x[0]),["read","reserve","lookup","write"]);
  assert.equal(calls[2][1],"Place_Existing");
});
test("rate or owner gate denied; no lookup",async()=>{
  const {calls,deps}=scenario({reserve:async()=>false});
  assert.equal((await resolveLocation(deps)).status,"limited");assert.deepEqual(calls,[["read","Place_Existing"]]);
});
test("expired cache & mismatching place must not return or store wrong coordinates",async()=>{
  const {calls,deps}=scenario({readCache:async()=>({latitude:1,longitude:2,expires_at:"2000-01-01"}),lookup:async()=>({id:"Other",location:{latitude:34,longitude:-84}})});
  assert.equal((await resolveLocation(deps)).status,"unavailable");assert.deepEqual(calls,[["reserve"]]);
});
test("no linked place means no request",async()=>{
  const {calls,deps}=scenario({restaurant:{...restaurant,google_place_id:null}});
  assert.equal((await resolveLocation(deps)).status,"unavailable");assert.deepEqual(calls,[]);
});
const html=fs.readFileSync("index.html","utf8");
const tapCode=html.slice(html.indexOf("let trNativeTapBusy="),html.indexOf("async function openNotification(id,notification="));
function tapContext({row={id:"notice",metadata:{rating_id:"rating",comment_id:"comment"},type:"comment_mention"},error=null}={}){
  const calls=[];const context={window:{tableRecPush:{available:true,pendingTap:async()=>({notification_id:"notice"}),ackTap:async id=>calls.push(["ack",id])}},document:{hidden:false,body:{classList:{contains:()=>false}},getElementById:()=>null},currentUser:{id:"viewer"},db:{from:name=>{calls.push(["from",name]);return {select(){return this},eq(key,value){calls.push([key,value]);return this},maybeSingle:async()=>({data:row,error})}}},loadSocialCounts:async()=>{},openNotification:async(id,n)=>calls.push(["open",id,n.metadata.comment_id]),openNotifications:async()=>calls.push(["inbox"]),console};
  vm.createContext(context);vm.runInContext(tapCode+"\ntrNativeTapReady=true;",context);return {context,calls};
}
test("native tap fetches exact authenticated notification and routes tagged comment before ack",async()=>{
  const {context,calls}=tapContext();await vm.runInContext("trDrainNativeNotificationTap()",context);
  assert.deepEqual(calls,[["from","notifications"],["id","notice"],["user_id","viewer"],["open","notice","comment"],["ack","notice"]]);
});
test("missing notification opens inbox without routing another user's content",async()=>{
  const {context,calls}=tapContext({row:null});await vm.runInContext("trDrainNativeNotificationTap()",context);
  assert.deepEqual(calls.slice(-2),[["inbox"],["ack","notice"]]);
});
test("failed notification fetch is not acknowledged so it can retry",async()=>{
  const {context,calls}=tapContext({error:"network"});await vm.runInContext("trDrainNativeNotificationTap()",context);
  assert(!calls.some(x=>x[0]==="ack"||x[0]==="open"));
});
test("native app stores the ID before startup and uses Capacitor's existing push router",()=>{
  const swift=fs.readFileSync("native/TableRecPush.swift","utf8");
  const workflow=fs.readFileSync(".github/workflows/tablerec-ios-release.yml","utf8");
  assert(swift.includes("UNNotificationDefaultActionIdentifier"));assert(swift.includes("UserDefaults.standard.set(value, forKey: tapKey)"));
  assert(workflow.includes("notificationRouter.pushNotificationHandler = TableRecPushService.shared"));
  assert(html.includes('db.functions.invoke("restaurant-location"'));assert(html.includes("recovered.google_place_id===data.google_place_id"));
  assert(html.includes('.eq("rating_id",ratingId).eq("id",linked).maybeSingle()'));
});
