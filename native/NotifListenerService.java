package com.notifyhub.app;

import android.app.Notification;
import android.content.pm.PackageManager;
import android.os.Bundle;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;
import com.getcapacitor.JSObject;
import org.json.JSONObject;

public class NotifListenerService extends NotificationListenerService {

    @Override
    public void onNotificationPosted(StatusBarNotification sbn) {
        try {
            if (NotificationStore.isPaused(this)) return;

            String pkg = sbn.getPackageName();
            if (pkg == null || pkg.equals(getPackageName())) return;

            Notification n = sbn.getNotification();
            if (n == null) return;
            if ((n.flags & Notification.FLAG_GROUP_SUMMARY) != 0) return;

            Bundle e = n.extras;
            CharSequence title = e.getCharSequence(Notification.EXTRA_TITLE);
            CharSequence text = e.getCharSequence(Notification.EXTRA_BIG_TEXT);
            if (text == null) text = e.getCharSequence(Notification.EXTRA_TEXT);

            String t = title == null ? "" : title.toString().trim();
            String x = text == null ? "" : text.toString().trim();
            if (t.isEmpty() && x.isEmpty()) return;
            if (!RuleEngine.keep(this, pkg, t, x)) return;

            String app = pkg;
            try {
                PackageManager pm = getPackageManager();
                app = pm.getApplicationLabel(pm.getApplicationInfo(pkg, 0)).toString();
            } catch (Exception ignored) {}

            long time = sbn.getPostTime();
            JSONObject o = new JSONObject();
            o.put("id", sbn.getKey() + "|" + time);
            o.put("pkg", pkg);
            o.put("app", app);
            o.put("title", t);
            o.put("text", x);
            o.put("time", time);

            if (NotificationStore.add(this, o)) {
                NotifBridgePlugin.emit(new JSObject(o.toString()));
            }
        } catch (Exception ignored) {}
    }
}
