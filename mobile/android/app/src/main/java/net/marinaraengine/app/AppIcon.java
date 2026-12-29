package net.marinaraengine.app;

import android.app.Activity;
import android.app.ActivityManager;
import android.app.ActivityManager.AppTask;
import android.app.KeyguardManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.ActivityInfo;
import android.content.pm.PackageManager;
import android.content.pm.PackageManager.ComponentEnabledSetting;
import android.os.Build;
import android.os.PowerManager;
import android.util.Log;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * The app's icon, which the person chooses in the Engine's client (Settings > Appearance). The app is in the launcher by
 * an alias of MainActivity, one for each icon and one of them on (AndroidManifest.xml). Android keeps which one that is,
 * also when the app is updated.
 *
 * <p>Android closes the app's screen when the entry that opened it goes off, and some phones end the whole app. So a choice
 * waits until the person has left the app and the Engine on this phone has nothing in hand (BackgroundWork), and it is
 * still there after a restart. UI thread.
 */
final class AppIcon {

    private static final String TAG = "MarinaraIcon";
    /** The aliases' names, up to the icon's. */
    private static final String ENTRY = "net.marinaraengine.app.icon.";
    /** The icon that the person chose, until its entry is on. */
    private static final String CHOSEN = "icon";

    private AppIcon() {}

    /** What the page asks for: the icons there are, and the one that the person has or has just chosen. */
    static JSONObject state(Context context) throws JSONException {
        Map<String, Boolean> entries = entries(context);
        String current = preferences(context).getString(CHOSEN, null);
        for (Map.Entry<String, Boolean> entry : entries.entrySet()) {
            if (current == null && entry.getValue()) current = entry.getKey();
        }
        return new JSONObject().put("type", "icon").put("icons", new JSONArray(entries.keySet())).put("current", current);
    }

    /** Remembers the icon that the page names, when there is one of that name. */
    static void choose(Context context, String name) {
        if (!entries(context).containsKey(name)) {
            Log.i(TAG, "Refused an icon that the app does not have");
            return;
        }
        preferences(context).edit().putString(CHOSEN, name).apply();
    }

    /** The person has left the app, and it has nothing in hand: the entry of the icon that they chose takes its place. */
    static void settle(Activity activity) {
        String chosen = preferences(activity).getString(CHOSEN, null);
        if (chosen == null || stays(activity)) return;
        Map<String, Boolean> entries = entries(activity);
        if (entries.containsKey(chosen)) show(activity, chosen, entries);
        // Only now: when the app ended in between, the next time does it again.
        preferences(activity).edit().remove(CHOSEN).apply();
    }

    /** The person comes back to this very screen: from the phone's lock, or from a picker that the app opened over it. */
    private static boolean stays(Activity activity) {
        if (!activity.getSystemService(PowerManager.class).isInteractive()) return true;
        if (activity.getSystemService(KeyguardManager.class).isKeyguardLocked()) return true;
        for (AppTask task : activity.getSystemService(ActivityManager.class).getAppTasks()) {
            if (task.getTaskInfo().numActivities > 1) return true;
        }
        return false;
    }

    private static void show(Context context, String chosen, Map<String, Boolean> entries) {
        PackageManager packages = context.getPackageManager();
        // The chosen one comes first. Before Android 13 the entries change one after the other, and a phone without any
        // could not start the app; with two it can, by either.
        List<String> names = new ArrayList<>(entries.keySet());
        names.remove(chosen);
        names.add(0, chosen);
        List<ComponentEnabledSetting> all = new ArrayList<>();
        for (String name : names) {
            ComponentName entry = new ComponentName(context, ENTRY + name);
            int state = name.equals(chosen)
                ? PackageManager.COMPONENT_ENABLED_STATE_ENABLED
                : PackageManager.COMPONENT_ENABLED_STATE_DISABLED;
            if (Build.VERSION.SDK_INT >= 33) all.add(new ComponentEnabledSetting(entry, state, PackageManager.DONT_KILL_APP));
            else packages.setComponentEnabledSetting(entry, state, PackageManager.DONT_KILL_APP);
        }
        if (Build.VERSION.SDK_INT >= 33) packages.setComponentEnabledSettings(all);
        Log.i(TAG, "The launcher shows " + chosen);
    }

    /** The icons by name, in the manifest's order, and whether each one's entry is on. */
    private static Map<String, Boolean> entries(Context context) {
        PackageManager packages = context.getPackageManager();
        Map<String, Boolean> entries = new LinkedHashMap<>();
        try {
            int all = PackageManager.GET_ACTIVITIES | PackageManager.MATCH_DISABLED_COMPONENTS;
            for (ActivityInfo activity : packages.getPackageInfo(context.getPackageName(), all).activities) {
                if (!activity.name.startsWith(ENTRY)) continue;
                int state = packages.getComponentEnabledSetting(new ComponentName(context, activity.name));
                boolean on = state == PackageManager.COMPONENT_ENABLED_STATE_DEFAULT
                    ? activity.enabled
                    : state == PackageManager.COMPONENT_ENABLED_STATE_ENABLED;
                entries.put(activity.name.substring(ENTRY.length()), on);
            }
        } catch (PackageManager.NameNotFoundException e) {
            // The app itself is always there.
        }
        return entries;
    }

    private static SharedPreferences preferences(Context context) {
        return context.getSharedPreferences(HostPlugin.PREFERENCES, Context.MODE_PRIVATE);
    }
}
