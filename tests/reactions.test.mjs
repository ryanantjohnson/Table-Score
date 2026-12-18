import {test} from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import {JSDOM} from "jsdom";
const html=fs.readFileSync(new URL("../index.html",import.meta.url),"utf8");
const code=html.match(/let trReactionBackend=null;[\s\S]*?(?=async function renderRatingDetailEngagement)/)[0];
const markup=html.match(/function engagementMarkup\(ratingId,restaurantId=null\)\{[\s\S]*?(?=function updateRatingSaveButtons)/)[0];
function fixture({legacy=false,fail=false}={}){
 const dom=new JSDOM('<div id="card"></div>',{url:"https://example.test"});
 const rows=new Map([["other","dig"]]),calls=[],errors=[];
 const ctx=vm.createContext({document:dom.window.document,window:dom.window,localStorage:dom.window.localStorage,navigator:dom.window.navigator,innerWidth:390,innerHeight:800,currentUser:{id:"me"},trAccountStateEpoch:1,trAccountRequestCurrent:(id,epoch)=>id===ctx.currentUser?.id&&epoch===ctx.trAccountStateEpoch,updateRatingSaveButtons(){},trHydrateDigPreviews:async()=>{},openAccount(){},alert:e=>errors.push(e),console,setTimeout:()=>0,clearTimeout(){},db:{
 from(table){return {
  select(cols){return {in:async()=>table==="rating_comments"?{data:[],error:null}:legacy&&cols.includes("reaction_type")?{error:{code:"42703",message:"reaction_type does not exist"}}:{data:[...rows].map(([user_id,reaction_type])=>({rating_id:"r",user_id,reaction_type})),error:null}}},
  async upsert(){calls.push("legacy-insert");rows.set("me","dig");return {error:null}},
  delete(){return {eq:()=>({eq:async()=>{calls.push("legacy-delete");rows.delete("me");return {error:null}}})}}
 }},
 async rpc(name,p){calls.push(p.p_reaction);if(fail)return {error:{message:"write failed"}};if(p.p_reaction)rows.set("me",p.p_reaction);else rows.delete("me");return {error:null}}
 }});
 vm.runInContext(code+"\n"+markup+'\ndocument.getElementById("card").innerHTML=engagementMarkup("r");',ctx);
 return {ctx,rows,calls,errors,run:s=>vm.runInContext(s,ctx),label:()=>dom.window.document.querySelector("[data-reaction-label]").textContent,count:()=>Number(dom.window.document.getElementById("digCount-r").textContent),more:()=>dom.window.document.querySelector("[data-reaction-chevron]").hidden,dom};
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

test("one reaction button contains a non-button arrow; tap toggles Dig It, arrow opens six choices",async()=>{
 const f=fixture(),d=f.dom.window.document;
 await f.run('hydrateRatingEngagement(["r"])');
 const button=d.querySelector("#digBtn-r");
 assert.equal(d.querySelectorAll("[data-reaction-control]").length,1);
 assert.equal(button.querySelector("[data-reaction-chevron]").tagName,"SPAN");
 assert.equal(d.querySelectorAll(".rating-social-actions>button").length,2,"reaction and comment only");
 await f.run('trReactionButtonClick({detail:1,target:document.querySelector("[data-reaction-label]")},document.getElementById("digBtn-r"),"r")');
 assert.equal(f.rows.get("me"),"dig");assert.equal(f.count(),2);
 f.run('trReactionButtonClick({detail:1,target:document.querySelector("[data-reaction-chevron]")},document.getElementById("digBtn-r"),"r")');
 assert.equal(d.querySelectorAll("#trReactionPicker button").length,6);
 assert.equal(button.getAttribute("aria-expanded"),"true");assert.deepEqual(f.calls,["dig"]);
 d.querySelectorAll("#trReactionPicker button")[3].click();
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(f.rows.get("me"),"fire");assert.equal(f.count(),2);
 assert.equal(button.getAttribute("aria-expanded"),"false");
 // A long press sets held before click; the subsequent release must not toggle the reaction.
 button.dataset.held="1";
 await f.run('trReactionButtonClick({detail:1,target:document.querySelector("[data-reaction-label]")},document.getElementById("digBtn-r"),"r")');
 assert.deepEqual(f.calls,["dig","fire"]);
 f.dom.window.close();
});
