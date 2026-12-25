package net.marinaraengine.app;

import android.content.Context;
import android.net.ConnectivityManager;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.system.ErrnoException;
import android.system.OsConstants;
import android.util.Base64;
import android.webkit.WebView;
import androidx.webkit.JavaScriptReplyProxy;
import androidx.webkit.WebMessageCompat;
import androidx.webkit.WebViewCompat;
import java.io.IOException;
import java.net.InetAddress;
import java.net.ProtocolException;
import java.net.Proxy;
import java.net.SocketTimeoutException;
import java.net.UnknownHostException;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Executor;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Semaphore;
import java.util.concurrent.TimeUnit;
import java.util.function.Consumer;
import java.util.logging.Level;
import java.util.logging.Logger;
import java.util.regex.Pattern;
import javax.net.ssl.SSLException;
import okhttp3.Call;
import okhttp3.Connection;
import okhttp3.ConnectionPool;
import okhttp3.Dns;
import okhttp3.Headers;
import okhttp3.HttpUrl;
import okhttp3.Interceptor;
import okhttp3.OkHttpClient;
import okhttp3.Protocol;
import okhttp3.Request;
import okhttp3.RequestBody;
import okhttp3.Response;
import okio.BufferedSource;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * The app's native HTTP for the Engine's core, which runs in the app's own page on a phone (#11270): look a name up,
 * and make one HTTP exchange to a chosen address with its reply streamed back. The contract is the header of
 * packages/server/src/platform-web/host-http.ts; connect/host-http.mjs is the page's half.
 *
 * <p>Who can reach it. The core's worker over its socket (CoreSockets), or, without one, the core's page: CoreView adds
 * the channel's listener (marinaraHostHttp) to the core's own web view, for the core's origin alone (CoreView.ORIGIN),
 * and this class answers that origin's main frame alone. No page in Capacitor's web view (the connect screen, the Engine
 * the app shows) has the object or any way to this class. A new page of the core's origin takes the channel over with its
 * hello, and the requests of the page before it stop; they stop too when the core's page goes away (leave()) or its
 * socket closes. One hello per page and road: a second one stops the first one's requests.
 *
 * <p>How it travels. Messages about a request are JSON strings. A request's body and its reply travel as ArrayBuffer
 * messages that start with the request's id (4 bytes, little-endian), or as base64 in JSON where the web view cannot
 * send ArrayBuffers or the page asks for text. Nothing goes through Capacitor's JSON bridge. The reply moves only as
 * fast as the page reads it: the page asks for pieces, a few at a time, and the app reads the next piece from the
 * network only when asked, so a reply the page reads slowly holds the server back instead of filling memory.
 *
 * <p>What it never does: follow a redirect, keep or send a cookie of its own, cache, add authentication, use a proxy,
 * read a name again when it was given an address, set a read time limit (the core keeps its own), or log anything about
 * a request.
 *
 * <p>The home network. On Android 17 the first request to an address that needs the local network permission asks the
 * person for it (CoreView.Owner) and waits for the answer. Without a yes it fails with EPERM and a message that says
 * what to allow, and so does every later one, without a question.
 *
 * <p>Threads. What the page says is taken on one thread of this class's own, `own`, and what goes to it is sent from
 * there (CoreLink). A request runs on a thread of its own while it lasts.
 */
final class HostHttpPlugin implements CoreLink.Receiver {

    /** The message object's name in the app's page. */
    static final String CHANNEL = "marinaraHostHttp";
    /** The most bytes of a reply in one message. */
    private static final int PIECE = 64 * 1024;
    /** The most bytes in one message from the core over a socket: a piece of a body (BODY_PIECE in host-http.mjs) and its id. */
    static final int MOST_IN_A_MESSAGE = 1024 * 1024 + 4;
    /** The app's own connect time limit; it answers UND_ERR_CONNECT_TIMEOUT, as undici's does. */
    private static final int CONNECT_TIMEOUT_S = 10;
    /** The methods OkHttp sends only with a body; without one from the core, they go with an empty one. */
    private static final List<String> BODY_METHODS = Arrays.asList("POST", "PUT", "PATCH", "PROPPATCH", "REPORT");
    private static final Pattern IPV4 = Pattern.compile(
        "((25[0-5]|2[0-4]\\d|1\\d\\d|[1-9]?\\d)\\.){3}(25[0-5]|2[0-4]\\d|1\\d\\d|[1-9]?\\d)"
    );
    private static final Pattern DIGITS = Pattern.compile("\\d+");

