package net.marinaraengine.app;

import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import java.util.concurrent.CountDownLatch;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Debug builds only (src/debug/): what the emulator checks measure waits for the UI thread with, through CoreDriver. It
 * holds that thread for a known time and times messages to it. No path of the app goes through it, and each measurement
 * ends by itself.
 */
final class ChannelProbe {

    /** How often each measurement sends something. */
    private static final long EVERY_MS = 20;

    private ChannelProbe() {}

    /** Holds the UI thread for `ms`, and answers from when to when on the wall clock, which the page reads too. UI thread. */
    static JSONObject hold(long ms) throws JSONException {
        long from = System.currentTimeMillis();
        SystemClock.sleep(ms);
        return new JSONObject().put("from", from).put("to", System.currentTimeMillis());
    }

    /** How long a Handler's message to the UI thread waits, in ms, one every 20 ms for `ms`. A thread that may block. */
    static JSONObject posts(long ms) throws JSONException, InterruptedException {
        JSONArray waits = new JSONArray();
        Handler main = new Handler(Looper.getMainLooper());
        long until = SystemClock.elapsedRealtime() + ms;
        while (SystemClock.elapsedRealtime() < until) {
            long asked = System.nanoTime();
            main.post(() -> waits.put((System.nanoTime() - asked) / 1_000_000));
            Thread.sleep(EVERY_MS);
        }
        // The last to be sent: once it has run, the list changes no more.
        CountDownLatch ran = new CountDownLatch(1);
        main.post(ran::countDown);
        ran.await();
        return new JSONObject().put("waits", waits);
    }
}
