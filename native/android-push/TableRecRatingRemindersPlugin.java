package com.ryanantjohnson.tablerec;
import android.Manifest;
import android.content.pm.PackageManager;
import com.getcapacitor.*;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name="TableRecRatingReminders")
public class TableRecRatingRemindersPlugin extends Plugin {
 private JSObject state(){
  var c=getContext();var p=PushState.prefs(c);JSObject o=new JSObject();
  o.put("supported",true);o.put("enabled",p.getBoolean("reminder_enabled",false));o.put("notifications",PushState.permitted(c));o.put("notificationDenied","denied".equals(PushState.authorization(c)));
  o.put("precise",c.checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION)==PackageManager.PERMISSION_GRANTED);
  o.put("scheduled",p.getLong("due",0)>System.currentTimeMillis()-2*60*60*1000L&&p.getLong("due",0)!=0);return o;
 }
 @PluginMethod public void status(PluginCall call){call.resolve(state());}
 @PluginMethod public void syncAccount(PluginCall call){PushState.sync(getContext(),call.getString("account",""));call.resolve(state());}
 @PluginMethod public void setEnabled(PluginCall call){
  var c=getContext();if(!PushState.uuid(PushState.account(c))||!PushState.account(c).equals(call.getString("account",""))){call.reject("Sign in first");return;}
  boolean enabled=call.getBoolean("enabled",false);PushState.prefs(c).edit().putBoolean("reminder_enabled",enabled).commit();
  if(!enabled)ReminderReceiver.cancel(c);call.resolve(state());
 }
 @PluginMethod public void schedule(PluginCall call){JSObject o=new JSObject();o.put("status",ReminderReceiver.schedule(getContext(),call.getString("account","")));call.resolve(o);}
}
