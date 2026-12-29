package net.marinaraengine.app;

import android.os.SystemClock;
import android.util.Log;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.SocketTimeoutException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * The app's HTTP server on 127.0.0.1, through which the Engine's interface in Capacitor's web view reaches the core in
 * its own web view (#11270). It reads HTTP/1.1, hands each request to the running core (CoreRelay) and writes the answer
 * back as it comes, so a reply streams and no body is ever held whole. The interface's own files never come here:
 * InterfaceFiles answers those from the APK.
 *
 * <p>Who may use it. Any app on the phone, and any page in any browser on it, can open a connection to 127.0.0.1. So the
 * server answers nothing but an empty 403 to a request that does not carry, on every single request:
 * <ul>
 *   <li>the secret, 32 random bytes made when the process first opens the server and never written down by it. HostPlugin
 *       puts it in the web view's cookie store, HttpOnly (no script reads it) and SameSite=Strict (another site's page or
 *       frame never sends it), before the interface loads, and takes it out when the interface is left;
 *   <li>exactly one Host header, exactly this address and port, so a name that some site points at 127.0.0.1 is refused.
 * </ul>
 * A cookie belongs to a host and not to a port, so the web view itself must never talk to another port here:
 * InterfaceFiles refuses that. The secret is taken out of the Cookie header before the request goes to the core.
 *
 * <p>The headers. The core judges a request by its Host, Origin, Referer, Cookie and Sec-Fetch-Site as a computer's
 * Engine does (packages/server/src/core-entry.ts), so they go on exactly as received. Only the headers that belong to
 * this connection stay here (Connection, Upgrade and their like).
 *
 * <p>Its life. It opens once for the process and is never closed: the interface's address stays the same while activities
 * come and go, and the core behind it may stop and start again (serve()). The port is the first free one of PORTS, always
 * the same one unless another app holds it, because the web view keeps the interface's stored settings by origin.
 *
 * <p>Memory. A connection holds 16 KiB of what it read, and an answer one piece of at most 64 KiB; the rest is CoreRelay's
 * bound. A request's body is read from the socket only as the core asks for it.
 *
 * <p>Threads. One accepts. Each connection has one that reads, and one while an answer goes out. The reader waits for the
 * next request while the answer is written, so it sees the interface hang up and tells the core at once.
 */
final class InterfaceServer {

    private static final String TAG = "MarinaraInterface";
    static final String HOST = "127.0.0.1";
    /** The secret's cookie. */
    static final String COOKIE = "marinara_app_interface";
    /** Takes the secret out of the cookie store: the same cookie, expired. */
    static final String NO_COOKIE = COOKIE + "=; Path=/; Max-Age=0; HttpOnly; SameSite=Strict";
    /** Below the range Android gives to outgoing connections (32768 up), and not the Engine's own 7860; 0 is any port. */
    private static final int[] PORTS = { 27860, 27861, 27862, 27863, 27864, 0 };

    /** Connections in all, and those that have not shown the secret yet; beyond it the oldest of these is closed. */
    private static final int MAX_CONNECTIONS = 64;
    private static final int MAX_STRANGERS = 16;
    /** A request's line and headers. Node's own limits are 16 KiB and 2,000 headers; the Engine's cookies are small. */
    private static final int MAX_HEAD = 64 * 1024;
    private static final int MAX_HEADERS = 200;
    /** How long a new connection may say nothing, a head may take, and a body may stall. */
    private static final int FIRST_BYTE_MS = 30_000;
    private static final int HEAD_MS = 10_000;
    private static final int BODY_MS = 120_000;
    /** How long a connection stays open between requests; one is closed at the first check after this long. */
    private static final int IDLE_MS = 60_000;
    /** How long the rest of a body that the core did not want is read and dropped before the connection closes. */
    private static final int DRAIN_MS = 2_000;
    private static final int PIECE = 64 * 1024;

