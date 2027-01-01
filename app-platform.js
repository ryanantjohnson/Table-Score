/* Shared location bridge. Native builds use OS permissions, never WebView prompts. */
(function (root) {
  const browserGeo = root.navigator.geolocation;
  const native = !!root.Capacitor?.isNativePlatform?.();
  let plugin;
  function nativeGeo() {
    if (!plugin) {
      const cap = root.Capacitor;
      if (!cap?.isPluginAvailable?.('Geolocation')) throw new Error('Location needs the latest TableRec build. Choose a city for now.');
      plugin = {
        checkPermissions: () => cap.nativePromise('Geolocation', 'checkPermissions', {}),
        getCurrentPosition: options => cap.nativePromise('Geolocation', 'getCurrentPosition', options || {}),
        watchPosition: (options, callback) => Promise.resolve(cap.nativeCallback('Geolocation', 'watchPosition', options || {}, callback)),
        clearWatch: options => cap.nativePromise('Geolocation', 'clearWatch', options)
      };
    }
    return plugin;
  }
  function locationError(error) {
    const code = String(error?.code || '');
    return { code: code === 'OS-PLUG-GLOC-0003' ? 1 : /0010|0011/.test(code) ? 3 : 2,
      message: error?.message || 'Location is unavailable.' };
  }
  const watches = new Map();
  let nextWatch = 0;
  root.tableRecGeo = {
    get available() { return native || !!browserGeo; },
    async permission() {
      try {
        if (native) {
          const state = await nativeGeo().checkPermissions();
          return state.location === 'granted' || state.coarseLocation === 'granted' ? 'granted' : state.location;
        }
        return (await root.navigator.permissions?.query({ name: 'geolocation' }))?.state || 'unknown';
      } catch { return 'unknown'; }
    },
    getCurrentPosition(success, failure, options) {
      if (!native) {
        if (!browserGeo) return failure?.({code: 2, message: 'Location is unavailable.'});
        return browserGeo.getCurrentPosition(success, failure, options);
      }
      try { nativeGeo().getCurrentPosition(options).then(success, error => failure?.(locationError(error))); }
      catch (error) { failure?.(locationError(error)); }
    },
    watchPosition(success, failure, options) {
      if (!native) return browserGeo?.watchPosition(success, failure, options);
      const token = ++nextWatch;
      const record = { cancelled: false, id: null };
      watches.set(token, record);
      try {
        nativeGeo().watchPosition(options, (position, error) => {
          if (record.cancelled) return;
          if (error) failure?.(locationError(error));
          else if (position) success(position);
        }).then(id => {
          record.id = id;
          if (record.cancelled) return nativeGeo().clearWatch({id});
        }).catch(error => { watches.delete(token); if (!record.cancelled) failure?.(locationError(error)); });
      } catch (error) { watches.delete(token); failure?.(locationError(error)); }
      return token;
    },
    clearWatch(token) {
      if (!native) return browserGeo?.clearWatch(token);
      const record = watches.get(token);
      if (!record) return;
      record.cancelled = true;
      watches.delete(token);
      if (record.id) nativeGeo().clearWatch({id: record.id}).catch(() => {});
    }
  };
})(window);

/* Explicit APNs registration; never prompts on launch. */
(function(root){
  const cap=root.Capacitor;
  const available=()=>!!cap?.isNativePlatform?.()&&!!cap?.isPluginAvailable?.('TableRecPush');
  root.tableRecPush={
    get available(){return available();},
    async status(){
      if(!available())return {entitled:false,authorization:'unavailable'};
      return cap.nativePromise('TableRecPush','status',{});
    },
    async register(prompt=false){
      if(!available())throw new Error('Native push unavailable.');
      return cap.nativePromise('TableRecPush','register',{prompt:!!prompt});
    },
    async pendingTap(){
      if(!available())return {};
      return cap.nativePromise('TableRecPush','pendingTap',{});
    },
    async ackTap(notificationId){
      if(!available())return {};
      return cap.nativePromise('TableRecPush','ackTap',{notification_id:notificationId});
    }
  };
})(window);

/* Explicit iOS local alert diagnostic. Not a remote push registration. */
(function(root){
  const cap=root.Capacitor;
  const available=()=>!!cap?.isNativePlatform?.()&&!!cap?.isPluginAvailable?.('TableRecNotificationTest');
  root.tableRecNativeAlertTest={
    get available(){return available();},
    async status(){
      if(!available())return {authorization:'unavailable'};
      return cap.nativePromise('TableRecNotificationTest','status',{});
    },
    async schedule(){
      if(!available())throw new Error('Device notification test is unavailable.');
      return cap.nativePromise('TableRecNotificationTest','schedule',{});
    }
  };
})(window);

