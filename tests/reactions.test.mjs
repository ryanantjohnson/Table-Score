import {test} from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import {JSDOM} from "jsdom";
const html=fs.readFileSync(new URL("../index.html",import.meta.url),"utf8");
const code=html.match(/let trReactionBackend=null;[\s\S]*?(?=async function renderRatingDetailEngagement)/)[0];
function fixture({legacy=false,fail=false}={}){
 const dom=new JSDOM('<button id="digBtn-r"><span data-reaction-icon>🍴</span><span data-reaction-label>Dig It</span><span id="digCount-r">0</span></button><button data-reaction-more="r" hidden></button><span id="commentCount-r">0</span>',{url:"https://example.test"});
 const rows=new Map([["other","dig"]]),calls=[],errors=[];
 const ctx=vm.createContext({document:dom.window.document,window:dom.window,localStorage:dom.window.localStorage,navigator:dom.window.navigator,innerWidth:390,innerHeight:800,currentUser:{id:"me"},trAccountStateEpoch:1,trAccountRequestCurrent:(id,epoch)=>id===ctx.currentUser?.id&&epoch===ctx.trAccountStateEpoch,updateRatingSaveButtons(){},trHydrateDigPreviews:async()=>{},openAccount(){},alert:e=>errors.push(e),console,setTimeout:()=>0,clearTimeout(){},db:{
 from(table){return {
  select(cols){return {in:async()=>table==="rating_comments"?{data:[],error:null}:legacy&&cols.includes("reaction_type")?{error:{code:"42703",message:"reaction_type does not exist"}}:{data:[...rows].map(([user_id,reaction_type])=>({rating_id:"r",user_id,reaction_type})),error:null}}},
  async upsert(){calls.push("legacy-insert");rows.set("me","dig");return {error:null}},
  delete(){return {eq:()=>({eq:async()=>{calls.push("legacy-delete");rows.delete("me");return {error:null}}})}}
 }},
 async rpc(name,p){calls.push(p.p_reaction);if(fail)return {error:{message:"write failed"}};if(p.p_reaction)rows.set("me",p.p_reaction);else rows.delete("me");return {error:null}}
 }});
 vm.runInContext(code,ctx);
 return {ctx,rows,calls,errors,run:s=>vm.runInContext(s,ctx),label:()=>dom.window.document.querySelector("[data-reaction-label]").textContent,count:()=>Number(dom.window.document.getElementById("digCount-r").textContent),more:()=>dom.window.document.querySelector("[data-reaction-more]").hidden,dom};
}
test("six choices persist, switch without extra count, and toggle off",async()=>{
 const f=fixture();await f.run('hydrateRatingEngagement(["r"])');assert.equal(f.more(),false);assert.equal(f.count(),1);
 for(const [key,label] of [["dig","Dig It"],["yum","Yum"],["love","Love It"],["fire","Fire"],["need","Need It"],["gem","Hidden Gem"]]){
  await f.run('toggleDig("r",'+JSON.stringify(key)+')');assert.equal(f.rows.get("me"),key);assert.equal(f.label(),label);assert.equal(f.count(),2);
 }
 await f.run('toggleDig("r","gem")');assert.equal(f.count(),1);assert.equal(f.rows.has("me"),false);assert.equal(f.label(),"Dig It");
 f.dom.window.close();
});
test("old database retains ordinary Dig It and hides extra choices",async()=>{
 const f=fixture({legacy:true});await f.run('hydrateRatingEngagement(["r"])');assert.equal(f.more(),true);
 await f.run('toggleDig("r","yum")');assert.equal(f.calls.length,0);
 await f.run('toggleDig("r")');assert.equal(f.count(),2);
 await f.run('toggleDig("r")');assert.equal(f.count(),1);assert.deepEqual(f.calls,["legacy-insert","legacy-delete"]);f.dom.window.close();
});
test("failed write rolls back the optimistic display",async()=>{
 const f=fixture({fail:true});await f.run('hydrateRatingEngagement(["r"])');await f.run('toggleDig("r","fire")');assert.equal(f.count(),1);assert.equal(f.label(),"Dig It");assert.equal(f.errors.length,1);f.dom.window.close();
});
test("picker offers all six options when backend exists",async()=>{
 const f=fixture();await f.run('hydrateRatingEngagement(["r"])');f.run('trOpenReactions(document.getElementById("digBtn-r"),"r")');
 assert.equal(f.dom.window.document.querySelectorAll("#trReactionPicker button").length,6);
 f.run("trCloseReactions()");assert.equal(f.dom.window.document.querySelector("#trReactionPicker"),null);f.dom.window.close();
});
