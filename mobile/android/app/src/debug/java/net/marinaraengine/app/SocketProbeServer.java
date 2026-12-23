package net.marinaraengine.app;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.DataInputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Base64;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Debug builds only (src/debug/): a WebSocket and HTTP server on 127.0.0.1, on threads of its own, that echoes and
 * times messages for the measurement of a loopback socket (mobile/scripts/emulator-sockets.mjs). SocketProbe opens it
 * and closes it again. The app's own server is InterfaceServer, which this one leaves alone.
 *
 * <p>Who gets an answer. A request must carry this address as its Host, the core's origin as its Origin and the secret
 * as the first part of its path, or gets an empty 403. At /first the secret is the socket's first message instead. A
 * second port refuses everybody, as another app's server on the phone would.
 *
 * <p>What it says, on a WebSocket. A message that starts with the time, 13 digits, gets "echo [that time] [now]", so
 * does every binary one. "push [ms] [size] [every]" sends messages of that size for that long, each starting with the
 * time: text up to 125 bytes, binary above. "take [count]" counts the next binary messages in place of echoing them,
 * and then says "took [bytes]". "send [count]" sends that many binary messages of 64 KiB.
 *
 * <p>And over HTTP, each a POST: /call answers the time, /stream?ms= the time every 20 ms for that long, /take the
 * number of bytes that came, /send?bytes= that many bytes.
 *
 * <p>It uses nothing of Android, so the page's half of the measurement can run against it on a computer.
 */
final class SocketProbeServer {

    /** The threads' name, by which the release check knows that no release build holds this class. */
    static final String NAME = "marinara-socket-probe";
    static final String HOST = "127.0.0.1";
    private static final int PIECE = 64 * 1024;
    private static final int EVERY_MS = 20;
    /** The most bytes of one message or one body in memory. */
    private static final int MOST = 1 << 20;
    /** The most connections at once, and how long one may wait with what it says before it has shown the secret. */
    private static final int CONNECTIONS = 64;
    private static final int STRANGER_MS = 10_000;
    /** What a WebSocket server adds to the browser's key to prove that it is one (RFC 6455). */
    private static final String PROOF = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";
    private static final int TEXT = 1;
    private static final int BINARY = 2;
    private static final int CLOSE = 8;

    final int port;
    final int otherPort;
    final String secret;
    private final String origin;
    private final ServerSocket listener;
    private final ServerSocket other;
    private final Set<Socket> open = ConcurrentHashMap.newKeySet();
    /** What asked, as "[port] [method] [path without the secret] Host [host] Origin [origin]: [status]". Guarded by itself. */
    private final List<String> asked = new ArrayList<>();
    private final ExecutorService threads = Executors.newCachedThreadPool(work -> {
        Thread thread = new Thread(work, NAME);
        thread.setDaemon(true);
        return thread;
    });

    SocketProbeServer(String origin) throws IOException {
        this.origin = origin;
        byte[] random = new byte[32];
        new SecureRandom().nextBytes(random);
        StringBuilder hex = new StringBuilder();
        for (byte value : random) hex.append(String.format(Locale.ROOT, "%02x", value));
        secret = hex.toString();
        listener = listen();
        other = listen();
        port = listener.getLocalPort();
        otherPort = other.getLocalPort();
    }

    /** What asked since the last call: every refusal, and the requests with an `as` in their address. */
    Collection<String> asked() {
        synchronized (asked) {
            List<String> all = new ArrayList<>(asked);
            asked.clear();
            return all;
        }
    }

    void close() throws IOException {
        listener.close();
        other.close();
        for (Socket socket : open) socket.close();
        threads.shutdownNow();
    }

    private ServerSocket listen() throws IOException {
        ServerSocket server = new ServerSocket(0, 64, InetAddress.getByAddress(new byte[] { 127, 0, 0, 1 }));
        threads.execute(() -> {
            try {
                for (;;) {
                    Socket socket = server.accept();
                    if (open.size() >= CONNECTIONS) {
                        refuse(socket);
                        continue;
                    }
                    open.add(socket);
                    threads.execute(new Connection(socket, server));
                }
            } catch (IOException | RuntimeException e) {
                // Closed.
            }
        });
        return server;
    }

    /** Closes one connection too many. A failure to close it must not end the loop that accepts. */
    private static void refuse(Socket socket) {
        try {
            socket.close();
        } catch (IOException e) {
            // Gone already.
        }
    }

