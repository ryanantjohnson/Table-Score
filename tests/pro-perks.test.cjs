const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {runInNewContext}=require('node:vm');
const {icons,validIcon,canChoose,validEarly}=require('../app-pro-perks.js');
test('Only allowlisted icons, Classic always selectable, Pro icon requires active membership',()=>{
 assert.equal(icons.length,4);assert.equal(validIcon('fake'),false);
 assert(canChoose('classic',false));for(const [id] of icons.slice(1)){assert(canChoose(id,true));assert(!canChoose(id,false));assert(!canChoose(id,'true'));}
 assert(!canChoose('arbitrary',true));
});
test('Early-access result must belong to current account, with active-and-opt-in eligibility',()=>{
 assert(validEarly({user_id:'a',active:true,opted_in:true,eligible:true},'a'));
 assert(validEarly({user_id:'a',active:false,opted_in:true,eligible:false},'a'));
 assert(!validEarly({user_id:'b',active:true,opted_in:true,eligible:true},'a'));
 assert(!validEarly({user_id:'a',active:false,opted_in:true,eligible:true},'a'));
 assert(!validEarly({user_id:'a',active:'true',opted_in:true,eligible:true},'a'));
});
test('Perks and paid checkout remain off in default builds',()=>{
 const context={window:{}};runInNewContext(readFileSync('pro-config.js','utf8'),context);
 assert.equal(context.window.TableRecProConfig.nativeIconsEnabled,false);
 assert.equal(context.window.TableRecProConfig.earlyAccessEnabled,false);
 assert.equal(context.window.TableRecProConfig.purchasesEnabled,false);
 const app=readFileSync('app-pro.js','utf8');
 assert.match(app,/config.nativeIconsEnabled===true&&config.earlyAccessEnabled===true/);
});
