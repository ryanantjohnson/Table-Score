const assert=require('node:assert/strict');
const fs=require('node:fs');
const {JSDOM}=require('jsdom');
const html=fs.readFileSync('index.html','utf8');
const entry=html.match(/<div id="founderControlCenter" class="card hidden">[\s\S]*?(?=\s*<div id="restaurantCleanupCard")/)[0];
const modal=html.match(/<div id="ownerTableModal" class="modal hidden"[\s\S]*?(?=\s*<div id="followRequestsModal")/)[0];
const code=html.match(/let ownerPlacesRequest=0,ownerPlacesCurrent=null,ownerPlacesBusy=false;[\s\S]*?(?=function openSettings\(\))/)[0];
const tick=()=>new Promise(resolve=>setImmediate(resolve));
(async()=>{
  const dom=new JSDOM('<body><div id="settingsModal" class="modal"><div class="tr-modal-scroll">'+entry+'</div></div>'+modal+'</body>',{runScripts:'dangerously',pretendToBeVisual:true,url:'https://test.tablerec.co/'});
  const w=dom.window,d=w.document;
  w.currentUser={id:'owner'};w.isOGAccount=()=>w.currentUser?.id==='owner';
  w.tableRecOpenModalFluid=el=>el.classList.remove('hidden');
  w.lockBackgroundScroll=()=>{};w.unlockBackgroundScroll=()=>{};
  w.tableRecRequestDeadline=p=>p;
  let calls=0;
  const sample={registered_accounts:84,confirmed_accounts:76,signed_in_30d:61,new_7d:24,first_round_members:25,active_pro_grants:1,ratings:155,verified_visits:89,restaurants:110,captured_at:'2026-12-17T18:00:00Z',happy_staging_requests:0,happy_staging_enabled:false};
  let mode='normal',writes=0,reads=0;
  w.db={
    rpc:async name=>{assert.equal(name,'get_owner_table_overview');calls++;return {data:sample,error:null};},
    from:table=>{
      assert(['tr_google_places_control','tr_google_places_usage'].includes(table));
      const filters={};let change=null;
      const query={
        select(){return query;},
        eq(key,value){filters[key]=value;return query;},
        update(value){change=value;return query;},
        async maybeSingle(){
          if(table==='tr_google_places_usage'){
            assert.match(filters.month_start,/^\d{4}-\d{2}-01$/);
            reads++;return {data:{attempts:12},error:null};
          }
          assert.equal(filters.id,true);
          if(change){
            assert.equal(filters.enforcement_ready,true);
            assert.equal(filters.mode,mode);
            writes++;mode=change.mode;
          }else reads++;
          return {data:{mode,enforcement_ready:true},error:null};
        }
      };return query;
    }
  };
  w.eval(code);
  d.getElementById('ownerTableEntry').click();
  assert(d.getElementById('settingsModal').classList.contains('hidden'),'Settings closes on click');
  assert(!d.getElementById('ownerTableModal').classList.contains('hidden'),'Standalone Owner’s Table opens');
  await tick();
  assert.equal(calls,1,'loads automatically, no Refresh tap required');
  assert.match(d.getElementById('ownerMetricsGrid').textContent,/84Registered accounts/);
  assert.match(d.getElementById('ownerMetricsGrid').textContent,/155Ratings/);
  assert.match(d.getElementById('ownerMetricsStatus').textContent,/Company-wide totals/);
  assert.equal(d.getElementById('ownerHappyCalls').textContent,'0');
  assert.equal(d.getElementById('ownerHappyStatus').textContent,'Paused');
  assert.equal(d.getElementById('ownerGoogleSpend').textContent,'—','not connected is never a fake spend of $0');
  const select=d.getElementById('ownerPlacesMode'),apply=d.getElementById('ownerPlacesApply');
  assert.equal(d.getElementById('ownerPlacesAttempts').textContent,'12');
  assert.equal(d.getElementById('ownerPlacesActive').textContent,'Normal');
  assert.equal(select.disabled,false);
  assert.equal(apply.disabled,true);
  select.value='conserve';select.dispatchEvent(new w.Event('change'));
  assert.equal(apply.disabled,false);
  w.confirm=()=>false;
  apply.click();await tick();
  assert.equal(writes,0,'cancelled confirmation never changes mode');
  assert.equal(select.value,'normal');
  select.value='conserve';select.dispatchEvent(new w.Event('change'));
  w.confirm=()=>true;
  apply.click();await tick();
  assert.equal(writes,1,'confirmed mode change uses the mocked server');
  assert.equal(d.getElementById('ownerPlacesActive').textContent,'Cost-saving');
  assert.equal(apply.disabled,true);
  w.closeOwnerTable(true);
  assert(!d.getElementById('settingsModal').classList.contains('hidden'));
  assert(d.getElementById('ownerTableModal').classList.contains('hidden'));
  assert.equal(d.getElementById('ownerMetricsGrid').textContent,'','private data removed on close');
  assert.equal(d.getElementById('ownerPlacesAttempts').textContent,'—');
  assert.equal(select.disabled,true,'private search controls clear and lock on close');
  const priorReads=reads;
  w.currentUser={id:'ordinary'};w.openOwnerTable();assert.equal(calls,1,'nonowner cannot fetch metrics');
  assert.equal(reads,priorReads,'nonowner cannot fetch search controls');
  w.currentUser={id:'owner'};
  let finish;w.db.rpc=()=>new Promise(resolve=>{finish=resolve;});
  w.openOwnerTable();w.currentUser={id:'ordinary'};w.closeOwnerTable(false);
  finish({data:sample,error:null});await tick();
  assert.equal(d.getElementById('ownerMetricsGrid').textContent,'','late response after account switch cannot paint private data');
  dom.window.close();console.log('PASS: dedicated founder dashboard opens, loads company metrics automatically, marks billing unavailable, tests search controls and confirmation against a mock backend, guards access and stale responses, and returns to Settings');
})().catch(e=>{console.error(e);process.exit(1)});