    private static byte[] now() {
        return String.valueOf(System.currentTimeMillis()).getBytes(StandardCharsets.US_ASCII);
    }

    private final class Connection implements Runnable {

        private final Socket socket;
        private final ServerSocket on;
        private DataInputStream in;
        private OutputStream out;
        /** The message read last. */
        private byte[] message = new byte[PIECE];
        private int length;

        Connection(Socket socket, ServerSocket on) {
            this.socket = socket;
            this.on = on;
        }

        @Override
        public void run() {
            try (Socket closing = socket) {
                socket.setTcpNoDelay(true);
                socket.setSoTimeout(STRANGER_MS);
                in = new DataInputStream(new BufferedInputStream(socket.getInputStream(), PIECE));
                out = socket.getOutputStream();
                for (String line; !(line = line()).isEmpty();) if (!answer(line)) return;
            } catch (IOException | RuntimeException e) {
                // The other side left, or the server closed.
            } finally {
                open.remove(socket);
            }
        }

        // HTTP

        /** Answers one request. Returns whether another may follow it on this connection. */
        private boolean answer(String line) throws IOException {
            Map<String, String> headers = new HashMap<>();
            for (String header; !(header = line()).isEmpty();) {
                int colon = header.indexOf(':');
                if (colon > 0) headers.put(header.substring(0, colon).toLowerCase(Locale.ROOT), header.substring(colon + 1).trim());
            }
            String[] words = line.split(" ");
            String target = words.length > 1 ? words[1] : "";
            boolean here = on == listener && (HOST + ":" + port).equals(headers.get("host")) && origin.equals(headers.get("origin"));
            boolean shown = target.startsWith("/" + secret + "/");
            String path = shown ? target.substring(secret.length() + 1) : target;
            String key = headers.get("sec-websocket-key");
            boolean allowed = here && (shown || (key != null && path.startsWith("/first")));
            if (!allowed || path.contains("as=")) {
                String who = " Host " + headers.get("host") + " Origin " + headers.get("origin");
                synchronized (asked) {
                    asked.add((on == listener ? "own " : "other ") + words[0] + " " + path + who + ": " + (allowed ? "answered" : "403"));
                }
            }
            if (!allowed) {
                write("HTTP/1.1 403 Refused\r\nContent-Length: 0\r\nConnection: close\r\n\r\n");
                return false;
            }
            if (key != null) {
                write("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: " + proof(key) + "\r\n\r\n");
                if (!shown && (read() != TEXT || !secret.equals(text()))) return false;
                socket.setSoTimeout(0);
                talk();
                return false;
            }
            socket.setSoTimeout(0);
            long left = Long.parseLong(headers.getOrDefault("content-length", "0"));
            long came = left;
            while (left > 0) {
                int read = in.read(message, 0, (int) Math.min(left, message.length));
                if (read < 0) return false;
                left -= read;
            }
            if (path.startsWith("/stream")) {
                write(head("Transfer-Encoding: chunked"));
                long until = System.nanoTime() + number(path, "ms=") * 1_000_000;
                while (System.nanoTime() < until) {
                    write("e\r\n" + new String(now(), StandardCharsets.US_ASCII) + ";\r\n");
                    pause(EVERY_MS);
                }
                write("0\r\n\r\n");
            } else if (path.startsWith("/send")) {
                long bytes = number(path, "bytes=");
                write(head("Content-Length: " + bytes));
                byte[] piece = new byte[PIECE];
                for (; bytes > 0; bytes -= piece.length) out.write(piece, 0, (int) Math.min(bytes, piece.length));
            } else {
                String said = path.startsWith("/take") ? String.valueOf(came) : String.valueOf(System.currentTimeMillis());
                write(head("Content-Length: " + said.length()) + said);
            }
            return true;
        }

        private String head(String length) {
            return "HTTP/1.1 200 OK\r\nAccess-Control-Allow-Origin: " + origin + "\r\nCache-Control: no-store\r\nContent-Type: text/plain\r\n" + length + "\r\n\r\n";
        }

        private String line() throws IOException {
            ByteArrayOutputStream line = new ByteArrayOutputStream(128);
            for (int next; (next = in.read()) >= 0 && next != '\n';) {
                if (line.size() > PIECE) throw new IOException("A line without an end");
                if (next != '\r') line.write(next);
            }
            return new String(line.toByteArray(), StandardCharsets.ISO_8859_1);
        }

