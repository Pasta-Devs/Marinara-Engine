package net.marinaraengine.app;

import android.os.Handler;
import android.os.Looper;
import android.os.StatFs;
import android.system.ErrnoException;
import android.system.Os;
import android.system.OsConstants;
import android.util.Base64;
import android.webkit.WebView;
import androidx.webkit.JavaScriptReplyProxy;
import androidx.webkit.WebMessageCompat;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileDescriptor;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.FileVisitResult;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.SimpleFileVisitor;
import java.nio.file.attribute.BasicFileAttributes;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONObject;

/**
 * MEASUREMENT ONLY (branch chore/phone-storage-measure, issue #11270; not for merge). Way A3 of
 * mobile/scripts/storage-measure: files in the app's own folder (Context.getFilesDir()), reached through a plugin
 * written for the Engine's file layer.
 *
 * <p>Over Capacitor's bridge: one call that walks a folder and returns every file's path, size and time; read and
 * write of text and of bytes (base64, the bridge carries JSON only); rename over an existing file; remove; a write
 * that is on disk when the call returns (fsync of the file, and of its folder after a rename).
 *
 * <p>Over a message channel of its own (window.marinaraFiles, the app's origin only), for the contents: a header
 * message, then the text as a plain string or the bytes as an ArrayBuffer, with no JSON around them. Capacitor's
 * bridge parses every call's JSON on the UI thread and builds every answer's JSON, which a 5 MiB file makes costly.
 */
@CapacitorPlugin(name = "Files")
public class FilesPlugin extends Plugin {

    private static final String CHANNEL = "marinaraFiles";

    private final ExecutorService io = Executors.newFixedThreadPool(4);
    private final Handler main = new Handler(Looper.getMainLooper());
    /** The channel's header that waits for its contents (UI thread). */
    private JSONObject waiting;