    /** Headers about one connection rather than the request or the answer. */
    private static final Set<String> HOP_BY_HOP = new HashSet<>(
        Arrays.asList(
            "connection",
            "expect",
            "keep-alive",
            "proxy-authenticate",
            "proxy-authorization",
            "proxy-connection",
            "te",
            "trailer",
            "transfer-encoding",
            "upgrade"
        )
    );

    private static InterfaceServer open;
    /** The running core's relay, or null when no core runs. */
    private static volatile CoreRelay relay;

    final int port;
    /** The interface's origin, such as http://127.0.0.1:27860. */
    final String origin;
    private final String host;
    private final byte[] secret;
    private final ServerSocket listener;
    private final ExecutorService threads = Executors.newCachedThreadPool(work -> {
        Thread thread = new Thread(work, "marinara-interface");
        thread.setDaemon(true);
        return thread;
    });
    /** Every open connection's number, and those that have not shown the secret, oldest first. Guarded by strangers. */
    private int connections;
    private final ArrayDeque<Connection> strangers = new ArrayDeque<>();

    /** The process's server, opened at the first call. Any thread. */
    static synchronized InterfaceServer open() throws IOException {
        if (open == null) open = new InterfaceServer();
        return open;
    }

    /** The open server's origin, or null when this process opened none. Any thread. */
    static synchronized String openedAt() {
        return open == null ? null : open.origin;
    }

    /** The core that answers from now on, or null when none runs. Any thread. */
    static void serve(CoreRelay core) {
        relay = core;
    }

    private InterfaceServer() throws IOException {
        InetAddress loopback = InetAddress.getByAddress(new byte[] { 127, 0, 0, 1 });
        ServerSocket bound = null;
        IOException refused = null;
        for (int wanted : PORTS) {
            ServerSocket socket = new ServerSocket();
            try {
                // A process that starts again takes its port back while the last one's connections still wind down.
                socket.setReuseAddress(true);
                socket.bind(new InetSocketAddress(loopback, wanted), MAX_CONNECTIONS);
                bound = socket;
                break;
            } catch (IOException e) {
                refused = e;
                socket.close();
            }
        }
        if (bound == null) throw refused;
        listener = bound;
        port = bound.getLocalPort();
        host = HOST + ":" + port;
        origin = "http://" + host;
        byte[] random = new byte[32];
        new SecureRandom().nextBytes(random);
        StringBuilder hex = new StringBuilder();
        for (byte value : random) hex.append(String.format(Locale.ROOT, "%02x", value));
        secret = hex.toString().getBytes(StandardCharsets.US_ASCII);
        Thread accept = new Thread(this::accept, "marinara-interface-accept");
        accept.setDaemon(true);
        accept.start();
    }

    /** The secret's cookie for the web view's store. A session cookie: it is worth nothing once this process ends. */
    String cookie() {
        return COOKIE + "=" + new String(secret, StandardCharsets.US_ASCII) + "; Path=/; HttpOnly; SameSite=Strict";
    }

    /** A Cookie header's value without the secret, or null when nothing else is in it. */
    static String withoutSecret(String cookies) {
        StringBuilder rest = new StringBuilder();
        for (String cookie : cookies.split(";")) {
            String pair = cookie.trim();
            if (!pair.isEmpty() && !pair.startsWith(COOKIE + "=")) rest.append(rest.length() == 0 ? "" : "; ").append(pair);
        }
        return rest.length() == 0 ? null : rest.toString();
    }

    private void accept() {
        for (;;) {
            try {
                Socket socket = listener.accept();
                Connection connection = new Connection(socket);
                Connection evicted = null;
                boolean full;
                synchronized (strangers) {
                    full = connections >= MAX_CONNECTIONS;
                    if (!full) {
                        connections += 1;
                        if (strangers.size() >= MAX_STRANGERS) evicted = strangers.poll();
                        strangers.add(connection);
                    }
                }
                if (evicted != null) evicted.close();
                if (full) socket.close();
                else threads.execute(connection);
            } catch (IOException | RuntimeException e) {
                // One connection that could not be taken (no file descriptor left, say) never ends the listener.
                Log.w(TAG, "The interface's server could not take a connection", e);
                SystemClock.sleep(250);
            }
        }
    }

