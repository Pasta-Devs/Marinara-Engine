package net.marinaraengine.app;

import android.os.SystemClock;
import android.util.Log;
import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.DataInputStream;
import java.io.EOFException;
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
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Base64;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * The app's WebSocket server on 127.0.0.1 for the Engine's core (#11270): one socket for each of the three channels
 * between the app and the core's worker (CoreLink says what they are). The worker (mobile/core/android-sockets.mjs) opens
 * them once, before the core loads, and keeps them. A message on an open socket passes neither the app's UI thread,
 * which draws the page, nor the main thread that the app's web views share, so it does not wait for a frame. Opening one
 * does wait for the UI thread.
 *
 * <p>Who may connect. Any app on the phone can reach a port of 127.0.0.1, and so can a page in any browser. A
 * connection becomes a channel only when all of these hold; until then nothing it sends goes anywhere:
 * - it asks for one of the three paths with exactly one Host, this server's, and exactly one Origin, the core's;
 * - its first message is the secret: 32 random bytes, in hexadecimal, that invite() made for this start of the core. It
 *   is compared in constant time. The core's page asks for it over the files' web message listener, which answers that
 *   page's main frame alone, so the secret is in no address, no header and no log;
 * - the channel has had no socket yet since that secret was made. One that broke is not replaced: the channel then goes
 *   on over the web view's listener.
 * A connection that fails the first gets an empty 403, whatever was wrong. One that fails another is closed without a
 * word, and so is one that says anything before the secret or sends a message larger than its channel allows. A new
 * secret ends the sockets that the one before let in: after invite() nothing of theirs reaches a channel any more.
 *
 * <p>Its life. CoreView opens one for each of its web views before that loads the page, on a port the system picks, and
 * closes it with the web view.
 *
 * <p>Threads. Each connection is read on a thread of its own, which hands every message to its channel's Receiver. A
 * channel sends from its own thread, and that send waits when the worker does not keep up. Nothing here runs on the UI
 * thread but the constructor and close().
 */
final class CoreSockets {

    static final String HOST = "127.0.0.1";
    private static final String TAG = "MarinaraCore";
    /** Connections that have not shown the secret. Past it the oldest is closed. */
    private static final int MAX_STRANGERS = 16;
    /** How long each step of a connection may take until it has shown the secret. */
    private static final int STRANGER_MS = 10_000;
    /** The most bytes of a request's line and headers. */
    private static final int MAX_HEAD = 8 * 1024;
    private static final int BUFFER = 64 * 1024;
    /** What a WebSocket server adds to the browser's key to prove that it is one (RFC 6455). */
    private static final String PROOF = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";
    private static final int MORE = 0;
    private static final int TEXT = 1;
    private static final int BINARY = 2;
    private static final int CLOSE = 8;
    private static final int PING = 9;
    private static final int PONG = 10;

    /** One of the three channels. */
    private static final class Channel {

        final String name;
        /** The most bytes of one message from the core. */
        final int most;
        final CoreLink.Receiver receiver;
        /** The socket the present secret let in, also once it has closed. Guarded by the server. */
        Connection taken;

        Channel(String name, int most, CoreLink.Receiver receiver) {
            this.name = name;
            this.most = most;
            this.receiver = receiver;
        }
    }

    final int port;
    private final String host;
    private final String origin;
    private final ServerSocket listener;
    /** By the path a connection asks for. */
    private final Map<String, Channel> channels = new HashMap<>();
    /** What a connection must show, or null before the first invite(). Guarded by this. */
    private byte[] secret;
    private boolean closed;
    /** Connections that have not shown the secret, oldest first. Guarded by itself. */
    private final ArrayDeque<Connection> strangers = new ArrayDeque<>();
    private final ExecutorService threads = Executors.newCachedThreadPool(work -> {
        Thread thread = new Thread(work, "marinara-core-socket");
        thread.setDaemon(true);
        return thread;
    });

    /** Opens the server for the core at `origin`. Until invite() it lets nobody in. */
    CoreSockets(String origin, CoreRelay relay, DeviceFilesPlugin files, HostHttpPlugin http) throws IOException {
        this.origin = origin;
        channels.put("/relay", new Channel("relay", CoreRelay.MOST_IN_A_MESSAGE, relay));
        channels.put("/files", new Channel("files", DeviceFilesPlugin.MOST_IN_A_MESSAGE, files));
        channels.put("/http", new Channel("HTTP", HostHttpPlugin.MOST_IN_A_MESSAGE, http));
        listener = new ServerSocket(0, MAX_STRANGERS, InetAddress.getByAddress(new byte[] { 127, 0, 0, 1 }));
        port = listener.getLocalPort();
        host = HOST + ":" + port;
        threads.execute(this::accept);
    }

    /**
     * Makes a new secret for the core's page, which has just loaded, and ends the sockets of the page before it. Answers
     * {"port", "secret"}, or {} once the server has closed.
     */
    synchronized JSONObject invite() throws JSONException {
        for (Channel channel : channels.values()) {
            if (channel.taken != null) channel.taken.close();
            channel.taken = null;
        }
        if (closed) return new JSONObject();
        byte[] random = new byte[32];
        new SecureRandom().nextBytes(random);
        StringBuilder hex = new StringBuilder();
        for (byte value : random) hex.append(String.format(Locale.ROOT, "%02x", value));
        secret = hex.toString().getBytes(StandardCharsets.US_ASCII);
        return new JSONObject().put("port", port).put("secret", hex.toString());
    }

    /** Closes every socket and the server. A send that waits for the core ends too. */
    void close() {
        synchronized (this) {
            closed = true;
            secret = null;
            for (Channel channel : channels.values()) if (channel.taken != null) channel.taken.close();
        }
        try {
            listener.close();
        } catch (IOException e) {
            Log.w(TAG, "The core's socket server did not close", e);
        }
        synchronized (strangers) {
            for (Connection stranger : strangers) stranger.close();
        }
        threads.shutdown();
    }

    private void accept() {
        while (!listener.isClosed()) {
            Connection connection = null;
            try {
                connection = new Connection(listener.accept());
                Connection evicted = null;
                synchronized (strangers) {
                    if (strangers.size() >= MAX_STRANGERS) evicted = strangers.poll();
                    strangers.add(connection);
                }
                if (evicted != null) evicted.close();
                threads.execute(connection);
            } catch (IOException | RuntimeException e) {
                if (connection != null) connection.close();
                if (listener.isClosed()) return;
                // One connection that could not be taken (no file descriptor left, say) never ends the listener.
                Log.w(TAG, "The core's socket server could not take a connection", e);
                SystemClock.sleep(250);
            }
        }
    }

    /** Whether `shown` is the secret and the channel is free; the connection then has the channel. */
    private synchronized boolean admit(Connection connection, Channel channel, byte[] shown) {
        if (secret == null || !MessageDigest.isEqual(secret, shown) || channel.taken != null) return false;
        channel.taken = connection;
        return true;
    }

    /** Whether the connection still has the channel: not once a new secret or close() has ended it. */
    private synchronized boolean has(Connection connection, Channel channel) {
        return !closed && channel.taken == connection;
    }

    private final class Connection extends CoreLink implements Runnable {

        private final Socket socket;
        private DataInputStream in;
        private OutputStream out;
        /** Whether the message read last was text. */
        private boolean text;

        Connection(Socket socket) {
            super(true, "a socket");
            this.socket = socket;
        }

        @Override
        public void run() {
            Channel channel = null;
            try {
                socket.setTcpNoDelay(true);
                socket.setSoTimeout(STRANGER_MS);
                in = new DataInputStream(new BufferedInputStream(socket.getInputStream(), BUFFER));
                out = socket.getOutputStream();
                Channel asked = shake();
                if (asked == null) {
                    out.write("HTTP/1.1 403 Forbidden\r\nContent-Length: 0\r\nConnection: close\r\n\r\n".getBytes(StandardCharsets.US_ASCII));
                    return;
                }
                byte[] shown = message(64, true);
                if (!text || !admit(this, asked, shown)) return;
                channel = asked;
                known();
                socket.setSoTimeout(0);
                // The worker waits for this word before it counts on the socket.
                send("open");
                for (;;) {
                    byte[] message = message(channel.most, false);
                    String said = text ? new String(message, StandardCharsets.UTF_8) : null;
                    // Under the server's lock, which invite() holds too: once that has answered, nothing more of the last
                    // page's reaches a channel. A Receiver only queues what it is handed.
                    synchronized (CoreSockets.this) {
                        if (!has(this, channel)) return;
                        channel.receiver.receive(this, said, text ? null : message);
                    }
                }
            } catch (IOException | RuntimeException | OutOfMemoryError e) {
                // The other side left, said what no core says, or sent more than the app's memory has room for.
                if (channel != null && has(this, channel)) Log.w(TAG, "The core's " + channel.name + " socket closed: " + e);
            } finally {
                close();
                known();
                if (channel != null) channel.receiver.gone(this);
            }
        }

        /** It is no stranger any more: it has shown the secret, or it has gone. */
        private void known() {
            synchronized (strangers) {
                strangers.remove(this);
            }
        }

        /** Closes the connection; its thread then tells the channel. */
        void close() {
            try {
                socket.close();
            } catch (IOException e) {
                // Closed either way.
            }
        }

        // The handshake

        /** Reads the request and answers it as a WebSocket server does. Returns the channel, or null to refuse. */
        private Channel shake() throws IOException {
            int[] left = { MAX_HEAD };
            String[] line = line(left).split(" ", -1);
            Map<String, List<String>> headers = new HashMap<>();
            for (String header; !(header = line(left)).isEmpty();) {
                int colon = header.indexOf(':');
                if (colon <= 0) return null;
                headers.computeIfAbsent(header.substring(0, colon).toLowerCase(Locale.ROOT), name -> new ArrayList<>()).add(header.substring(colon + 1).trim());
            }
            if (!host.equals(only(headers, "host")) || !origin.equals(only(headers, "origin"))) return null;
            String key = only(headers, "sec-websocket-key");
            boolean socketAsked = "websocket".equalsIgnoreCase(only(headers, "upgrade")) && "13".equals(only(headers, "sec-websocket-version"));
            if (line.length != 3 || !line[0].equals("GET") || !line[2].equals("HTTP/1.1") || !socketAsked || key == null) return null;
            Channel channel = channels.get(line[1]);
            if (channel == null) return null;
            String answer = "HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ";
            out.write((answer + proof(key) + "\r\n\r\n").getBytes(StandardCharsets.US_ASCII));
            return channel;
        }

        private String line(int[] left) throws IOException {
            ByteArrayOutputStream line = new ByteArrayOutputStream(128);
            for (int next; (next = in.readUnsignedByte()) != '\n';) {
                if (--left[0] <= 0) throw new IOException("Too long a request");
                if (next != '\r') line.write(next);
            }
            return new String(line.toByteArray(), StandardCharsets.ISO_8859_1);
        }

        // Messages

        /**
         * The next message, whole; `text` says of which kind it is. `first`: the one that must be the secret, which comes
         * in one frame with not even a ping before it.
         */
        private byte[] message(int most, boolean first) throws IOException {
            List<byte[]> parts = new ArrayList<>();
            int total = 0;
            for (;;) {
                int head = in.readUnsignedByte();
                int size = in.readUnsignedByte();
                int kind = head & 0x0f;
                boolean last = (head & 0x80) != 0;
                // A browser masks every frame, and no extension was agreed.
                if ((size & 0x80) == 0 || (head & 0x70) != 0) throw new IOException("Not a frame of a browser's");
                long length = size & 0x7f;
                if (length == 126) length = in.readUnsignedShort();
                else if (length == 127) length = in.readLong();
                if (kind == CLOSE || kind == PING || kind == PONG) {
                    if (first || !last || length > 125) throw new IOException("A control frame out of place");
                    byte[] said = payload((int) length);
                    if (kind == PING) write(PONG, said);
                    if (kind == CLOSE) {
                        write(CLOSE, said);
                        throw new EOFException("the core closed it");
                    }
                    continue;
                }
                if (kind > BINARY || (kind == MORE) == parts.isEmpty() || (first && !last)) throw new IOException("A frame out of place");
                if (length < 0 || length > most - total) throw new IOException("A message larger than " + most + " bytes");
                if (kind != MORE) text = kind == TEXT;
                byte[] part = payload((int) length);
                total += part.length;
                parts.add(part);
                if (!last) continue;
                if (parts.size() == 1) return part;
                ByteBuffer whole = ByteBuffer.allocate(total);
                for (byte[] one : parts) whole.put(one);
                return whole.array();
            }
        }

        /** A frame's bytes, without the mask they came under. */
        private byte[] payload(int length) throws IOException {
            byte[] mask = new byte[4];
            in.readFully(mask);
            byte[] bytes = new byte[length];
            in.readFully(bytes);
            for (int at = 0; at < length; at++) bytes[at] ^= mask[at & 3];
            return bytes;
        }

        @Override
        void send(String message) {
            write(TEXT, message.getBytes(StandardCharsets.UTF_8));
        }

        @Override
        void send(byte[] message) {
            write(BINARY, message);
        }

        /** One message in one frame. A failure closes the connection. */
        private void write(int kind, byte[] payload) {
            int length = payload.length;
            // A small message leaves in one packet with its head.
            boolean together = length <= BUFFER;
            ByteBuffer frame = ByteBuffer.allocate(10 + (together ? length : 0)).put((byte) (0x80 | kind));
            if (length < 126) frame.put((byte) length);
            else if (length < 1 << 16) frame.put((byte) 126).putShort((short) length);
            else frame.put((byte) 127).putLong(length);
            if (together) frame.put(payload);
            try {
                synchronized (socket) {
                    out.write(frame.array(), 0, frame.position());
                    if (!together) out.write(payload);
                }
            } catch (IOException e) {
                close();
            }
        }
    }

    /** A header's value when it came exactly once, else null. */
    private static String only(Map<String, List<String>> headers, String name) {
        List<String> values = headers.get(name);
        return values == null || values.size() != 1 ? null : values.get(0);
    }

    private static String proof(String key) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-1").digest((key + PROOF).getBytes(StandardCharsets.US_ASCII));
            return Base64.getEncoder().encodeToString(digest);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
