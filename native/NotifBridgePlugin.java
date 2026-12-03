package com.notifyhub.app;

import android.content.Intent;
import android.provider.Settings;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "NotifBridge")
public class NotifBridgePlugin extends Plugin {

    private static NotifBridgePlugin instance;

    @Override
    public void load() {
        instance = this;
    }

    public static void emit(JSObject data) {
        if (instance != null) instance.notifyListeners("notification", data);
    }

    @PluginMethod
    public void isEnabled(PluginCall call) {
        String flat = Settings.Secure.getString(getContext().getContentResolver(), "enabled_notification_listeners");
        boolean en = flat != null && flat.contains(getContext().getPackageName());
        JSObject r = new JSObject();
        r.put("enabled", en);
        call.resolve(r);
    }

    @PluginMethod
    public void openSettings(PluginCall call) {
        Intent i = new Intent("android.settings.ACTION_NOTIFICATION_LISTENER_SETTINGS");
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(i);
        call.resolve();
    }

    @PluginMethod
    public void getNotifications(PluginCall call) {
        JSObject r = new JSObject();
        r.put("items", NotificationStore.getAll(getContext()));
        call.resolve(r);
    }

    @PluginMethod
    public void deleteNotification(PluginCall call) {
        NotificationStore.delete(getContext(), call.getString("id", ""));
        call.resolve();
    }

    @PluginMethod
    public void clearAll(PluginCall call) {
        NotificationStore.clear(getContext());
        call.resolve();
    }

    @PluginMethod
    public void setRules(PluginCall call) {
        JSArray a = call.getArray("rules");
        NotificationStore.setRules(getContext(), a == null ? "[]" : a.toString());
        call.resolve();
    }

    @PluginMethod
    public void setPaused(PluginCall call) {
        NotificationStore.setPaused(getContext(), Boolean.TRUE.equals(call.getBoolean("paused", false)));
        call.resolve();
    }
}
