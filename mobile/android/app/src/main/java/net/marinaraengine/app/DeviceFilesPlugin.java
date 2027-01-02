package net.marinaraengine.app;

import android.content.Context;
import android.net.Uri;
import android.util.Base64;
import android.util.Log;
import android.webkit.WebView;
import androidx.webkit.JavaScriptReplyProxy;
import androidx.webkit.WebMessageCompat;
import androidx.webkit.WebViewCompat;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.function.Supplier;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * The channel that carries the phone build's file calls (DeviceFiles) from the core: a socket of the core's worker
 * (CoreSockets), or, without one, a web message listener, marinaraDeviceFiles, that CoreView adds to the core's own web
 * view. mobile/core/device-files.mjs is the core's half, the same over both.
 *
 * <p>Who reaches it: the web view gives the listener's object to the core's origin alone (CoreView.ORIGIN), in the
 * core's web view alone, and this class answers that origin's main frame and nothing else. No page in Capacitor's web
 * view (the connect screen, the Engine's page) has it. Without the WebView feature WEB_MESSAGE_LISTENER the core does
 * not start (CoreView.unsupported), so there is never an addJavascriptInterface, which every page would reach. That same
 * main frame gets the socket server's port and secret here (op "sockets"), and nobody else does.
 *
 * <p>Messages. A call is a JSON header, {"id", "op", "path", "to", "position", "length", "size", "base64"}, as a
 * string. The bytes of a write or a part write come in the same message: an ArrayBuffer of the header's length (4
 * bytes, big-endian), the header in UTF-8 and the bytes, or, with "base64", a string of the header, a newline and the
 * bytes in base64. An answer is a JSON header as a string: {"id"}, or {"id", "error", "message"} with Node's code for
 * the failure. When it has contents (read, readPart, list) the next message holds them, as an ArrayBuffer, or as base64
 * in a string when the call asked for it or the web view cannot send an ArrayBuffer (WEB_MESSAGE_ARRAY_BUFFER). File
 * contents never pass through JSON. "hello" answers {"id", "buffers"}: whether ArrayBuffers can travel. A position,
 * length or size must be a JSON whole number from 0 to 2^53 - 1, else the call answers EINVAL before its path is
 * checked.
 *
 * <p>Two more calls, which the listener alone takes. "sockets" answers {"id", "port", "secret"}, or {"id"} when there is
 * no server, and ends the sockets there were. "moved", with "call", says that the core's socket closed before the answer
 * to that call came, and that its calls come over the listener from now on. This class then does nothing more of what
 * the socket brought, and answers what became of that one call: {"id", "ran": false} when it never ran and never will,
 * {"id", "ran": true} when it did, or its error when it was refused. So the core makes a call again only when it did not
 * run, and no change is lost or made twice. It sends one call at a time (device-files.ts), so there is one to ask about.
 */
final class DeviceFilesPlugin implements CoreLink.Receiver {

    private static final String TAG = "MarinaraFiles";
    static final String CHANNEL = "marinaraDeviceFiles";
    /**
     * The most bytes in one message over a socket: a file of 256 MiB, the largest upload the core takes, and its header.
     * A larger one closes the socket, and the call goes over the listener, where nothing but the app's memory limits it.
     */
    static final int MOST_IN_A_MESSAGE = (256 << 20) + (64 << 10);

    /**
     * One thread for the whole process, so calls take effect in the order they arrive, from every page and every
     * activity. ponytail: reads wait their turn too; reads with no change queued between them could run together (the
     * measurement read 200 small files in 28 ms together and 94 ms one by one): give reads a pool and let a change
     * wait for the reads queued before it.
     */
    private static final ExecutorService QUEUE = Executors.newSingleThreadExecutor();
    /** Made on QUEUE when the first instance is made, and touched only there. */
    private static DeviceFiles files;
    private static String openFailure;

    /** Makes a new secret for the core's sockets and answers {"port", "secret"}, or {} without a server. */
    private final Supplier<JSONObject> invitation;
    private String origin;
    private boolean buffers;
    /** The last call that ran over a socket, and what refused it, or null when nothing did. On QUEUE. */
    private long lastCall;
    private DeviceFiles.Failure lastFailure;
    /** Whether the core has left its socket for the listener. On QUEUE. */
    private boolean moved;
    /** The road the last file call came over. Written on QUEUE. */
    private volatile CoreLink road;
    /** Whether the core has stopped. */
    private volatile boolean left;

