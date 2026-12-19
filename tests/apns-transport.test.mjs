import {createAPNsTransport,validAPNsDeviceToken} from '../supabase/functions/_shared/apns-transport.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';
const now=Date.parse('2026-12-18T18:00:00Z'),createdAt=new Date(now-1000).toISOString();
const pair=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);
const privateKey='-----BEGIN PRIVATE KEY-----\n'+Buffer.from(await crypto.subtle.exportKey('pkcs8',pair.privateKey)).toString('base64')+'\n-----END PRIVATE KEY-----';
const input={deviceToken:'ab'.repeat(32),notificationId:'11aa22bb-33cc-44dd-88ee-001122334455',createdAt};
const create=fetcher=>createAPNsTransport({teamId:'ABCDEF1234',keyId:'ABCDE12345',privateKey,topic:'com.example.test',environment:'production',clock:()=>now,fetcher});
test('valid provider token, production endpoint, generic payload and short expiration',async()=>{
 let called=0,previous;
 const adapter=create(async(url,opts)=>{
  called++;assert.equal(url,'https://api.push.apple.com/3/device/'+input.deviceToken);
  const jwt=opts.headers.authorization.slice(7),[head,body,signature]=jwt.split('.');
  assert.equal(JSON.parse(Buffer.from(head,'base64url')).alg,'ES256');
  assert.equal(JSON.parse(Buffer.from(body,'base64url')).iss,'ABCDEF1234');
  assert.ok(await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},pair.publicKey,Buffer.from(signature,'base64url'),new TextEncoder().encode(head+'.'+body)));
  if(previous)assert.equal(jwt,previous);previous=jwt;
  assert.equal(opts.headers['apns-push-type'],'alert');assert.equal(opts.headers['apns-expiration'],String(Math.floor(Date.parse(createdAt)/1000)+300));
  assert.deepEqual(JSON.parse(opts.body),{aps:{alert:{title:'TableRec',body:'You have a new notification.'},sound:'default'},notification_id:input.notificationId});
  return new Response(null,{status:200});
 });
 assert.equal((await adapter.send(input)).status,'accepted');assert.equal((await adapter.send(input)).status,'accepted');assert.equal(called,2);
});
test('rejects malformed tokens and stale notifications without network',async()=>{
 // Use a counter to ensure a caught error cannot mask an accidental fetch.
 let calls=0;const guarded=create(async()=>{calls++;return new Response()});
 assert.equal(validAPNsDeviceToken('not-a-token'),false);
 assert.equal((await guarded.send({...input,deviceToken:'bad'})).status,'invalid_input');
 assert.equal((await guarded.send({...input,createdAt:new Date(now-301000).toISOString()})).status,'expired');
 assert.equal(calls,0);
});
test('APNs failures are classified; no uncapped retry or token logging',async()=>{
 for(const [status,reason,expected] of [[410,'Unregistered','invalid_device'],[400,'BadDeviceToken','invalid_device'],[429,'TooManyRequests','retryable'],[503,'Shutdown','retryable'],[403,'InvalidProviderToken','configuration_error'],[400,'BadCollapseId','rejected']]){
  assert.equal((await create(async()=>new Response(JSON.stringify({reason}),{status})).send(input)).status,expected);
 }
 assert.equal((await create(async()=>{throw Error('network')}).send(input)).status,'retryable');
});

test("event copy is delivered in the APNs payload with original notification ID",async()=>{
 const alert={title:"New Dig It on your comment",body:"Alex gave your comment a Dig It."};
 let payload;
 const adapter=create(async(url,opts)=>{payload=JSON.parse(opts.body);return new Response(null,{status:200});});
 assert.equal((await adapter.send({...input,alert})).status,"accepted");
 assert.deepEqual(payload,{aps:{alert,sound:"default"},notification_id:input.notificationId});
});