/* iOS visit reminders: only an explicit user opt-in requests permissions. */
(function(root){
  const cap=root.Capacitor;
  const available=()=>!!cap?.isNativePlatform?.()&&!!cap?.isPluginAvailable?.('TableRecRatingReminders');
  const call=(method,options={})=>cap.nativePromise('TableRecRatingReminders',method,options);
  let queue=Promise.resolve();
  const serialize=work=>{
    const result=queue.then(work);
    queue=result.catch(()=>{});
    return result;
  };
  // Invite only after authentication and the other onboarding sheets settle.
  const fortnight=14*86400000;
  const key=id=>'tr.visitInvite.v1.'+id;
  const session=new Map();
  function read(id){
    try{return JSON.parse(localStorage.getItem(key(id)))||session.get(id)||{};}
    catch{return session.get(id)||{};}
  }
  function save(id,value){
    session.set(id,value);
    try{localStorage.setItem(key(id),JSON.stringify(value));}catch{}
  }
  let owner=null, epoch=0, timer, daily, dialog;
  function reset(){
    epoch++;
    clearTimeout(timer);
    dialog?.remove();
    dialog=null;
  }
  function current(id){
    return id && owner===id && root.trReminderAccount?.()===id;
  }
  function schedule(delay=1600){
    clearTimeout(timer);
    if(owner&&!dialog&&!document.hidden)timer=setTimeout(check,delay);
  }
  function busy(){
    return !root.trPushPromptBusy || root.trPushPromptBusy() ||
      (typeof trPushBusy!=='undefined'&&trPushBusy) ||
      (typeof trRatingReminderBusy!=='undefined'&&trRatingReminderBusy) ||
      document.activeElement?.matches('input,textarea,select,[contenteditable=true]');
  }
  async function check(){
    const id=owner, token=++epoch;
    if(!current(id)||document.hidden||dialog)return;
    const pref=read(id);
    if(pref.stop)return;
    if(busy()){schedule(3000);return;}
    let state;
    try{state=await call('status');}catch{return;}
    if(token!==epoch||!current(id)||!state?.supported||document.hidden||dialog)return;
    if(state.enabled&&state.notifications&&state.location==='always'&&state.precise){
      if(!pref.on||pref.until)save(id,{on:true});
      return;
    }
    if(pref.until>Date.now())return;
    if(busy()){schedule(3000);return;}
    showInvite(id,state,!!pref.on);
  }
  function showInvite(id,state,wasOn){
    const repair=state.enabled;
    const box=document.createElement('dialog');
    dialog=box;
    box.id='trVisitInvite';
    box.className='modal';
    box.setAttribute('aria-labelledby','trVisitQuestion');
    box.setAttribute('aria-describedby','trVisitInfo');
    box.style.cssText='display:block;margin:auto;width:min(90vw,390px);max-height:82dvh;overflow:auto;background:#fff8ef;color:#262321;border:2px solid #e7c2a3;border-radius:24px;padding:22px;box-shadow:0 0 0 100vmax #17110c99;text-align:left';
    box.innerHTML=`
      <div style="color:#a43d09;font-size:12px;font-weight:900;letter-spacing:1px">RATING REMINDERS</div>
      <h2 id="trVisitQuestion" style="color:inherit;line-height:1.15;margin:10px 0;font-size:24px"></h2>
      <p id="trVisitInfo" style="color:inherit;font-size:15px;line-height:1.45;margin:12px 0"></p>
      <button type="button" style="width:100%;background:#bc4309;color:white;min-height:46px;border-radius:15px;font-weight:800"></button>
      <button type="button" style="width:100%;background:transparent;color:inherit;border:none;box-shadow:none;min-height:44px">Not now</button>
      <button type="button" style="width:100%;background:transparent;color:#685949;border:none;box-shadow:none;min-height:44px;font-size:14px">Don’t ask again</button>`;
    box.querySelector('h2').textContent=repair?'Restore your rating reminders?':
      wasOn?'Turn rating reminders back on?':'Want a reminder to rate your meal?';
    const needs=[];
    if(!state.notifications)needs.push('notifications');
    if(state.location!=='always')needs.push('Always location access');
    if(!state.precise)needs.push('Precise Location');
    box.querySelector('p').textContent=repair?
      'For TableRec in iPhone Settings, enable '+needs.join(', ')+'. This lets TableRec detect restaurant visits in the background.':
      'Get a notification around 10 minutes into a restaurant visit or after you leave. TableRec uses Always and Precise Location to detect visits even when the app is closed. The alert may show the restaurant name. You can turn this off in Settings.';
    const [yes,later,stop]=box.querySelectorAll('button');
    yes.textContent=repair?'Review setup':'Turn on reminders';
    const dismiss=choice=>{
      if(dialog!==box)return false;
      reset();
      if(!current(id))return false;
      save(id,{on:repair||wasOn,...choice});
      return true;
    };
    later.onclick=()=>dismiss({until:Date.now()+fortnight});
    stop.onclick=()=>dismiss({stop:true});
    box.oncancel=e=>{e.preventDefault();later.click();};
    yes.onclick=()=>{
      if(!dismiss({until:Date.now()+fortnight}))return;
      root.openSettings();
      if(!repair)void root.trSetRatingReminder(true);
      requestAnimationFrame(()=>document.getElementById('trRatingReminderSettings')?.scrollIntoView({block:'center'}));
    };
    document.body.append(box);
    box.showModal();
  }
  function bindAccount(id){
    reset();
    owner=id;
    clearInterval(daily);
    if(owner)daily=setInterval(()=>schedule(),86400000);
  }
  if(root.document){
    document.addEventListener('visibilitychange',()=>schedule());
    root.addEventListener('pageshow',()=>schedule());
  }
  root.tableRecRatingReminders={
    get available(){return available();},
    async status(){return available()?call('status'):{enabled:false,supported:false};},
    // Send auth changes immediately, not behind a permission dialog that may be open.
    async syncAccount(account){
      if(!available())return;
      bindAccount(account);
      await call('syncAccount',account?{account}:{});
      if(account&&account===owner)schedule(6500);
    },
    async setEnabled(enabled,account){
      if(!available())throw new Error('Rating reminders are unavailable.');
      if(enabled&&!account)throw new Error('Sign in before enabling rating reminders.');
      reset();
      const state=await serialize(()=>call('setEnabled',{enabled:!!enabled,account:account||''}));
      if(account){
        const ready=state?.enabled&&state.notifications&&state.location==='always'&&state.precise;
        save(account,enabled?{on:true,until:ready?0:Date.now()+fortnight}:{stop:true});
      }
      return state;
    }
  };
})(window);
