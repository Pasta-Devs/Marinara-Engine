package net.marinaraengine.app;

import android.app.Activity;
import android.app.DownloadManager;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.util.Base64;
import android.util.Log;
import android.webkit.CookieManager;
import android.webkit.URLUtil;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.widget.Toast;
import androidx.appcompat.app.AlertDialog;
import androidx.webkit.JavaScriptReplyProxy;
import androidx.webkit.ScriptHandler;
import androidx.webkit.WebMessageCompat;
import androidx.webkit.WebViewCompat;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.Proxy;
import java.net.URL;
import java.net.URLConnection;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * The app's one channel to the Engine's page, and the downloads it saves.
 *
 * <p>The web view gives the channel's message object, and runs res/raw/engine_page.js at document start, only in pages
 * of the saved Engine origin: the same origin rules that keep Capacitor's bridge on the app's own origin. The app reads
 * messages from the main frame alone. attach() makes the channel again whenever the saved Engine changes.
 *
 * <p>What the page can do with it: answer the app's question about a download the web view reported, say whether it is
 * light or dark, ask for the screen that Change server shows, after a tap on its link for that, ask for the permission
 * to notify, and say that a reply is ready (HostPlugin.replyReady() decides whether the person hears of it). A file is saved
 * only after the web view reports a download and the page says it started it: a blob: or data: file then comes over the
 * channel in pieces, and an http(s) file on the Engine's origin the app requests itself with the web view's cookies.
 * Every file is new in the Downloads folder, under a name that is never a path. A main-frame page load under /api/ on
 * the Engine's origin the app requests itself too, once, and saves a file it answers with: the Engine's backup link
 * works only once, so the web view's own request would use it up.
 */
final class EngineChannel {

    private static final String TAG = "MarinaraHost";
    /** The message object's name. The page script takes it away from the page's own scripts. */
    private static final String CHANNEL = "marinaraAppChannel";
    /** How long the app waits for the page: its answer about a download, and each piece the app asked for. */
    private static final long ANSWER_MS = 30_000;

    private final HostPlugin host;
    private final String pageScript;
    private final Handler main = new Handler(Looper.getMainLooper());
    /** Writes the pieces that come over the channel, one at a time. */
    private final ExecutorService files = Executors.newSingleThreadExecutor();
    /** Requests and writes http(s) downloads, each on its own thread. */
    private final ExecutorService requests = Executors.newCachedThreadPool();

    /** The origin the channel is made for, such as http://192.168.1.50:7860; null before the first connection. */
    private volatile String origin;
    /** The web view's HTTP Basic sign-in for the Engine's host in this session: host, user, password. Never saved. */
    private volatile String[] signIn;
    private ScriptHandler script;
    /** The main-frame page that said hello last; the app asks it about downloads. UI thread only, like downloads. */
    private JavaScriptReplyProxy page;
    private final Map<String, Download> downloads = new HashMap<>();

    /** A download the web view reported, while the page answers and while its pieces arrive. */
    private static final class Download {

        final String url;
        final String userAgent;
        /** The name the page gave, once it answered. */
        String name;
        SavedFile file;
        /** Counts the pieces asked for and the pieces that came; the wait for a piece ends when it changes. */
        int turn;

        Download(String url, String userAgent) {
            this.url = url;
            this.userAgent = userAgent;
        }
    }

    EngineChannel(HostPlugin host, String pageScript) {
        this.host = host;
        this.pageScript = pageScript;
    }

    /** Makes the channel for an Engine origin, replacing the one for the previous Engine. Call on the UI thread. */
    void attach(String engine) {
        if (engine.equals(origin)) return;
        WebView webView = host.getBridge().getWebView();
        if (origin != null) {
            WebViewCompat.removeWebMessageListener(webView, CHANNEL);
            if (script != null) script.remove();
            script = null;
        }
        leave();
        signIn = null;
        origin = engine;
        Set<String> rules = Collections.singleton(engine);
        try {
            WebViewCompat.addWebMessageListener(webView, CHANNEL, rules, this::onMessage);
        } catch (IllegalArgumentException e) {
            // An origin the web view's rules cannot name: no channel, so nothing is saved and the bars stay as they are.
            Log.w(TAG, "No channel for this Engine address");
            origin = null;
            return;
        }
        script = WebViewCompat.addDocumentStartJavaScript(webView, pageScript, rules);
    }