    private final Handler main = new Handler(Looper.getMainLooper());
    private final Executor own = CoreLink.thread("marinara-core-http");
    private final Context context;
    /** Asks the person for the local network permission and answers whether the app has it. Called on the UI thread. */
    private final Consumer<Consumer<Boolean>> askForLocalNetwork;
    /** One thread per request or lookup while it runs: OkHttp's calls block. */
    private final ExecutorService network = Executors.newCachedThreadPool();
    private final Map<Integer, Exchange> exchanges = new ConcurrentHashMap<>();
    private final OkHttpClient client;
    /** The core page's origin. */
    private String origin;
    /**
     * Whether bodies travel as ArrayBuffers through the listener: the web view has WEB_MESSAGE_ARRAY_BUFFER and the checks
     * do not force text.
     */
    private boolean arrayBuffers;
    /** The page that said hello last, whichever road it came over: the only one answered. Written on `own`. */
    private volatile CoreLink page;
    /**
     * Counts the pages: one more with every hello, and when the last page goes. What outlives its page (a name being
     * looked up, the last message of a request) is sent only while the count is still the one it began with: a reloaded
     * page may get the same reply proxy as the page before it, so `page` does not tell the two apart, and its ids start
     * again at 1. On `own`.
     */
    private int turn;
    /** Whether the core has stopped. On `own`. */
    private boolean left;
    /** When the core last waited for a request (SystemClock.elapsedRealtime), or 0; see workedAt(). */
    private volatile long workedAt;

    /** One request, from its first message to the end of its reply. */
    private static final class Exchange {

        final int id;
        final CoreLink page;
        /** The count (`turn`) it began with. */
        final int turn;
        /** Whether its bytes travel as base64 text. */
        final boolean text;
        final String url;
        final String method;
        final JSONArray headers;
        /** The address to connect to, or null to resolve the URL's host as for any request. */
        final InetAddress connectTo;
        /** The request's body while it arrives (on `own`), then whole; null when it has none. */
        byte[] body;
        int received;
        /** Pieces of the reply the page asked for and has not been sent. */
        final Semaphore credits = new Semaphore(0);
        /** Whether the reply waits for the page to ask for its next piece. */
        volatile boolean unread;
        /** The person's answer about the local network, when the request waits for it. A cancelled request waits no more. */
        final CompletableFuture<Boolean> localNetwork = new CompletableFuture<>();
        volatile Call call;
        volatile boolean cancelled;
        /** Whether the core sent a User-Agent. */
        volatile boolean userAgent;
        /** Set by the network interceptor: the address the connection reached, and the answer as it came. */
        volatile String reached;
        volatile Response answer;

        Exchange(
            int id,
            CoreLink page,
            int turn,
            boolean text,
            String url,
            String method,
            JSONArray headers,
            InetAddress connectTo
        ) {
            this.id = id;
            this.page = page;
            this.turn = turn;
            this.text = text;
            this.url = url;
            this.method = method;
            this.headers = headers;
            this.connectTo = connectTo;
        }

        void cancel() {
            cancelled = true;
            Call running = call;
            if (running != null) running.cancel();
            // Wakes the thread if it waits for the page to ask for a piece, or for the person.
            credits.release();
            localNetwork.complete(false);
        }
    }

    /** The connection reached another address than the one it was given. */
    private static final class WrongAddress extends IOException {

        WrongAddress(String message) {
            super(message);
        }
    }

    /** The person has not let the app reach the local network. */
    private static final class LocalNetworkRefused extends IOException {

        LocalNetworkRefused(String message) {
            super(message);
        }
    }

    HostHttpPlugin(Context context, Consumer<Consumer<Boolean>> askForLocalNetwork) {
        this.context = context.getApplicationContext();
        this.askForLocalNetwork = askForLocalNetwork;
        client = newClient(this::onNetwork);
    }

    /** Adds the channel to a web view for one origin. UI thread. */
    void attach(WebView webView, String origin, boolean arrayBuffers) {
        this.origin = origin;
        this.arrayBuffers = arrayBuffers;
        WebViewCompat.addWebMessageListener(webView, CHANNEL, Collections.singleton(origin), this::onMessage);
    }

