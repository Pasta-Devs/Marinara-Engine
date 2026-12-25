package net.marinaraengine.app;

import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.util.Base64;
import android.webkit.WebView;
import androidx.webkit.JavaScriptReplyProxy;
import androidx.webkit.WebMessageCompat;
import java.io.IOException;
import java.io.InputStream;
import java.io.InterruptedIOException;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CompletionException;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executor;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicLong;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * The app's half of the protocol between a relay and the Engine core's page (#11270). The whole contract is the comment
 * at the top of mobile/core/relay-protocol.mjs; this class follows it and changes nothing in it.
 *
 * <p>The core reaches it over a socket of its worker's (CoreSockets), or, without one, through a web message listener,
 * marinaraCoreRelay, that CoreView adds to the core's own web view for the core's origin alone; there this class answers
 * that origin's main frame and nothing else. The core speaks first: its hello names its version, and the page whose
 * hello came last is the one this class works with, "the page" below whichever road it came over. A page that goes away
 * (a reload, its renderer ending, the activity ending) fails every exchange it had, and a version that differs from this
 * class's is refused with both versions named. So does a socket that breaks: the core then says hello again over the
 * listener, and requests made meanwhile wait for it. So do flushes, those on their way over the socket too, since the
 * core still has the saves they ask for.
 *
 * <p>What the rest of the app gets: request() sends one HTTP request to the core and returns its Exchange, whose head
 * comes with awaitHead() and whose body is an InputStream read piece by piece; cancel() leaves it. flush() completes
 * once the page says its pending saves are written, stats() reports what the page and this class hold, and state() and
 * reason() say whether the core is starting, ready or failed, or closed once no page will come again.
 *
 * <p>Saving. The core writes a change to the files 750 ms after it, unless asked sooner, so a change could die with the
 * page's process in that time. So when the page has sent the whole answer to a request that can change something (any
 * method but GET, HEAD and OPTIONS), this class asks the page to flush, and the answer's body ends for the caller only
 * once that flush has: an answer the caller has whole is on disk. Flushes go one at a time, and the next one covers
 * every answer that ended meanwhile. When the flush fails or the page goes first, the exchange fails, as one in flight
 * does. A changing request that fails or is cancelled is flushed too, with nothing waiting for it.
 *
 * <p>A refused write. The page says what the storage refused once, at the first flush after it, and not whose write it
 * was. So whichever flush that is (one of the above, the app's or the page's own), every changing request open at that
 * moment fails at its end, also one whose own flush goes through; one that starts later does not. The cost: while the
 * storage refuses writes, a change that was written may be called not saved.
 *
 * <p>Memory. A request's body is read from its InputStream only when the page asks for pieces (the page asks for 4 of
 * at most 1 MiB at a time), so at most those 4 pieces are on their way. Of an answer this class asks the page for
 * ANSWER_WINDOW pieces of at most 64 KiB at first and for more only as the caller takes them, so it never holds more
 * than ANSWER_WINDOW pieces of one answer (1 MiB). stats() reports the bytes it holds now and the most since the last
 * stats().
 *
 * <p>Threads. Everything between this class and the page happens on one thread of its own, `own`: what the page says is
 * taken there, and what goes to it is sent from there (CoreLink). request(), awaitHead(), the body's reads, cancel(),
 * flush() and stats() may be called from any thread; awaitHead() and the body's reads block, so not on the UI thread. A
 * request's body is read on another thread of this class's.
 */
final class CoreRelay implements CoreLink.Receiver {

    /** The listener's object in the core's page. */
    static final String CHANNEL = "marinaraCoreRelay";
    /** The protocol's version this class speaks (PROTOCOL_VERSION in relay-protocol.mjs). */
    static final int VERSION = 1;
    /** Pieces of an answer asked for ahead of the caller: the most this class holds of one answer. */
    static final int ANSWER_WINDOW = 16;
    /** The most bytes of an answer in one piece (the protocol's). */
    static final int ANSWER_PIECE = 64 * 1024;
    /** The most bytes of a request's body in one piece (the protocol's). */
    static final int BODY_PIECE = 1024 * 1024;
    /** The most bytes in one message from the core over a socket: far above an answer's piece or its head. */
    static final int MOST_IN_A_MESSAGE = 1024 * 1024;
    /** Answer pieces the caller takes before this class asks the page for that many more. */
    private static final int PULL_BATCH = 4;
    /** How long a request waits for a core page that says hello before it fails. */
    private static final long HOLD_MS = 30_000;