    @Override
    public void load() {
        WebView webView = getBridge().getWebView();
        if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            WebViewCompat.addWebMessageListener(webView, CHANNEL, getBridge().getAllowedOriginRules(), this::onMessage);
        }
    }

    private File root() {
        return getContext().getFilesDir();
    }

    /** A path inside the app's files folder. Refuses absolute paths and "..". */
    private File file(String path) throws IOException {
        if (path == null || path.startsWith("/")) throw new IOException("Not a relative path: " + path);
        for (String part : path.split("/")) if (part.equals("..")) throw new IOException("No .. allowed: " + path);
        return new File(root(), path);
    }

    private static void fsync(File target) throws ErrnoException {
        FileDescriptor fd = Os.open(target.getPath(), OsConstants.O_RDONLY, 0);
        try {
            Os.fsync(fd);
        } finally {
            Os.close(fd);
        }
    }

    private static void write(File target, byte[] bytes, boolean sync) throws IOException {
        File parent = target.getParentFile();
        if (parent != null && !parent.isDirectory() && !parent.mkdirs() && !parent.isDirectory()) {
            throw new IOException("Could not make " + parent);
        }
        try (FileOutputStream out = new FileOutputStream(target)) {
            out.write(bytes);
            if (sync) out.getFD().sync();
        }
    }

    private static void rename(File from, File to, boolean sync) throws IOException {
        try {
            // rename(2): replaces an existing file in one step.
            Os.rename(from.getPath(), to.getPath());
            if (sync) fsync(to.getParentFile());
        } catch (ErrnoException e) {
            throw new IOException(e);
        }
    }

    private static void removeTree(Path path) throws IOException {
        if (!Files.exists(path)) return;
        Files.walkFileTree(
            path,
            new SimpleFileVisitor<Path>() {
                @Override
                public FileVisitResult visitFile(Path file, BasicFileAttributes attrs) throws IOException {
                    Files.delete(file);
                    return FileVisitResult.CONTINUE;
                }

                @Override
                public FileVisitResult postVisitDirectory(Path dir, IOException e) throws IOException {
                    if (e != null) throw e;
                    Files.delete(dir);
                    return FileVisitResult.CONTINUE;
                }
            }
        );
    }

    /** Facts about the folder and the web view, for the report. */
    @PluginMethod
    public void info(PluginCall call) {
        JSObject result = new JSObject();
        File root = root();
        StatFs stat = new StatFs(root.getPath());
        result.put("filesDir", root.getPath());
        result.put("cacheDir", getContext().getCacheDir().getPath());
        result.put("freeBytes", stat.getAvailableBytes());
        result.put("totalBytes", stat.getTotalBytes());
        result.put("sdk", android.os.Build.VERSION.SDK_INT);
        android.content.pm.PackageInfo webView = WebViewCompat.getCurrentWebViewPackage(getContext());
        result.put("webViewPackage", webView == null ? null : webView.packageName);
        result.put("webViewVersion", webView == null ? null : webView.versionName);
        result.put("arrayBufferMessages", WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_ARRAY_BUFFER));
        try {
            StringBuilder mounts = new StringBuilder();
            for (String line : Files.readAllLines(new File("/proc/mounts").toPath())) {
                String[] parts = line.split(" ");
                if (parts.length > 3 && parts[1].equals("/data")) mounts.append(line).append('\n');
            }
            result.put("dataMount", mounts.toString());
        } catch (IOException e) {
            result.put("dataMount", "unreadable: " + e.getMessage());
        }
        call.resolve(result);
    }

    /** Every file under a folder: "path\tsize\tmtime(ms)\n" per file, paths relative to the files folder. */
    @PluginMethod
    public void list(PluginCall call) {
        try {
            Path start = file(call.getString("path", "")).toPath();
            Path base = root().toPath();
            StringBuilder out = new StringBuilder();
            int[] count = { 0, 0 };
            if (Files.isDirectory(start)) {
                Files.walkFileTree(
                    start,
                    new SimpleFileVisitor<Path>() {
                        @Override
                        public FileVisitResult preVisitDirectory(Path dir, BasicFileAttributes attrs) {
                            count[1]++;
                            return FileVisitResult.CONTINUE;
                        }

                        @Override
                        public FileVisitResult visitFile(Path file, BasicFileAttributes attrs) {
                            out
                                .append(base.relativize(file).toString())
                                .append('\t')
                                .append(attrs.size())
                                .append('\t')
                                .append(attrs.lastModifiedTime().toMillis())
                                .append('\n');
                            count[0]++;
                            return FileVisitResult.CONTINUE;
                        }
                    }
                );
            }
            JSObject result = new JSObject();
            result.put("list", out.toString());
            result.put("files", count[0]);
            result.put("folders", count[1]);
            call.resolve(result);
        } catch (IOException e) {
            call.reject(e.toString());
        }
    }

    @PluginMethod
    public void read(PluginCall call) {
        try {
            byte[] bytes = Files.readAllBytes(file(call.getString("path")).toPath());
            JSObject result = new JSObject();
            boolean text = "utf8".equals(call.getString("encoding", "utf8"));
            result.put("data", text ? new String(bytes, StandardCharsets.UTF_8) : Base64.encodeToString(bytes, Base64.NO_WRAP));
            call.resolve(result);
        } catch (IOException | RuntimeException e) {
            call.reject(e.toString());
        }
    }

    /** Writes a file; with sync, it is on disk (fsync) when the call returns. */
    @PluginMethod
    public void write(PluginCall call) {
        try {
            String data = call.getString("data", "");
            boolean text = "utf8".equals(call.getString("encoding", "utf8"));
            byte[] bytes = text ? data.getBytes(StandardCharsets.UTF_8) : Base64.decode(data, Base64.DEFAULT);
            write(file(call.getString("path")), bytes, call.getBoolean("sync", false));
            call.resolve();
        } catch (IOException | RuntimeException e) {
            call.reject(e.toString());
        }
    }

    /** Renames over an existing file in one step; with sync, the folder's new entry is on disk too. */
    @PluginMethod
    public void rename(PluginCall call) {
        try {
            rename(file(call.getString("from")), file(call.getString("to")), call.getBoolean("sync", false));
            call.resolve();
        } catch (IOException e) {
            call.reject(e.toString());
        }
    }

    @PluginMethod
    public void remove(PluginCall call) {
        try {
            File target = file(call.getString("path"));
            if (call.getBoolean("recursive", false)) removeTree(target.toPath());
            else Files.delete(target.toPath());
            call.resolve();
        } catch (IOException e) {
            call.reject(e.toString());
        }
    }

    @PluginMethod
    public void mkdir(PluginCall call) {
        try {
            Files.createDirectories(file(call.getString("path")).toPath());
            call.resolve();
        } catch (IOException e) {
            call.reject(e.toString());
        }
    }

    // The message channel: {"id","op":"read"|"write","path","kind":"text"|"bytes","sync"} and, for a write, the
    // contents as the next message. A read answers with a header and then the contents.

    private void onMessage(
        WebView view,
        WebMessageCompat message,
        android.net.Uri origin,
        boolean isMainFrame,
        JavaScriptReplyProxy reply
    ) {
        if (!isMainFrame) return;
        try {
            if (waiting != null) {
                JSONObject header = waiting;
                waiting = null;
                byte[] bytes;
                if (message.getType() == WebMessageCompat.TYPE_ARRAY_BUFFER) bytes = message.getArrayBuffer();
                else if ("text".equals(header.optString("kind"))) bytes = message.getData().getBytes(StandardCharsets.UTF_8);
                else bytes = Base64.decode(message.getData(), Base64.DEFAULT);
                io.execute(() -> {
                    try {
                        write(file(header.optString("path")), bytes, header.optBoolean("sync"));
                        answer(reply, header, null, null);
                    } catch (IOException | RuntimeException e) {
                        answer(reply, header, e.toString(), null);
                    }
                });
                return;
            }
            JSONObject header = new JSONObject(message.getData());
            if ("write".equals(header.optString("op"))) {
                waiting = header;
                return;
            }
            io.execute(() -> {
                try {
                    byte[] bytes = Files.readAllBytes(file(header.optString("path")).toPath());
                    answer(reply, header, null, bytes);
                } catch (IOException | RuntimeException e) {
                    answer(reply, header, e.toString(), null);
                }
            });
        } catch (Exception e) {
            reply.postMessage("{\"id\":-1,\"error\":" + JSONObject.quote(e.toString()) + "}");
        }
    }

    /** The header, and for a read its contents right after it, on the UI thread so nothing comes between them. */
    private void answer(JavaScriptReplyProxy reply, JSONObject request, String error, byte[] bytes) {
        boolean buffers = WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_ARRAY_BUFFER);
        boolean text = "text".equals(request.optString("kind"));
        // Encoded off the UI thread.
        String contents = bytes == null ? null : text ? new String(bytes, StandardCharsets.UTF_8) : buffers ? null : Base64.encodeToString(bytes, Base64.NO_WRAP);
        String header =
            "{\"id\":" +
            request.optLong("id") +
            (error == null ? "" : ",\"error\":" + JSONObject.quote(error)) +
            (bytes == null ? "" : ",\"contents\":true") +
            "}";
        main.post(() -> {
            reply.postMessage(header);
            if (bytes == null) return;
            if (contents != null) reply.postMessage(contents);
            else reply.postMessage(bytes);
        });
    }
}