    /** The web view left the Engine (the connect screen shows): stop what depended on its page. UI thread. */
    void leave() {
        for (Download download : downloads.values()) abort(download);
        downloads.clear();
        page = null;
    }

    /** The sign-in the user gave the web view for the Engine's host, for the app's own requests to it. */
    void signedIn(String engineHost, String user, String password) {
        signIn = new String[] { engineHost, user, password };
    }

    // Messages from the page

    private void onMessage(WebView view, WebMessageCompat message, Uri source, boolean isMainFrame, JavaScriptReplyProxy reply) {
        if (!isMainFrame || !HostPlugin.sameOrigin(source, origin) || message.getType() != WebMessageCompat.TYPE_STRING) return;
        JSONObject data;
        try {
            data = new JSONObject(message.getData());
        } catch (JSONException e) {
            return;
        }
        String type = data.optString("type");
        if (type.equals("page")) {
            // A new document: the old one's downloads cannot finish.
            leave();
            page = reply;
            host.tellNotifications();
            tellIcon();
            return;
        }
        if (type.equals("bars")) {
            boolean light = data.optBoolean("light");
            Log.i(TAG, light ? "The Engine page is light" : "The Engine page is dark");
            host.setLightBars(light);
            return;
        }
        if (type.equals("change")) {
            host.changeEngine();
            return;
        }
        if (type.equals("icon")) {
            AppIcon.choose(host.getContext(), data.optString("icon"));
            tellIcon();
            return;
        }
        if (type.equals("ask")) {
            host.askForNotifications(() -> tellNotifications(host.notificationPermission(), true));
            return;
        }
        if (type.equals("notify")) {
            host.replyReady(data.optString("title"), data.optString("tag"));
            return;
        }
        String id = data.optString("id");
        Download download = downloads.get(id);
        if (download == null) return;
        switch (type) {
            case "refuse":
                downloads.remove(id);
                Log.i(TAG, "Refused a download that the Engine page did not start");
                break;
            case "file":
                if (download.name != null) return;
                download.name = data.optString("name");
                if (download.url.startsWith("blob:") || download.url.startsWith("data:")) {
                    openForPieces(id, download);
                } else {
                    downloads.remove(id);
                    withStorage(() -> requests.execute(() -> fetch(download)), null);
                }
                break;
            case "piece":
                if (download.file == null) return;
                download.turn++;
                String piece = data.optString("data");
                files.execute(() -> {
                    try {
                        download.file.write(Base64.decode(piece, Base64.DEFAULT));
                        main.post(() -> askForPiece(id, download));
                    } catch (IOException | IllegalArgumentException e) {
                        main.post(() -> failed(id, download));
                    }
                });
                break;
            case "end":
                if (download.file == null) return;
                downloads.remove(id);
                files.execute(() -> finish(download.file));
                break;
            case "fail":
                // The page could not read its file.
                failed(id, download);
                break;
            default:
                break;
        }
    }

    /**
     * Tells the page whether the app may notify: "granted", "denied", or "default" while the person was not asked.
     * `asked` is for the answer to the page's own question. UI thread.
     */
    void tellNotifications(String permission, boolean asked) {
        if (page == null) return;
        try {
            page.postMessage(
                new JSONObject().put("type", "notifications").put("permission", permission).put("asked", asked).toString()
            );
        } catch (JSONException ignored) {
            // A string and a boolean always make JSON.
        }
    }

    /** Tells the page which icons the app has and which one is the person's (Settings > Appearance). UI thread. */
    private void tellIcon() {
        try {
            page.postMessage(AppIcon.state(host.getContext()).toString());
        } catch (JSONException ignored) {
            // Strings always make JSON.
        }
    }

    /** Tells the page something, about the download `id` unless that is null. UI thread. */
    void tell(String type, String id) {
        if (page == null) return;
        try {
            page.postMessage(new JSONObject().put("type", type).put("id", id).toString());
        } catch (JSONException ignored) {
            // Strings always make JSON.
        }
    }

    /** Asks the page for a download's next piece, and gives the save up when none comes in time. UI thread. */
    private void askForPiece(String id, Download download) {
        int turn = ++download.turn;
        tell("next", id);
        waitForPiece(id, download, turn, ANSWER_MS / 1000);
    }

