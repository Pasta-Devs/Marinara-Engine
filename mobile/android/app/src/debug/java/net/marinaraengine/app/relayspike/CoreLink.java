package net.marinaraengine.app.relayspike;

import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.webkit.WebView;
import androidx.webkit.JavaScriptReplyProxy;
import androidx.webkit.WebMessageCompat;
import androidx.webkit.WebViewCompat;
import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.Semaphore;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * MEASUREMENT ONLY (relay spike, #11270; not for merge). The app's link to the stand-in core page: a web message
 * channel to https://localhost's main frame. A request goes to the page as a JSON head, then its body in pieces
 * (ArrayBuffers that start with the request's id), each only after the page asked for more. The reply comes back the
 * same way: a head, then pieces the page sends only while it holds credits the app gave it. Either side can cancel.
 * Both relays (InterceptRelay, LoopbackRelay) use this one link, so they differ only in their front end.
 */
final class CoreLink {

    static final String NAME = "marinaraRelaySpike";
    /** Most bytes of a body or a reply in one message. */
    static final int PIECE = 64 * 1024;
    /** Reply pieces the page may send ahead of what the relay has taken. */
    static final int WINDOW = 16;

    interface Host {
        void onCoreReady();

        JSONObject onCommand(JSONObject command) throws JSONException;
    }

    static final class Head {

        int status;
        String statusText;
        final List<String[]> headers = new ArrayList<>();
        boolean body;

        String header(String name) {
            for (String[] pair : headers) if (pair[0].equalsIgnoreCase(name)) return pair[1];
            return null;
        }
    }

    private static final Object END = new Object();

    final class Exchange {

        final int id;
        final Semaphore bodyCredits = new Semaphore(WINDOW);
        final LinkedBlockingQueue<Object> replies = new LinkedBlockingQueue<>();
        final CountDownLatch headed = new CountDownLatch(1);
        volatile Head head;
        volatile IOException failure;
        volatile boolean cancelled;
        volatile boolean finished;
        private int taken;

        Exchange(int id) {
            this.id = id;
        }

        /** Sends a body in pieces, each after the page asked for it. Blocks. */
        void writeBody(byte[] bytes, int offset, int length) throws IOException {
            for (int at = 0; at < length; at += PIECE) {
                int size = Math.min(PIECE, length - at);
                try {
                    while (!bodyCredits.tryAcquire(200, TimeUnit.MILLISECONDS)) if (cancelled || failure != null) throw failed();
                } catch (InterruptedException e) {
                    throw new IOException(e);
                }
                if (cancelled || failure != null) throw failed();
                byte[] frame = new byte[4 + size];
                ByteBuffer.wrap(frame).order(ByteOrder.LITTLE_ENDIAN).putInt(id);
                System.arraycopy(bytes, offset + at, frame, 4, size);
                post(frame);
            }
        }

        void endBody() {
            post(json("bodyEnd").put("id", id));
        }

        Head awaitHead(long timeoutMs) throws IOException {
            try {
                if (!headed.await(timeoutMs, TimeUnit.MILLISECONDS)) {
                    cancel("no head in time");
                    throw new IOException("The core did not answer in " + timeoutMs + " ms");
                }
            } catch (InterruptedException e) {
                throw new IOException(e);
            }
            if (head == null) throw failed();
            return head;
        }

        /** The next piece of the reply, or null at its end. Blocks. */
        byte[] next() throws IOException {
            Object item;
            try {
                item = replies.take();
            } catch (InterruptedException e) {
                throw new IOException(e);
            }
            if (item == END) {
                replies.offer(END);
                return null;
            }
            if (item instanceof IOException) {
                replies.offer(item);
                throw (IOException) item;
            }
            if (++taken % 4 == 0) post(json("pull").put("id", id).put("n", 4));
            return (byte[]) item;
        }

        /** A piece if one is waiting, without blocking; END's null is told apart by queued(). */
        Object peek() {
            return replies.peek();
        }

        void cancel(String why) {
            if (finished) return;
            cancelled = true;
            finished = true;
            exchanges.remove(id);
            post(json("cancel").put("id", id).put("why", why).put("at", now()));
            fail(new IOException("Cancelled: " + why));
            bodyCredits.release(10_000);
        }

        void fail(IOException error) {
            if (failure == null) failure = error;
            replies.offer(error);
            headed.countDown();
        }

        private IOException failed() {
            return failure != null ? failure : new IOException("Cancelled");
        }
    }

    private final Handler main = new Handler(Looper.getMainLooper());
    private final Map<Integer, Exchange> exchanges = new ConcurrentHashMap<>();
    private final AtomicInteger nextId = new AtomicInteger(1);
    private final Host host;
    private final String origin;
    private final CountDownLatch ready = new CountDownLatch(1);
    private volatile JavaScriptReplyProxy page;

    CoreLink(WebView core, String origin, Host host) {
        this.origin = origin;
        this.host = host;
        WebViewCompat.addWebMessageListener(core, NAME, Collections.singleton(origin), this::onMessage);
    }

    static double now() {
        return System.currentTimeMillis();
    }

    boolean awaitReady(long ms) {
        try {
            return ready.await(ms, TimeUnit.MILLISECONDS);
        } catch (InterruptedException e) {
            return false;
        }
    }

    /** Opens a request to the core page. Blocks until the page has said hello (up to 30 s). */
    Exchange open(String method, String url, List<String[]> headers, boolean body, String via) throws IOException {
        if (!awaitReady(30_000)) throw new IOException("The core page is not there");
        Exchange exchange = new Exchange(nextId.getAndIncrement());
        exchanges.put(exchange.id, exchange);
        JSONArray pairs = new JSONArray();
        for (String[] pair : headers) pairs.put(new JSONArray().put(pair[0]).put(pair[1]));
        post(
            json("request")
                .put("id", exchange.id)
                .put("method", method)
                .put("url", url)
                .put("headers", pairs)
                .put("body", body)
                .put("window", WINDOW)
                .put("via", via)
                .put("at", now())
        );
        return exchange;
    }

    /** An event for the driver: the page keeps a list of them. */
    void event(JSONObject event) {
        try {
            event.put("at", now());
        } catch (JSONException ignored) {
            // put never fails for a number
        }
        post(json("event").put("event", event));
    }

    private void post(Object message) {
        main.post(() -> {
            JavaScriptReplyProxy target = page;
            if (target == null) return;
            if (message instanceof byte[]) target.postMessage((byte[]) message);
            else target.postMessage(message.toString());
        });
    }

    private void onMessage(WebView view, WebMessageCompat message, Uri source, boolean isMainFrame, JavaScriptReplyProxy reply) {
        if (!isMainFrame) return;
        if (message.getType() == WebMessageCompat.TYPE_ARRAY_BUFFER) {
            byte[] frame = message.getArrayBuffer();
            if (frame.length < 4) return;
            int id = ByteBuffer.wrap(frame, 0, 4).order(ByteOrder.LITTLE_ENDIAN).getInt();
            Exchange exchange = exchanges.get(id);
            if (exchange != null) exchange.replies.offer(Arrays.copyOfRange(frame, 4, frame.length));
            return;
        }
        JSONObject data;
        try {
            data = new JSONObject(message.getData());
        } catch (JSONException e) {
            return;
        }
        String type = data.optString("t");
        if (type.equals("hello")) {
            for (Exchange exchange : exchanges.values()) exchange.fail(new IOException("The core page reloaded"));
            exchanges.clear();
            page = reply;
            reply.postMessage(json("ready").toString());
            ready.countDown();
            host.onCoreReady();
            return;
        }
        if (reply != page) return;
        if (type.equals("cmd")) {
            JSONObject result;
            try {
                result = host.onCommand(data);
            } catch (JSONException | RuntimeException e) {
                result = json("error").put("message", String.valueOf(e));
            }
            reply.postMessage(json("cmdDone").put("seq", data.optInt("seq")).put("result", result).toString());
            return;
        }
        Exchange exchange = exchanges.get(data.optInt("id", -1));
        if (exchange == null) return;
        switch (type) {
            case "head":
                Head head = new Head();
                head.status = data.optInt("status", 500);
                head.statusText = data.optString("statusText", "");
                head.body = data.optBoolean("body", true);
                JSONArray pairs = data.optJSONArray("headers");
                for (int i = 0; pairs != null && i < pairs.length(); i++) {
                    JSONArray pair = pairs.optJSONArray(i);
                    if (pair != null) head.headers.add(new String[] { pair.optString(0), pair.optString(1) });
                }
                exchange.head = head;
                exchange.headed.countDown();
                if (!head.body) end(exchange);
                break;
            case "end":
                end(exchange);
                break;
            case "error":
                exchange.finished = true;
                exchanges.remove(exchange.id);
                exchange.fail(new IOException("The core failed: " + data.optString("message")));
                break;
            case "bodyPull":
                exchange.bodyCredits.release(Math.max(1, Math.min(1024, data.optInt("n", 1))));
                break;
            case "cancel":
                exchange.finished = true;
                exchanges.remove(exchange.id);
                exchange.fail(new IOException("The core cancelled"));
                break;
            default:
                break;
        }
    }

    private void end(Exchange exchange) {
        exchange.finished = true;
        exchanges.remove(exchange.id);
        exchange.replies.offer(END);
    }

    static Json json(String type) {
        return new Json().put("t", type);
    }

    static final class Json extends JSONObject {

        @Override
        public Json put(String name, Object value) {
            try {
                super.put(name, value);
            } catch (JSONException e) {
                throw new IllegalStateException(e);
            }
            return this;
        }

        @Override
        public Json put(String name, int value) {
            return put(name, (Object) value);
        }

        @Override
        public Json put(String name, long value) {
            return put(name, (Object) value);
        }

        @Override
        public Json put(String name, double value) {
            return put(name, (Object) value);
        }

        @Override
        public Json put(String name, boolean value) {
            return put(name, (Object) value);
        }
    }
}
