import {test} from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import fs from "node:fs";
const html=fs.readFileSync(new URL("../index.html",import.meta.url),"utf8");
const code=html.match(/const whereEatNoWebsite=new WeakSet\(\);[\s\S]*?(?=function openWhereEatDirections)/)[0];
function fixture(data,guest=false){
 let invokes=0,opens=0,signins=0,alerts=0;
 const btn={disabled:false,textContent:"Find website",isConnected:true};
 const ctx={URL,whereEatPick:{google_place_id:"ChIJ_example"},currentUser:guest?null:{id:"123"},window:{open:()=>opens++},openAccount:()=>signins++,alert:()=>alerts++,document:{getElementById:id=>id==="whereWebsiteBtn"?btn:{classList:{contains:()=>false}}},tableRecInvokeRestaurant:async(name,options)=>{invokes++;assert.equal(name,"run-it-website");assert.equal(options.body.place_id,"ChIJ_example");return {data};}};
 vm.createContext(ctx);vm.runInContext(code,ctx);
 return {btn,ctx,click:()=>vm.runInContext("openWhereEatWebsite()",ctx),counts:()=>[invokes,opens,signins,alerts]};
}
test("first click resolves URL and second opens without another call",async()=>{const f=fixture({status:"found",website:"https://restaurant.example"});await f.click();assert.equal(f.btn.textContent,"Open website");await f.click();assert.deepEqual(f.counts(),[1,1,0,0]);});
test("not listed is disabled and does not issue another call",async()=>{const f=fixture({status:"not_listed",website:null});await f.click();await f.click();assert.equal(f.btn.textContent,"No website listed");assert.equal(f.btn.disabled,true);assert.deepEqual(f.counts(),[1,0,0,0]);});
test("guest is prompted to sign in without lookup",async()=>{const f=fixture({},true);await f.click();assert.deepEqual(f.counts(),[0,0,1,0]);});
test("cached or already supplied website opens without lookup",async()=>{const f=fixture({});f.ctx.whereEatPick.website="https://restaurant.example";await f.click();assert.deepEqual(f.counts(),[0,1,0,0]);});
test("provider error leaves retry available, not false no-website",async()=>{const f=fixture({error:"limit"});await f.click();assert.equal(f.btn.textContent,"Find website");assert.equal(f.btn.disabled,false);assert.deepEqual(f.counts(),[1,0,0,1]);});
test("unsafe returned URL rejected",async()=>{const f=fixture({status:"found",website:"javascript:alert(1)"});await f.click();assert.equal(f.btn.textContent,"Find website");assert.deepEqual(f.counts(),[1,0,0,1]);});