    /** A request the server does not pass on: its status, sent with no body, and the connection closed. */
    private static final class Refused extends IOException {

        final int status;

        Refused(int status) {
            super(String.valueOf(status));
            this.status = status;
        }
    }

    private static final class Request {

        String method;
        String target;
        /** What goes on to the core. */
        final List<String[]> headers = new ArrayList<>();
        /** The body's length, or 0 when there is none. */
        long length;
        boolean keepAlive = true;

        /** Whether it can change something: its answer then ends only once the core has written the change. */
        boolean changes() {
            return !method.equals("GET") && !method.equals("HEAD") && !method.equals("OPTIONS");
        }
    }

    private final class Connection implements Runnable {

        private final Socket socket;
        private final byte[] buffer = new byte[16 * 1024];
        private int at;
        private int end;
        private InputStream in;
        private OutputStream out;
        private boolean known;

        Connection(Socket socket) {
            this.socket = socket;
        }

        @Override
        public void run() {
            try {
                socket.setTcpNoDelay(true);
                in = socket.getInputStream();
                out = socket.getOutputStream();
                boolean next = fill(FIRST_BYTE_MS);
                while (next) next = answer(readHead());
            } catch (Refused e) {
                refuse(e.status);
            } catch (IOException | RuntimeException e) {
                // The other side left, said nothing in time, or sent nothing HTTP: there is nobody to tell.
            } finally {
                close();
                synchronized (strangers) {
                    connections -= 1;
                    strangers.remove(this);
                }
            }
        }

        void close() {
            try {
                socket.close();
            } catch (IOException ignored) {
                // Closed either way.
            }
        }

        // Reading

        /** Waits up to `ms` for bytes to read, not at all when none are left; false when the other side closed its end. */
        private boolean fill(int ms) throws IOException {
            if (at < end) return true;
            if (ms <= 0) throw new SocketTimeoutException();
            socket.setSoTimeout(ms);
            int read = in.read(buffer, 0, buffer.length);
            at = 0;
            end = Math.max(0, read);
            return read > 0;
        }

        /** The request's line and headers. What is not strict HTTP/1.1 is refused, with nothing said about why. */
        private Request readHead() throws IOException {
            long deadline = SystemClock.elapsedRealtime() + HEAD_MS;
            int[] left = { MAX_HEAD };
            String[] line = readLine(deadline, left).split(" ", -1);
            Request request = new Request();
            List<String[]> received = new ArrayList<>();
            for (String header; !(header = readLine(deadline, left)).isEmpty();) {
                int colon = header.indexOf(':');
                if (received.size() >= MAX_HEADERS || colon <= 0 || !token(header.substring(0, colon))) throw new Refused(bad());
                received.add(new String[] { header.substring(0, colon), trim(header.substring(colon + 1)) });
            }
            // Who is asking comes before anything else about the request.
            if (!trusted(received, request)) throw new Refused(403);
            if (!known) {
                known = true;
                synchronized (strangers) {
                    strangers.remove(this);
                }
            }
            if (line.length != 3 || !token(line[0]) || !line[1].startsWith("/") || !line[2].equals("HTTP/1.1")) throw new Refused(400);
            request.method = line[0];
            request.target = line[1];
            String length = null;
            for (String[] header : received) {
                String name = header[0].toLowerCase(Locale.ROOT);
                if (name.equals("connection") && header[1].toLowerCase(Locale.ROOT).contains("close")) request.keepAlive = false;
                // No WebSocket: the interface opens none.
                if (name.equals("upgrade")) throw new Refused(501);
                // ponytail: no chunked request bodies, which no web view sends over HTTP/1.1; a decoder here if one does.
                if (name.equals("transfer-encoding")) throw new Refused(411);
                if (name.equals("content-length")) {
                    if (length != null || !header[1].matches("[0-9]{1,18}")) throw new Refused(400);
                    length = header[1];
                }
            }
            request.length = length == null ? 0 : Long.parseLong(length);
            return request;
        }

