package net.marinaraengine.app.relayspike;

import android.net.Uri;
import android.webkit.CookieManager;
import android.webkit.ServiceWorkerClient;
import android.webkit.ServiceWorkerController;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import androidx.webkit.JavaScriptReplyProxy;
import androidx.webkit.WebMessageCompat;
import androidx.webkit.WebViewCompat;
import com.getcapacitor.Bridge;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.lang.reflect.Field;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * MEASUREMENT ONLY (relay spike, #11270; not for merge). Relay A: the interface's web view hands every request for its
 * origin to the app (shouldInterceptRequest, and the service worker client for its service worker), the app passes it
 * to the core page and answers with a WebResourceResponse whose stream it feeds as the reply arrives.
 *
 * <p>Android gives no request body here, so a document-start script in the interface (relay-spike/shim.js) hands a
 * request's body to the app first over a channel of its own and names it in a header (fetch, XMLHttpRequest) or in a
 * query parameter (sendBeacon, a form post). The interface's origin is https://ui.localhost: a secure context, and a
 * request that interception misses goes to 127.0.0.1:443, where no app can listen without root.
 */
final class InterceptRelay extends WebViewClient {

    static final String HOST = "ui.localhost";
    static final String ORIGIN = "https://" + HOST;
    static final String BODY_CHANNEL = "marinaraRelayBody";

    /** How a reply's stream tells Chromium how much it can read: "plain" (what is buffered now) or "block" (waits). */
    volatile String streamVariant;

    private final CoreLink link;
    private final Bridge bridge;
    private final Map<Integer, Body> bodies = new ConcurrentHashMap<>();
    private final Map<String, CoreLink.Exchange> byRequest = new ConcurrentHashMap<>();

    /**
     * A body the interface's page hands over. The page posts it before it makes the request, but the two travel apart
     * (the channel to the main thread, the request to a web view thread), so whichever comes first makes the entry.
     */
    private static final class Body {

        byte[] bytes = new byte[0];
        String type = "";
        int received;
        final CountDownLatch whole = new CountDownLatch(1);
    }

    InterceptRelay(WebView ui, Bridge bridge, CoreLink link, String shim, String streamVariant) {
        this.link = link;
        this.bridge = bridge;
        this.streamVariant = streamVariant;
        ui.setWebViewClient(this);
        WebViewCompat.addWebMessageListener(ui, BODY_CHANNEL, Collections.singleton(ORIGIN), this::onBodyMessage);
        WebViewCompat.addDocumentStartJavaScript(ui, shim, Collections.singleton(ORIGIN));
        // One service worker client for the whole app: the interface's go to the relay, the rest to Capacitor as before.
        ServiceWorkerController.getInstance()
            .setServiceWorkerClient(
                new ServiceWorkerClient() {
                    @Override
                    public WebResourceResponse shouldInterceptRequest(WebResourceRequest request) {
                        if (ours(request.getUrl())) return relay(request, "A-sw");
                        return bridge.getLocalServer().shouldInterceptRequest(request);
                    }
                }
            );
    }

    private static boolean ours(Uri url) {
        return "https".equals(url.getScheme()) && HOST.equals(url.getHost()) && url.getPort() == -1;
    }

    @Override
    public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
        if (!request.isForMainFrame() || ours(request.getUrl())) return false;
        link.event(CoreLink.json("navigationRefused").put("url", request.getUrl().toString()));
        return true;
    }

    @Override
    public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
        Uri url = request.getUrl();
        if (!ours(url)) return RelaySpikeActivity.otherOrigin(url);
        // For the measurement: a path the relay lets through to the network, to see what a missed request does.
        if (url.getPath() != null && url.getPath().startsWith("/__miss")) return null;
        return relay(request, "A");
    }

    private void onBodyMessage(WebView view, WebMessageCompat message, Uri source, boolean isMainFrame, JavaScriptReplyProxy reply) {
        if (message.getType() == WebMessageCompat.TYPE_ARRAY_BUFFER) {
            byte[] frame = message.getArrayBuffer();
            if (frame.length < 4) return;
            Body body = bodies.get(ByteBuffer.wrap(frame, 0, 4).order(ByteOrder.LITTLE_ENDIAN).getInt());
            if (body == null) return;
            int length = Math.min(frame.length - 4, body.bytes.length - body.received);
            System.arraycopy(frame, 4, body.bytes, body.received, length);
            body.received += length;
            return;
        }
        JSONObject data;
        try {
            data = new JSONObject(message.getData());
        } catch (JSONException e) {
            return;
        }
        switch (data.optString("t")) {
            case "body":
                int size = data.optInt("size", -1);
                if (size < 0 || size > 512 << 20) break;
                Body started = bodies.computeIfAbsent(data.optInt("id"), key -> new Body());
                started.bytes = new byte[size];
                started.type = data.optString("type", "");
                break;
            case "bodyEnd":
                Body body = bodies.get(data.optInt("id"));
                if (body != null) body.whole.countDown();
                break;
            case "abort":
                CoreLink.Exchange exchange = byRequest.remove(data.optString("req"));
                if (exchange != null) exchange.cancel("the interface aborted (shim)");
                break;
            default:
                break;
        }
    }

    /** The request as the core gets it, then the answer as the web view takes it. On a web view background thread. */
    WebResourceResponse relay(WebResourceRequest request, String via) {
        Uri url = request.getUrl();
        List<String[]> headers = new ArrayList<>();
        String bodyId = url.getQueryParameter("__mb");
        String requestId = null;
        for (Map.Entry<String, String> header : request.getRequestHeaders().entrySet()) {
            String name = header.getKey().toLowerCase(Locale.ROOT);
            if (name.equals("x-marinara-body")) bodyId = header.getValue();
            else if (name.equals("x-marinara-req")) requestId = header.getValue();
            else headers.add(new String[] { header.getKey(), header.getValue() });
        }
        String target = url.toString();
        if (url.getQueryParameter("__mb") != null) target = withoutQueryParameter(url, "__mb");
        // The web view leaves cookies out of what it hands over: the app adds its own cookie jar's.
        String cookie = CookieManager.getInstance().getCookie(target);
        if (cookie != null && !cookie.isEmpty()) headers.add(new String[] { "Cookie", cookie });
        Body body = null;
        if (bodyId != null) {
            int id = parseId(bodyId);
            body = bodies.computeIfAbsent(id, key -> new Body());
            try {
                if (!body.whole.await(30, TimeUnit.SECONDS)) body = null;
            } catch (InterruptedException e) {
                body = null;
            }
            bodies.remove(id);
            if (body != null && !body.type.isEmpty()) {
                headers.removeIf(pair -> pair[0].equalsIgnoreCase("content-type"));
                headers.add(new String[] { "Content-Type", body.type });
            }
        }
        try {
            return answer(request.getMethod(), target, headers, body, via, requestId, 0, request.isForMainFrame());
        } catch (IOException e) {
            link.event(CoreLink.json("relayFailed").put("via", via).put("url", target).put("message", String.valueOf(e.getMessage())));
            // A failed stream makes the web view report a network error for this request.
            return new WebResourceResponse("text/plain", "utf-8", 502, "Bad Gateway", new LinkedHashMap<>(), new FailingStream(e));
        }
    }

    private WebResourceResponse answer(
        String method,
        String target,
        List<String[]> headers,
        Body body,
        String via,
        String requestId,
        int redirects,
        boolean mainFrame
    ) throws IOException {
        CoreLink.Exchange exchange = link.open(method, target, headers, body != null, via);
        if (requestId != null) byRequest.put(requestId, exchange);
        if (body != null) {
            exchange.writeBody(body.bytes, 0, body.bytes.length);
            exchange.endBody();
        }
        CoreLink.Head head = exchange.awaitHead(120_000);
        int status = head.status;
        Uri at = Uri.parse(target);
        // Set-Cookie: the measurement first leaves the web view to act on it (cookie=raw on the request), else the
        // app writes it to the cookie jar itself.
        boolean storeCookies = !"raw".equals(at.getQueryParameter("cookie"));
        for (String[] pair : head.headers) {
            if (storeCookies && pair[0].equalsIgnoreCase("set-cookie")) CookieManager.getInstance().setCookie(target, pair[1]);
        }
        if (status >= 300 && status <= 399) {
            String location = head.header("location");
            CoreLink.Json refused = CoreLink.json("statusRefused").put("status", status).put("url", target);
            try {
                new WebResourceResponse("text/plain", "utf-8", status, "Redirect", null, null);
                refused.put("constructor", "accepted");
            } catch (IllegalArgumentException e) {
                refused.put("constructor", String.valueOf(e.getMessage()));
            }
            if ("1".equals(at.getQueryParameter("reflect"))) {
                exchange.cancel("answered by reflection");
                return reflected(status, location, refused);
            }
            if (status == 304) {
                // The web view never gets a 304: ask again without the conditions, for the whole answer.
                exchange.cancel("304 asked again");
                link.event(refused);
                List<String[]> unconditional = new ArrayList<>();
                for (String[] pair : headers) {
                    String name = pair[0].toLowerCase(Locale.ROOT);
                    if (!name.equals("if-none-match") && !name.equals("if-modified-since")) unconditional.add(pair);
                }
                return answer(method, target, unconditional, null, via, requestId, redirects + 1, mainFrame);
            }
            if (location != null && redirects < 5) {
                // Followed here: the page sees the last answer, with the first address and redirected false.
                exchange.cancel("redirect followed by the app");
                link.event(refused);
                String next = java.net.URI.create(target).resolve(location).toString();
                boolean keep = status == 307 || status == 308;
                List<String[]> nextHeaders = new ArrayList<>();
                for (String[] pair : headers) {
                    if (keep || !pair[0].toLowerCase(Locale.ROOT).startsWith("content-")) nextHeaders.add(pair);
                }
                return answer(keep ? method : (method.equals("HEAD") ? "HEAD" : "GET"), next, nextHeaders, keep ? body : null, via, requestId, redirects + 1, mainFrame);
            }
        }
        Map<String, String> map = new LinkedHashMap<>();
        String type = "application/octet-stream";
        for (String[] pair : head.headers) {
            String name = pair[0];
            if (name.equalsIgnoreCase("content-type")) {
                // The web view writes Content-Type from the mime type and charset; in the map too, the page gets it twice.
                type = pair[1];
                continue;
            }
            // A Map holds one value per name: a repeated header is joined, as the measurement reports.
            String before = map.get(name);
            map.put(name, before == null ? pair[1] : before + ", " + pair[1]);
        }
        String mime = type;
        String charset = null;
        int semicolon = type.indexOf(';');
        if (semicolon >= 0) {
            mime = type.substring(0, semicolon).trim();
            int equals = type.toLowerCase(Locale.ROOT).indexOf("charset=");
            if (equals >= 0) charset = type.substring(equals + 8).replace("\"", "").trim();
        }
        String reason = head.statusText == null || head.statusText.isEmpty() ? "Status" : head.statusText;
        ReplyStream reply = head.body ? new ReplyStream(exchange, requestId) : null;
        if (reply != null && rangeOf(headers) != null) {
            // Chromium does Range itself on an intercepted reply: it asks the stream for the whole size, then skips to
            // the first byte. A 206 from the core already starts there, so the skip is only pretended.
            long[] range = contentRange(head.header("content-range"));
            if (status == 206 && range != null) {
                reply.seekTotal = range[2];
                reply.pretendSkip = range[0];
            } else if (head.header("content-length") != null) {
                reply.seekTotal = Long.parseLong(head.header("content-length").trim());
            }
        }
        InputStream stream = reply != null ? reply : new ByteArrayInputStream(new byte[0]);
        if (!head.body && requestId != null) byRequest.remove(requestId);
        return new WebResourceResponse(mime, charset, status, reason, map, stream);
    }

    /** The measurement's try: a 3xx status written past the constructor's check by reflection. */
    private WebResourceResponse reflected(int status, String location, CoreLink.Json event) {
        Map<String, String> map = new LinkedHashMap<>();
        if (location != null) map.put("Location", location);
        WebResourceResponse response = new WebResourceResponse("text/plain", "utf-8", 200, "OK", map, new ByteArrayInputStream(new byte[0]));
        try {
            Field field = WebResourceResponse.class.getDeclaredField("mStatusCode");
            field.setAccessible(true);
            field.setInt(response, status);
            event.put("reflection", "set");
        } catch (ReflectiveOperationException | RuntimeException e) {
            event.put("reflection", e.getClass().getSimpleName() + ": " + e.getMessage());
        }
        link.event(event);
        return response;
    }

    private static String rangeOf(List<String[]> headers) {
        for (String[] pair : headers) if (pair[0].equalsIgnoreCase("range")) return pair[1];
        return null;
    }

    /** "bytes first-last/total" as { first, last, total }, or null. */
    private static long[] contentRange(String value) {
        if (value == null) return null;
        java.util.regex.Matcher match = java.util.regex.Pattern.compile("bytes\\s+(\\d+)-(\\d+)/(\\d+)").matcher(value.trim());
        if (!match.matches()) return null;
        return new long[] { Long.parseLong(match.group(1)), Long.parseLong(match.group(2)), Long.parseLong(match.group(3)) };
    }

    private static int parseId(String text) {
        try {
            return (int) Long.parseLong(text);
        } catch (NumberFormatException e) {
            return -1;
        }
    }

    private static String withoutQueryParameter(Uri url, String name) {
        Uri.Builder builder = url.buildUpon().clearQuery();
        for (String key : url.getQueryParameterNames()) {
            if (key.equals(name)) continue;
            for (String value : url.getQueryParameters(key)) builder.appendQueryParameter(key, value);
        }
        return builder.build().toString();
    }

    /**
     * The reply as Chromium reads it. Chromium sizes a read to available() when that is above 1 and reads at most 2 KiB
     * otherwise, and keeps calling read() until it has that much: "plain" answers what is buffered now, "block" waits
     * for the next piece and answers its size, so each piece goes to the page as one read.
     */
    private final class ReplyStream extends InputStream {

        private final CoreLink.Exchange exchange;
        private final String requestId;
        private byte[] piece;
        private int at;
        private boolean ended;
        /** For a Range request: the size Chromium's seek asks for first, and the bytes the core has already skipped. */
        long seekTotal = -1;
        long pretendSkip;

        ReplyStream(CoreLink.Exchange exchange, String requestId) {
            this.exchange = exchange;
            this.requestId = requestId;
        }

        private boolean fill() throws IOException {
            while (!ended && (piece == null || at >= piece.length)) {
                piece = exchange.next();
                at = 0;
                if (piece == null) ended = true;
            }
            return !ended;
        }

        @Override
        public int available() throws IOException {
            if (seekTotal >= 0) {
                long total = seekTotal;
                seekTotal = -1;
                return (int) Math.min(total, Integer.MAX_VALUE);
            }
            if ("block".equals(streamVariant)) {
                if (!fill()) return 0;
                return piece.length - at;
            }
            if (piece != null && at < piece.length) return piece.length - at;
            Object waiting = exchange.peek();
            return waiting instanceof byte[] ? ((byte[]) waiting).length : 0;
        }

        @Override
        public long skip(long n) throws IOException {
            if (pretendSkip > 0) {
                long skipped = Math.min(n, pretendSkip);
                pretendSkip -= skipped;
                return skipped;
            }
            long skipped = 0;
            while (skipped < n && fill()) {
                int count = (int) Math.min(n - skipped, piece.length - at);
                at += count;
                skipped += count;
            }
            return skipped;
        }

        @Override
        public int read() throws IOException {
            byte[] one = new byte[1];
            return read(one, 0, 1) == -1 ? -1 : one[0] & 255;
        }

        @Override
        public int read(byte[] buffer, int offset, int length) throws IOException {
            if (length == 0) return 0;
            if (!fill()) return -1;
            int count = Math.min(length, piece.length - at);
            System.arraycopy(piece, at, buffer, offset, count);
            at += count;
            return count;
        }

        @Override
        public void close() {
            if (requestId != null) byRequest.remove(requestId);
            if (!ended && !exchange.finished) {
                link.event(CoreLink.json("streamClosed").put("id", exchange.id));
                exchange.cancel("the web view closed the stream");
            }
        }
    }

    private static final class FailingStream extends InputStream {

        private final IOException error;

        FailingStream(IOException error) {
            this.error = error;
        }

        @Override
        public int read() throws IOException {
            throw error;
        }
    }
}
