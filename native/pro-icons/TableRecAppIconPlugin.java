package com.ryanantjohnson.tablerec;

import android.content.ComponentName;
import android.content.pm.PackageManager;
import android.os.Build;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.ArrayList;
import java.util.List;

@CapacitorPlugin(name = "TableRecAppIcon")
public class TableRecAppIconPlugin extends Plugin {
    private static final String[] KEYS = {"classic", "sage", "espresso", "midnight"};
    private static final String[] ALIASES = {"LauncherClassic", "LauncherSage", "LauncherEspresso", "LauncherMidnight"};
    private ComponentName component(int i) {
        String pkg = getContext().getPackageName();
        return new ComponentName(pkg, pkg + "." + ALIASES[i]);
    }
    private boolean enabled(int i) {
        int state = getContext().getPackageManager().getComponentEnabledSetting(component(i));
        return state == PackageManager.COMPONENT_ENABLED_STATE_ENABLED ||
            (state == PackageManager.COMPONENT_ENABLED_STATE_DEFAULT && i == 0);
    }
    private boolean supported() {
        try {
            for (int i=0; i<KEYS.length; i++)
                getContext().getPackageManager().getActivityInfo(component(i), PackageManager.MATCH_DISABLED_COMPONENTS);
            return true;
        } catch (PackageManager.NameNotFoundException | RuntimeException e) { return false; }
    }
    private String current() {
        String found = null;
        for (int i=0; i<KEYS.length; i++) if (enabled(i)) {
            if (found != null) return null;
            found=KEYS[i];
        }
        return found;
    }
    @PluginMethod public void getIcon(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            String found = supported() ? current() : null;
            JSObject out=new JSObject();out.put("supported",found!=null);
            if(found!=null)out.put("icon",found);
            call.resolve(out);
        });
    }
    @PluginMethod public void setIcon(PluginCall call) {
        String key=call.getString("icon");
        int idx=-1;
        for(int i=0;i<KEYS.length;i++)if(KEYS[i].equals(key))idx=i;
        if(idx<0){call.reject("Unknown TableRec icon");return;}
        final int target=idx;
        getActivity().runOnUiThread(() -> {
            if(!supported()){call.reject("Alternate icons unavailable");return;}
            PackageManager pm=getContext().getPackageManager();
            int flags=PackageManager.DONT_KILL_APP;
            try{
                if(Build.VERSION.SDK_INT>=33){
                    List<PackageManager.ComponentEnabledSetting> changes=new ArrayList<>();
                    for(int i=0;i<KEYS.length;i++)
                        changes.add(new PackageManager.ComponentEnabledSetting(component(i),
                          i==target?PackageManager.COMPONENT_ENABLED_STATE_ENABLED:PackageManager.COMPONENT_ENABLED_STATE_DISABLED,flags));
                    pm.setComponentEnabledSettings(changes);
                }else{
                    // Keep at least one launchable component during a non-atomic update.
                    pm.setComponentEnabledSetting(component(target),PackageManager.COMPONENT_ENABLED_STATE_ENABLED,flags);
                    for(int i=0;i<KEYS.length;i++)if(i!=target)
                        pm.setComponentEnabledSetting(component(i),PackageManager.COMPONENT_ENABLED_STATE_DISABLED,flags);
                }
                if(!key.equals(current()))throw new IllegalStateException("Icon change not confirmed");
                JSObject out=new JSObject();out.put("icon",key);call.resolve(out);
            }catch(RuntimeException e){
                // Best-effort fallback: restore a launchable Classic alias before removing others.
                try{
                    pm.setComponentEnabledSetting(component(0),PackageManager.COMPONENT_ENABLED_STATE_ENABLED,flags);
                    for(int i=1;i<KEYS.length;i++)pm.setComponentEnabledSetting(component(i),PackageManager.COMPONENT_ENABLED_STATE_DISABLED,flags);
                }catch(RuntimeException ignored){ /* report failure rather than claiming a switch */ }
                call.reject("Icon change was not confirmed");
            }
        });
    }
}
