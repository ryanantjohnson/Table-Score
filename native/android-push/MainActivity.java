package com.ryanantjohnson.tablerec;
import android.os.Bundle;
import android.content.Intent;
import com.getcapacitor.BridgeActivity;
public class MainActivity extends BridgeActivity {
 @Override public void onCreate(Bundle savedInstanceState) {
  registerPlugin(TableRecPushPlugin.class);
  registerPlugin(TableRecRatingRemindersPlugin.class);
  super.onCreate(savedInstanceState);
  PushState.captureTap(this,getIntent());
 }
 @Override protected void onNewIntent(Intent intent) {
  super.onNewIntent(intent); setIntent(intent); PushState.captureTap(this,intent);
 }
}
