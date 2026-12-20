import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
function block(start,end){
 const a=source.indexOf(start), b=source.indexOf(end,a+start.length);
 assert.ok(a>=0 && b>a, 'missing '+start+' / '+end);
 return source.slice(a,b);
}
const editor=block('function trValidName(', 'function trExpandOwnAvatar(');
const badges=block('function renderBadgePicker(', 'async function loadPublicBadges(');
const titles=block('function renderTitlePicker(', 'function updateSettingsBadges(');
const fixture=({assigned=false,guest=false,loadFail=false,taken=false,duplicate=false,badgeFail=false}={})=>{
 const elements=new Map(),writes=[],alerts=[];
 const element=id=>{
  if(!elements.has(id)){
   const set=new Set(id==='trProfileNameModal'?['hidden']:[]);
   elements.set(id,{value:'',textContent:'',innerHTML:'',disabled:false,classList:{add:k=>set.add(k),remove:k=>set.delete(k),contains:k=>set.has(k),toggle:(k,v)=>v?set.add(k):set.delete(k)}});
  }
  return elements.get(id);
 };
 const options=['one','two','three','four','five'].map(slug=>({slug,name:slug,emoji:'🍽️'}));
 const data={profile_badges:options,user_profile_badges:[{badge_slug:'one',slot:1}],profile_titles:[{name:'Table Regular'},{name:'Dish Hunter'}],user_secret_rewards:[{reward_slug:'hidden-gem',reward_type:'badge',reward_name:'Hidden Gem',reward_emoji:'💎'}]};
 const db={from:table=>{
  let updates=null;const chain={select:()=>chain,eq:()=>chain,order:()=>chain,update:u=>{updates=u;return chain;},
  single:async()=>{writes.push({table,updates:JSON.parse(JSON.stringify(updates))});return duplicate?{error:{code:'23505'}}:{data:{id:'u1',...updates,display_name:'Updated User'},error:null};},
  then:(resolve,reject)=>Promise.resolve(loadFail&&table==='profile_badges'?{error:new Error('offline')}:{data:data[table],error:null}).then(resolve,reject)};
  return chain;
 },rpc:async(name,args)=>{writes.push({name,args:JSON.parse(JSON.stringify(args))});return name==='set_my_profile_badges'&&badgeFail?{data:false,error:null}:{data:true,error:null};}};
 const context=vm.createContext({console:{warn:()=>{}},document:{getElementById:element,querySelectorAll:()=>[],querySelector:()=>null},currentUser:guest?null:{id:'u1'},profile:{id:'u1',display_name:'Test User',first_name:'Test',last_name:'User',username:'test_user',active_title:assigned?'Founder of TableRec':'Table Regular'},trAccountStateEpoch:1,trProfileEditState:null,equippedBadgeSlugs:['one'],availableBadges:[],db,esc:String,badgeFolderIcon:(_,emoji)=>emoji,trAccountRequestCurrent:(id,epoch)=>context.currentUser?.id===id&&context.trAccountStateEpoch===epoch,tableRecRequestDeadline:p=>p,usernameTakenSafe:async()=>taken,openAccount:()=>alerts.push('sign-in'),alert:x=>alerts.push(x),confirm:()=>true,renderAvatarUI:()=>{},renderProfile:()=>{},lockBackgroundScroll:()=>{},unlockBackgroundScroll:()=>{},cancelProfileCrop:()=>{},cancelBackgroundCrop:()=>{},tableRecOpenModalFluid:modal=>modal.classList.remove('hidden'),loadFollowingFeed:()=>{}});
 vm.runInContext(editor+badges+titles,context);
 const open=async()=>{context.trEditProfileName();await new Promise(resolve=>setImmediate(resolve));};
 return {context,element,writes,alerts,open};
};

