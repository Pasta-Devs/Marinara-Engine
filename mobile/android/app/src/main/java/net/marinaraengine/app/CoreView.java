package net.marinaraengine.app;

import android.annotation.SuppressLint;
import android.content.Context;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageInfo;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.util.Log;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.ConsoleMessage;
import android.webkit.GeolocationPermissions;
import android.webkit.JsPromptResult;
import android.webkit.JsResult;
import android.webkit.PermissionRequest;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.CompletableFuture;
import java.util.function.Consumer;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * The Engine's core in a web view of its own (#11270): the core's page (mobile/core/) from the app's assets, with the
 * channels to the app's files (DeviceFilesPlugin), the app's HTTP (HostHttpPlugin) and the relay (CoreRelay). Each
 * channel is a socket of the core's worker (CoreSockets), or a web message listener of this web view where a socket does
 * not open. The interface stays in Capacitor's web view, which shares no page, origin or channel with this one.
 *
 * <p>Where the page comes from. The page and everything it loads are the app's own files, in assets/core/ (the build
 * writes them, mobile/build-core.mjs), served at ORIGIN: an https origin of the core's own, under the .invalid name that
 * no real site can ever have (RFC 6761), and not https://localhost, where Capacitor serves the connect screen from
 * assets/public/. shouldInterceptRequest answers every GET of that origin from assets/core/ and refuses every other
 * request with 403, and the settings block network loads besides, so nothing the page loads comes from the network.
 * Neither sees a WebSocket: the web view asks nobody about one, and WebView 124 and 149 open one under that setting too
 * (#11421; Chromium 160 refuses it). What holds those back is the page's content security policy, which allows the
 * page's own scripts and connections to its own origin and nothing else. The app adds one address to it as it serves the
 * page, the one its own socket server listens on (CoreSockets).
 * The core runs in a module worker of the page (core-worker.mjs), and a custom tool's script in a worker of that one
 * (web-core/custom-tool-script-worker.js), whose requests come here too. A worker takes the content security policy its
 * script is served with, not the page's, so every script is served with the page's policy as its header, and the core's
 * worker starts no core without it.
 * The page cannot leave: every navigation is refused. Its one way out is the app's HTTP.
 *
 * <p>Who reaches the channels. The three web message listeners are added to this web view alone, for ORIGIN alone, and
 * each answers that origin's main frame and nothing else. No page in Capacitor's web view (the connect screen, the
 * Engine's page or any frame) has any of them. The files' listener also tells that main frame the socket server's port
 * and the secret a socket must show, so that nothing else can open one.
 *
 * <p>Never shown. The web view lies under Capacitor's in the activity's window, 1 pixel square, so the web view counts
 * its page as visible and keeps its timers at full speed while the connect screen or the interface is in front. It is
 * left out of accessibility, autofill and focus.
 *
 * <p>Its life. pause() asks the core to write its pending saves; the web view keeps running meanwhile (nothing here
 * pauses it). destroy() asks the same and releases everything once the page says the saves are written, or after
 * FLUSH_MS. When the renderer process ends, every exchange in flight fails and the activity decides what follows
 * (MainActivity.rendererGone).
 */
final class CoreView {

    private static final String TAG = "MarinaraCore";
    /** The core page's host: .invalid never resolves and can never be a real site. */
    static final String HOST = "marinara-core.invalid";
    static final String ORIGIN = "https://" + HOST;
    /** The core page in assets/core/. */
    static final String PAGE = "index.html";
    /** The lowest Android System WebView major version the core runs in. */
    static final int WEBVIEW_FLOOR = 124;
    /** How long destroy() waits for the page's saves before it releases the web view. */
    static final long FLUSH_MS = 5_000;
    private static final String ASSETS = "core/";
    /** The policy in index.html's meta element, as the test bed reads it (e2e/web-core-bed/bed.ts). */
    private static final Pattern POLICY = Pattern.compile("http-equiv=\"Content-Security-Policy\"\\s+content=\"([^\"]+)\"");
    /** What the policy says of connections, after which the socket server's address goes. */
    private static final String CONNECTIONS = "connect-src 'self'";
    private static final Map<String, String> TYPES = new HashMap<>();

    static {
        TYPES.put("html", "text/html");
        TYPES.put("mjs", "text/javascript");
        TYPES.put("js", "text/javascript");
        TYPES.put("json", "application/json");
        // The interpreter of custom tools' scripts, which the web view compiles as it loads only under this type.
        TYPES.put("wasm", "application/wasm");
    }

    /** What the activity hears from the core's web view. */
    interface Owner {
        /**
         * The web view's renderer process ended. Returns whether the app handled it; false lets Android end the app.
         * UI thread.
         */
        boolean rendererGone(WebView view);

        /**
         * The core sends a request that needs Android 17's local network permission: asks the person for it, and answers
         * whether the app has it (HostPlugin.askForLocalNetwork). UI thread.
         */
        void askForLocalNetwork(Consumer<Boolean> then);
    }

    /** Why the core cannot run in this web view, for the screen that will say so. */
    enum Refusal {
        /** No Android System WebView is installed or enabled. */
        NO_WEBVIEW,
        /** The installed WebView is older than WEBVIEW_FLOOR. */
        WEBVIEW_TOO_OLD,
        /** The installed WebView lacks a feature the channels need (WEB_MESSAGE_LISTENER). */
        WEBVIEW_FEATURES,
    }

    /** A refusal with what was found: the installed WebView's version, or null when there is none. */
    static final class Unsupported {

        final Refusal refusal;
        final String installed;
        final int floor;

        Unsupported(Refusal refusal, String installed, int floor) {
            this.refusal = refusal;
            this.installed = installed;
            this.floor = floor;
        }

        @Override
        public String toString() {
            return refusal.name().toLowerCase(Locale.ROOT) + " (installed " + installed + ", floor " + floor + ")";
        }
    }

    final CoreRelay relay;
    /** Whether the channels carry bytes as ArrayBuffers (WEB_MESSAGE_ARRAY_BUFFER), or as base64 text. */
    final boolean buffers;
    private final Context context;
    /** The APK's own core page, or a release channel's bundle (ChannelBundles). */
    final EngineFiles source;
    private final Owner owner;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final DeviceFilesPlugin files;
    private final HostHttpPlugin http;
    /** The server for the core's sockets, or null when there is none: every channel then uses its listener. */
    private final CoreSockets sockets;
    private final boolean debuggable;
    /** index.html's content security policy, or null when it sets none (then the worker refuses to start the core). */
    private final String written;
    /** The same with the socket server's address added: what the app's pages and the core's workers are served with. */
    private final String policy;
    private WebView webView;
    private boolean destroyed;
    /** When the last pause's flush began, and how long it took (-1 while it runs, -2 when it failed). */
    private volatile long flushStartedAt;
    private volatile long flushMs = -1;
    private volatile String flushError;

    /**
     * Whether the core can run in the installed WebView. Read before the core's web view is made: below the floor, or
     * without the features its channels need, the core is not started. Null when it can run.
     */
    static Unsupported unsupported(Context context, int floor) {
        PackageInfo webView = WebViewCompat.getCurrentWebViewPackage(context);
        if (webView == null || webView.versionName == null) return new Unsupported(Refusal.NO_WEBVIEW, null, floor);
        if (majorOf(webView.versionName) < floor) return new Unsupported(Refusal.WEBVIEW_TOO_OLD, webView.versionName, floor);
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            return new Unsupported(Refusal.WEBVIEW_FEATURES, webView.versionName, floor);
        }
        return null;
    }

    /** The major version of a WebView's versionName, such as 124 for 124.0.6367.219; 0 when it has none. */
    static int majorOf(String versionName) {
        int end = 0;
        while (end < versionName.length() && Character.isDigit(versionName.charAt(end))) end++;
        try {
            return end == 0 ? 0 : Integer.parseInt(versionName.substring(0, end));
        } catch (NumberFormatException e) {
            return 0;
        }
    }

    /**
     * Makes the core's web view under `above` (Capacitor's web view) and loads the core's page. Call unsupported()
     * first. UI thread.
     *
     * @param page    the page in assets/core/ to load: PAGE, or a debug build's check page
     * @param text    everything in base64 text over the listeners, as in a web view without WEB_MESSAGE_ARRAY_BUFFER, and
     *                no sockets (the checks force it)
     * @param listener hears the core's state
     * @param source   where the page comes from: the APK's assets or a channel's bundle
     */
    CoreView(
        Context context,
        View above,
        String page,
        boolean text,
        CoreRelay.StateListener listener,
        Owner owner,
        EngineFiles source
    ) {
        this.context = context;
        this.source = source;
        this.owner = owner;
        this.debuggable = (context.getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0;
        buffers = !text && WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_ARRAY_BUFFER);
        relay = new CoreRelay(ORIGIN, buffers, listener);
        files = new DeviceFilesPlugin(context, this::invite);
        http = new HostHttpPlugin(context, owner::askForLocalNetwork);
        written = pagePolicy(source);
        sockets = !text && CoreEntry.sockets() && written != null && written.contains(CONNECTIONS) ? openSockets() : null;
        policy = sockets == null ? written : written.replace(CONNECTIONS, CONNECTIONS + " ws://" + CoreSockets.HOST + ":" + sockets.port);
        webView = make(above);
        webView.loadUrl(ORIGIN + "/" + page);
    }

    private CoreSockets openSockets() {
        try {
            return new CoreSockets(ORIGIN, relay, files, http);
        } catch (IOException e) {
            Log.w(TAG, "The core's socket server did not open, so the core uses the web view's listeners", e);
            return null;
        }
    }

    /**
     * A new secret for the core's sockets with the server's port, for the page that asks (DeviceFilesPlugin); it ends the
     * sockets there were. {} when there is no server. Any thread.
     */
    JSONObject invite() {
        try {
            return sockets == null ? new JSONObject() : sockets.invite();
        } catch (JSONException e) {
            throw new IllegalStateException(e);
        }
    }

    /** The road each channel took, or null before it was used, for a debug build's checks. */
    Map<String, CoreLink> roads() {
        Map<String, CoreLink> roads = new HashMap<>();
        roads.put("relay", relay.road());
        roads.put("files", files.road());
        roads.put("http", http.road());
        return roads;
    }

    /** The core's web view, for BackgroundWork and a debug build's checks. */
    WebView webView() {
        return webView;
    }

    /**
     * The time in ms since the core last had something in hand that breaks off when Android stops the app: a request of its
     * own to a provider or another site, or one of the interface's that can change something. 0 while it has. Any thread.
     */
    long sinceWork() {
        long last = Math.max(relay.workedAt(), http.workedAt());
        return last == 0 ? Long.MAX_VALUE : Math.max(0, SystemClock.elapsedRealtime() - last);
    }

    /**
     * Asks the core to write its pending saves; the web view keeps running. Completes as CoreRelay.flush() does. UI
     * thread.
     */
    CompletableFuture<String> pause() {
        if (destroyed) return CompletableFuture.completedFuture(null);
        long started = SystemClock.elapsedRealtime();
        flushStartedAt = started;
        flushMs = -1;
        return relay
            .flush()
            .whenComplete((error, failure) -> {
                if (flushStartedAt != started) return;
                flushMs = failure != null || error != null ? -2 : SystemClock.elapsedRealtime() - started;
                flushError = failure != null ? failure.getMessage() : error;
                if (flushError != null) Log.w(TAG, "The core's saves on pause: " + flushError);
            });
    }

    /** When the last pause's flush began (SystemClock.elapsedRealtime), or 0. */
    long lastFlushStartedAt() {
        return flushStartedAt;
    }

    /** How long the last pause's flush took, in ms: -1 while it runs, -2 when it failed. */
    long lastFlushMs() {
        return flushMs;
    }

    String lastFlushError() {
        return flushError;
    }

    /**
     * Asks the core to write its pending saves, then releases the web view and the channels once it has, or after
     * FLUSH_MS, and runs `released` (may be null). UI thread.
     */
    void destroy(Runnable released) {
        if (destroyed) {
            // Its renderer ended: nothing is left to write or wait for.
            release();
            if (released != null) released.run();
            return;
        }
        destroyed = true;
        boolean[] done = { false };
        Runnable release = () -> {
            if (done[0]) return;
            done[0] = true;
            release();
            if (released != null) released.run();
        };
        main.postDelayed(release, FLUSH_MS);
        relay
            .flush()
            .whenComplete((error, failure) ->
                main.post(() -> {
                    main.removeCallbacks(release);
                    release.run();
                })
            );
    }

    /** The renderer ended: every exchange in flight fails, and the dead web view goes. UI thread; once is enough. */
    void rendererGone() {
        destroyed = true;
        relay.close("The Engine's core page's process ended");
        http.leave();
        files.leave();
        if (sockets != null) sockets.close();
        if (webView != null) {
            ViewGroup parent = (ViewGroup) webView.getParent();
            if (parent != null) parent.removeView(webView);
            webView.destroy();
            webView = null;
        }
    }

    /**
     * Lets go of the page. The three channels take nothing more of it from here on. Its web message listeners stay on the
     * web view until that is destroyed, which happens a moment after destroy() returns: WebView 124 frees a listener that
     * is removed, though the page may still send its first message to it, and then the app crashes on that message. A page
     * whose sockets close does just that, as it goes on over the listeners.
     */
    private void release() {
        relay.close("The Engine's core has stopped");
        http.leave();
        files.leave();
        if (sockets != null) sockets.close();
        if (webView == null) return;
        WebView gone = webView;
        webView = null;
        ViewGroup parent = (ViewGroup) gone.getParent();
        if (parent != null) parent.removeView(gone);
        gone.destroy();
    }

    @SuppressLint("SetJavaScriptEnabled")
    @SuppressWarnings("deprecation")
    private WebView make(View above) {
        WebView view = new WebView(context);
        WebSettings settings = view.getSettings();
        // The core is JavaScript.
        settings.setJavaScriptEnabled(true);
        // Nothing from the network: every request is answered from assets/core/ or refused (shouldInterceptRequest),
        // and with these the web view refuses any network load that was not answered there, images included. They do not
        // stop a WebSocket in WebView 124 or 149: the page's content security policy does (see the class's comment).
        settings.setBlockNetworkLoads(true);
        settings.setBlockNetworkImage(true);
        // No file:// and no content:// addresses (Android's own defaults for the first two since API 30, set for older
        // phones).
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setAllowFileAccessFromFileURLs(false);
        settings.setAllowUniversalAccessFromFileURLs(false);
        // No location, no stored web data: the core keeps its data in the app's files, never in web storage.
        settings.setGeolocationEnabled(false);
        settings.setDomStorageEnabled(false);
        settings.setDatabaseEnabled(false);
        // No windows of its own (window.open loads nothing, see the chrome client), no form data saved.
        settings.setSupportMultipleWindows(false);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setSaveFormData(false);
        // Nothing cached: every answer comes from the app's files at once.
        settings.setCacheMode(WebSettings.LOAD_NO_CACHE);
        settings.setMediaPlaybackRequiresUserGesture(true);
        // DevTools reach the web views of a debug build only (a process-wide switch, which Capacitor sets the same way).
        WebView.setWebContentsDebuggingEnabled(debuggable);
        // Never shown: out of focus, accessibility and autofill (Android's saved form data since Android 8).
        view.setFocusable(false);
        view.setFocusableInTouchMode(false);
        view.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
        view.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS);
        view.setWebViewClient(new Client());
        view.setWebChromeClient(new Chrome());
        // No download listener: a download in this web view is dropped. No JavaScript interface is ever added.
        Set<String> rules = Collections.singleton(ORIGIN);
        WebViewCompat.addWebMessageListener(view, CoreRelay.CHANNEL, rules, relay::onMessage);
        files.attach(view, ORIGIN, buffers);
        http.attach(view, ORIGIN, buffers);
        // Under Capacitor's web view, which covers it.
        ViewGroup parent = (ViewGroup) above.getParent();
        parent.addView(view, parent.indexOfChild(above), new ViewGroup.LayoutParams(1, 1));
        return view;
    }

    /** Serves assets/core/, or a channel bundle's core/, at ORIGIN and nothing else; no navigation. */
    private final class Client extends WebViewClient {

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            // The app loads the page; the page goes nowhere, in its main frame or a frame.
            return true;
        }

        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri url = request.getUrl();
            if (!"https".equals(url.getScheme()) || !HOST.equals(url.getHost()) || url.getPort() != -1) return refused(403);
            if (!"GET".equals(request.getMethod())) return refused(405);
            String path = assetPath(url.getPath());
            if (path == null) return refused(404);
            InputStream in;
            try {
                in = source.open(ASSETS + path);
            } catch (IOException e) {
                return refused(404);
            }
            String extension = path.substring(path.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT);
            String type = TYPES.containsKey(extension) ? TYPES.get(extension) : "application/octet-stream";
            Map<String, String> headers = new HashMap<>();
            headers.put("Cache-Control", "no-store");
            headers.put("X-Content-Type-Options", "nosniff");
            if (type.equals("text/javascript") && policy != null) headers.put("Content-Security-Policy", policy);
            if (extension.equals("html") && sockets != null) {
                // The page names its policy in a meta element, where the socket server's address goes too.
                try (InputStream page = in) {
                    in = new ByteArrayInputStream(textOf(page).replace(written, policy).getBytes(StandardCharsets.UTF_8));
                } catch (IOException e) {
                    return refused(404);
                }
            }
            boolean textual = type.startsWith("text/") || type.equals("application/json");
            return new WebResourceResponse(type, textual ? "utf-8" : null, 200, "OK", headers, in);
        }

        @Override
        public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
            Log.w(TAG, "The core page's renderer ended" + (detail.didCrash() ? " (it crashed)" : ""));
            // The owner calls rendererGone() on the core it holds, whichever web view hears this first.
            return owner.rendererGone(view);
        }
    }

    /** The content security policy index.html sets in its meta element, or null when it sets none or cannot be read. */
    static String pagePolicy(EngineFiles source) {
        try (InputStream in = source.open(ASSETS + PAGE)) {
            Matcher found = POLICY.matcher(textOf(in));
            return found.find() ? found.group(1) : null;
        } catch (IOException e) {
            return null;
        }
    }

    private static String textOf(InputStream in) throws IOException {
        ByteArrayOutputStream text = new ByteArrayOutputStream();
        byte[] buffer = new byte[8192];
        for (int read; (read = in.read(buffer)) != -1;) text.write(buffer, 0, read);
        return new String(text.toByteArray(), StandardCharsets.UTF_8);
    }

    /**
     * The path in assets/core/ for a URL's decoded path, or null when it names no file there: an empty name, ".", "..",
     * a backslash or a NUL anywhere is refused, so nothing outside assets/core/ is ever opened.
     */
    static String assetPath(String path) {
        if (path == null || path.isEmpty() || path.equals("/")) return PAGE;
        List<String> names = new ArrayList<>();
        for (String name : path.substring(1).split("/", -1)) {
            if (name.isEmpty() || name.equals(".") || name.equals("..") || name.indexOf('\\') >= 0 || name.indexOf('\0') >= 0) {
                return null;
            }
            names.add(name);
        }
        return path.startsWith("/") ? String.join("/", names) : null;
    }

    private static WebResourceResponse refused(int status) {
        Map<String, String> headers = new HashMap<>();
        headers.put("Cache-Control", "no-store");
        String reason = status == 404 ? "Not Found" : status == 405 ? "Method Not Allowed" : "Forbidden";
        return new WebResourceResponse("text/plain", "utf-8", status, reason, headers, new ByteArrayInputStream(new byte[0]));
    }

    /** No dialog, window, file chooser, permission or location for the page; its console only in a debug build's log. */
    private final class Chrome extends WebChromeClient {

        @Override
        public void onPermissionRequest(PermissionRequest request) {
            request.deny();
        }

        @Override
        public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback callback) {
            callback.invoke(origin, false, false);
        }

        @Override
        public boolean onCreateWindow(WebView view, boolean isDialog, boolean isUserGesture, android.os.Message resultMsg) {
            return false;
        }

        @Override
        public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
            return false;
        }

        @Override
        public boolean onJsAlert(WebView view, String url, String message, JsResult result) {
            result.cancel();
            return true;
        }

        @Override
        public boolean onJsConfirm(WebView view, String url, String message, JsResult result) {
            result.cancel();
            return true;
        }

        @Override
        public boolean onJsPrompt(WebView view, String url, String message, String defaultValue, JsPromptResult result) {
            result.cancel();
            return true;
        }

        @Override
        public boolean onJsBeforeUnload(WebView view, String url, String message, JsResult result) {
            result.confirm();
            return true;
        }

        @Override
        public boolean onConsoleMessage(ConsoleMessage message) {
            // The core's log goes to the system log in a debug build only; a release build's page logs nothing.
            return !debuggable;
        }
    }
}
