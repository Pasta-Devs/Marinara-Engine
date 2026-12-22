package net.marinaraengine.app;

import android.content.Context;
import android.content.pm.ApplicationInfo;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.util.Base64;
import android.util.Log;
import android.webkit.WebView;
import androidx.webkit.JavaScriptReplyProxy;
import androidx.webkit.WebMessageCompat;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;
import com.getcapacitor.Plugin;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * The channel that carries the phone build's file calls (DeviceFiles) from the app's own page: a web message listener,
 * marinaraDeviceFiles, with no method on Capacitor's bridge. mobile/core/device-files.mjs is its page half.
 *
 * <p>Who reaches it: the web view gives the listener's object to pages of the app's own origin (https://localhost, the
 * one origin Capacitor's bridge serves, see HostPlugin) and to no other origin, so the Engine's page, which shares the
 * web view, never has it. The app reads messages from that origin's main frame only. Without the WebView feature
 * WEB_MESSAGE_LISTENER there is no channel at all (never addJavascriptInterface, which every page would reach).
 *
 * <p>Messages. A call is a JSON header, {"id", "op", "path", "to", "position", "length", "size", "base64"}, as a
 * string. The bytes of a write or a part write come in the same message: an ArrayBuffer of the header's length (4
 * bytes, big-endian), the header in UTF-8 and the bytes, or, with "base64", a string of the header, a newline and the
 * bytes in base64. An answer is a JSON header as a string: {"id"}, or {"id", "error", "message"} with Node's code for
 * the failure. When it has contents (read, readPart, list) the next message holds them, as an ArrayBuffer, or as base64
 * in a string when the call asked for it or the web view cannot send an ArrayBuffer (WEB_MESSAGE_ARRAY_BUFFER). File
 * contents never pass through JSON. "hello" answers {"id", "buffers"}: whether ArrayBuffers can travel. A position,
 * length or size must be a JSON whole number from 0 to 2^53 - 1, else the call answers EINVAL before its path is
 * checked. In a debug build alone, a part write's "sync": false skips its sync, for the emulator check's measurement.
 */
@CapacitorPlugin(name = "DeviceFiles")
public class DeviceFilesPlugin extends Plugin {

    private static final String TAG = "MarinaraFiles";
    static final String CHANNEL = "marinaraDeviceFiles";

    /**
     * One thread for the whole process, so calls take effect in the order they arrive, from every page and every
     * activity. ponytail: reads wait their turn too; reads with no change queued between them could run together (the
     * measurement read 200 small files in 28 ms together and 94 ms one by one): give reads a pool and let a change
     * wait for the reads queued before it.
     */
    private static final ExecutorService QUEUE = Executors.newSingleThreadExecutor();
    /** Made on QUEUE when the first plugin loads, and touched only there. */
    private static DeviceFiles files;
    private static String openFailure;

    private final Handler main = new Handler(Looper.getMainLooper());
    private String origin;
    private boolean buffers;
    /** A debug build, where a part write may skip its sync (see the message format above). */
    private boolean debuggable;

    @Override
    public void load() {
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            Log.w(TAG, "No channel for the app's files: this WebView has no web message listener");
            return;
        }
        buffers = WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_ARRAY_BUFFER);
        Context context = getContext().getApplicationContext();
        debuggable = (context.getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0;
        QUEUE.execute(() -> {
            if (files != null || openFailure != null) return;
            DeviceFiles opened = new DeviceFiles(context.getFilesDir());
            try {
                opened.open();
                files = opened;
            } catch (Exception e) {
                openFailure = "The app's data folder could not be opened: " + e;
                Log.e(TAG, openFailure);
            }
        });
        origin = getBridge().getLocalUrl();
        WebView webView = getBridge().getWebView();
        WebViewCompat.addWebMessageListener(webView, CHANNEL, Collections.singleton(origin), this::onMessage);
    }

    /** The web view's listener, on the UI thread. The call itself runs on QUEUE. */
    private void onMessage(WebView view, WebMessageCompat message, Uri source, boolean isMainFrame, JavaScriptReplyProxy reply) {
        if (!isMainFrame || !HostPlugin.sameOrigin(source, origin)) {
            Log.w(TAG, "Refused a call from a frame or from another origin");
            return;
        }
        byte[] bytes = message.getType() == WebMessageCompat.TYPE_ARRAY_BUFFER ? message.getArrayBuffer() : null;
        String text = bytes == null ? message.getData() : null;
        QUEUE.execute(() -> handle(bytes, text, reply));
    }

    private void handle(byte[] bytes, String text, JavaScriptReplyProxy reply) {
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
                newline = text == null ? -1 : text.indexOf('\n');
                header = new JSONObject(newline < 0 ? String.valueOf(text) : text.substring(0, newline));
            }
        } catch (JSONException | RuntimeException e) {
            // Not a call from mobile/core/device-files.mjs: there is no id to answer.
            Log.w(TAG, "Refused a message that is not a call");
            return;
        }
        long id = header.optLong("id", -1);
        boolean base64 = header.optBoolean("base64") || !buffers;
        String op = header.optString("op");
        try {
            if (op.equals("hello")) {
                answer(reply, new JSONObject().put("id", id).put("buffers", buffers).toString(), null, false);
                return;
            }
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
                    if (op.equals("write")) {
                        files.write(path, data, offset, data.length - offset);
                    } else {
                        boolean sync = !debuggable || header.optBoolean("sync", true);
                        files.writePart(path, position, data, offset, data.length - offset, sync);
                    }
                    break;
                }
                case "setSize":
                    files.setSize(path, whole(header, "size"));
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
            answer(reply, "{\"id\":" + id + (out == null ? "}" : ",\"contents\":true}"), out, base64);
        } catch (DeviceFiles.Failure failure) {
            if (failure.code.equals("EACCES")) Log.w(TAG, failure.getMessage());
            fail(reply, id, failure.code, failure.getMessage());
        } catch (OutOfMemoryError e) {
            // A list, a base64 write's bytes or a read's base64 that does not fit beside what the call already holds.
            fail(reply, id, "EIO", "The " + op + " does not fit in the app's memory");
        } catch (JSONException ignored) {
            // Strings and a number always make JSON.
        }
    }

    private void fail(JavaScriptReplyProxy reply, long id, String code, String message) {
        try {
            answer(reply, new JSONObject().put("id", id).put("error", code).put("message", message).toString(), null, false);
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

    /** Sends an answer's header, then its contents if any, together on the UI thread so nothing comes between them. */
    private void answer(JavaScriptReplyProxy reply, String header, byte[] contents, boolean base64) {
        // Encoded here, off the UI thread.
        String encoded = contents != null && base64 ? Base64.encodeToString(contents, Base64.NO_WRAP) : null;
        main.post(() -> {
            try {
                reply.postMessage(header);
                if (encoded != null) reply.postMessage(encoded);
                else if (contents != null) reply.postMessage(contents);
            } catch (RuntimeException e) {
                // The page that asked is gone.
                Log.w(TAG, "Could not answer a call: " + e);
            }
        });
    }
}