        /** Whether the request carries this address as its one Host and the secret; fills in the headers to pass on. */
        private boolean trusted(List<String[]> received, Request request) {
            int hosts = 0;
            boolean here = false;
            boolean secretShown = false;
            for (String[] header : received) {
                String name = header[0].toLowerCase(Locale.ROOT);
                if (name.equals("host")) {
                    hosts += 1;
                    here = header[1].equals(host);
                }
                if (name.equals("cookie")) {
                    for (String cookie : header[1].split(";")) {
                        String pair = cookie.trim();
                        if (!pair.startsWith(COOKIE + "=")) continue;
                        byte[] shown = pair.substring(COOKIE.length() + 1).getBytes(StandardCharsets.ISO_8859_1);
                        if (MessageDigest.isEqual(shown, secret)) secretShown = true;
                    }
                    String rest = withoutSecret(header[1]);
                    if (rest != null) request.headers.add(new String[] { header[0], rest });
                } else if (!HOP_BY_HOP.contains(name)) {
                    request.headers.add(header);
                }
            }
            return hosts == 1 && here && secretShown;
        }

        /** What a malformed head gets: a caller that has not shown the secret learns nothing but the refusal. */
        private int bad() {
            return known ? 400 : 403;
        }

        /** One line of the head without its CRLF, as Latin-1. */
        private String readLine(long deadline, int[] left) throws IOException {
            ByteArrayOutputStream line = new ByteArrayOutputStream(128);
            for (;;) {
                if (!fill((int) (deadline - SystemClock.elapsedRealtime()))) throw new IOException("Left in the middle of a head");
                int next = buffer[at++] & 0xff;
                if (--left[0] < 0) throw new Refused(known ? 431 : 403);
                if (next == '\r') {
                    if (!fill((int) (deadline - SystemClock.elapsedRealtime())) || buffer[at++] != '\n') throw new Refused(bad());
                    return new String(line.toByteArray(), StandardCharsets.ISO_8859_1);
                }
                if ((next < ' ' && next != '\t') || next == 0x7f) throw new Refused(bad());
                line.write(next);
            }
        }

        /** The request's body, read by CoreRelay as the core asks for it. */
        private final class Body extends InputStream {

            private volatile long left;
            /** Open once the body has been read to its end, or nobody will read it any more. */
            final CountDownLatch over = new CountDownLatch(1);

            Body(long length) {
                left = length;
            }

            @Override
            public int read() throws IOException {
                byte[] one = new byte[1];
                return read(one, 0, 1) < 0 ? -1 : one[0] & 0xff;
            }

            @Override
            public synchronized int read(byte[] into, int offset, int count) throws IOException {
                if (left == 0) return -1;
                int read = (int) Math.min(count, left);
                if (at < end) {
                    read = Math.min(read, end - at);
                    System.arraycopy(buffer, at, into, offset, read);
                    at += read;
                } else {
                    socket.setSoTimeout(BODY_MS);
                    read = in.read(into, offset, read);
                    if (read < 0) throw new IOException("The interface left in the middle of its upload");
                }
                left -= read;
                if (left == 0) over.countDown();
                return read;
            }

            @Override
            public int available() throws IOException {
                return (int) Math.min(at < end ? end - at : in.available(), left);
            }

            /** Reads and drops what the core did not want, for a moment, so the other side reads its answer first. */
            synchronized void drain() {
                byte[] dropped = new byte[PIECE];
                long deadline = SystemClock.elapsedRealtime() + DRAIN_MS;
                try {
                    socket.shutdownOutput();
                    at = end;
                    socket.setSoTimeout(DRAIN_MS);
                    while (SystemClock.elapsedRealtime() < deadline && in.read(dropped) >= 0) {
                        // Dropped.
                    }
                } catch (IOException e) {
                    // The connection closes next.
                }
            }
        }

        // Answering