    /**
     * Gives the save up when the page sends nothing for 30 seconds of the app running. The wait counts them one at a
     * time and leaves out a second whose count ran more than a second late: Android freezes an app in the background,
     * page included, and that count then runs only when the app thaws. A single 30-second deadline would come due as
     * soon as the app thawed.
     */
    private void waitForPiece(String id, Download download, int turn, long seconds) {
        long due = SystemClock.uptimeMillis() + 1000;
        main.postAtTime(
            () -> {
                if (downloads.get(id) != download || download.turn != turn) return;
                long left = SystemClock.uptimeMillis() - due > 1000 ? seconds : seconds - 1;
                if (left > 0) {
                    waitForPiece(id, download, turn, left);
                    return;
                }
                Log.w(TAG, "Gave up a save: the Engine page sent nothing for 30 seconds");
                failed(id, download);
            },
            due
        );
    }

    // Downloads the web view reports

    /** The web view's DownloadListener. UI thread. */
    void onDownloadStart(String url, String userAgent, String contentDisposition, String mimeType, long contentLength) {
        if (!fromEngine(url, origin)) {
            Log.i(TAG, "Refused a download from another site");
            return;
        }
        if (page == null) {
            Log.i(TAG, "Refused a download: no Engine page to ask");
            return;
        }
        String id = UUID.randomUUID().toString();
        downloads.put(id, new Download(url, userAgent));
        try {
            page.postMessage(new JSONObject().put("type", "save").put("id", id).put("url", url).toString());
        } catch (JSONException ignored) {
            // A string and a string always make JSON.
        }
        // A page that never answers does not hold the download; one that answered may still wait for the storage prompt.
        main.postDelayed(
            () -> {
                Download waiting = downloads.get(id);
                if (waiting != null && waiting.name == null) downloads.remove(id);
            },
            ANSWER_MS
        );
    }

    /**
     * Whether a download's address belongs to the Engine: an http(s) address or the blob: address of a page on its
     * origin, or a data: address, which the page that holds it vouches for (the app asks the main frame).
     */
    static boolean fromEngine(String url, String engine) {
        if (url == null || engine == null) return false;
        if (url.startsWith("data:")) return true;
        Uri address = Uri.parse(url.startsWith("blob:") ? url.substring("blob:".length()) : url);
        String scheme = address.getScheme();
        return ("http".equalsIgnoreCase(scheme) || "https".equalsIgnoreCase(scheme)) && HostPlugin.sameOrigin(address, engine);
    }

    private void openForPieces(String id, Download download) {
        withStorage(
            () ->
                files.execute(() -> {
                    try {
                        SavedFile file = SavedFile.create(host.getContext(), SavedFile.safeName(download.name));
                        main.post(() -> {
                            if (downloads.get(id) != download) {
                                files.execute(() -> file.abort(host.getContext()));
                                return;
                            }
                            download.file = file;
                            askForPiece(id, download);
                        });
                    } catch (IOException e) {
                        main.post(() -> failed(id, download));
                    }
                }),
            () -> {
                downloads.remove(id);
                tell("stop", id);
            }
        );
    }

    private void failed(String id, Download download) {
        downloads.remove(id);
        tell("stop", id);
        abort(download);
        showFailed(download.file == null ? SavedFile.safeName(download.name) : download.file.name);
    }

    private void abort(Download download) {
        SavedFile file = download.file;
        if (file != null) files.execute(() -> file.abort(host.getContext()));
    }

    /** Requests an http(s) download on the Engine's origin with the web view's cookies, and saves the answer. */
    private void fetch(Download download) {
        try {
            HttpURLConnection connection = request(download.url, null, download.userAgent);
            int status = connection.getResponseCode();
            keepCookies(download.url, connection);
            if (status != 200) {
                connection.disconnect();
                throw new IOException("HTTP " + status);
            }
            save(connection, nameFor(download.name, download.url, connection));
        } catch (IOException e) {
            String name = SavedFile.safeName(download.name.isEmpty() ? URLUtil.guessFileName(download.url, null, null) : download.name);
            main.post(() -> showFailed(name));
        }
    }

