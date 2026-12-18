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

/* Native push registration adapter. No registration or network traffic at startup.
 * The caller must supply a reviewed account-binding service before enabling it.
 * iOS must be configured to return FCM tokens, not raw APNs tokens. */
(function(root){
  const cap=root.Capacitor;
  const available=()=>!!cap?.isNativePlatform?.()&&!!cap?.isPluginAvailable?.('PushNotifications');
  let active=false;
  root.tableRecPush={
    get available(){return available();},
    async permission(){
      if(!available())return 'unavailable';
      return (await cap.nativePromise('PushNotifications','checkPermissions',{})).receive;
    },
    async register({bindToken,onError}={}){
      if(!available())throw new Error('Native notifications are unavailable in this build.');
      if(typeof bindToken!=='function')throw new Error('Account binding is not configured.');
      if(active)throw new Error('Registration is already active.');
      active=true;
      const handles=[];
      let cancelled=false;
      const stop=async()=>{cancelled=true;try{await Promise.allSettled(handles.map(h=>cap.nativePromise('PushNotifications','removeListener',h)));}finally{active=false;}};
      try{
        let state=await this.permission();
        if(state==='prompt'||state==='prompt-with-rationale')state=(await cap.nativePromise('PushNotifications','requestPermissions',{})).receive;
        if(state!=='granted'){await stop();return {status:state};}
        for(const [eventName,callback] of [
          ['registration',event=>{if(cancelled)return;const token=event?.value;if(typeof token!=='string'||!/^[A-Za-z0-9:_-]{20,4096}$/.test(token)){onError?.('Invalid registration token');return;}Promise.resolve().then(()=>{if(!cancelled)return bindToken(token);}).catch(()=>{if(!cancelled)onError?.('Device binding failed');});}],
          ['registrationError',()=>{if(!cancelled)onError?.('Native registration failed');}]
        ]){
          const callbackId=await Promise.resolve(cap.nativeCallback('PushNotifications','addListener',{eventName},callback));
          handles.push({eventName,callbackId});
        }
        await cap.nativePromise('PushNotifications','register',{});
        return {status:'requested',stop};
      }catch(error){await stop();throw error;}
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
  root.tableRecRatingReminders={
    get available(){return available();},
    async status(){return available()?call('status'):{enabled:false,supported:false};},
    // Send auth changes immediately, not behind a permission dialog that may be open.
    async syncAccount(account){if(available())return call('syncAccount',account?{account}:{});},
    async setEnabled(enabled,account){
      if(!available())throw new Error('Rating reminders are unavailable.');
      if(enabled&&!account)throw new Error('Sign in before enabling rating reminders.');
      return serialize(()=>call('setEnabled',{enabled:!!enabled,account:account||''}));
    }
  };
})(window);