    /** The core's state as the page last said it, with its reason. */
    interface StateListener {
        /** On the UI thread. */
        void onState(String state, String reason);
    }

    /** An answer's status line and headers. */
    static final class Head {

        final int status;
        final String statusText;
        /** As the page sent them: a repeated name as separate pairs, Set-Cookie included. */
        final List<String[]> headers;
        final boolean body;

        Head(int status, String statusText, List<String[]> headers, boolean body) {
            this.status = status;
            this.statusText = statusText;
            this.headers = headers;
            this.body = body;
        }
    }

    private final Handler main = new Handler(Looper.getMainLooper());
    private final Executor own = CoreLink.thread("marinara-core-relay");
    /** Reads request bodies, one thread for each body being read. */
    private final ExecutorService uploads = Executors.newCachedThreadPool();
    private final String origin;
    /** Whether the web view's listener carries ArrayBuffers, or bytes as base64 text. A socket always carries bytes. */
    private final boolean buffers;
    private final StateListener listener;
    private final Map<Integer, Exchange> exchanges = new ConcurrentHashMap<>();
    /** Flushes and stats asked of the page and not answered yet, by id. */
    private final Map<Integer, Question> asked = new ConcurrentHashMap<>();
    private final AtomicInteger lastId = new AtomicInteger();
    private final AtomicLong held = new AtomicLong();
    private final AtomicLong peakHeld = new AtomicLong();

    /** The page that said hello last and is still there. Written on `own`. */
    private volatile CoreLink page;
    /** Why the page cannot be worked with: its version differs. On `own`. */
    private String mismatch;
    /**
     * When the page's socket closed (SystemClock.elapsedRealtime), while the page is yet to say hello over the listener;
     * else 0. Written on `own`.
     */
    private volatile long goneAt;
    /** The flushes and stats that wait for that hello. On `own`. */
    private final List<Question> waitingForHello = new ArrayList<>();
    private volatile String state = "starting";
    private volatile String reason;
    private volatile boolean closed;
    /** Whether a flush this class asked after a change is in flight, and whether another change ended since. Written on `own`. */
    private volatile boolean flushing;
    private boolean changedSince;
    /** Changing exchanges whose answer has ended and that wait for the next flush to end for the caller. On `own`. */
    private final List<Exchange> unsaved = new ArrayList<>();
    /** How long the last of those flushes took, in ms; -1 when it failed. */
    volatile double changeFlushMs = -1;
    /** When the last request that can change something ended or was written (SystemClock.elapsedRealtime), or 0. */
    private volatile long changedAt;

    /**
     * @param origin  the core page's origin, the one origin answered
     * @param buffers whether the web view's listener carries ArrayBuffers (WEB_MESSAGE_ARRAY_BUFFER), or bytes go as
     *                base64 text there
     */
    CoreRelay(String origin, boolean buffers, StateListener listener) {
        this.origin = origin;
        this.buffers = buffers;
        this.listener = listener;
    }

    /** starting, ready or failed, as the page last said, or closed once no page will come again (close()). */
    String state() {
        return state;
    }

    /** Why the core failed or closed, or null. */
    String reason() {
        return reason;
    }

    /** The road to the page, or null while there is no page. */
    CoreLink road() {
        return page;
    }

    // What the rest of the app calls

    /**
     * When a request that can change something was last in hand (SystemClock.elapsedRealtime), now while one is, or 0: a
     * reply, an import, a save, until its answer is written. One that only reads is not work, because the interface keeps
     * some of those open for as long as it shows. A flush that waits for a page whose socket closed is work for as long as
     * a request waits for one, because that page may never come back; the flush itself goes on waiting. Any thread.
     */
    long workedAt() {
        long now = SystemClock.elapsedRealtime();
        long gone = goneAt;
        boolean working = flushing && (gone == 0 || now - gone < HOLD_MS);
        for (Exchange exchange : exchanges.values()) working |= exchange.changes;
        return working ? now : changedAt;
    }

