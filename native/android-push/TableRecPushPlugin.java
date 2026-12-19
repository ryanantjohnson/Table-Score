package com.ryanantjohnson.tablerec;
import android.Manifest;
import android.os.Build;
import com.getcapacitor.*;
import com.getcapacitor.annotation.*;
import com.google.firebase.messaging.FirebaseMessaging;

@CapacitorPlugin(name="TableRecPush",permissions={@Permission(alias="notifications",strings={Manifest.permission.POST_NOTIFICATIONS})})
public class TableRecPushPlugin extends Plugin {
 private JSObject state(){
  JSObject out=new JSObject();
  out.put("entitled",true);out.put("authorization",PushState.authorization(getContext()));out.put("installation_id",PushState.installation(getContext()));return out;
 }
 @PluginMethod public void status(PluginCall call){call.resolve(state());}
 @PluginMethod public void syncAccount(PluginCall call){PushState.sync(getContext(),call.getString("account",""));call.resolve();}
 @PluginMethod public void setPrefs(PluginCall call){
  if(PushState.account(getContext()).equals(call.getString("account",""))){
   PushState.prefs(getContext()).edit().putBoolean("social",call.getBoolean("social",true)).putBoolean("engagement",call.getBoolean("engagement",true)).putBoolean("other",call.getBoolean("other",true)).apply();
  }call.resolve();
 }
 @PluginMethod public void register(PluginCall call){
  if(Build.VERSION.SDK_INT>=33&&!PushState.permitted(getContext())&&call.getBoolean("prompt",false)&&"notDetermined".equals(PushState.authorization(getContext()))){
   PushState.prefs(getContext()).edit().putBoolean("asked",true).commit();
   requestPermissionForAlias("notifications",call,"permissionResult");return;
  }
  complete(call);
 }
 @PermissionCallback private void permissionResult(PluginCall call){complete(call);}
 private void complete(PluginCall call){
  JSObject out=state();
  if(!PushState.permitted(getContext())){out.put("status","denied");call.resolve(out);return;}
  try{FirebaseMessaging.getInstance().getToken().addOnCompleteListener(task->{
   if(!task.isSuccessful()||task.getResult()==null){out.put("status","unavailable");}
   else{out.put("status","registered");out.put("token",task.getResult());}
   call.resolve(out);
  });}catch(Exception e){out.put("status","unavailable");call.resolve(out);}
 }
 @PluginMethod public void pendingTap(PluginCall call){
  JSObject out=new JSObject();var p=PushState.prefs(getContext());String id=p.getString("tap","");
  if(PushState.account(getContext()).equals(p.getString("tap_account",""))){if(PushState.uuid(id))out.put("notification_id",id);else if("reminder".equals(id))out.put("reminder",true);}
  call.resolve(out);
 }
 @PluginMethod public void ackTap(PluginCall call){var p=PushState.prefs(getContext());if(p.getString("tap","").equals(call.getString("notification_id","")))p.edit().remove("tap").remove("tap_account").commit();call.resolve();}
}