    /** Writes an answer's body to a new file in Downloads, then tells the user. Any thread but the UI's. */
    private void save(HttpURLConnection connection, String name) {
        SavedFile file = null;
        try (InputStream body = connection.getInputStream()) {
            file = SavedFile.create(host.getContext(), name);
            file.copy(body);
            finish(file);
        } catch (IOException e) {
            if (file != null) file.abort(host.getContext());
            main.post(() -> showFailed(name));
        } finally {
            connection.disconnect();
        }
    }

    private void finish(SavedFile file) {
        try {
            file.finish(host.getContext(), done -> main.post(() -> showSaved(done)));
        } catch (IOException e) {
            file.abort(host.getContext());
            main.post(() -> showFailed(file.name));
        }
    }

    /** The page's name for the file, else the server's (Content-Disposition), else one made from the address. */
    private static String nameFor(String pageName, String url, HttpURLConnection connection) {
        String name = pageName.isEmpty()
            ? URLUtil.guessFileName(url, connection.getHeaderField("Content-Disposition"), connection.getContentType())
            : pageName;
        return SavedFile.safeName(name);
    }

    /**
     * Runs a save once the app may write to Downloads: at once on Android 10 and later, after asking on 8 and 9. When
     * the user says no, tells them why and runs refused (if any). UI thread.
     */
    private void withStorage(Runnable save, Runnable refused) {
        host.askForStorage(granted -> {
            if (granted) {
                save.run();
                return;
            }
            Toast.makeText(host.getContext(), R.string.save_needs_storage, Toast.LENGTH_LONG).show();
            if (refused != null) refused.run();
        });
    }

    // Page loads under /api/ in the main frame

    /**
     * Requests a main-frame GET under /api/ on the Engine's origin for the web view, once. A file it answers with
     * (Content-Disposition: attachment) is saved and the page stays; any other answer goes to the web view. A redirect
     * or a sign-in challenge goes back to the web view, which asks again with its own rules and dialog. Returns null
     * when the web view should make the request itself. Runs on the web view's network thread.
     */
    WebResourceResponse intercept(WebResourceRequest request) {
        Uri url = request.getUrl();
        String path = url.getPath();
        boolean mine =
            request.isForMainFrame() &&
            "GET".equalsIgnoreCase(request.getMethod()) &&
            HostPlugin.sameOrigin(url, origin) &&
            path != null &&
            path.startsWith("/api/");
        if (!mine) return null;
        String address = url.toString();
        HttpURLConnection connection;
        int status;
        try {
            connection = request(address, request.getRequestHeaders(), null);
            status = connection.getResponseCode();
        } catch (IOException e) {
            return null;
        }
        keepCookies(address, connection);
        if (status == 401 || status == 407 || (status >= 300 && status < 400)) {
            connection.disconnect();
            return null;
        }
        String disposition = connection.getHeaderField("Content-Disposition");
        if (status == 200 && disposition != null && disposition.trim().toLowerCase(Locale.ROOT).startsWith("attachment")) {
            String name = nameFor("", address, connection);
            main.post(() ->
                withStorage(() -> requests.execute(() -> save(connection, name)), () -> requests.execute(connection::disconnect))
            );
            // No content: the web view ends the page load and keeps the page that started it.
            return new WebResourceResponse("text/plain", "utf-8", 204, "No Content", null, new ByteArrayInputStream(new byte[0]));
        }
        return passOn(connection, status);
    }

    private static WebResourceResponse passOn(HttpURLConnection connection, int status) {
        String type = connection.getContentType();
        String mime = type == null ? "application/octet-stream" : type.split(";")[0].trim();
        String charset = null;
        if (type != null) {
            for (String part : type.split(";")) {
                String[] pair = part.trim().split("=", 2);
                if (pair.length == 2 && pair[0].equalsIgnoreCase("charset")) charset = pair[1].replace("\"", "");
            }
        }
        Map<String, String> headers = new HashMap<>();
        for (Map.Entry<String, List<String>> header : connection.getHeaderFields().entrySet()) {
            if (header.getKey() != null && !header.getKey().equalsIgnoreCase("Set-Cookie")) {
                headers.put(header.getKey(), String.join(", ", header.getValue()));
            }
        }
        String reason = null;
        InputStream body = status >= 400 ? connection.getErrorStream() : null;
        try {
            // Both were read with the status line, so neither waits for the network.
            reason = connection.getResponseMessage();
            if (status < 400) body = connection.getInputStream();
        } catch (IOException e) {
            body = null;
        }
        if (body == null) body = new ByteArrayInputStream(new byte[0]);
        return new WebResourceResponse(mime, charset, status, reason == null || reason.isEmpty() ? "OK" : reason, headers, body);
    }