    /**
     * One exchange per request, as the contract asks: no redirect, no retry, no cookie, no cache, no proxy, and no read
     * or write time limit of its own. HTTP/1.1 only, as Node's fetch speaks on a computer.
     */
    private static OkHttpClient newClient(Interceptor onNetwork) {
        OkHttpClient built = new OkHttpClient.Builder()
            .proxy(Proxy.NO_PROXY)
            .followRedirects(false)
            .followSslRedirects(false)
            .retryOnConnectionFailure(false)
            .protocols(Collections.singletonList(Protocol.HTTP_1_1))
            .connectTimeout(CONNECT_TIMEOUT_S, TimeUnit.SECONDS)
            .readTimeout(0, TimeUnit.MILLISECONDS)
            .writeTimeout(0, TimeUnit.MILLISECONDS)
            // An idle connection closes after 4 seconds, as undici's do, before most servers close theirs.
            .connectionPool(new ConnectionPool(5, 4, TimeUnit.SECONDS))
            .addNetworkInterceptor(onNetwork)
            .build();
        // OkHttp warns in the log about a connection it thinks was leaked, naming its host. The app logs nothing about a
        // request, so its loggers stay off (OkHttp keeps them configured once it has made a client).
        for (String name : new String[] {
            "okhttp3",
            OkHttpClient.class.getName(),
            "okhttp3.internal.http2.Http2",
            "okhttp3.internal.concurrent.TaskRunner",
        }) {
            Logger.getLogger(name).setLevel(Level.OFF);
        }
        return built;
    }

    /** The road the core's requests come over, or null before its first one and after the last page went. */
    CoreLink road() {
        return page;
    }

    /**
     * When the core last waited for an answer of a provider's or another site's (SystemClock.elapsedRealtime), now while
     * it does, or 0: a model's reply, a picture, a download. A request whose reply the core left unread is open too, and
     * may stay so, and is not work. Any thread.
     */
    long workedAt() {
        for (Exchange exchange : exchanges.values()) if (!exchange.unread) return SystemClock.elapsedRealtime();
        return workedAt;
    }

    // Messages from the page

    /** The web view's listener, on the UI thread. */
    private void onMessage(WebView view, WebMessageCompat message, Uri source, boolean isMainFrame, JavaScriptReplyProxy reply) {
        // The web view gives the object to the core's origin only; a frame of that origin is not answered.
        if (!isMainFrame || !HostPlugin.sameOrigin(source, origin)) return;
        byte[] bytes = message.getType() == WebMessageCompat.TYPE_ARRAY_BUFFER ? message.getArrayBuffer() : null;
        receive(new CoreLink.Page(reply, arrayBuffers), bytes == null ? String.valueOf(message.getData()) : null, bytes);
    }

    @Override
    public void receive(CoreLink from, String text, byte[] bytes) {
        own.execute(() -> take(from, text, bytes));
    }

    /** The page's socket has closed: nobody is left to answer. The core's next request comes over the listener. */
    @Override
    public void gone(CoreLink from) {
        own.execute(() -> {
            if (from.equals(page)) stopAll();
        });
    }

    /** One message of a page's. On `own`. */
    private void take(CoreLink from, String text, byte[] frame) {
        if (left) return;
        if (text == null) {
            if (from.equals(page) && frame.length >= 4) bodyPiece(idOf(frame), frame, 4, frame.length - 4);
            return;
        }
        JSONObject data;
        try {
            data = new JSONObject(text);
        } catch (JSONException e) {
            return;
        }
        String type = data.optString("t");
        if (type.equals("hello")) {
            // A page says hello once, when its module loads: whatever was running is an earlier page's.
            stopAll();
            page = from;
            from.took("HTTP");
            send(from, json("ready").put("arrayBuffers", from.bytes));
            return;
        }
        if (!from.equals(page)) return;
        int id = data.optInt("id", -1);
        switch (type) {
            case "request":
                open(from, id, data);
                break;
            case "body":
                byte[] piece;
                try {
                    piece = Base64.decode(data.optString("data"), Base64.DEFAULT);
                } catch (IllegalArgumentException e) {
                    piece = null;
                }
                if (piece != null) bodyPiece(id, piece, 0, piece.length);
                else fail(exchanges.get(id), null, "The page sent a body piece that is not base64");
                break;
            case "pull":
                Exchange pulled = exchanges.get(id);
                int more = data.optInt("n", 1);
                if (pulled != null && more > 0 && more <= 1024) pulled.credits.release(more);
                break;
            case "cancel":
                Exchange cancelled = exchanges.get(id);
                if (cancelled != null) {
                    over(cancelled);
                    cancelled.cancel();
                }
                break;
            case "resolve":
                lookUp(from, id, data.optString("name"));
                break;
            default:
                break;
        }
    }

