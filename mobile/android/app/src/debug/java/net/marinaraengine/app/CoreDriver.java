package net.marinaraengine.app;

import android.net.LocalServerSocket;
import android.net.LocalSocket;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.util.Log;
import android.webkit.WebView;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;
import java.io.BufferedInputStream;
import java.io.BufferedOutputStream;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Callable;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Debug builds only (src/debug/): what the emulator check (mobile/scripts/emulator-core.mjs) drives the core through.
 * A local socket in the abstract namespace, net.marinaraengine.app.core-driver, that the check reaches with
 * `adb forward tcp:N localabstract:net.marinaraengine.app.core-driver`; it answers adb's shell user (or root) and no
 * other app. Each connection carries one command, a line of JSON:
 *
 * <pre>
 * {"cmd":"state"}                 the core's state and reason, the interface's origin while it is shown, the WebView,
 *                                 the times and events (CoreEntry)
 * {"cmd":"request", "method", "path", "headers":[[name, value]], "length": bytes or -1, "discard", "readSize",
 *  "readDelayMs", "cancelAfterReads", "statsEveryBytes", "stopAtHead"}
 *     followed by `length` bytes of body. Answers the head as a line of JSON ({"error"} when it failed), then, unless
 *     "discard", the body as frames (a 4-byte big-endian length, then the bytes; 0 ends it, 0xFFFFFFFF says it broke,
 *     with a line of JSON after), then a line of JSON with the hashes, times, reads and what the relay held. With
 *     "stopAtHead" the app stops the core as soon as the head is there, and the core's sockets end right after.
 * {"cmd":"bench", "method", "path", "count", "parallel", "bytes"}   requests timed here, with no adb between, each
 *                                                                    with a body of `bytes` zeros when given
 * {"cmd":"flush"}  {"cmd":"stats"}  {"cmd":"killRenderer"}  {"cmd":"clock"}
 * {"cmd":"hold", "ms"}  {"cmd":"posts", "ms"}   ChannelProbe's, to measure waits with
 * {"cmd":"endSockets", "pause"}   ends the sockets of the core that runs, as when they break; with `pause`, right after
 *                                 the core was asked to flush as on a pause
 * </pre>
 *
 * Every request goes through CoreRelay, as the interface's will.
 */
final class CoreDriver {

    static final String NAME = "net.marinaraengine.app.core-driver";
    private static final String TAG = "MarinaraCoreDriver";
    /** adb's shell user, and root on an emulator after `adb root`. */
    private static final int SHELL_UID = 2000;
    private static volatile boolean open;
    private static final ExecutorService connections = Executors.newCachedThreadPool();
    private static final Handler main = new Handler(Looper.getMainLooper());

    private CoreDriver() {}

    /** Opens the socket once per process. */
    static synchronized void open() {
        if (open) return;
        try {
            LocalServerSocket server = new LocalServerSocket(NAME);
            open = true;
            Thread accept = new Thread(() -> accept(server), "core-driver");
            accept.setDaemon(true);
            accept.start();
        } catch (IOException e) {
            Log.w(TAG, "The core's driver could not open its socket", e);
        }
    }

    private static void accept(LocalServerSocket server) {
        for (;;) {
            try {
                LocalSocket socket = server.accept();
                int uid = socket.getPeerCredentials().getUid();
                if (uid != SHELL_UID && uid != 0) {
                    Log.w(TAG, "Refused a connection from uid " + uid);
                    socket.close();
                    continue;
                }
                connections.execute(() -> serve(socket));
            } catch (IOException e) {
                Log.w(TAG, "The core's driver stopped", e);
                return;
            }
        }
    }

