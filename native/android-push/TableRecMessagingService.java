package com.ryanantjohnson.tablerec;
import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;
public class TableRecMessagingService extends FirebaseMessagingService {
 @Override public void onMessageReceived(RemoteMessage message){
  var data=message.getData();String id=data.get("notification_id"),user=data.get("user_id"),category=data.get("category");
  if(!PushState.uuid(id)||!PushState.uuid(user)||!user.equals(PushState.account(this)))return;
  if(!"social".equals(category)&&!"engagement".equals(category)&&!"other".equals(category))return;
  if(!PushState.prefs(this).getBoolean(category,true))return;
  PushState.show(this,id,user,"TableRec","You have new activity. Tap to view it.",false);
 }
}
