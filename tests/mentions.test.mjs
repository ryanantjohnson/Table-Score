import {test} from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import fs from "node:fs";
const html=fs.readFileSync(new URL("../index.html",import.meta.url),"utf8");
const helpers=html.match(/const mentionDrafts=new WeakMap\(\);[\s\S]*?(?=function positionMentionPortal)/)[0];
const render=html.match(/function renderCommentBody\([\s\S]*?(?=async function openMentionedProfileById)/)[0];
const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
function fixture(value){
 const input={value,selectionStart:value.length,selectionEnd:value.length};
 const ctx=vm.createContext({document:{getElementById:()=>input},esc,clearTimeout,setTimeout});
 vm.runInContext(helpers+render,ctx);
 return {input,ctx,run:s=>vm.runInContext(s,ctx),edit(v){input.value=v;input.selectionStart=input.selectionEnd=v.length;},select(user){
   ctx.user=user;const pos=vm.runInContext("bindMentionDraft(document.getElementById('ratingCommentInput'),activeMentionQuery(),user)",ctx);
   input.selectionStart=input.selectionEnd=pos;return pos;
 },serialize:()=>vm.runInContext("serializeMentionDraft(document.getElementById('ratingCommentInput'))",ctx)};
}
const one={id:"u1",display_name:"Ryan Johnson",username:"ryebread"},two={id:"u2",display_name:"Ryan Johnson",username:"another_ryan"};
test("full-name search accepts spaces and Unicode; selection displays full name but saves username",()=>{
 const f=fixture("Great food @Ryan Joh");assert.equal(f.run("activeMentionQuery().query"),"Ryan Joh");
 f.select(one);assert.equal(f.input.value,"Great food @Ryan Johnson ");assert.equal(f.serialize().body,"Great food @ryebread");
 const g=fixture("(@Élodie D");assert.equal(g.run("activeMentionQuery().query"),"Élodie D");
});
test("same-name users preserve the selected canonical identities",()=>{
 const f=fixture("@Ryan");f.select(one);f.edit(f.input.value+"and @Ryan");f.select(two);
 assert.equal(f.input.value,"@Ryan Johnson and @Ryan Johnson ");
 assert.equal(f.serialize().body,"@ryebread and @another_ryan");
 assert.deepEqual(Array.from(f.serialize().mentions,m=>m.userId),["u1","u2"]);
});
test("edits before and after keep intact bindings; edited name drops binding",()=>{
 const f=fixture("Hey @Ryan");f.select(one);f.edit("Wow! "+f.input.value);assert.equal(f.serialize().body,"Wow! Hey @ryebread");
 f.edit(f.input.value+"nice meal");assert.equal(f.serialize().body,"Wow! Hey @ryebread nice meal");
 f.edit(f.input.value.replace("Ryan Johnson","Ryan Jones"));assert.equal(f.serialize().mentions.length,0);assert.deepEqual(Array.from(f.run("commentMentionNames(serializeMentionDraft(document.getElementById('ratingCommentInput')).body)")),[]);
});
test("selected mention is not reopened as autocomplete while typing ordinary text",()=>{
 const f=fixture("@Ryan");f.select(one);f.edit(f.input.value+"nice pick");assert.equal(f.run("activeMentionQuery()"),null);
 f.edit(f.input.value+" @another");assert.equal(f.run("activeMentionQuery().query"),"another");
});
test("period next to selected full name cannot become part of canonical username",()=>{
 const f=fixture("@Ryan");f.select(one);f.edit(f.input.value.trimEnd()+".");assert.deepEqual(Array.from(f.run("commentMentionNames(serializeMentionDraft(document.getElementById('ratingCommentInput')).body)")),["ryebread"]);
});
test("posted mention displays chosen full name and preserves profile ID, raw comment escaped",()=>{
 const f=fixture("");const v=f.run("renderCommentBody('<img> (@ryebread)', new Map([['ryebread',{id:'u1',displayName:'Ryan Johnson'}]]))");
 assert.match(v,/data-mention-user-id="u1"/);assert.match(v,/>Ryan Johnson<\/button>/);assert.ok(!v.includes("<img>"));assert.match(v,/&lt;img&gt;/);
 assert.deepEqual(Array.from(f.run("commentMentionNames('(@ryebread) and @another_ryan')")),["ryebread","another_ryan"]);
});
test("length checks reject over-limit insertions",()=>{const f=fixture("x".repeat(493)+" @Ryan");assert.equal(f.select(one),null);});
