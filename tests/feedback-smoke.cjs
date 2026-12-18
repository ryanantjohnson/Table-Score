const {JSDOM}=require('jsdom');const fs=require('node:fs');const assert=require('node:assert/strict');
const d=new JSDOM('<button id="settings">Settings</button><div id="settingsModal" class="modal"><div class="sheet"><div class="tr-modal-scroll"><button id="settingsSuggestionBtn">Suggestion Box</button></div></div></div>',{url:'https://tablerec.co',runScripts:'dangerously'});const w=d.window;
const settings=w.document.getElementById("settingsModal"),scroller=settings.querySelector(".tr-modal-scroll"),entry=w.document.getElementById("settingsSuggestionBtn");
let locked=true,unlocks=0;
w.lockBackgroundScroll=()=>{locked=true;};w.unlockBackgroundScroll=()=>{unlocks++;locked=false;};
w.currentUser={id:'tester'};w.closeSettings=()=>{settings.classList.add("hidden");w.unlockBackgroundScroll();};let calls=0,resolve;
w.db={functions:{invoke:()=>{calls++;return new Promise(r=>resolve=r)}}};
w.eval(fs.readFileSync('app-feedback.js','utf8'));
(async()=>{
 scroller.scrollTop=385;entry.focus();w.TableRecFeedback.open(entry);
 assert(settings.classList.contains("hidden"));assert(locked);assert.equal(unlocks,0);
 let box=w.document.querySelector('textarea'),send=w.document.getElementById('feedbackSend');
 send.click();assert.equal(calls,0);
 box.value='An idea for TableRec';box.dispatchEvent(new w.Event('input'));send.click();send.click();assert.equal(calls,1);assert(send.disabled);
 resolve({error:Error('offline')});await new Promise(r=>setTimeout(r,0));assert.equal(box.value,'An idea for TableRec');assert(!send.disabled);
 scroller.scrollTop=0;w.document.getElementById('feedbackClose').click();
 assert(!settings.classList.contains("hidden"));assert.equal(scroller.scrollTop,385);assert.equal(w.document.activeElement,entry);assert(locked);assert.equal(unlocks,0);
 w.TableRecFeedback.open(entry);box=w.document.querySelector('textarea');assert.equal(box.value,'An idea for TableRec');
 send=w.document.getElementById('feedbackSend');send.click();resolve({data:{sent:true}});await new Promise(r=>setTimeout(r,0));assert.equal(box.value,'');assert.equal(send.textContent,'Sent');
 scroller.scrollTop=0;w.document.dispatchEvent(new w.KeyboardEvent("keydown",{key:"Escape"}));
 assert(!settings.classList.contains("hidden"));assert.equal(scroller.scrollTop,385);assert(locked);
 w.currentUser={id:'another'};w.TableRecFeedback.open(entry);assert.equal(w.document.querySelector('textarea').value,'');
 w.document.getElementById('feedbackModal').dispatchEvent(new w.MouseEvent("click",{bubbles:true}));
 assert(!settings.classList.contains("hidden"));assert(locked);
 // Do not reopen Settings if the account changes while feedback is showing.
 w.TableRecFeedback.open(entry);w.currentUser={id:"different"};w.document.getElementById("feedbackClose").click();
 assert(settings.classList.contains("hidden"));assert(!locked);assert.equal(unlocks,1);
 // An independently opened feedback dialog must not reopen Settings.
 w.TableRecFeedback.open();assert(locked);w.document.getElementById("feedbackClose").click();
 assert(settings.classList.contains("hidden"));assert(!locked);assert.equal(unlocks,2);
 w.currentUser=null;let auth=false;w.openAccount=()=>auth=true;w.TableRecFeedback.open();assert(auth);assert(!w.document.getElementById('feedbackModal'));
 d.window.close();console.log('PASS: feedback validation, duplicate clicks, failed-send draft recovery, delivery confirmation, account isolation, Settings navigation/scroll/focus return, backdrop and Escape, and sign-in gate');
})().catch(e=>{console.error(e);d.window.close();process.exit(1)});