test('one Edit Profile button; all four editing controls outside profile hero',()=>{
 const hero=block('id="profileHero"','<div class="card">');
 assert.match(hero,/id="profileEditButton"[^>]*onclick="trEditProfileName\(\)"/);
 assert.doesNotMatch(hero,/chooseProfilePhoto\(|chooseProfileBackground\(|removeProfileBackground\(|removeProfilePhoto\(/);
 for(const id of ['profileEditButton','profilePhotoActions','profileBackgroundActions','trNameUsername','titlePicker','badgePicker']){
  assert.equal(source.split('id="'+id+'"').length-1,1,id);
 }
 const modal=block('id="trProfileNameModal"','function trValidName(');
 assert.match(modal,/Change photo/);assert.match(modal,/Change background/);assert.match(modal,/Save Changes/);
});
test('guest cannot edit and assigned founder title cannot be overwritten',async()=>{
 const g=fixture({guest:true});await g.open();assert.deepEqual(g.alerts,['sign-in']);assert.equal(g.context.trProfileEditState,null);
 const f=fixture({assigned:true});await f.open();assert.equal(f.element('titlePicker').disabled,true);f.context.setActiveTitle('Dish Hunter');assert.equal(f.context.trProfileEditState.title,'Founder of TableRec');
});
test('only eligible badges, four maximum, selections staged until Save',async()=>{
 const f=fixture();await f.open();assert.equal(f.context.trProfileEditState.ready,true);
 for(const slug of ['two','three','four','five','not-earned'])f.context.toggleFoodBadge(slug);
 assert.equal(f.element('badgeCount').textContent,'4 / 4');assert.deepEqual(Array.from(f.context.trProfileEditState.badges),['one','two','three','four']);
 assert.equal(f.writes.length,0);f.context.toggleFoodBadge('two');f.context.toggleFoodBadge('hidden-gem');assert.equal(f.element('badgeCount').textContent,'4 / 4');
 f.context.trCloseProfileName();assert.equal(f.writes.length,0);assert.equal(f.context.trProfileEditState,null);
});
test('duplicate username preflight and database uniqueness each prevent saving',async()=>{
 for(const opts of [{taken:true},{duplicate:true}]){
  const f=fixture(opts);await f.open();f.element('trNameUsername').value='Taken_Name';await f.context.trSaveProfileName();
  assert.match(f.element('trNameStatus').textContent,/already taken/);
  assert.equal(f.context.profile.username,'test_user');
  assert.equal(f.context.trProfileEditState.busy,false);
  assert.equal(f.writes.length,opts.taken?0:1);
 }
});
test('valid name, available normalized username, unlocked title and badge save',async()=>{
 const f=fixture();await f.open();f.element('trFirstName').value='New';f.element('trNameUsername').value='New_User';f.context.setActiveTitle('Dish Hunter');f.context.toggleFoodBadge('hidden-gem');
 await f.context.trSaveProfileName();assert.deepEqual(f.writes,[{table:'profiles',updates:{first_name:'New',last_name:'User',username:'new_user'}},{name:'set_my_active_title',args:{p_title:'Dish Hunter'}},{name:'set_my_profile_badges',args:{p_badge_slugs:['one','hidden-gem']}}]);assert.equal(f.context.trProfileEditState,null);
});
test('failed badge write reports partial success without discarding draft',async()=>{
 const f=fixture({badgeFail:true});await f.open();f.element('trNameUsername').value='new_user';f.context.toggleFoodBadge('two');await f.context.trSaveProfileName();
 assert.equal(f.context.profile.username,'new_user');assert.match(f.element('trNameStatus').textContent,/Saved name and username.*Could not save your badges/);assert.equal(f.context.trProfileEditState.busy,false);assert.equal(f.element('trSaveProfileName').disabled,false);
});
test('failed choice lookup preserves existing data; account switch blocks stale saves',async()=>{
 const f=fixture({loadFail:true});await f.open();assert.equal(f.context.trProfileEditState.ready,false);assert.match(f.element('trProfileChoiceStatus').textContent,/existing selections are safe/);f.context.toggleFoodBadge('two');f.context.setActiveTitle('Dish Hunter');
 f.element('trNameUsername').value='new_user';await f.context.trSaveProfileName();assert.equal(f.writes.length,1);
 const g=fixture();await g.open();g.element('trNameUsername').value='stale_user';g.context.currentUser={id:'u2'};g.context.trAccountStateEpoch++;await g.context.trSaveProfileName();assert.equal(g.writes.length,0);
});