    /** The core stops: ends every request, and takes nothing more of what its page still sends. Any thread. */
    void leave() {
        own.execute(() -> {
            left = true;
            stopAll();
        });
    }

    /** On `own`. */
    private void stopAll() {
        for (Exchange exchange : exchanges.values()) exchange.cancel();
        exchanges.clear();
        page = null;
        turn += 1;
    }

    /** A request's first message. Its body, if any, follows in pieces; the request goes out once it is whole. */
    private void open(CoreLink reply, int id, JSONObject data) {
        if (id < 0 || exchanges.containsKey(id)) {
            send(reply, failure(id, null, "The page sent a request without a new id"));
            return;
        }
        String connectTo = data.isNull("connectTo") ? null : data.optString("connectTo");
        InetAddress address = connectTo == null ? null : numericAddress(connectTo);
        JSONArray headers = data.optJSONArray("headers");
        int size = data.optInt("size", -1);
        if ((connectTo != null && address == null) || headers == null) {
            send(reply, failure(id, null, connectTo != null && address == null ? "connectTo is not an IP address" : "The request has no headers"));
            return;
        }
        Exchange exchange = new Exchange(
            id,
            reply,
            turn,
            data.optBoolean("text") || !reply.bytes,
            data.optString("url"),
            data.optString("method", "GET"),
            headers,
            address
        );
        if (size >= 0) {
            try {
                exchange.body = new byte[size];
            } catch (OutOfMemoryError e) {
                send(reply, failure(id, null, "The request's body is too large for the app's memory"));
                return;
            }
        }
        exchanges.put(id, exchange);
        if (size <= 0) start(exchange);
    }

    private void bodyPiece(int id, byte[] bytes, int offset, int length) {
        Exchange exchange = exchanges.get(id);
        if (exchange == null) return;
        if (exchange.body == null || exchange.received + length > exchange.body.length) {
            fail(exchange, null, "The page sent more of the body than it announced");
            return;
        }
        System.arraycopy(bytes, offset, exchange.body, exchange.received, length);
        exchange.received += length;
        if (exchange.received == exchange.body.length) start(exchange);
    }

    private void start(Exchange exchange) {
        network.execute(() -> run(exchange));
    }

    // The exchange, on its own thread

    private void run(Exchange exchange) {
        boolean answered = false;
        try {
            Request request = build(exchange);
            boolean blocked = exchange.connectTo != null
                ? LocalNetwork.blocks(context, exchange.connectTo)
                : LocalNetwork.blocks(context, request.url().host());
            if (blocked) waitForLocalNetwork(exchange);
            Call call = clientFor(exchange).newCall(request);
            exchange.call = call;
            if (exchange.cancelled) call.cancel();
            try (Response response = call.execute()) {
                Response answer = exchange.answer != null ? exchange.answer : response;
                int status = answer.code();
                // The contract answers a final status, 200 to 599; OkHttp passes any three digits, 101 included.
                if (status < 200 || status > 599) throw new ProtocolException("The server answered with status " + status);
                // The statuses that carry no content, as fetch's Response has them (the core's NULL_BODY_STATUSES).
                boolean hasBody = !exchange.method.equals("HEAD") && status != 204 && status != 205 && status != 304;
                JSONObject head = json("head")
                    .put("id", exchange.id)
                    .put("status", status)
                    .put("statusText", answer.message())
                    .put("headers", headersOf(answer.headers(), response.headers()))
                    .put("reachedAddress", exchange.reached == null ? JSONObject.NULL : exchange.reached)
                    .put("body", hasBody);
                send(exchange, head.toString());
                answered = true;
                if (hasBody) stream(exchange, response.body().source());
            }
        } catch (IOException | IllegalArgumentException | IllegalStateException e) {
            if (!exchange.cancelled) fail(exchange, e instanceof IOException ? codeOf((IOException) e, answered) : null, messageOf(e));
        } finally {
            over(exchange);
        }
    }

    private void over(Exchange exchange) {
        if (!exchange.unread) workedAt = SystemClock.elapsedRealtime();
        exchanges.remove(exchange.id, exchange);
    }