    /**
     * Sends a request to the core. The request waits for a core page when there is none, up to 30 seconds.
     *
     * @param path    the path and query, such as /api/chats?limit=20
     * @param headers name and value pairs as received; spaces and tabs at either end of a value are dropped here
     * @param body    the request's body, read only as the page asks for it; null when there is none. Send
     *                Content-Length when the length is known, so the page can refuse a body larger than it takes
     *                before any of it travels.
     */
    Exchange request(String method, String path, List<String[]> headers, InputStream body) {
        Exchange exchange = new Exchange(nextId(), method, path, headers, body);
        exchanges.put(exchange.id, exchange);
        own.execute(() -> send(exchange));
        return exchange;
    }

    /**
     * Asks the page to write every pending save. Completes with null once it has, with the storage's error when it
     * refused one, or exceptionally when there is no page or it went away first. When only its socket broke, it is asked
     * again over the listener.
     */
    CompletableFuture<String> flush() {
        return ask("flush").thenApply(answer -> answer.isNull("error") ? null : answer.optString("error"));
    }

    /**
     * What the page holds (open, heldBytes, peakHeldBytes) and what this class holds (relayOpen, relayHeldBytes,
     * relayPeakHeldBytes, the most since the last stats()).
     */
    CompletableFuture<JSONObject> stats() {
        return ask("stats").thenApply(answer -> {
            try {
                answer.put("relayOpen", exchanges.size());
                answer.put("relayHeldBytes", held.get());
                answer.put("relayPeakHeldBytes", peakHeld.getAndSet(held.get()));
            } catch (JSONException ignored) {
                // Numbers always go into JSON.
            }
            return answer;
        });
    }

    /**
     * A request that can change something has ended: ask the page to write it now, one flush at a time. The exchanges
     * waiting in `unsaved` end for their callers once the flush that covers them has. On `own`.
     */
    private void changed() {
        if (flushing) {
            changedSince = true;
            return;
        }
        flushing = true;
        changedSince = false;
        List<Exchange> covered = new ArrayList<>(unsaved);
        unsaved.clear();
        long started = System.nanoTime();
        flush()
            .whenComplete((error, failure) ->
                own.execute(() -> {
                    changeFlushMs = failure != null || error != null ? -1 : (System.nanoTime() - started) / 1e6;
                    changedAt = SystemClock.elapsedRealtime();
                    flushing = false;
                    IOException why = null;
                    if (failure != null) {
                        Throwable cause = failure instanceof CompletionException && failure.getCause() != null ? failure.getCause() : failure;
                        why = cause instanceof IOException ? (IOException) cause : new IOException(cause);
                    }
                    for (Exchange exchange : covered) exchange.saved(why);
                    if ((changedSince || !unsaved.isEmpty()) && !closed) changed();
                })
            );
    }

    /** The bytes of bodies this class holds now: answers' pieces not taken, request pieces on their way. */
    long heldBytes() {
        return held.get();
    }

    // The page's side

    /** The web view's listener, on the UI thread. */
    void onMessage(WebView view, WebMessageCompat message, Uri source, boolean isMainFrame, JavaScriptReplyProxy reply) {
        // The web view gives the object to the core's origin alone; a frame of that origin is not answered.
        if (!isMainFrame || !HostPlugin.sameOrigin(source, origin)) return;
        byte[] bytes = message.getType() == WebMessageCompat.TYPE_ARRAY_BUFFER ? message.getArrayBuffer() : null;
        receive(new CoreLink.Page(reply, buffers), bytes == null ? String.valueOf(message.getData()) : null, bytes);
    }

    @Override
    public void receive(CoreLink from, String text, byte[] bytes) {
        own.execute(() -> take(from, text, bytes));
    }

    /** The page's socket has closed: the page went, or the socket broke and the page says hello again over the listener. */
    @Override
    public void gone(CoreLink from) {
        own.execute(() -> {
            if (from.equals(page)) dropPage("The Engine's core page went away or loaded again");
        });
    }

