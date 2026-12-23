package net.marinaraengine.app;

import android.net.Uri;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.Looper;
import android.os.SystemClock;
import android.webkit.WebView;
import androidx.annotation.NonNull;
import androidx.core.os.HandlerCompat;
import androidx.webkit.WebMessageCompat;
import androidx.webkit.WebMessagePortCompat;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Debug builds only (src/debug/): what mobile/scripts/emulator-channels.mjs measures the core's channels with, through
 * CoreDriver. It holds the UI thread for a known time, opens web message ports between the app and the core's page
 * beside the channels the app uses, and times messages to the UI thread. No path of the app goes through it, and each
 * measurement ends by itself.
 */
final class ChannelProbe {

    /** How often each measurement sends something. */
    private static final long EVERY_MS = 20;
    /** How long ports stay open after their last message, for what still waits. */
    private static final long LEAVE_MS = 5_000;
    /** What ports in place of the listeners would need of the web view. */
    private static final String[] PORT_FEATURES = {
        WebViewFeature.CREATE_WEB_MESSAGE_CHANNEL,
        WebViewFeature.POST_WEB_MESSAGE,
        WebViewFeature.WEB_MESSAGE_PORT_POST_MESSAGE,
        WebViewFeature.WEB_MESSAGE_PORT_SET_MESSAGE_CALLBACK,
        WebViewFeature.WEB_MESSAGE_ARRAY_BUFFER,
    };

    private ChannelProbe() {}

    /** Holds the UI thread for `ms`, and answers from when to when on the wall clock, which the page reads too. UI thread. */
    static JSONObject hold(long ms) throws JSONException {
        long from = System.currentTimeMillis();
        SystemClock.sleep(ms);
        return new JSONObject().put("from", from).put("to", System.currentTimeMillis());
    }

    /**
     * Opens two message channels and posts one port of each to the core page's main frame, for its origin alone, as
     * "qc-port-page" and "qc-port-worker". The app's ends have their callback on a thread of their own, as ports in
     * place of the listeners would, and use the UI thread for nothing. For `ms` that thread posts "push [now]" on both
     * every 20 ms, and it answers each message at once with "echo [message] [now]". UI thread.
     */
    static JSONObject ports(WebView view, long ms) throws JSONException {
        JSONObject features = new JSONObject();
        for (String feature : PORT_FEATURES) features.put(feature, WebViewFeature.isFeatureSupported(feature));
        HandlerThread thread = new HandlerThread("channel-probe");
        thread.start();
        Handler own = new Handler(thread.getLooper());
        List<WebMessagePortCompat> ends = new ArrayList<>();
        for (String name : new String[] { "page", "worker" }) {
            WebMessagePortCompat[] channel = WebViewCompat.createWebMessageChannel(view);
            channel[0].setWebMessageCallback(
                own,
                new WebMessagePortCompat.WebMessageCallbackCompat() {
                    @Override
                    public void onMessage(@NonNull WebMessagePortCompat port, WebMessageCompat message) {
                        port.postMessage(new WebMessageCompat("echo " + message.getData() + " " + System.currentTimeMillis()));
                    }
                }
            );
            ends.add(channel[0]);
            WebMessageCompat word = new WebMessageCompat("qc-port-" + name, new WebMessagePortCompat[] { channel[1] });
            WebViewCompat.postWebMessage(view, word, Uri.parse(CoreView.ORIGIN));
        }
        long until = SystemClock.elapsedRealtime() + ms;
        own.post(
            new Runnable() {
                @Override
                public void run() {
                    if (SystemClock.elapsedRealtime() < until) {
                        for (WebMessagePortCompat end : ends) end.postMessage(new WebMessageCompat("push " + System.currentTimeMillis()));
                        own.postDelayed(this, EVERY_MS);
                        return;
                    }
                    own.postDelayed(
                        () -> {
                            for (WebMessagePortCompat end : ends) end.close();
                            thread.quitSafely();
                        },
                        LEAVE_MS
                    );
                }
            }
        );
        return features;
    }

    /**
     * How long a message to the UI thread waits, in ms, one of each kind every 20 ms for `ms`: "ordinary", what a plain
     * Handler sends, which Android keeps back behind the barrier of a frame it has scheduled, and "asynchronous", which
     * passes that barrier. A thread that may block.
     */
    static JSONObject posts(long ms) throws JSONException, InterruptedException {
        JSONObject waits = new JSONObject();
        String[] kinds = { "ordinary", "asynchronous" };
        Handler[] handlers = { new Handler(Looper.getMainLooper()), HandlerCompat.createAsync(Looper.getMainLooper()) };
        for (String kind : kinds) waits.put(kind, new JSONArray());
        long until = SystemClock.elapsedRealtime() + ms;
        while (SystemClock.elapsedRealtime() < until) {
            for (int kind = 0; kind < kinds.length; kind++) {
                JSONArray list = waits.getJSONArray(kinds[kind]);
                long asked = System.nanoTime();
                handlers[kind].post(() -> list.put((System.nanoTime() - asked) / 1_000_000));
            }
            Thread.sleep(EVERY_MS);
        }
        // The last to be sent: once it has run, the lists change no more.
        CountDownLatch ran = new CountDownLatch(1);
        handlers[0].post(ran::countDown);
        ran.await();
        return waits;
    }
}