    /**
     * Has the person asked for the local network permission, unless the core has cancelled the request, waits for the
     * answer, and throws when it is no.
     */
    private void waitForLocalNetwork(Exchange exchange) throws LocalNetworkRefused {
        main.post(() -> {
            if (!exchange.cancelled) askForLocalNetwork.accept(exchange.localNetwork::complete);
        });
        if (!exchange.localNetwork.join()) throw new LocalNetworkRefused(context.getString(R.string.local_network_refused));
    }

    /**
     * Sends the reply's pieces as they arrive, each only after the page asked for it. A read returns what the
     * connection has, without waiting to fill a buffer, so each piece reaches the page as soon as it came.
     */
    private void stream(Exchange exchange, BufferedSource source) throws IOException {
        // ponytail: a piece is one read of the connection, which okio caps at one 8 KiB segment: 20 MiB took under a
        // second on the CI emulator, each piece through the UI thread. To go faster, send what the connection already
        // holds in one piece.
        byte[] buffer = new byte[PIECE];
        while (true) {
            if (!exchange.credits.tryAcquire()) {
                workedAt = SystemClock.elapsedRealtime();
                exchange.unread = true;
                exchange.credits.acquireUninterruptibly();
                exchange.unread = false;
            }
            if (exchange.cancelled) return;
            int read = source.read(buffer, 0, PIECE);
            if (read == -1) {
                send(exchange, json("end").put("id", exchange.id).toString());
                return;
            }
            if (exchange.text) {
                send(exchange, json("piece").put("id", exchange.id).put("data", Base64.encodeToString(buffer, 0, read, Base64.NO_WRAP)).toString());
            } else {
                byte[] frame = new byte[4 + read];
                ByteBuffer.wrap(frame).order(ByteOrder.LITTLE_ENDIAN).putInt(exchange.id);
                System.arraycopy(buffer, 0, frame, 4, read);
                send(exchange, frame);
            }
        }
    }

    /**
     * The request as the core sent it. Host and the body's framing are OkHttp's to write, from the URL and the body;
     * every other header goes as given. With no Accept-Encoding, OkHttp asks for gzip and decodes it.
     */
    private static Request build(Exchange exchange) throws IOException {
        HttpUrl url = HttpUrl.parse(exchange.url);
        if (url == null) throw new IllegalArgumentException("Not an http or https URL");
        Headers.Builder headers = new Headers.Builder();
        for (int i = 0; i < exchange.headers.length(); i++) {
            JSONArray pair = exchange.headers.optJSONArray(i);
            String name = pair == null ? null : pair.optString(0, null);
            String value = pair == null ? null : pair.optString(1, null);
            if (name == null || value == null) throw new IllegalArgumentException("A header is not a name and a value");
            if (value.indexOf('\r') >= 0 || value.indexOf('\n') >= 0 || value.indexOf('\0') >= 0) {
                throw new IllegalArgumentException("A header value holds a line break or a null byte");
            }
            String lower = name.toLowerCase(Locale.ROOT);
            if (lower.equals("user-agent")) exchange.userAgent = true;
            if (lower.equals("host") || lower.equals("content-length") || lower.equals("transfer-encoding")) continue;
            headers.addUnsafeNonAscii(name, value);
        }
        byte[] bytes = exchange.body;
        if (bytes == null && BODY_METHODS.contains(exchange.method)) bytes = new byte[0];
        // No media type: OkHttp would otherwise write its own Content-Type over the core's.
        RequestBody body = bytes == null ? null : RequestBody.create(bytes, null, 0, bytes.length);
        return new Request.Builder().url(url).headers(headers.build()).method(exchange.method, body).tag(Exchange.class, exchange).build();
    }

    /**
     * The client for one request. With connectTo, a Dns that answers that address alone: OkHttp pools connections by
     * the Dns among the rest, so requests with the same address may share a connection, and requests with different
     * addresses never do, whatever their host.
     */
    private OkHttpClient clientFor(Exchange exchange) {
        return exchange.connectTo == null ? client : client.newBuilder().dns(new Pinned(exchange.connectTo)).build();
    }

    /** Answers one address for any name, and never looks a name up. */
    private static final class Pinned implements Dns {

        private final InetAddress address;

        Pinned(InetAddress address) {
            this.address = address;
        }

        @Override
        public List<InetAddress> lookup(String hostname) throws UnknownHostException {
            return Collections.singletonList(InetAddress.getByAddress(hostname, address.getAddress()));
        }