        /** Sends the request to the core and its answer back. Returns whether another request came after it. */
        private boolean answer(Request request) throws IOException {
            // The Release channel section's requests are the app's own (ChannelApi), whether a core runs or not.
            if (ChannelApi.handles(request.target)) {
                if (request.length > 0) throw new Refused(413);
                ChannelApi.Answer own = ChannelApi.answer(request.method, request.target, request.headers, origin);
                String head =
                    "HTTP/1.1 " +
                    own.status +
                    (own.status == 200 ? " OK" : " Refused") +
                    "\r\nContent-Type: application/json; charset=utf-8\r\nCache-Control: no-store\r\nContent-Length: " +
                    own.body.length +
                    (request.keepAlive ? "\r\n\r\n" : "\r\nConnection: close\r\n\r\n");
                ByteArrayOutputStream whole = new ByteArrayOutputStream();
                whole.write(head.getBytes(StandardCharsets.US_ASCII));
                // A HEAD answer names the length and sends no body, or the connection's next answer would start inside it.
                if (!request.method.equals("HEAD")) whole.write(own.body);
                out.write(whole.toByteArray());
                return request.keepAlive && fill(IDLE_MS);
            }
            CoreRelay core = relay;
            Body body = request.length > 0 ? new Body(request.length) : null;
            if (core == null) {
                say(503, "The Engine's core is not running", body != null);
                if (body == null) return fill(IDLE_MS);
                body.drain();
                return false;
            }
            CoreRelay.Exchange exchange = core.request(request.method, request.target, request.headers, body);
            boolean[] kept = { false };
            CountDownLatch answered = new CountDownLatch(1);
            threads.execute(() -> {
                try {
                    kept[0] = write(request, exchange, body);
                } catch (IOException | RuntimeException e) {
                    // The interface left, or the core's answer broke off: the connection ends with no end of its own,
                    // so the interface sees a broken answer and never a short one.
                    exchange.cancel();
                } finally {
                    if (body != null) body.over.countDown();
                    answered.countDown();
                    if (!kept[0]) {
                        if (body != null && body.left > 0) body.drain();
                        close();
                    }
                }
            });
            try {
                // The socket is the upload's until it is over.
                if (body != null) body.over.await();
                for (;;) {
                    try {
                        // The next request, or the interface hanging up, which ends a reply still on its way.
                        if (!fill(IDLE_MS)) {
                            exchange.cancel();
                            return false;
                        }
                        answered.await();
                        return kept[0];
                    } catch (SocketTimeoutException e) {
                        // Quiet for IDLE_MS: over when the answer is, and just waiting when a reply is still coming.
                        if (answered.getCount() == 0) return false;
                    }
                }
            } catch (IOException e) {
                exchange.cancel();
                return false;
            } catch (InterruptedException e) {
                exchange.cancel();
                return false;
            }
        }