    /** Opens the data folder on the queue: once per process, and again for the next instance when that failed. */
    DeviceFilesPlugin(Context context, Supplier<JSONObject> invitation) {
        this.invitation = invitation;
        Context app = context.getApplicationContext();
        QUEUE.execute(() -> {
            if (files != null) return;
            DeviceFiles opened = new DeviceFiles(app.getFilesDir());
            try {
                opened.open();
                files = opened;
                openFailure = null;
            } catch (Exception e) {
                openFailure = "The app's data folder could not be opened: " + e;
                Log.e(TAG, openFailure);
            }
        });
    }

    /**
     * Adds the channel to a web view for one origin. `buffers`: whether contents may travel as ArrayBuffers (the web
     * view has WEB_MESSAGE_ARRAY_BUFFER and the checks do not force base64).
     */
    void attach(WebView webView, String origin, boolean buffers) {
        this.origin = origin;
        this.buffers = buffers;
        WebViewCompat.addWebMessageListener(webView, CHANNEL, Collections.singleton(origin), this::onMessage);
    }

    /** The road the core's last file call came over, or null before the first. */
    CoreLink road() {
        return road;
    }

    /** The web view's listener, on the UI thread. The call itself runs on QUEUE. */
    private void onMessage(WebView view, WebMessageCompat message, Uri source, boolean isMainFrame, JavaScriptReplyProxy reply) {
        if (!isMainFrame || !HostPlugin.sameOrigin(source, origin)) {
            Log.w(TAG, "Refused a call from a frame or from another origin");
            return;
        }
        byte[] bytes = message.getType() == WebMessageCompat.TYPE_ARRAY_BUFFER ? message.getArrayBuffer() : null;
        receive(new CoreLink.Page(reply, buffers), bytes == null ? String.valueOf(message.getData()) : null, bytes);
    }

    @Override
    public void receive(CoreLink from, String text, byte[] bytes) {
        if (!left) QUEUE.execute(() -> handle(from, text, bytes));
    }

    /** The core stops: takes nothing more of what its page still sends, since the next core has the same files. Any thread. */
    void leave() {
        left = true;
    }

    /** The calls the socket brought run all the same, as those of a page that has gone do, until the core says "moved". */
    @Override
    public void gone(CoreLink from) {}

