import {test} from "node:test";
import assert from "node:assert/strict";
import {makeHandler} from "../supabase/functions/ios-push/handler.mjs";
const id="12345678-1234-4234-8234-123456789abc", session="12345678-1234-4234-8234-123456789abd", installation="12345678-1234-4234-8234-123456789abe";
function request(action,fields={},headers={}){
 return new Request("https://example.invalid",{method:"POST",headers,body:JSON.stringify({action,installation_id:installation,...fields})});
}
function setup(overrides={}){
 const calls=[];
 const handler=makeHandler({enabled:true,dispatchSecret:"x".repeat(48), verifyUser:async h=>h==="Bearer verified"?{id,session}:null,
 device:async args=>{calls.push(args);return {status:"enabled"};},claim:async()=>[],finish:async()=>{},send:async()=>({status:"accepted"}),...overrides});
 return {handler,calls};
}
test("default disabled refuses device binding",async()=>{
 const {handler,calls}=setup({enabled:false});
 const res=await handler(request("bind",{token:"ab".repeat(32)}, {authorization:"Bearer verified"}));
 assert.equal((await res.json()).status,"unavailable");assert.equal(calls.length,0);
});
test("spoofed user rejected; verified account used instead of client supplied ID",async()=>{
 const {handler,calls}=setup();
 assert.equal((await handler(request("bind",{token:"ab".repeat(32)}))).status,401);
 const res=await handler(request("bind",{user_id:installation,token:"AB".repeat(32),prefs:{social:false}},{authorization:"Bearer verified"}));
 assert.equal(res.status,200);assert.equal(calls[0].p_user,id);assert.equal(calls[0].p_session,session);
 assert.equal(calls[0].p_token,"ab".repeat(32));assert.equal(calls[0].p_prefs.social,false);
});
test("invalid token and arbitrary send requests rejected",async()=>{
 const {handler,calls}=setup();
 assert.equal((await handler(request("bind",{token:"bad"},{authorization:"Bearer verified"}))).status,400);
 assert.equal((await handler(request("send",{token:"ab".repeat(32)},{authorization:"Bearer verified"}))).status,400);
 assert.equal(calls.length,0);
});
test("dispatcher needs independent secret and can't send when disabled",async()=>{
 let claimed=0;
 const {handler}=setup({enabled:false,claim:async()=>{claimed++;return [];}});
 assert.equal((await handler(request("dispatch",{}, {authorization:"Bearer verified"}))).status,403);
 assert.equal((await (await handler(request("dispatch",{}, {"x-tr-push-dispatch":"x".repeat(48)}))).json()).status,"unavailable");
 assert.equal(claimed,0);
});
test("dispatch only uses server queued notification and finishes lease",async()=>{
 let finished;
 const {handler}=setup({claim:async()=>[{id,lease:session,token:"ab".repeat(32),notification_id:installation,created_at:new Date().toISOString()}],finish:async row=>{finished=row;},send:async job=>{assert.equal(job.notificationId,installation);return {status:"accepted"};}});
 const res=await handler(request("dispatch",{token:"attacker supplied"},{ "x-tr-push-dispatch":"x".repeat(48)}));
 assert.equal((await res.json()).accepted,1);assert.deepEqual(finished,{p_id:id,p_lease:session,p_result:"accepted"});
});

test("scheduler signature has to be verified independently of user auth",async()=>{
 let claimed=0;const {handler}=setup({authorizeDispatcher:async(t,s)=>t==="1234567890"&&s==="signed",claim:async()=>{claimed++;return [];}});
 assert.equal((await handler(request("dispatch",{}, {"x-tr-push-dispatch":"x".repeat(48),authorization:"Bearer verified"}))).status,403);
 assert.equal((await handler(request("dispatch",{}, {"x-tr-push-time":"1234567890","x-tr-push-dispatch":"signed"}))).status,200);assert.equal(claimed,1);
});

test("signed diagnostics never claims or dispatches jobs",async()=>{const {handler}=setup({claim:async()=>{throw Error("unexpected");}});const r=await handler(request("diagnostics",{}, {"x-tr-push-dispatch":"x".repeat(48)}));assert.equal((await r.json()).status,"configured");});