        @Override
        public boolean equals(Object other) {
            return other instanceof Pinned && Arrays.equals(address.getAddress(), ((Pinned) other).address.getAddress());
        }

        @Override
        public int hashCode() {
            return Arrays.hashCode(address.getAddress());
        }
    }

    /**
     * Runs on the connection a request goes out on, before it is written: reads the address the connection reached from
     * its socket and refuses to send the request when it is not connectTo. It also keeps the answer as it came, and
     * keeps OkHttp from acting on it by itself.
     */
    private Response onNetwork(Interceptor.Chain chain) throws IOException {
        Request request = chain.request();
        Exchange exchange = request.tag(Exchange.class);
        Connection connection = chain.connection();
        if (exchange == null || connection == null) throw new IOException("A request without its exchange");
        InetAddress reached = connection.socket().getInetAddress();
        exchange.reached = reached == null ? null : textOf(reached);
        if (exchange.connectTo != null && (reached == null || !Arrays.equals(reached.getAddress(), exchange.connectTo.getAddress()))) {
            throw new WrongAddress("The connection reached " + exchange.reached + ", not " + textOf(exchange.connectTo));
        }
        // OkHttp adds a User-Agent of its own when the core sent none.
        if (!exchange.userAgent) request = request.newBuilder().removeHeader("User-Agent").build();
        Response response = chain.proceed(request);
        exchange.answer = response;
        // OkHttp throws on a 407 from a server that is not a proxy, and sends a request again when a 503 says
        // Retry-After: 0. The page gets the answer as it came (above); OkHttp sees one it leaves alone.
        if (response.code() == 407) return response.newBuilder().code(400).build();
        String retryAfter = response.header("Retry-After");
        if (response.code() == 503 && retryAfter != null && DIGITS.matcher(retryAfter).matches()) {
            return response.newBuilder().removeHeader("Retry-After").build();
        }
        return response;
    }

    /**
     * The answer's headers as received, a repeated name as separate pairs, in order. When OkHttp decoded a gzip body it
     * asked for, Content-Encoding and Content-Length go, as the contract says.
     */
    private static JSONArray headersOf(Headers received, Headers delivered) {
        boolean decoded = received.get("Content-Encoding") != null && delivered.get("Content-Encoding") == null;
        JSONArray pairs = new JSONArray();
        for (int i = 0; i < received.size(); i++) {
            String name = received.name(i);
            if (decoded && (name.equalsIgnoreCase("Content-Encoding") || name.equalsIgnoreCase("Content-Length"))) continue;
            pairs.put(new JSONArray().put(name).put(received.value(i)));
        }
        return pairs;
    }

    // Looking a name up

    /**
     * The name's addresses as the system resolver gives them, in its order. A name without addresses answers an empty
     * list; a resolver that cannot answer (no network, a time limit) answers EAI_AGAIN. On `own`.
     */
    private void lookUp(CoreLink reply, int id, String name) {
        int asked = turn;
        network.execute(() -> {
            JSONObject answer;
            try {
                JSONArray addresses = new JSONArray();
                // An empty name would answer the device's loopback address.
                if (!name.isEmpty()) {
                    for (InetAddress address : InetAddress.getAllByName(name)) {
                        addresses.put(new Json().put("address", textOf(address)).put("family", address.getAddress().length == 16 ? 6 : 4));
                    }
                }
                answer = json("addresses").put("id", id).put("addresses", addresses);
            } catch (UnknownHostException e) {
                answer = couldNotAnswer(e) ? failure(id, "EAI_AGAIN", messageOf(e)) : json("addresses").put("id", id).put("addresses", new JSONArray());
            } catch (RuntimeException e) {
                answer = failure(id, "EAI_AGAIN", messageOf(e));
            }
            JSONObject done = answer;
            own.execute(() -> {
                if (asked == turn) send(reply, done);
            });
        });
    }

    /**
     * Whether a failed lookup means the resolver could not answer rather than that the name has no addresses. Android's
     * resolver says EAI_NODATA ("No address associated with hostname") both for a name that does not exist and when
     * the phone has no network, so the network is checked first.
     */
    private boolean couldNotAnswer(UnknownHostException e) {
        if (!online()) return true;
        String message = String.valueOf(e.getMessage());
        return !(message.endsWith("No address associated with hostname") || message.endsWith("hostname nor servname provided, or not known"));
    }

