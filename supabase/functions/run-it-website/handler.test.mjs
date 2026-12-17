import { test } from "node:test";
import assert from "node:assert/strict";
import { makeHandler,safeWebsite } from "./handler.mjs";
const request=(body={place_id:"ChIJ_example"},opts={})=>new Request("https://test.invalid/run-it-website",{method:"POST",headers:{authorization:"Bearer test"},body:JSON.stringify(body),...opts});
function setup(overrides={}) {
  let reservations=0,calls=0;
  const handle=makeHandler({authenticate:async()=>({id:"test-user"}),reserve:async()=>{reservations++;return true;},enabled:true,googleKey:"mock-only",googleFetch:async(url,init)=>{calls++;assert.match(url,/\/places\/ChIJ_example$/);assert.equal(init.headers["X-Goog-FieldMask"],"websiteUri");return Response.json({websiteUri:"https://restaurant.example/"});},...overrides});
  return {handle,counts:()=>[reservations,calls]};
}
test("explicit valid lookup reserves then makes exactly one field-limited call",async()=>{const s=setup();const r=await s.handle(request());assert.deepEqual(await r.json(),{status:"found",website:"https://restaurant.example/"});assert.deepEqual(s.counts(),[1,1]);});
test("kill switch blocks all reservations and Google calls",async()=>{const s=setup({enabled:false});assert.equal((await s.handle(request())).status,503);assert.deepEqual(s.counts(),[0,0]);});
test("unauthenticated and anonymous callers cannot spend",async()=>{for(const user of [null,{id:"test",is_anonymous:true}]){const s=setup({authenticate:async()=>user});assert.equal((await s.handle(request())).status,401);assert.deepEqual(s.counts(),[0,0]);}});
test("invalid place ID never reaches Google",async()=>{const s=setup();assert.equal((await s.handle(request({place_id:"../invalid"}))).status,400);assert.deepEqual(s.counts(),[0,0]);});
test("reservation rejection and DB failure block Google",async()=>{for(const reserve of [async()=>false,async()=>{throw Error("db");}]){const s=setup({reserve});assert.ok([429,503].includes((await s.handle(request())).status));assert.equal(s.counts()[1],0);}});
test("empty successful response is not_listed, provider failure is not",async()=>{const s=setup({googleFetch:async()=>Response.json({})});assert.deepEqual(await (await s.handle(request())).json(),{status:"not_listed",website:null});const err=setup({googleFetch:async()=>new Response("unavailable",{status:429})});assert.equal((await err.handle(request())).status,502);});
test("unsafe and credentialed website URLs never open",()=>{for(const v of ["javascript:alert(1)","data:text/html,x","https://a:b@example.com","//example.com","not a url"])assert.equal(safeWebsite(v),null);});
test("cross-origin and OPTIONS issue no requests",async()=>{const s=setup();assert.equal((await s.handle(request(undefined,{headers:{origin:"https://other.example"}}))).status,403);assert.equal((await s.handle(new Request("https://test.invalid",{method:"OPTIONS",headers:{origin:"https://tablerec.co"}}))).status,204);assert.deepEqual(s.counts(),[0,0]);});
test("timeout or rejected provider request never retries",async()=>{let calls=0;const s=setup({googleFetch:async()=>{calls++;throw Error("timeout");}});assert.equal((await s.handle(request())).status,503);assert.equal(calls,1);});
