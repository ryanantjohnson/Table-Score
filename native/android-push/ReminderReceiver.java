package com.ryanantjohnson.tablerec;
import android.app.*;
import android.content.*;
import android.os.SystemClock;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

public class ReminderReceiver extends BroadcastReceiver {
 static final long DELAY=30*60*1000L;
 static PendingIntent alarm(Context c){return PendingIntent.getBroadcast(c,4101,new Intent(c,ReminderReceiver.class),PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);}
 static String day(){return new SimpleDateFormat("yyyy-MM-dd",Locale.US).format(new Date());}
 static synchronized void cancel(Context c){c.getSystemService(AlarmManager.class).cancel(alarm(c));PushState.prefs(c).edit().remove("due").remove("reminder_account").commit();c.getSystemService(NotificationManager.class).cancel("reminder",1);}
 static synchronized String schedule(Context c,String user){
  var p=PushState.prefs(c);long now=System.currentTimeMillis(), due=p.getLong("due",0);
  if(!PushState.uuid(user)||!user.equals(PushState.account(c))||!p.getBoolean("reminder_enabled",false)||!PushState.permitted(c))return "disabled";
  if(due>now-2*60*60*1000L&&due!=0)return "scheduled";
  int count=day().equals(p.getString("day",""))?p.getInt("count",0):0;
  if(count>=2||now-p.getLong("last_reminder",0)<4*60*60*1000L)return "limit";
  p.edit().putLong("due",now+DELAY).putString("reminder_account",user).putLong("last_reminder",now).putString("day",day()).putInt("count",count+1).commit();
  try{c.getSystemService(AlarmManager.class).setAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME_WAKEUP,SystemClock.elapsedRealtime()+DELAY,alarm(c));return "scheduled";}
  catch(Exception e){cancel(c);return "unavailable";}
 }
 @Override public void onReceive(Context c,Intent i){
  synchronized(ReminderReceiver.class){
   var p=PushState.prefs(c);long due=p.getLong("due",0),now=System.currentTimeMillis();String user=p.getString("reminder_account","");
   if(due==0||now<due-60000)return;
   p.edit().remove("due").remove("reminder_account").commit();
   if(now-due>2*60*60*1000L||!p.getBoolean("reminder_enabled",false)||!user.equals(PushState.account(c)))return;
   PushState.show(c,"reminder",user,"How was your meal?","Rate your restaurant experience on TableRec.",true);
  }
 }
}