    private static void serve(LocalSocket socket) {
        try (LocalSocket closing = socket) {
            InputStream in = new BufferedInputStream(socket.getInputStream());
            OutputStream out = new BufferedOutputStream(socket.getOutputStream());
            JSONObject command = new JSONObject(readLine(in));
            switch (command.getString("cmd")) {
                case "state":
                    writeLine(out, onMain(CoreDriver::state));
                    break;
                case "clock":
                    writeLine(out, new JSONObject().put("wall", System.currentTimeMillis()).put("now", SystemClock.elapsedRealtime()));
                    break;
                case "request":
                    request(command, in, out);
                    break;
                case "bench":
                    writeLine(out, bench(command));
                    break;
                case "flush": {
                    long started = System.nanoTime();
                    String error = CoreRelay.await(relay().flush(), 30_000);
                    writeLine(out, new JSONObject().put("ms", (System.nanoTime() - started) / 1e6).put("error", error == null ? JSONObject.NULL : error));
                    break;
                }
                case "stats":
                    writeLine(out, CoreRelay.await(relay().stats(), 30_000));
                    break;
                case "killRenderer":
                    writeLine(out, onMain(CoreDriver::killRenderer));
                    break;
                case "hold":
                    writeLine(out, onMain(() -> ChannelProbe.hold(command.getLong("ms"))));
                    break;
                case "posts":
                    writeLine(out, ChannelProbe.posts(command.getLong("ms")));
                    break;
                case "endSockets":
                    // A new secret, which nobody hears of, ends the sockets that the last one let in.
                    onMain(() -> {
                        if (command.optBoolean("pause")) CoreEntry.activity.core().pause();
                        return CoreEntry.activity.core().invite();
                    });
                    writeLine(out, new JSONObject());
                    break;
                default:
                    writeLine(out, new JSONObject().put("error", "no command " + command.optString("cmd")));
            }
            out.flush();
        } catch (Exception e) {
            Log.w(TAG, "A driver command failed", e);
        }
    }

    // The commands