    private boolean online() {
        ConnectivityManager connectivity = context.getSystemService(ConnectivityManager.class);
        try {
            return connectivity == null || connectivity.getActiveNetwork() != null;
        } catch (SecurityException e) {
            return true;
        }
    }

    // Errors

    /** The code Node's fetch gives a failure, where the contract lists one. A reply that fails mid-way always has one. */
    private String codeOf(IOException failure, boolean answered) {
        if (failure instanceof WrongAddress) return null;
        if (failure instanceof LocalNetworkRefused) return "EPERM";
        for (Throwable cause = failure; cause != null; cause = cause.getCause()) {
            if (cause instanceof UnknownHostException) return couldNotAnswer((UnknownHostException) cause) ? "EAI_AGAIN" : "ENOTFOUND";
            if (cause instanceof SocketTimeoutException && !answered) return "UND_ERR_CONNECT_TIMEOUT";
            if (cause instanceof ErrnoException) {
                int errno = ((ErrnoException) cause).errno;
                if (errno == OsConstants.ECONNREFUSED) return "ECONNREFUSED";
                if (errno == OsConstants.ECONNRESET || errno == OsConstants.EPIPE) return "ECONNRESET";
                if (errno == OsConstants.ENETUNREACH) return "ENETUNREACH";
                if (errno == OsConstants.EHOSTUNREACH) return "EHOSTUNREACH";
                if (errno == OsConstants.ETIMEDOUT && !answered) return "UND_ERR_CONNECT_TIMEOUT";
            }
        }
        String message = String.valueOf(failure.getMessage());
        for (String code : new String[] { "ECONNREFUSED", "ECONNRESET", "ENETUNREACH", "EHOSTUNREACH" }) {
            if (message.contains(code)) return code;
        }
        if (message.contains("Connection reset")) return "ECONNRESET";
        // A TLS failure before the answer says why in its message.
        if (failure instanceof SSLException && !answered) return null;
        return "UND_ERR_SOCKET";
    }

    private static String messageOf(Exception e) {
        return e.getMessage() != null ? e.getMessage() : e.getClass().getSimpleName();
    }

    private void fail(Exchange exchange, String code, String message) {
        if (exchange == null) return;
        over(exchange);
        exchange.cancel();
        own.execute(() -> {
            if (exchange.turn == turn) send(exchange.page, failure(exchange.id, code, message));
        });
    }

    private static JSONObject failure(int id, String code, String message) {
        return json("error").put("id", id).put("code", code == null ? JSONObject.NULL : code).put("message", message);
    }

    // Sending to the page

    /** Sends a request's message, unless the request was stopped meanwhile. */
    private void send(Exchange exchange, Object message) {
        own.execute(() -> {
            if (exchange.cancelled || exchange.turn != turn) return;
            if (message instanceof byte[]) exchange.page.send((byte[]) message);
            else exchange.page.send((String) message);
        });
    }

    private static void send(CoreLink to, JSONObject message) {
        to.send(message.toString());
    }

    /** A message of a type; JSONObject.put never fails for the strings, numbers and arrays put here. */
    private static Json json(String type) {
        return new Json().put("t", type);
    }

    private static final class Json extends JSONObject {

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
        public Json put(String name, boolean value) {
            return put(name, (Object) value);
        }
    }

    private static int idOf(byte[] frame) {
        return ByteBuffer.wrap(frame, 0, 4).order(ByteOrder.LITTLE_ENDIAN).getInt();
    }

    // Addresses

    /** The address an IP literal names, without a lookup; null when the text is not one. */
    static InetAddress numericAddress(String text) {
        String literal = null;
        if (IPV4.matcher(text).matches()) {
            literal = text;
        } else if (text.indexOf(':') >= 0) {
            // OkHttp's URL parser reads IPv6 strictly and writes it back in its canonical form.
            HttpUrl url = HttpUrl.parse("http://[" + text + "]/");
            if (url != null) literal = url.host();
        }
        if (literal == null) return null;
        try {
            // A valid literal never reaches the resolver.
            return InetAddress.getByName(literal);
        } catch (UnknownHostException e) {
            return null;
        }
    }

    /** An address as text, without an IPv6 zone. */
    private static String textOf(InetAddress address) {
        String text = address.getHostAddress();
        int zone = text == null ? -1 : text.indexOf('%');
        return zone < 0 ? text : text.substring(0, zone);
    }
}