    // The app's own requests to the Engine

    /** A GET to the Engine with the web view's cookies and sign-in. It follows no redirect, which could take them elsewhere. */
    private HttpURLConnection request(String url, Map<String, String> headers, String userAgent) throws IOException {
        URL address = new URL(url);
        // The interface's own server is on this phone and its cookie is a secret: no proxy of the network's sees either.
        boolean toInterface = HostPlugin.sameOrigin(Uri.parse(url), InterfaceServer.openedAt());
        URLConnection opened = toInterface ? address.openConnection(Proxy.NO_PROXY) : address.openConnection();
        HttpURLConnection connection = (HttpURLConnection) opened;
        connection.setInstanceFollowRedirects(false);
        connection.setConnectTimeout(15_000);
        connection.setReadTimeout(60_000);
        connection.setUseCaches(false);
        if (headers != null) {
            for (Map.Entry<String, String> header : headers.entrySet()) connection.setRequestProperty(header.getKey(), header.getValue());
        }
        if (userAgent != null) connection.setRequestProperty("User-Agent", userAgent);
        String cookies = CookieManager.getInstance().getCookie(url);
        // A save that another Engine at 127.0.0.1 started may get here as the interface opens, and the store hands the
        // interface's secret to every port.
        if (cookies != null && !toInterface) cookies = InterfaceServer.withoutSecret(cookies);
        if (cookies != null) connection.setRequestProperty("Cookie", cookies);
        String[] credentials = signIn;
        if (credentials != null && credentials[0].equalsIgnoreCase(Uri.parse(url).getHost())) {
            byte[] pair = (credentials[1] + ":" + credentials[2]).getBytes(StandardCharsets.UTF_8);
            connection.setRequestProperty("Authorization", "Basic " + Base64.encodeToString(pair, Base64.NO_WRAP));
        }
        // The body goes to a file or to the web view as it is.
        connection.setRequestProperty("Accept-Encoding", "identity");
        return connection;
    }

    /** Cookies the Engine set on the app's own request go to the web view's store, as if it had made the request. */
    private static void keepCookies(String url, HttpURLConnection connection) {
        for (Map.Entry<String, List<String>> header : connection.getHeaderFields().entrySet()) {
            if (!"Set-Cookie".equalsIgnoreCase(header.getKey())) continue;
            for (String cookie : header.getValue()) CookieManager.getInstance().setCookie(url, cookie);
        }
    }

    // What the user sees

    private void showSaved(SavedFile file) {
        Activity activity = host.getActivity();
        if (activity.isFinishing() || activity.isDestroyed()) {
            Toast.makeText(host.getContext(), host.getContext().getString(R.string.saved_message, file.name), Toast.LENGTH_LONG).show();
            return;
        }
        new AlertDialog.Builder(activity)
            .setMessage(activity.getString(R.string.saved_message, file.name))
            .setPositiveButton(R.string.saved_open, (dialog, which) -> open(activity, file))
            .setNegativeButton(R.string.saved_close, null)
            .show();
    }

    private void showFailed(String name) {
        Context context = host.getContext();
        Toast.makeText(context, context.getString(R.string.save_failed, name), Toast.LENGTH_LONG).show();
    }

    /** Opens a saved file in an app that shows its type, or the Downloads app when none does. */
    private static void open(Activity activity, SavedFile file) {
        try {
            if (file.uri == null) throw new ActivityNotFoundException();
            Intent view = new Intent(Intent.ACTION_VIEW).setDataAndType(file.uri, file.mime);
            activity.startActivity(view.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION));
        } catch (ActivityNotFoundException e) {
            try {
                activity.startActivity(new Intent(DownloadManager.ACTION_VIEW_DOWNLOADS));
            } catch (ActivityNotFoundException ignored) {
                // No app shows downloads: Open does nothing.
            }
        }
    }

}
