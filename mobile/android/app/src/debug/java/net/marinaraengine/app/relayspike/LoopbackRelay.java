package net.marinaraengine.app.relayspike;

import java.io.BufferedInputStream;
import java.io.BufferedOutputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.io.PushbackInputStream;
import java.net.BindException;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * MEASUREMENT ONLY (relay spike, #11270; not for merge). Relay B: a small HTTP/1.1 server on 127.0.0.1 that passes each
 * request to the core page. Keep-alive, a request body streamed in (Content-Length or chunked), a reply streamed out as
 * it arrives (chunked unless the core gave a length). Every app on the phone can connect to the port, so it answers
 * only requests that carry the secret made at this launch (a cookie the app gives the interface's web view before its
 * first load, HttpOnly and SameSite=Strict) and whose Host is exactly 127.0.0.1:PORT, against DNS rebinding.
 */
final class LoopbackRelay {

    /** The fixed port the interface's origin is meant to keep; a taken port falls back to the next ones, then any. */
    static final int FIXED_PORT = 46219;
    static final String COOKIE = "mr_relay";
    private static final int MAX_HEAD = 64 * 1024;

    final String secret;
    private final CoreLink link;
    private final ExecutorService pool = Executors.newCachedThreadPool();
    private ServerSocket server;
    int port;
    /** The ports that were taken at start, with why. */
    final List<String> taken = new ArrayList<>();

    LoopbackRelay(CoreLink link) {
        this.link = link;
        byte[] random = new byte[32];
        new SecureRandom().nextBytes(random);
        StringBuilder hex = new StringBuilder();
        for (byte b : random) hex.append(String.format(Locale.ROOT, "%02x", b));
        secret = hex.toString();
    }

    /** Binds the fixed port, else the next four, else any free port. Returns the port. */
    int start(int preferred) throws IOException {
        int[] candidates = { preferred, preferred + 1, preferred + 2, preferred + 3, preferred + 4, 0 };
        for (int candidate : candidates) {
            ServerSocket socket = new ServerSocket();
            socket.setReuseAddress(true);
            try {
                socket.bind(new InetSocketAddress(InetAddress.getByName("127.0.0.1"), candidate), 128);
            } catch (BindException e) {
                socket.close();
                taken.add(candidate + ": " + e.getMessage());
                continue;
            }
            server = socket;
            port = socket.getLocalPort();
            break;
        }
        if (server == null) throw new IOException("No port");
        Thread accept = new Thread(this::acceptLoop, "relay-accept");
        accept.setDaemon(true);
        accept.start();
        return port;
    }

    /** For the measurement: stops listening, as a crash of the server would. */
    void stop() {
        try {
            if (server != null) server.close();
        } catch (IOException ignored) {
            // closing
        }
    }

    private void acceptLoop() {
        ServerSocket listening = server;
        while (!listening.isClosed()) {
            try {
                Socket socket = listening.accept();
                socket.setTcpNoDelay(true);
                pool.execute(() -> new Connection(socket).run());
            } catch (IOException e) {
                if (listening.isClosed()) return;
            }
        }
    }

    private void refuse(String why, OutputStream out, Socket socket) {
        link.event(CoreLink.json("refused").put("why", why));
        try {
            out.write("HTTP/1.1 403 Forbidden\r\nContent-Length: 0\r\nConnection: close\r\n\r\n".getBytes(StandardCharsets.US_ASCII));
            out.flush();
        } catch (IOException ignored) {
            // gone
        }
        close(socket);
    }

    private static void close(Socket socket) {
        try {
            socket.close();
        } catch (IOException ignored) {
            // closing
        }
    }

    private final class Connection {

        private final Socket socket;
        private PushbackInputStream in;
        private OutputStream out;

        Connection(Socket socket) {
            this.socket = socket;
        }

        void run() {
            try {
                in = new PushbackInputStream(new BufferedInputStream(socket.getInputStream(), 64 * 1024), 1);
                out = new BufferedOutputStream(socket.getOutputStream(), 64 * 1024);
                while (serve()) {
                    // keep-alive: the next request on this connection
                }
            } catch (IOException ignored) {
                // the interface went away
            } finally {
                close(socket);
            }
        }

        /** One request and its answer. False when the connection should close. */
        private boolean serve() throws IOException {
            String requestLine = line();
            if (requestLine == null) return false;
            if (requestLine.isEmpty()) return true;
            String[] parts = requestLine.split(" ");
            if (parts.length != 3 || !parts[2].startsWith("HTTP/1.")) {
                refuse("bad request line", out, socket);
                return false;
            }
            String method = parts[0];
            String target = parts[1];
            List<String[]> headers = new ArrayList<>();
            int size = requestLine.length();
            for (String header = line(); header != null && !header.isEmpty(); header = line()) {
                size += header.length();
                if (size > MAX_HEAD) {
                    refuse("head too large", out, socket);
                    return false;
                }
                int colon = header.indexOf(':');
                if (colon > 0) headers.add(new String[] { header.substring(0, colon).trim(), header.substring(colon + 1).trim() });
            }
            String host = value(headers, "host");
            if (!("127.0.0.1:" + port).equals(host)) {
                refuse("Host " + host, out, socket);
                return false;
            }
            if (!stripSecret(headers)) {
                refuse("no secret or a wrong one", out, socket);
                return false;
            }
            if (value(headers, "upgrade") != null) {
                link.event(CoreLink.json("refused").put("why", "upgrade " + value(headers, "upgrade")));
                out.write("HTTP/1.1 501 Not Implemented\r\nContent-Length: 0\r\nConnection: close\r\n\r\n".getBytes(StandardCharsets.US_ASCII));
                out.flush();
                return false;
            }
            String length = value(headers, "content-length");
            boolean chunked = "chunked".equalsIgnoreCase(value(headers, "transfer-encoding"));
            long bodyLength = length == null ? 0 : Long.parseLong(length);
            boolean hasBody = chunked || bodyLength > 0;
            List<String[]> forward = new ArrayList<>();
            for (String[] pair : headers) {
                String name = pair[0].toLowerCase(Locale.ROOT);
                if (name.equals("connection") || name.equals("keep-alive") || name.equals("transfer-encoding")) continue;
                forward.add(pair);
            }
            CoreLink.Exchange exchange = link.open(method, "http://127.0.0.1:" + port + target, forward, hasBody, "B");
            boolean close = "close".equalsIgnoreCase(value(headers, "connection"));
            Thread writer = new Thread(() -> respond(exchange, method), "relay-write-" + exchange.id);
            writer.start();
            try {
                if (chunked) readChunked(exchange);
                else if (bodyLength > 0) readLength(exchange, bodyLength);
                if (hasBody) exchange.endBody();
            } catch (IOException e) {
                exchange.cancel("the request body broke off");
                throw e;
            }
            if (close) {
                joinQuietly(writer);
                return false;
            }
            // While the answer streams, a read here hears the interface close the connection at once.
            int next = in.read();
            if (next == -1) {
                if (writer.isAlive()) exchange.cancel("the interface closed the connection");
                joinQuietly(writer);
                return false;
            }
            joinQuietly(writer);
            in.unread(next);
            return !socket.isClosed();
        }

        private void respond(CoreLink.Exchange exchange, String method) {
            try {
                CoreLink.Head head = exchange.awaitHead(120_000);
                int status = head.status;
                boolean body = head.body && !method.equals("HEAD") && status != 204 && status != 304 && status >= 200;
                boolean length = head.header("content-length") != null;
                StringBuilder text = new StringBuilder("HTTP/1.1 ").append(status).append(' ');
                text.append(head.statusText == null || head.statusText.isEmpty() ? "Status" : head.statusText).append("\r\n");
                for (String[] pair : head.headers) {
                    String name = pair[0].toLowerCase(Locale.ROOT);
                    if (name.equals("transfer-encoding") || name.equals("connection") || name.equals("keep-alive")) continue;
                    text.append(pair[0]).append(": ").append(pair[1]).append("\r\n");
                }
                boolean chunk = body && !length;
                if (chunk) text.append("Transfer-Encoding: chunked\r\n");
                else if (!length && status != 204 && status != 304) text.append("Content-Length: 0\r\n");
                text.append("\r\n");
                out.write(text.toString().getBytes(StandardCharsets.UTF_8));
                out.flush();
                for (byte[] piece = exchange.next(); piece != null; piece = exchange.next()) {
                    if (!body) continue;
                    if (chunk) out.write((Integer.toHexString(piece.length) + "\r\n").getBytes(StandardCharsets.US_ASCII));
                    out.write(piece);
                    if (chunk) out.write(CRLF);
                    out.flush();
                }
                if (chunk) out.write("0\r\n\r\n".getBytes(StandardCharsets.US_ASCII));
                out.flush();
            } catch (IOException e) {
                exchange.cancel("writing the answer failed");
                close(socket);
            }
        }

        private void readLength(CoreLink.Exchange exchange, long remaining) throws IOException {
            byte[] buffer = new byte[CoreLink.PIECE];
            while (remaining > 0) {
                int read = in.read(buffer, 0, (int) Math.min(buffer.length, remaining));
                if (read == -1) throw new IOException("The body ended early");
                exchange.writeBody(buffer, 0, read);
                remaining -= read;
            }
        }

        private void readChunked(CoreLink.Exchange exchange) throws IOException {
            while (true) {
                String sizeLine = line();
                if (sizeLine == null) throw new IOException("The body ended early");
                int semicolon = sizeLine.indexOf(';');
                long size = Long.parseLong((semicolon >= 0 ? sizeLine.substring(0, semicolon) : sizeLine).trim(), 16);
                if (size == 0) {
                    for (String trailer = line(); trailer != null && !trailer.isEmpty(); trailer = line()) {
                        // trailers are dropped
                    }
                    return;
                }
                readLength(exchange, size);
                line();
            }
        }

        /** A header line in ISO-8859-1 without its CRLF, or null at the end of the stream. */
        private String line() throws IOException {
            ByteArrayOutputStream bytes = new ByteArrayOutputStream();
            while (true) {
                int b = in.read();
                if (b == -1) return bytes.size() == 0 ? null : bytes.toString("ISO-8859-1");
                if (b == '\n') break;
                if (b != '\r') bytes.write(b);
                if (bytes.size() > MAX_HEAD) throw new IOException("Line too long");
            }
            return bytes.toString("ISO-8859-1");
        }
    }

    private static final byte[] CRLF = { '\r', '\n' };

    private static String value(List<String[]> headers, String name) {
        for (String[] pair : headers) if (pair[0].equalsIgnoreCase(name)) return pair[1];
        return null;
    }

    /** Whether the Cookie header carries this launch's secret; takes it out of the header either way. */
    private boolean stripSecret(List<String[]> headers) {
        boolean found = false;
        byte[] expected = secret.getBytes(StandardCharsets.US_ASCII);
        for (int i = headers.size() - 1; i >= 0; i--) {
            String[] pair = headers.get(i);
            if (!pair[0].equalsIgnoreCase("cookie")) continue;
            StringBuilder rest = new StringBuilder();
            for (String part : pair[1].split(";")) {
                String cookie = part.trim();
                if (cookie.startsWith(COOKIE + "=")) {
                    byte[] given = cookie.substring(COOKIE.length() + 1).getBytes(StandardCharsets.US_ASCII);
                    if (MessageDigest.isEqual(given, expected)) found = true;
                    continue;
                }
                if (cookie.isEmpty()) continue;
                if (rest.length() > 0) rest.append("; ");
                rest.append(cookie);
            }
            if (rest.length() == 0) headers.remove(i);
            else pair[1] = rest.toString();
        }
        return found;
    }

    private static void joinQuietly(Thread thread) {
        try {
            thread.join();
        } catch (InterruptedException ignored) {
            Thread.currentThread().interrupt();
        }
    }
}