        /** Writes the core's answer as it comes. Returns whether the connection can take another request. */
        private boolean write(Request request, CoreRelay.Exchange exchange, Body body) throws IOException {
            CoreRelay.Head head;
            InputStream answer = exchange.body();
            boolean empty;
            try {
                head = exchange.awaitHead();
                empty = !head.body || request.method.equals("HEAD") || head.status == 204 || head.status == 304;
                // An answer without a body has no end to hold back, so its head waits for the change to be written.
                if (empty) while (answer.read() >= 0);
            } catch (IOException e) {
                say(502, e.getMessage(), true);
                return false;
            }
            // The core answered without reading the whole upload: what is left of it is not a next request.
            boolean keep = request.keepAlive && (body == null || body.over.getCount() == 0);
            StringBuilder text = new StringBuilder("HTTP/1.1 ").append(head.status).append(' ').append(plain(head.statusText)).append("\r\n");
            long length = -1;
            for (String[] header : head.headers) {
                String name = header[0].toLowerCase(Locale.ROOT);
                if (HOP_BY_HOP.contains(name)) continue;
                if (name.equals("content-length")) {
                    // A change's answer goes in chunks whatever its length: the interface has it whole only at the last,
                    // which is sent once the core has written the change.
                    if (!empty && request.changes()) continue;
                    length = Long.parseLong(header[1].trim());
                }
                if (!token(header[0])) throw new IOException("The core sent a header that is not HTTP");
                text.append(header[0]).append(": ").append(plain(header[1])).append("\r\n");
            }
            boolean chunked = !empty && length < 0;
            if (chunked) text.append("Transfer-Encoding: chunked\r\n");
            else if (length < 0 && head.status != 204 && head.status != 304) text.append("Content-Length: 0\r\n");
            if (!keep) text.append("Connection: close\r\n");
            out.write(text.append("\r\n").toString().getBytes(StandardCharsets.ISO_8859_1));
            if (empty) return keep;
            // One write for a chunk and its frame, so a small piece of a reply leaves as one packet.
            int room = chunked ? 8 : 0;
            int most = chunked ? PIECE : (int) Math.max(1, Math.min(PIECE, length));
            byte[] frame = new byte[room + most + 2];
            for (int read; (read = answer.read(frame, room, most)) >= 0;) {
                if (!chunked) {
                    out.write(frame, 0, read);
                    length -= read;
                    continue;
                }
                if (read == 0) continue;
                byte[] size = (Integer.toHexString(read) + "\r\n").getBytes(StandardCharsets.US_ASCII);
                System.arraycopy(size, 0, frame, room - size.length, size.length);
                frame[room + read] = '\r';
                frame[room + read + 1] = '\n';
                out.write(frame, room - size.length, size.length + read + 2);
            }
            if (chunked) out.write("0\r\n\r\n".getBytes(StandardCharsets.US_ASCII));
            else if (length != 0) throw new IOException("The core's answer was not as long as it said");
            return keep;
        }

        /** An answer of the server's own to a trusted request, in the shape of the Engine's errors. */
        private void say(int status, String error, boolean last) throws IOException {
            byte[] json;
            try {
                json = new JSONObject().put("error", String.valueOf(error)).toString().getBytes(StandardCharsets.UTF_8);
            } catch (JSONException e) {
                throw new IOException(e);
            }
            String head =
                "HTTP/1.1 " +
                status +
                (status == 503 ? " Service Unavailable" : " Bad Gateway") +
                "\r\nContent-Type: application/json; charset=utf-8\r\nCache-Control: no-store\r\nContent-Length: " +
                json.length +
                (last ? "\r\nConnection: close\r\n\r\n" : "\r\n\r\n");
            ByteArrayOutputStream whole = new ByteArrayOutputStream();
            whole.write(head.getBytes(StandardCharsets.US_ASCII));
            whole.write(json);
            out.write(whole.toByteArray());
        }

        private void refuse(int status) {
            try {
                String text = "HTTP/1.1 " + status + " Refused\r\nContent-Length: 0\r\nConnection: close\r\n\r\n";
                out.write(text.getBytes(StandardCharsets.US_ASCII));
                socket.shutdownOutput();
            } catch (IOException ignored) {
                // It left first.
            }
        }
    }

    // HTTP's words

    /** Whether a text is an HTTP token: a method or a header's name. */
    private static boolean token(String text) {
        for (int index = 0; index < text.length(); index++) {
            char at = text.charAt(index);
            boolean word = (at >= 'a' && at <= 'z') || (at >= 'A' && at <= 'Z') || (at >= '0' && at <= '9');
            if (!word && "!#$%&'*+-.^_`|~".indexOf(at) < 0) return false;
        }
        return !text.isEmpty();
    }

    /** A header's value or a status text from the core, refused when it would end its line. */
    private static String plain(String text) throws IOException {
        for (int index = 0; index < text.length(); index++) {
            char at = text.charAt(index);
            if ((at < ' ' && at != '\t') || at == 0x7f || at > 0xff) throw new IOException("The core sent a header that is not HTTP");
        }
        return text;
    }

    /** Without spaces and tabs at either end. */
    private static String trim(String value) {
        int start = 0;
        int end = value.length();
        while (start < end && (value.charAt(start) == ' ' || value.charAt(start) == '\t')) start++;
        while (end > start && (value.charAt(end - 1) == ' ' || value.charAt(end - 1) == '\t')) end--;
        return value.substring(start, end);
    }
}