    private void handle(CoreLink from, String text, byte[] bytes) {
        boolean listener = from instanceof CoreLink.Page;
        // The core has asked what became of its call, so nothing more of the socket's may run.
        if (moved && !listener) return;
        JSONObject header;
        int start = 0;
        int newline = -1;
        try {
            if (bytes != null) {
                int length = bytes.length < 4 ? -1 : ByteBuffer.wrap(bytes).getInt();
                if (length < 0 || length > bytes.length - 4) throw new JSONException("No header");
                header = new JSONObject(new String(bytes, 4, length, StandardCharsets.UTF_8));
                start = 4 + length;
            } else {
                newline = text.indexOf('\n');
                header = new JSONObject(newline < 0 ? text : text.substring(0, newline));
            }
        } catch (JSONException | RuntimeException e) {
            // Not a call from mobile/core/device-files.mjs: there is no id to answer.
            Log.w(TAG, "Refused a message that is not a call");
            return;
        }
        long id = header.optLong("id", -1);
        boolean base64 = header.optBoolean("base64") || !from.bytes;
        String op = header.optString("op");
        DeviceFiles.Failure refused = null;
        try {
            if (op.equals("hello")) {
                answer(from, new JSONObject().put("id", id).put("buffers", from.bytes).toString(), null, false);
                return;
            }
            if (listener && op.equals("sockets")) {
                String invited = invitation.get().put("id", id).toString();
                // What the last page's socket brought is in the queue by now, and runs before this as that page's calls do.
                // What this page's socket brings, and what became of it, starts after.
                QUEUE.execute(() -> {
                    moved = false;
                    lastCall = 0;
                    lastFailure = null;
                    answer(from, invited, null, false);
                });
                return;
            }
            if (listener && op.equals("moved")) {
                moved = true;
                long call = whole(header, "call");
                if (call == lastCall && lastFailure != null) throw lastFailure;
                if (call < lastCall) throw new DeviceFiles.Failure("EIO", "The call's answer was lost with the core's socket");
                answer(from, new JSONObject().put("id", id).put("ran", call == lastCall).toString(), null, false);
                return;
            }
            if (road == null || road.getClass() != from.getClass()) from.took("files");
            road = from;
            if (files == null) throw new DeviceFiles.Failure("EIO", openFailure == null ? "The data folder is not open" : openFailure);
            String path = stringOf(header, "path");
            byte[] out = null;
            switch (op) {
                case "list":
                    out = files.list();
                    break;
                case "read":
                    out = files.read(path);
                    break;
                case "readPart":
                    out = files.readPart(path, whole(header, "position"), whole(header, "length"));
                    break;
                case "write":
                case "writePart": {
                    long position = op.equals("write") ? 0 : whole(header, "position");
                    byte[] data = bytes;
                    int offset = start;
                    if (data == null) {
                        if (newline < 0) throw new DeviceFiles.Failure("EINVAL", "A " + op + " without its bytes");
                        data = fromBase64(text.substring(newline + 1));
                        offset = 0;
                    }
                    if (op.equals("write")) files.write(path, data, offset, data.length - offset);
                    else files.writePart(path, position, data, offset, data.length - offset);
                    break;
                }
                case "setSize":
                    files.setSize(path, whole(header, "size"));
                    break;
                case "sync":
                    files.sync(path);
                    break;
                case "remove":
                    files.remove(path);
                    break;
                case "rename":
                    files.rename(path, stringOf(header, "to"));
                    break;
                case "copy":
                    files.copy(path, stringOf(header, "to"));
                    break;
                case "makeFolder":
                    files.makeFolder(path);
                    break;
                default:
                    throw new DeviceFiles.Failure("EINVAL", "No call named " + op);
            }
            if (!listener) ran(id, null);
            answer(from, "{\"id\":" + id + (out == null ? "}" : ",\"contents\":true}"), out, base64);
        } catch (DeviceFiles.Failure failure) {
            if (failure.code.equals("EACCES")) Log.w(TAG, failure.getMessage());
            refused = failure;
        } catch (OutOfMemoryError e) {
            // A list, a base64 write's bytes or a read's base64 that does not fit beside what the call already holds.
            refused = new DeviceFiles.Failure("EIO", "The " + op + " does not fit in the app's memory");
        } catch (JSONException ignored) {
            // Strings and a number always make JSON.
        }
        if (refused == null) return;
        if (!listener) ran(id, refused);
        fail(from, id, refused.code, refused.getMessage());
    }

    /** Keeps what became of a socket's call, which the core asks for when the socket closes before the answer. */
    private void ran(long call, DeviceFiles.Failure failure) {
        lastCall = call;
        lastFailure = failure;
    }

    private void fail(CoreLink to, long id, String code, String message) {
        try {
            answer(to, new JSONObject().put("id", id).put("error", code).put("message", message).toString(), null, false);
        } catch (JSONException ignored) {
            // Strings and a number always make JSON.
        }
    }

    /** A header's string, or null when it is missing or is not a string (JSON null, a number), which DeviceFiles refuses. */
    private static String stringOf(JSONObject header, String key) {
        Object value = header.opt(key);
        return value instanceof String ? (String) value : null;
    }

    /** A position, length or size: a JSON whole number from 0 to 2^53 - 1, else EINVAL (a fraction parses as a Double). */
    private static long whole(JSONObject header, String key) throws DeviceFiles.Failure {
        Object value = header.opt(key);
        long number = value instanceof Integer || value instanceof Long ? ((Number) value).longValue() : -1;
        if (number < 0 || number > DeviceFiles.MOST) throw new DeviceFiles.Failure("EINVAL", key + " is not a whole number from 0 to 2^53 - 1");
        return number;
    }

    private static byte[] fromBase64(String text) throws DeviceFiles.Failure {
        try {
            return Base64.decode(text, Base64.DEFAULT);
        } catch (IllegalArgumentException e) {
            throw new DeviceFiles.Failure("EINVAL", "A write whose bytes are not base64");
        }
    }

    /** Sends an answer's header, then its contents if any. QUEUE sends all of a channel's answers, so nothing comes between. */
    private static void answer(CoreLink to, String header, byte[] contents, boolean base64) {
        // Encoded before the header goes, since it may not fit in the app's memory.
        String encoded = contents != null && base64 ? Base64.encodeToString(contents, Base64.NO_WRAP) : null;
        to.send(header);
        if (encoded != null) to.send(encoded);
        else if (contents != null) to.send(contents);
    }
}