    /** One message of a page's. On `own`. */
    private void take(CoreLink from, String text, byte[] frame) {
        if (closed) return;
        if (text == null) {
            if (!from.equals(page) || mismatch != null || frame.length < 4) return;
            Exchange exchange = exchanges.get(ByteBuffer.wrap(frame, 0, 4).order(ByteOrder.LITTLE_ENDIAN).getInt());
            if (exchange != null && exchange.page == page) exchange.answerPiece(frame, 4);
            return;
        }
        JSONObject data;
        try {
            data = new JSONObject(text);
        } catch (JSONException | RuntimeException e) {
            return;
        }
        String type = data.optString("t");
        if (type.equals("hello")) {
            hello(from, data.opt("version"));
            return;
        }
        if (!from.equals(page) || mismatch != null) return;
        switch (type) {
            case "state":
                setState(data.optString("state", "starting"), data.isNull("reason") ? null : data.optString("reason"));
                return;
            case "flushed":
            case "stats": {
                if (type.equals("flushed") && !data.isNull("error")) {
                    // Whoever asked for the flush, it is for every change in flight: the page does not say whose write
                    // it was.
                    for (Exchange exchange : exchanges.values()) exchange.refused(data.optString("error"));
                }
                // A flush the page made on its own (hidden, unloaded) has no id.
                if (data.has("id")) {
                    Question waiting = asked.remove(data.optInt("id"));
                    if (waiting != null) waiting.answer.complete(data);
                }
                return;
            }
            default:
                break;
        }
        Exchange exchange = exchanges.get(data.optInt("id", -1));
        if (exchange == null || exchange.page != page) return;
        switch (type) {
            case "pull":
                exchange.bodyPull(data.optInt("n", 0));
                break;
            case "head":
                exchange.head(data);
                break;
            case "piece": {
                byte[] bytes;
                try {
                    bytes = Base64.decode(data.optString("data"), Base64.DEFAULT);
                } catch (IllegalArgumentException e) {
                    exchange.broken("The Engine's core page sent a piece that is not base64");
                    return;
                }
                exchange.answerPiece(bytes, 0);
                break;
            }
            case "end":
                exchange.end();
                break;
            case "error":
                exchange.fail(new IOException(data.optString("message", "The Engine's core failed")));
                break;
            default:
                break;
        }
    }

    /**
     * No page will come again (its renderer ended, or the core stopped): every exchange fails, and so does every flush
     * or stats asked and every request sent later. UI thread, on which the listener hears of it at once.
     */
    void close(String why) {
        synchronized (this) {
            if (closed) return;
            state = "closed";
            reason = why;
            // Last: put() reads the reason, without this lock, once it sees that the relay is closed.
            closed = true;
        }
        if (listener != null) listener.onState("closed", why);
        own.execute(() -> {
            dropPage(why);
            for (Exchange exchange : new ArrayList<>(exchanges.values())) exchange.fail(new IOException(why));
            askAgain();
            uploads.shutdownNow();
        });
    }

    private void hello(CoreLink from, Object version) {
        // A page says hello once, when it loads: whatever was sent to the page before it is gone with that page. One
        // whose socket broke says it again over the listener.
        if (page != null) dropPage("The Engine's core page loaded again");
        page = from;
        from.took("relay");
        try {
            JSONObject answer = new JSONObject().put("t", "hello").put("version", VERSION);
            if (!from.bytes) answer.put("text", true);
            from.send(answer.toString());
        } catch (JSONException ignored) {
            // Numbers and booleans always go into JSON.
        }
        if (!Integer.valueOf(VERSION).equals(version)) {
            mismatch =
                "The Engine's core page speaks version " +
                version +
                " of the relay protocol and the app speaks " +
                VERSION +
                ": the app and its core page come from different builds";
            setState("failed", mismatch);
            for (Exchange exchange : new ArrayList<>(exchanges.values())) exchange.fail(new IOException(mismatch));
            askAgain();
            return;
        }
        mismatch = null;
        // Requests that waited for a page go to this one.
        for (Exchange exchange : new ArrayList<>(exchanges.values())) send(exchange);
        askAgain();
    }