    private static JSONObject state() throws JSONException, IOException {
        JSONObject state = CoreEntry.times();
        MainActivity activity = CoreEntry.activity;
        CoreView core = activity == null ? null : activity.core();
        android.content.pm.PackageInfo webView = activity == null ? null : WebViewCompat.getCurrentWebViewPackage(activity);
        state.put("webView", webView == null ? JSONObject.NULL : webView.versionName);
        state.put("arrayBufferFeature", WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_ARRAY_BUFFER));
        state.put("activity", activity != null);
        state.put("interface", activity != null && activity.showsInterface() ? InterfaceServer.open().origin : JSONObject.NULL);
        state.put("core", core != null);
        if (core != null) {
            state.put("state", core.relay.state());
            state.put("reason", core.relay.reason() == null ? JSONObject.NULL : core.relay.reason());
            state.put("buffers", core.buffers);
            JSONObject roads = new JSONObject();
            for (Map.Entry<String, CoreLink> road : core.roads().entrySet()) {
                CoreLink link = road.getValue();
                roads.put(road.getKey(), link == null ? JSONObject.NULL : link instanceof CoreLink.Page ? "listener" : "socket");
            }
            state.put("roads", roads);
            state.put("webViewMade", core.webView() != null);
            state.put("lastFlushStartedAt", core.lastFlushStartedAt());
            state.put("lastFlushMs", core.lastFlushMs());
            state.put("lastFlushError", core.lastFlushError() == null ? JSONObject.NULL : core.lastFlushError());
            state.put("relayHeldBytes", core.relay.heldBytes());
            state.put("changeFlushMs", core.relay.changeFlushMs);
        }
        return state;
    }

    private static JSONObject killRenderer() throws JSONException {
        MainActivity activity = CoreEntry.activity;
        CoreView core = activity == null ? null : activity.core();
        WebView webView = core == null ? null : core.webView();
        if (webView == null || !WebViewFeature.isFeatureSupported(WebViewFeature.GET_WEB_VIEW_RENDERER)) {
            return new JSONObject().put("error", "no core web view, or no renderer to end");
        }
        CoreEntry.event("killRenderer", null);
        boolean ended = WebViewCompat.getWebViewRenderProcess(webView).terminate();
        return new JSONObject().put("terminated", ended);
    }

    private static CoreRelay relay() throws IOException {
        CoreRelay relay;
        try {
            relay = onMain(() -> {
                MainActivity activity = CoreEntry.activity;
                CoreView core = activity == null ? null : activity.core();
                return core == null ? null : core.relay;
            });
        } catch (Exception e) {
            throw new IOException(e);
        }
        if (relay == null) throw new IOException("The core is not running");
        return relay;
    }

    /** One request through the relay, as the interface would send it; see the class's comment. */
    private static void request(JSONObject command, InputStream in, OutputStream out) throws Exception {
        CoreRelay relay = relay();
        long length = command.optLong("length", -1);
        MessageDigest sentHash = sha256();
        long[] sent = { 0 };
        InputStream body = length < 0 ? null : new InputStream() {
            long left = length;

            @Override
            public int read() throws IOException {
                byte[] one = new byte[1];
                return read(one, 0, 1) < 0 ? -1 : one[0] & 0xff;
            }

            @Override
            public int read(byte[] into, int offset, int count) throws IOException {
                if (left == 0) return -1;
                int read = in.read(into, offset, (int) Math.min(count, left));
                if (read < 0) throw new IOException("The check's upload ended early");
                left -= read;
                sent[0] += read;
                sentHash.update(into, offset, read);
                return read;
            }

            @Override
            public int available() throws IOException {
                return (int) Math.min(in.available(), left);
            }
        };
        long started = System.nanoTime();
        CoreRelay.Exchange exchange = relay.request(command.getString("method"), command.getString("path"), headersOf(command), body);
        InputStream answer = exchange.body();
        // However the command ends, its answer is closed: before the end that cancels the exchange, so a check that
        // went away (a head or trailer it can no longer take) leaves nothing running in the core or held in the relay.
        try {
            CoreRelay.Head head;
            try {
                head = exchange.awaitHead();
            } catch (IOException e) {
                writeLine(out, new JSONObject().put("error", String.valueOf(e.getMessage())));
                return;
            }
            double headMs = (System.nanoTime() - started) / 1e6;
            if (command.optBoolean("stopAtHead")) {
                onMain(() -> {
                    CoreView core = CoreEntry.activity.core();
                    CoreEntry.activity.stopCore();
                    return core.invite();
                });
            }
            JSONArray headers = new JSONArray();
            for (String[] pair : head.headers) headers.put(new JSONArray().put(pair[0]).put(pair[1]));
            writeLine(
                out,
                new JSONObject()
                    .put("status", head.status)
                    .put("statusText", head.statusText)
                    .put("headers", headers)
                    .put("body", head.body)
                    .put("headMs", headMs)
            );
            out.flush();
            boolean discard = command.optBoolean("discard");
            int readSize = command.optInt("readSize", 64 * 1024);
            long readDelayMs = command.optLong("readDelayMs", 0);
            int cancelAfterReads = command.optInt("cancelAfterReads", -1);
            long statsEvery = command.optLong("statsEveryBytes", 0);
            MessageDigest receivedHash = sha256();
            Runtime runtime = Runtime.getRuntime();
            long heapBefore = runtime.totalMemory() - runtime.freeMemory();
            long maxHeap = heapBefore;
            long maxRelayHeld = 0;
            long received = 0;
            long nextStats = statsEvery;
            long cancelledAt = 0;
            String broke = null;
            JSONArray reads = new JSONArray();
            JSONArray stats = new JSONArray();
            byte[] buffer = new byte[readSize];
            int count = 0;
            try {
                for (;;) {
                    int read = answer.read(buffer, 0, buffer.length);
                    if (read < 0) break;
                    count += 1;
                    received += read;
                    receivedHash.update(buffer, 0, read);
                    if (reads.length() < 20_000) reads.put(new JSONArray().put(System.currentTimeMillis()).put(read));
                    maxRelayHeld = Math.max(maxRelayHeld, relay.heldBytes());
                    maxHeap = Math.max(maxHeap, runtime.totalMemory() - runtime.freeMemory());
                    if (!discard) {
                        try {
                            writeFrame(out, buffer, read);
                        } catch (IOException e) {
                            // The check went away: as an interface that leaves.
                            exchange.cancel();
                            return;
                        }
                    }
                    if (statsEvery > 0 && received >= nextStats) {
                        nextStats += statsEvery;
                        JSONObject now = CoreRelay.await(relay.stats(), 10_000);
                        stats.put(now.put("atBytes", received).put("javaHeap", runtime.totalMemory() - runtime.freeMemory()));
                    }
                    if (count == cancelAfterReads) {
                        cancelledAt = System.currentTimeMillis();
                        exchange.cancel();
                        break;
                    }
                    if (readDelayMs > 0) Thread.sleep(readDelayMs);
                }
            } catch (IOException e) {
                broke = String.valueOf(e.getMessage());
            }
            if (!discard) {
                if (broke != null) {
                    writeInt(out, 0xFFFFFFFF);
                    writeLine(out, new JSONObject().put("error", broke));
                } else writeInt(out, 0);
            }
            writeLine(
                out,
                new JSONObject()
                    .put("error", broke == null ? JSONObject.NULL : broke)
                    .put("sentBytes", sent[0])
                    .put("sentSha256", hex(sentHash.digest()))
                    .put("bytes", received)
                    .put("sha256", hex(receivedHash.digest()))
                    .put("headMs", headMs)
                    .put("ms", (System.nanoTime() - started) / 1e6)
                    .put("readCount", count)
                    .put("reads", discard ? JSONObject.NULL : reads)
                    .put("cancelledAt", cancelledAt)
                    .put("maxRelayHeldBytes", maxRelayHeld)
                    .put("javaHeapBefore", heapBefore)
                    .put("javaHeapMax", maxHeap)
                    .put("stats", stats)
            );
        } finally {
            answer.close();
        }
    }

    /** `count` requests, `parallel` at a time, each read to its end and timed here. */
    private static JSONObject bench(JSONObject command) throws Exception {
        CoreRelay relay = relay();
        String method = command.optString("method", "GET");
        String path = command.getString("path");
        int count = command.getInt("count");
        int parallel = Math.max(1, command.optInt("parallel", 1));
        List<String[]> headers = headersOf(command);
        byte[] upload = command.has("bytes") ? new byte[command.getInt("bytes")] : null;
        Callable<Double> one = () -> {
            long started = System.nanoTime();
            CoreRelay.Exchange exchange = relay.request(method, path, headers, upload == null ? null : new ByteArrayInputStream(upload));
            // Closed however it ends: an answer left unread (an error status) is cancelled or dropped, not held.
            try (InputStream body = exchange.body()) {
                CoreRelay.Head head = exchange.awaitHead();
                if (head.status >= 400) throw new IOException("answered " + head.status);
                byte[] buffer = new byte[64 * 1024];
                while (body.read(buffer) >= 0) {
                    // To the end.
                }
            }
            return (System.nanoTime() - started) / 1e6;
        };
        ExecutorService pool = Executors.newFixedThreadPool(parallel);
        long started = System.nanoTime();
        try {
            List<Future<Double>> futures = new ArrayList<>();
            if (parallel == 1) {
                for (int index = 0; index < count; index++) futures.add(CompletableFuture.completedFuture(one.call()));
            } else {
                for (int index = 0; index < count; index++) futures.add(pool.submit(one));
            }
            double[] times = new double[count];
            for (int index = 0; index < count; index++) times[index] = futures.get(index).get();
            double wall = (System.nanoTime() - started) / 1e6;
            JSONArray all = new JSONArray();
            for (double time : times) all.put(Math.round(time * 100) / 100.0);
            Arrays.sort(times);
            return new JSONObject()
                .put("count", count)
                .put("parallel", parallel)
                .put("wallMs", wall)
                .put("medianMs", times[count / 2])
                .put("worstMs", times[count - 1])
                .put("times", all);
        } finally {
            pool.shutdownNow();
        }
    }

    // Plumbing

    private static List<String[]> headersOf(JSONObject command) {
        List<String[]> headers = new ArrayList<>();
        JSONArray list = command.optJSONArray("headers");
        for (int index = 0; list != null && index < list.length(); index++) {
            JSONArray pair = list.optJSONArray(index);
            if (pair != null) headers.add(new String[] { pair.optString(0), pair.optString(1) });
        }
        return headers;
    }

    private static <T> T onMain(Callable<T> work) throws Exception {
        CompletableFuture<T> answer = new CompletableFuture<>();
        main.post(() -> {
            try {
                answer.complete(work.call());
            } catch (Exception e) {
                answer.completeExceptionally(e);
            }
        });
        return answer.get();
    }

    private static String readLine(InputStream in) throws IOException {
        ByteArrayOutputStream line = new ByteArrayOutputStream();
        for (;;) {
            int next = in.read();
            if (next < 0 || next == '\n') break;
            line.write(next);
        }
        return line.toString(StandardCharsets.UTF_8.name());
    }

    private static void writeLine(OutputStream out, JSONObject line) throws IOException {
        out.write((line.toString() + "\n").getBytes(StandardCharsets.UTF_8));
        out.flush();
    }

    private static void writeInt(OutputStream out, int value) throws IOException {
        out.write(new byte[] { (byte) (value >>> 24), (byte) (value >>> 16), (byte) (value >>> 8), (byte) value });
    }

    private static void writeFrame(OutputStream out, byte[] bytes, int length) throws IOException {
        writeInt(out, length);
        out.write(bytes, 0, length);
        out.flush();
    }

    private static MessageDigest sha256() {
        try {
            return MessageDigest.getInstance("SHA-256");
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    private static String hex(byte[] bytes) {
        StringBuilder text = new StringBuilder();
        for (byte value : bytes) text.append(String.format("%02x", value));
        return text.toString();
    }
}
