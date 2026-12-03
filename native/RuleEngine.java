package com.notifyhub.app;

import android.content.Context;
import java.util.regex.Pattern;
import org.json.JSONArray;
import org.json.JSONObject;

/** Allow rules win over block rules. A notification is kept unless a block rule matches. */
public class RuleEngine {

    public static boolean keep(Context c, String pkg, String title, String text) {
        try {
            JSONArray rules = new JSONArray(NotificationStore.getRules(c));
            boolean blocked = false;
            for (int i = 0; i < rules.length(); i++) {
                JSONObject r = rules.getJSONObject(i);
                if (!matches(r, pkg, title, text)) continue;
                if ("allow".equals(r.optString("mode"))) return true;
                blocked = true;
            }
            return !blocked;
        } catch (Exception e) {
            return true;
        }
    }

    private static boolean matches(JSONObject r, String pkg, String title, String text) {
        String p = r.optString("pkg", "");
        String t = r.optString("title", "");
        String x = r.optString("text", "");
        if (p.isEmpty() && t.isEmpty() && x.isEmpty()) return false;
        if (!p.isEmpty() && !p.equals(pkg)) return false;
        if (!t.isEmpty() && !test(t, title, r.optBoolean("titleRx", false))) return false;
        if (!x.isEmpty() && !test(x, text, r.optBoolean("textRx", false))) return false;
        return true;
    }

    private static boolean test(String filter, String value, boolean regex) {
        try {
            if (regex) return Pattern.compile(filter, Pattern.CASE_INSENSITIVE).matcher(value).find();
            return value.toLowerCase().contains(filter.toLowerCase());
        } catch (Exception e) {
            return false;
        }
    }
}
