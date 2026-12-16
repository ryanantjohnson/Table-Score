import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer,makeMessage} from './server.mjs';
const valid={"token":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","eventId":"12345678-1234-1234-1234-123456789abc"};
test('rejects arbitrary targeting and malformed input',()=>{for(const bad of [null,{}, {...valid,topic:'all'}, {...valid,token:'bad'}, {...valid,eventId:'https://example.com'}])assert.throws(()=>makeMessage(bad));assert.equal(makeMessage(valid).message.notification.title,'TableRec');});
async function run(options,fn){const s=createServer(options);await new Promise(r=>s.listen(0,'127.0.0.1',r));try{await fn('http://127.0.0.1:'+s.address().port)}finally{await new Promise(r=>s.close(r));}}
const secret='x'.repeat(40);
function post(url,body=valid,key=secret){return fetch(url+'/v1/send',{method:'POST',headers:{'Content-Type':'application/json','x-tablerec-worker-secret':key},body:JSON.stringify(body)});}
test('default disabled',()=>run({},async u=>assert.equal((await post(u)).status,503)));
test('auth and valid payload',()=>run({enabled:true,secret,send:async()=> 'accepted'},async u=>{assert.equal((await post(u,valid,'wrong')).status,401);assert.equal((await post(u,{...valid,topic:'all'})).status,400);assert.equal((await post(u)).status,200);}));
test('rate ceiling',()=>run({enabled:true,secret,send:async()=> 'accepted'},async u=>{for(let i=0;i<20;i++)assert.equal((await post(u)).status,200);assert.equal((await post(u)).status,429);}));