    /** The page is back, or will not come: what waited for its hello is asked now, or fails. On `own`. */
    private void askAgain() {
        goneAt = 0;
        List<Question> again = new ArrayList<>(waitingForHello);
        waitingForHello.clear();
        for (Question question : again) put(question);
    }

    private void dropPage(String why) {
        if (page != null && !(page instanceof CoreLink.Page)) {
            // Its socket has closed, or the page has said hello over the listener before this class heard of that. The core
            // may well be running with its saves, so what it was asked waits for the hello and is not failed.
            waitingForHello.addAll(asked.values());
            asked.clear();
            goneAt = SystemClock.elapsedRealtime();
        }
        page = null;
        mismatch = null;
        for (Exchange exchange : new ArrayList<>(exchanges.values())) {
            if (exchange.page != null) exchange.fail(new IOException(why));
        }
        for (Question waiting : asked.values()) waiting.answer.completeExceptionally(new IOException(why));
        asked.clear();
    }

    /** What the page says of itself; nothing after close(). On `own`. */
    private void setState(String newState, String newReason) {
        synchronized (this) {
            if (closed) return;
            state = newState;
            reason = newReason;
        }
        if (listener == null) return;
        main.post(() -> {
            if (!closed) listener.onState(newState, newReason);
        });
    }

    /** Sends a request to the page, or keeps it until a page says hello. On `own`. */
    private void send(Exchange exchange) {
        if (exchange.done || exchange.page != null) return;
        if (closed) {
            exchange.fail(new IOException("The Engine's core has stopped"));
            return;
        }
        if (mismatch != null) {
            exchange.fail(new IOException(mismatch));
            return;
        }
        if (page == null) {
            main.postDelayed(
                () ->
                    own.execute(() -> {
                        if (exchange.page == null) exchange.fail(new IOException("No Engine core page answered"));
                    }),
                HOLD_MS
            );
            return;
        }
        exchange.page = page;
        try {
            JSONArray headers = new JSONArray();
            for (String[] pair : exchange.headers) headers.put(new JSONArray().put(pair[0]).put(trim(pair[1])));
            post(
                new JSONObject()
                    .put("t", "request")
                    .put("id", exchange.id)
                    .put("method", exchange.method)
                    .put("path", exchange.path)
                    .put("headers", headers)
                    .put("body", exchange.upload != null)
            );
        } catch (JSONException e) {
            exchange.fail(new IOException("A header is not text"));
        }
    }

    /** A flush or stats, asked of the page. */
    private static final class Question {

        final String type;
        final CompletableFuture<JSONObject> answer = new CompletableFuture<>();

        Question(String type) {
            this.type = type;
        }
    }

    private CompletableFuture<JSONObject> ask(String type) {
        Question question = new Question(type);
        own.execute(() -> put(question));
        return question.answer;
    }

    /** Sends the page a question, or keeps it while the page is to say hello again. On `own`. */
    private void put(Question question) {
        if (goneAt != 0) {
            waitingForHello.add(question);
            return;
        }
        if (page == null || mismatch != null) {
            String why = mismatch != null ? mismatch : closed ? reason : "No Engine core page is open";
            question.answer.completeExceptionally(new IOException(why));
            return;
        }
        int id = nextId();
        asked.put(id, question);
        try {
            post(new JSONObject().put("t", question.type).put("id", id));
        } catch (JSONException ignored) {
            // A string and a number always go into JSON.
        }
    }

    /** An id from 1 to 2^31 - 1 that no exchange in flight has. */
    private int nextId() {
        for (;;) {
            int id = lastId.updateAndGet(last -> last >= Integer.MAX_VALUE ? 1 : last + 1);
            if (!exchanges.containsKey(id) && !asked.containsKey(id)) return id;
        }
    }

    /** On `own`. */
    private void post(JSONObject message) {
        if (page != null) page.send(message.toString());
    }

    private void hold(long bytes) {
        long now = held.addAndGet(bytes);
        peakHeld.accumulateAndGet(now, Math::max);
    }

