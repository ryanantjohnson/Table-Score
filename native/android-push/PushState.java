package com.ryanantjohnson.tablerec;
import android.app.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import java.util.UUID;

final class PushState {
 static final String CHANNEL="tablerec_activity", REMINDER_CHANNEL="tablerec_rating_reminders";
 static android.content.SharedPreferences prefs(Context c){return c.getSharedPreferences("tablerec_device_alerts",Context.MODE_PRIVATE);}
 static boolean uuid(String s){return s!=null&&s.matches("[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}");}
 static synchronized String installation(Context c){String id=prefs(c).getString("installation",null);if(!uuid(id)){id=UUID.randomUUID().toString();prefs(c).edit().putString("installation",id).commit();}return id;}
 static String account(Context c){return prefs(c).getString("account","");}
 static boolean permitted(Context c){return (Build.VERSION.SDK_INT<33||c.checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS)==PackageManager.PERMISSION_GRANTED)&&c.getSystemService(NotificationManager.class).areNotificationsEnabled();}
 static String authorization(Context c){if(permitted(c))return "authorized";if(Build.VERSION.SDK_INT>=33&&!prefs(c).getBoolean("asked",false))return "notDetermined";return "denied";}
 static synchronized void sync(Context c,String user) {
  String next=uuid(user)?user:"";
  if(!next.equals(account(c))){
   ReminderReceiver.cancel(c);
   c.getSystemService(NotificationManager.class).cancelAll();
   prefs(c).edit().remove("tap").remove("tap_account").remove("reminder_enabled").remove("last_reminder").remove("day").remove("count").putString("account",next).commit();
  }
 }
 static synchronized void captureTap(Context c,Intent intent){
  if(intent==null)return;
  String id=intent.getStringExtra("tr_notification"), user=intent.getStringExtra("tr_account");
  if(uuid(id)&&uuid(user)&&user.equals(account(c)))prefs(c).edit().putString("tap",id).putString("tap_account",user).commit();
  else if("reminder".equals(id)&&uuid(user)&&user.equals(account(c)))prefs(c).edit().putString("tap","reminder").putString("tap_account",user).commit();
  intent.removeExtra("tr_notification");intent.removeExtra("tr_account");
 }
 static synchronized void show(Context c,String id,String user,String title,String body,boolean reminder){
  if(!uuid(user)||!user.equals(account(c))||!permitted(c))return;
  NotificationManager nm=c.getSystemService(NotificationManager.class);
  String channel=reminder?REMINDER_CHANNEL:CHANNEL;
  if(Build.VERSION.SDK_INT>=26){
   nm.createNotificationChannel(new NotificationChannel(channel,reminder?"Rating reminders":"TableRec activity",NotificationManager.IMPORTANCE_HIGH));
  }
  Intent i=new Intent(c,MainActivity.class).setAction(Intent.ACTION_VIEW).setData(Uri.parse("tablerec://notification/"+id)).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP|Intent.FLAG_ACTIVITY_SINGLE_TOP).putExtra("tr_notification",id).putExtra("tr_account",user);
  PendingIntent click=PendingIntent.getActivity(c,id.hashCode(),i,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
  Notification.Builder b=Build.VERSION.SDK_INT>=26?new Notification.Builder(c,channel):new Notification.Builder(c);
  b.setSmallIcon(android.R.drawable.ic_dialog_info).setContentTitle(title).setContentText(body).setContentIntent(click).setAutoCancel(true).setOnlyAlertOnce(true).setVisibility(Notification.VISIBILITY_PRIVATE).setPriority(Notification.PRIORITY_HIGH);
  nm.notify(id,1,b.build());
 }
}