        // The WebSocket

        private void talk() throws IOException {
            int taking = 0;
            long taken = 0;
            for (int kind; (kind = read()) != CLOSE;) {
                if (kind == BINARY && taking > 0) {
                    taken += length;
                    if (--taking == 0) say("took " + taken);
                } else if (kind == BINARY || (length > 0 && message[0] >= '0' && message[0] <= '9')) {
                    say("echo " + new String(message, 0, 13, StandardCharsets.US_ASCII) + " " + System.currentTimeMillis());
                } else if (kind == TEXT) {
                    String[] words = text().split(" ");
                    if (words[0].equals("take")) {
                        taking = Integer.parseInt(words[1]);
                        taken = 0;
                    } else if (words[0].equals("send")) {
                        byte[] piece = frame(BINARY, PIECE);
                        for (int left = Integer.parseInt(words[1]); left > 0; left--) write(piece);
                    } else if (words[0].equals("push")) {
                        threads.execute(() -> push(Long.parseLong(words[1]), Integer.parseInt(words[2]), Integer.parseInt(words[3])));
                    }
                }
            }
        }

        private void push(long ms, int size, int every) {
            byte[] frame = frame(size > 125 ? BINARY : TEXT, size);
            long until = System.nanoTime() + ms * 1_000_000;
            try {
                while (System.nanoTime() < until) {
                    byte[] now = now();
                    System.arraycopy(now, 0, frame, frame.length - size, now.length);
                    write(frame);
                    pause(every);
                }
            } catch (IOException e) {
                // The page left.
            }
        }

        /** Reads one message whole into `message` and returns its kind, CLOSE too when the other side has gone. */
        private int read() throws IOException {
            length = 0;
            int kind = 0;
            for (;;) {
                int first = in.read();
                if (first < 0) return CLOSE;
                int size = in.readUnsignedByte() & 0x7f;
                long more = size == 126 ? in.readUnsignedShort() : size == 127 ? in.readLong() : size;
                byte[] mask = new byte[4];
                in.readFully(mask);
                if (more < 0 || length + more > MOST) throw new IOException("Too long a message");
                if (length + more > message.length) message = Arrays.copyOf(message, (int) (length + more));
                in.readFully(message, length, (int) more);
                for (int index = 0; index < more; index++) message[length + index] ^= mask[index & 3];
                length += (int) more;
                if ((first & 0xf) != 0) kind = first & 0xf;
                // A long message may come in several frames, the last of them marked.
                if ((first & 0x80) != 0) return kind;
            }
        }

        private String text() {
            return new String(message, 0, length, StandardCharsets.UTF_8);
        }

        private void say(String text) throws IOException {
            byte[] bytes = text.getBytes(StandardCharsets.UTF_8);
            byte[] frame = frame(TEXT, bytes.length);
            System.arraycopy(bytes, 0, frame, frame.length - bytes.length, bytes.length);
            write(frame);
        }

        private void write(String text) throws IOException {
            write(text.getBytes(StandardCharsets.ISO_8859_1));
        }

        /** In one piece, so a small message leaves as one packet. */
        private void write(byte[] bytes) throws IOException {
            synchronized (out) {
                out.write(bytes);
            }
        }
    }

    /** A message of `size` spaces with its frame before it. */
    private static byte[] frame(int kind, int size) {
        int room = size < 126 ? 2 : size < 1 << 16 ? 4 : 10;
        ByteBuffer frame = ByteBuffer.allocate(room + size).put((byte) (0x80 | kind));
        if (room == 2) frame.put((byte) size);
        else if (room == 4) frame.put((byte) 126).putShort((short) size);
        else frame.put((byte) 127).putLong(size);
        Arrays.fill(frame.array(), room, room + size, (byte) ' ');
        return frame.array();
    }

    private static String proof(String key) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-1").digest((key + PROOF).getBytes(StandardCharsets.US_ASCII));
            return Base64.getEncoder().encodeToString(digest);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    /** The whole number after `name` in an address. */
    private static long number(String path, String name) {
        return Long.parseLong(path.substring(path.indexOf(name) + name.length()).split("&")[0]);
    }

    private static void pause(long ms) throws IOException {
        try {
            Thread.sleep(ms);
        } catch (InterruptedException e) {
            throw new IOException(e);
        }
    }
}
