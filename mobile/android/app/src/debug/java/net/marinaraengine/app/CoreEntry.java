package net.marinaraengine.app;

import android.content.Intent;
import android.os.Bundle;
import android.os.Process;
import android.os.SystemClock;
import android.util.Log;
import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import java.util.Scanner;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Debug builds only (src/debug/; a release build's CoreEntry in src/release/ does nothing): starts the Engine's core
 * and shows its interface from an intent extra, and opens the driver that the emulator checks use (CoreDriver).
 *
 * <pre>
 * adb shell am start -n net.marinaraengine.app/.MainActivity --es core start    the core's page, unless it runs
 *                                                            --es core restart  the core's page, anew
 *                                                            --es core check    the checks' page (check.html)
 *                                                            --es core stop     the core's web view released
 *                                                            --es core interface  the Engine's interface on the core,
 *                                                                                once it is ready; the core is
 *                                                                                started unless it runs
 *   with --ez coreText true   base64 text on every channel, as a WebView without WEB_MESSAGE_ARRAY_BUFFER
 *        --ei coreFloor 125   another WebView floor than CoreView.WEBVIEW_FLOOR, to see the refusal; without --es core,
 *                             the floor of the connect screen, which then says that this phone cannot run the Engine
 * adb shell setprop debug.marinara.sockets off       before the app starts: the core's channels go over the web view's
 *                                                    listeners, as in a WebView that refuses sockets, however the
 *                                                    core is started, until the phone starts again or it is set to on
 * </pre>
 *
 * When the activity is made again (after its renderer ended), the core starts again as it last did, and so does the
 * interface when it was shown.
 */
final class CoreEntry {

    static final String EXTRA = "core";
    private static final String TAG = "MarinaraCoreEntry";
    private static final int MAX_EVENTS = 200;
    private static final String SOCKETS = "debug.marinara.sockets";

    /** The activity on screen, for the driver. */
    static volatile MainActivity activity;
    /** The last start, made again when the activity is made again. UI thread. */
    private static String page;
    private static boolean text;
    private static int floor = CoreView.WEBVIEW_FLOOR;
    /** The floor the connect screen goes by. */
    private static volatile int screenFloor = CoreView.WEBVIEW_FLOOR;
    /** Whether the interface opens once the core is ready. UI thread. */
    private static boolean wanted;
    /** Whether the activity that went last showed the interface, or waited to. UI thread. */
    private static boolean shown;
    /** When the interface was last opened (SystemClock.elapsedRealtime), or 0. */
    static volatile long interfaceAt;
    /** The last start's refusal, when the WebView could not run the core. */
    static volatile CoreView.Unsupported refused;
    /** When the last start was asked for, and when its core said ready (SystemClock.elapsedRealtime), or 0. */
    static volatile long startedAt;
    static volatile long readyAt;
    /** Which start the times belong to: a core that is going may still say ready after the next start. UI thread. */
    private static int starts;
    /** What happened, with times, for the check. Guarded by itself. */
    private static final List<JSONObject> events = new ArrayList<>();

    private CoreEntry() {}

    static void onCreate(MainActivity created, Intent intent, Bundle saved) {
        activity = created;
        CoreDriver.open();
        event("created", saved != null ? "made again" : "new");
        if (saved != null && page != null) {
            wanted = shown;
            start(created, "made again");
        } else onIntent(created, intent);
    }

    static void onIntent(MainActivity on, Intent intent) {
        // The person asked for the connect screen: an interface that still waits for the core must not replace it.
        if (intent != null && HostPlugin.ACTION_CHANGE_SERVER.equals(intent.getAction())) wanted = false;
        if (intent != null && !intent.hasExtra(EXTRA)) screenFloor = intent.getIntExtra("coreFloor", screenFloor);
        if (intent == null || !intent.hasExtra(EXTRA)) return;
        String what = intent.getStringExtra(EXTRA);
        boolean asText = intent.getBooleanExtra("coreText", false);
        int askedFloor = intent.getIntExtra("coreFloor", CoreView.WEBVIEW_FLOOR);
        wanted = "interface".equals(what);
        if ("stop".equals(what)) {
            page = null;
            // A core that is going may still say ready: its ready time belongs to no start.
            starts += 1;
            event("stop", null);
            on.startCore(null, false, 0, null);
            return;
        }
        String asked = "check".equals(what) ? "check.html" : CoreView.PAGE;
        boolean same = asked.equals(page) && asText == text && askedFloor == floor;
        if (!(wanted || "start".equals(what)) || !same || on.core() == null) {
            page = asked;
            text = asText;
            floor = askedFloor;
            start(on, what);
        }
        if (readyAt != 0) open(on);
    }

    /** Shows the Engine's interface on the core, which is ready, when it was asked for. */
    private static void open(MainActivity on) {
        if (!wanted) return;
        wanted = false;
        interfaceAt = SystemClock.elapsedRealtime();
        try {
            on.openInterface();
            event("interface", null);
        } catch (IOException e) {
            event("interface failed", e.getMessage());
            Log.w(TAG, "The interface was not opened", e);
        }
    }

    static int floor() {
        return screenFloor;
    }

    /** Whether the core's channels may go over sockets (CoreSockets): unless the check switched them off. */
    static boolean sockets() {
        try (Scanner answer = new Scanner(Runtime.getRuntime().exec(new String[] { "getprop", SOCKETS }).getInputStream())) {
            return !(answer.hasNext() && answer.next().equals("off"));
        } catch (IOException e) {
            return true;
        }
    }

    static void onDestroy(MainActivity destroyed) {
        event("destroyed", null);
        shown = wanted || destroyed.showsInterface();
        if (activity == destroyed) activity = null;
    }

    private static void start(MainActivity on, String why) {
        int start = ++starts;
        startedAt = SystemClock.elapsedRealtime();
        readyAt = 0;
        event("start", why + ": " + page + (text ? ", text" : "") + ", floor " + floor);
        refused = on.startCore(page, text, floor, (state, reason) -> {
            event("state " + state, reason);
            // The core of an activity that has ended may still say ready while it writes its saves.
            if (on != activity || start != starts || !"ready".equals(state) || readyAt != 0) return;
            readyAt = SystemClock.elapsedRealtime();
            open(on);
        });
        if (refused != null) {
            event("refused", refused.toString());
            Log.w(TAG, "The core was not started: " + refused);
        }
    }

    static void event(String what, String detail) {
        try {
            JSONObject entry = new JSONObject().put("at", SystemClock.elapsedRealtime()).put("event", what);
            if (detail != null) entry.put("detail", detail);
            synchronized (events) {
                if (events.size() >= MAX_EVENTS) events.remove(0);
                events.add(entry);
            }
        } catch (JSONException ignored) {
            // Text and numbers always go into JSON.
        }
    }

    /** The process's start, the last start's times and the events, for the driver. */
    static JSONObject times() throws JSONException {
        JSONObject times = new JSONObject()
            .put("now", SystemClock.elapsedRealtime())
            .put("processStartedAt", Process.getStartElapsedRealtime())
            .put("startedAt", startedAt)
            .put("readyAt", readyAt)
            .put("interfaceAt", interfaceAt)
            .put("page", page == null ? JSONObject.NULL : page)
            .put("text", text)
            .put("floor", floor);
        if (refused != null) {
            times.put(
                "refused",
                new JSONObject()
                    .put("refusal", refused.refusal.name())
                    .put("installed", refused.installed == null ? JSONObject.NULL : refused.installed)
                    .put("floor", refused.floor)
            );
        }
        synchronized (events) {
            times.put("events", new JSONArray(events));
        }
        return times;
    }
}