    /** A header value as Node's HTTP parser reads it: without spaces and tabs at either end. */
    private static String trim(String value) {
        int start = 0;
        int end = value.length();
        while (start < end && (value.charAt(start) == ' ' || value.charAt(start) == '\t')) start++;
        while (end > start && (value.charAt(end - 1) == ' ' || value.charAt(end - 1) == '\t')) end--;
        return value.substring(start, end);
    }

    /** One request, from its message to the end of its answer. */
    final class Exchange {

        final int id;
        private final String method;
        private final String path;
        private final List<String[]> headers;
        private final InputStream upload;
        private final CountDownLatch headed = new CountDownLatch(1);
        /** The answer's pieces the caller has not taken: [bytes, offset]. Guarded by this. */
        private final ArrayDeque<Object[]> pieces = new ArrayDeque<>();
        private final AtomicInteger bodyCredits = new AtomicInteger();
        private final AtomicInteger pumping = new AtomicInteger();
        /** Whether the request can change something, and whether its end was counted. */
        private final boolean changes;
        private final AtomicBoolean settled = new AtomicBoolean();
        private final InputStream body = new Body();
        /** The page the request went to, or null while it waits for one. Written on `own`. */
        private volatile CoreLink page;
        private volatile Head head;
        private volatile boolean done;
        /** The page sent the whole answer, and, for a change, the flush after it has written it. */
        private volatile boolean ended;
        private volatile boolean saved;
        private IOException failure;
        /**
         * What the storage refused, as any flush heard while this change was in flight. The core does not make a refused
         * file change again, so the exchange fails with it, also when its own flush goes through. On `own`.
         */
        private String refused;
        /** Answer pieces asked for and not received. On `own`. */
        private int owed;
        /** Answer pieces taken since the last pull. Guarded by this. */
        private int taken;

        private Exchange(int id, String method, String path, List<String[]> headers, InputStream upload) {
            this.id = id;
            this.method = method;
            this.path = path;
            this.headers = headers == null ? Collections.emptyList() : headers;
            this.upload = upload;
            this.changes = !method.equals("GET") && !method.equals("HEAD") && !method.equals("OPTIONS");
            this.saved = !changes;
        }

        /**
         * The answer's head, once the page sent it. Throws when the exchange failed first (the page's error, its page
         * gone, a version that differs, a cancel); a relay answers 502 with its message. Blocks.
         */
        Head awaitHead() throws IOException {
            try {
                headed.await();
            } catch (InterruptedException e) {
                cancel();
                throw new InterruptedIOException("Stopped waiting for the core's answer");
            }
            synchronized (this) {
                if (head == null) throw failure;
                return head;
            }
        }

        /**
         * The answer's body, read piece by piece; each piece taken lets the page send another. A read throws when the
         * answer breaks off, as a dropped connection does. Closing it before its end cancels the exchange.
         */
        InputStream body() {
            return body;
        }

        /** The interface left: the core sees its client go. Any thread. */
        void cancel() {
            leave(new IOException("Cancelled"));
        }

        /** Ends the exchange with `why` on this side and tells the page, which ends the core's request. */
        private void leave(IOException why) {
            if (done) return;
            // After the page's end nothing more goes to it for this id; a change waiting for its flush just fails here.
            boolean answered = ended;
            fail(why);
            if (answered) return;
            own.execute(() -> {
                if (page != null && page == CoreRelay.this.page) {
                    try {
                        post(new JSONObject().put("t", "cancel").put("id", id));
                    } catch (JSONException ignored) {
                        // A string and a number always go into JSON.
                    }
                }
            });
        }

        // From the page, on `own`

        private void head(JSONObject data) {
            if (head != null || done) {
                broken("The Engine's core page sent a second head for one request");
                return;
            }
            List<String[]> pairs = new ArrayList<>();
            JSONArray list = data.optJSONArray("headers");
            for (int i = 0; list != null && i < list.length(); i++) {
                JSONArray pair = list.optJSONArray(i);
                if (pair != null && pair.length() == 2) pairs.add(new String[] { pair.optString(0), pair.optString(1) });
            }
            boolean hasBody = data.optBoolean("body");
            synchronized (this) {
                head = new Head(data.optInt("status", 502), data.optString("statusText", ""), pairs, hasBody);
                if (!hasBody) ended = true;
            }
            headed.countDown();
            if (hasBody) pull(ANSWER_WINDOW);
            else whole();
        }

