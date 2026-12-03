package com.notifyhub.app;

import android.content.Context;
import android.content.SharedPreferences;
import org.json.JSONArray;
import org.json.JSONObject;

public class NotificationStore {
    private static final String PREFS = "notifyhub_store";
    private static final String KEY = "items";
    private static final String RULES = "rules";
    private static final String PAUSED = "paused";
    private static final int MAX = 1500;

    private static SharedPreferences prefs(Context c) {
        return c.getApplicationContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    public static synchronized JSONArray getAll(Context c) {
        try {
            return new JSONArray(prefs(c).getString(KEY, "[]"));
        } catch (Exception e) {
            return new JSONArray();
        }
    }

    private static void save(Context c, JSONArray a) {
        prefs(c).edit().putString(KEY, a.toString()).apply();
    }

    public static synchronized boolean add(Context c, JSONObject n) {
        try {
            JSONArray old = getAll(c);
            if (old.length() > 0) {
                JSONObject last = old.getJSONObject(0);
                if (last.optString("pkg").equals(n.optString("pkg"))
                        && last.optString("title").equals(n.optString("title"))
                        && last.optString("text").equals(n.optString("text"))
                        && Math.abs(n.optLong("time") - last.optLong("time")) < 3000) {
                    return false;
                }
            }
            JSONArray out = new JSONArray();
            out.put(n);
            for (int i = 0; i < old.length() && out.length() < MAX; i++) out.put(old.get(i));
            save(c, out);
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    public static synchronized void delete(Context c, String id) {
        try {
            JSONArray old = getAll(c);
            JSONArray out = new JSONArray();
            for (int i = 0; i < old.length(); i++) {
                JSONObject o = old.getJSONObject(i);
                if (!o.optString("id").equals(id)) out.put(o);
            }
            save(c, out);
        } catch (Exception ignored) {}
    }

    public static synchronized void clear(Context c) {
        save(c, new JSONArray());
    }

    public static String getRules(Context c) {
        return prefs(c).getString(RULES, "[]");
    }

    public static void setRules(Context c, String json) {
        prefs(c).edit().putString(RULES, json).apply();
    }

    public static boolean isPaused(Context c) {
        return prefs(c).getBoolean(PAUSED, false);
    }

    public static void setPaused(Context c, boolean paused) {
        prefs(c).edit().putBoolean(PAUSED, paused).apply();
    }
}