        private void answerPiece(byte[] bytes, int offset) {
            int size = bytes.length - offset;
            if (head == null || !head.body || owed <= 0 || size > ANSWER_PIECE) {
                broken("The Engine's core page sent a piece of " + size + " bytes the relay did not ask for");
                return;
            }
            owed -= 1;
            synchronized (this) {
                if (done) return;
                pieces.add(new Object[] { bytes, offset });
                hold(size);
                notifyAll();
            }
        }

        private void end() {
            synchronized (this) {
                if (head == null) return;
                ended = true;
                notifyAll();
            }
            whole();
        }

        /** The page sent the whole answer: it ends for the caller now, or, for a change, once the next flush has. */
        private void whole() {
            if (!changes || page == null) {
                finish();
                return;
            }
            settled.set(true);
            unsaved.add(this);
            changed();
        }

        /** A flush said that the storage refused a write. A request that is yet to go to the page has written nothing. */
        private void refused(String error) {
            if (changes && page != null && refused == null) refused = error;
        }

        /** The flush that covers this change has ended; `why` is null unless the page went first. On `own`. */
        private void saved(IOException why) {
            if (why == null && refused != null) why = new IOException("The Engine's core could not write the change: " + refused);
            if (why != null) {
                fail(why);
                return;
            }
            synchronized (this) {
                saved = true;
                notifyAll();
            }
            finish();
        }

        /** The page asked for n more pieces of the request's body. */
        private void bodyPull(int n) {
            if (upload == null || n <= 0 || done) return;
            bodyCredits.addAndGet(n);
            if (pumping.getAndIncrement() == 0) uploads.execute(this::pump);
        }

        /** The page broke the protocol: the exchange ends with an error on both sides. */
        private void broken(String why) {
            leave(new IOException(why));
        }

        // Both sides

        /** Ends the exchange with an error on this side; leave() also tells the page. */
        private void fail(IOException error) {
            synchronized (this) {
                if (failure == null && !(ended && saved && pieces.isEmpty())) failure = error;
                if (!done) dropPieces();
                done = true;
                notifyAll();
            }
            headed.countDown();
            over();
        }

        /** The answer is whole (or there is none): nothing more is sent or asked for this id. */
        private void finish() {
            done = true;
            over();
        }

        /** Once the exchange has failed or ended: a change is written now (whole() asks for its own flush). */
        private void over() {
            if (changes) changedAt = SystemClock.elapsedRealtime();
            exchanges.remove(id, this);
            if (changes && page != null && settled.compareAndSet(false, true)) own.execute(CoreRelay.this::changed);
        }

        private void dropPieces() {
            for (Object[] piece : pieces) hold(-(((byte[]) piece[0]).length - (int) piece[1]));
            pieces.clear();
        }

        /** On `own`. */
        private void pull(int n) {
            if (done && !ended) return;
            owed += n;
            try {
                post(new JSONObject().put("t", "pull").put("id", id).put("n", n));
            } catch (JSONException ignored) {
                // Numbers always go into JSON.
            }
        }

        /** Sends the request's body while the page has asked for pieces, on an upload thread. */
        private void pump() {
            byte[] buffer = null;
            do {
                while (bodyCredits.get() > 0 && !done) {
                    if (buffer == null) buffer = new byte[BODY_PIECE];
                    int read;
                    try {
                        // One piece: what the first read gives, and what has already arrived after it.
                        read = upload.read(buffer, 0, BODY_PIECE);
                        while (read > 0 && read < BODY_PIECE && upload.available() > 0) {
                            int more = upload.read(buffer, read, BODY_PIECE - read);
                            if (more < 0) break;
                            read += more;
                        }
                    } catch (IOException e) {
                        // The interface's upload broke off.
                        cancel();
                        return;
                    }
                    if (done) return;
                    if (read < 0) {
                        own.execute(() -> {
                            if (!done && page == CoreRelay.this.page) {
                                try {
                                    post(new JSONObject().put("t", "end").put("id", id));
                                } catch (JSONException ignored) {
                                    // Numbers always go into JSON.
                                }
                            }
                        });
                        return;
                    }
                    if (read == 0) continue;
                    bodyCredits.decrementAndGet();
                    postPiece(buffer, read);
                }
            } while (pumping.decrementAndGet() > 0);
        }

        /** One piece of the request's body, as bytes that start with the id, or as base64 text. */
        private void postPiece(byte[] buffer, int length) {
            CoreLink to = page;
            String text = null;
            byte[] frame = null;
            if (to.bytes) {
                frame = new byte[4 + length];
                ByteBuffer.wrap(frame).order(ByteOrder.LITTLE_ENDIAN).putInt(id);
                System.arraycopy(buffer, 0, frame, 4, length);
            } else {
                try {
                    text = new JSONObject()
                        .put("t", "piece")
                        .put("id", id)
                        .put("data", Base64.encodeToString(buffer, 0, length, Base64.NO_WRAP))
                        .toString();
                } catch (JSONException e) {
                    return;
                }
            }
            String asText = text;
            byte[] asBytes = frame;
            hold(length);
            own.execute(() -> {
                hold(-length);
                if (done || to != CoreRelay.this.page) return;
                if (asText == null) to.send(asBytes);
                else to.send(asText);
            });
        }

        /** The answer's body for the caller. */
        private final class Body extends InputStream {

            @Override
            public int read() throws IOException {
                byte[] one = new byte[1];
                return read(one, 0, 1) < 0 ? -1 : one[0] & 0xff;
            }

            @Override
            public int read(byte[] into, int offset, int length) throws IOException {
                if (length == 0) return 0;
                int pullNow = 0;
                int count;
                synchronized (Exchange.this) {
                    while (pieces.isEmpty() && !(ended && saved) && failure == null) {
                        try {
                            Exchange.this.wait();
                        } catch (InterruptedException e) {
                            cancel();
                            throw new InterruptedIOException("Stopped reading the core's answer");
                        }
                    }
                    if (pieces.isEmpty()) {
                        if (failure != null) throw failure;
                        return -1;
                    }
                    Object[] piece = pieces.peek();
                    byte[] bytes = (byte[]) piece[0];
                    int at = (int) piece[1];
                    count = Math.min(length, bytes.length - at);
                    System.arraycopy(bytes, at, into, offset, count);
                    hold(-count);
                    if (at + count < bytes.length) piece[1] = at + count;
                    else {
                        pieces.poll();
                        if (!ended && ++taken >= PULL_BATCH) {
                            pullNow = taken;
                            taken = 0;
                        }
                    }
                }
                if (pullNow > 0) {
                    int n = pullNow;
                    own.execute(() -> {
                        if (!done && page == CoreRelay.this.page && page != null) pull(n);
                    });
                }
                return count;
            }

            @Override
            public int available() {
                synchronized (Exchange.this) {
                    Object[] piece = pieces.peek();
                    return piece == null ? 0 : ((byte[]) piece[0]).length - (int) piece[1];
                }
            }

            @Override
            public void close() {
                synchronized (Exchange.this) {
                    if (ended) {
                        // The whole answer came: what was not read is dropped, and the page has nothing to cancel.
                        dropPieces();
                        return;
                    }
                }
                cancel();
            }
        }
    }

    /** Waits for a future on a thread that may block; for callers that want a plain answer. */
    static <T> T await(CompletableFuture<T> future, long ms) throws IOException {
        try {
            return future.get(ms, TimeUnit.MILLISECONDS);
        } catch (InterruptedException e) {
            throw new InterruptedIOException("Stopped waiting");
        } catch (java.util.concurrent.ExecutionException e) {
            throw e.getCause() instanceof IOException ? (IOException) e.getCause() : new IOException(e.getCause());
        } catch (java.util.concurrent.TimeoutException e) {
            throw new IOException("No answer in " + ms + " ms");
        }
    }
}
