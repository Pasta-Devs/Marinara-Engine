package net.marinaraengine.app.relayspike;

import android.content.Intent;
import android.content.pm.PackageInfo;
import android.os.Build;
import android.os.Bundle;
import android.os.Process;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.CookieManager;
import android.net.Uri;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import androidx.webkit.WebViewCompat;
import com.getcapacitor.BridgeActivity;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import net.marinaraengine.app.HostHttpPlugin;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * MEASUREMENT ONLY (relay spike, #11270; not for merge). A debug build's second entry point, never the launcher's:
 *
 * <pre>adb shell am start -n net.marinaraengine.app/.relayspike.RelaySpikeActivity --es mode A|B|D [--es backend
 * made|engine] [--ez hold true] [--es url http://...] [--ei port N] [--es stream block|plain]</pre>
 *
 * <p>Capacitor's web view shows the stand-in core page at https://localhost/relay-spike/core.html, where the app's
 * plugins answer. A plain android.webkit.WebView with no bridge and none of the app's channels lies over it and shows
 * the interface: through relay A (interception), relay B (a loopback server) or, for comparison, D (a page loaded
 * directly from the network, as the client app shows a remote Engine today).
 */
public class RelaySpikeActivity extends BridgeActivity implements CoreLink.Host {

    private final long createdAt = System.currentTimeMillis();
    private String mode;
    private String backend;
    private boolean hold;
    private WebView ui;
    private CoreLink link;
    private InterceptRelay intercept;
    private LoopbackRelay loopback;
    private String uiOrigin;
    private String directUrl;
    private volatile long coreReadyAt;
    private volatile long uiLoadAt;
    private volatile boolean cookieSet;
    private boolean loaded;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(HostHttpPlugin.class);
        super.onCreate(savedInstanceState);
        Intent intent = getIntent();
        mode = or(intent.getStringExtra("mode"), "A");
        backend = or(intent.getStringExtra("backend"), "made");
        hold = intent.getBooleanExtra("hold", false);
        WebView core = bridge.getWebView();
        link = new CoreLink(core, bridge.getLocalUrl(), this);

        ui = new WebView(this);
        WebSettings settings = ui.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        ui.setWebChromeClient(new WebChromeClient());
        ui.setDownloadListener((url, agent, disposition, mime, length) ->
            link.event(CoreLink.json("download").put("url", url).put("disposition", String.valueOf(disposition)).put("mime", String.valueOf(mime)))
        );
        ViewGroup root = findViewById(android.R.id.content);
        root.addView(ui, new ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        if (mode.equals("A")) {
            intercept = new InterceptRelay(ui, bridge, link, asset("public/relay-spike/shim.js"), or(intent.getStringExtra("stream"), "block"));
            uiOrigin = InterceptRelay.ORIGIN;
            cookieSet = true;
        } else if (mode.equals("B")) {
            loopback = new LoopbackRelay(link);
            int port;
            try {
                port = loopback.start(intent.getIntExtra("port", LoopbackRelay.FIXED_PORT));
            } catch (IOException e) {
                throw new IllegalStateException(e);
            }
            uiOrigin = "http://127.0.0.1:" + port;
            // With guard, the interface's web view refuses every other loopback port, so no other app's server there
            // ever gets the secret cookie (cookies are not kept apart by port).
            ui.setWebViewClient(new PlainClient(intent.getBooleanExtra("guard", false) ? port : 0, link));
            // The launch's secret, in the web view's cookie jar before the interface's first request.
            CookieManager.getInstance()
                .setCookie(uiOrigin, LoopbackRelay.COOKIE + "=" + loopback.secret + "; Path=/; HttpOnly; SameSite=Strict", ok -> {
                    cookieSet = true;
                    maybeLoad();
                });
        } else {
            directUrl = or(intent.getStringExtra("url"), "http://10.0.2.2:7860/");
            uiOrigin = directUrl;
            ui.setWebViewClient(new PlainClient(0, link));
            cookieSet = true;
        }
        // With hold, the driver attaches to the interface before its first load and starts it with the load command.
        if (hold) ui.loadUrl("about:blank");
        core.loadUrl(bridge.getLocalUrl() + "/relay-spike/core.html?mode=" + mode + "&backend=" + backend);
    }

    /** A page of another origin for the measurement's frames, https://other.localhost/frame, answered here. */
    static WebResourceResponse otherOrigin(Uri url) {
        if (!"other.localhost".equals(url.getHost())) return null;
        byte[] page = "<!doctype html><meta charset=utf-8><title>other origin</title><p>A frame of another origin</p>".getBytes(StandardCharsets.UTF_8);
        return new WebResourceResponse("text/html", "utf-8", 200, "OK", new java.util.HashMap<>(), new java.io.ByteArrayInputStream(page));
    }

    /** B's and D's web view client: the other-origin frame, and with a guard port, no other loopback port. */
    private static final class PlainClient extends WebViewClient {

        private final int guardPort;
        private final CoreLink link;

        PlainClient(int guardPort, CoreLink link) {
            this.guardPort = guardPort;
            this.link = link;
        }

        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri url = request.getUrl();
            String host = url.getHost() == null ? "" : url.getHost().toLowerCase(java.util.Locale.ROOT);
            boolean loopback =
                host.equals("127.0.0.1") || host.equals("localhost") || host.endsWith(".localhost") || host.equals("[::1]") || host.equals("::1");
            if (guardPort != 0 && loopback && url.getPort() != guardPort && !host.equals("other.localhost")) {
                link.event(CoreLink.json("guardRefused").put("url", url.toString()));
                return new WebResourceResponse("text/plain", "utf-8", 403, "Forbidden", new java.util.HashMap<>(), new java.io.ByteArrayInputStream(new byte[0]));
            }
            return otherOrigin(url);
        }
    }

    @Override
    public void onPause() {
        super.onPause();
        // As the client app does (HostPlugin): cookies to disk before Android may stop the app.
        CookieManager.getInstance().flush();
    }

    @Override
    public void onCoreReady() {
        coreReadyAt = System.currentTimeMillis();
        runOnUiThread(this::maybeLoad);
    }

    private void maybeLoad() {
        if (hold || loaded || !cookieSet || coreReadyAt == 0) return;
        loadUi();
    }

    private void loadUi() {
        loaded = true;
        uiLoadAt = System.currentTimeMillis();
        ui.loadUrl(directUrl != null ? directUrl : uiOrigin + "/");
    }

    @Override
    public JSONObject onCommand(JSONObject command) throws JSONException {
        String name = command.optString("cmd");
        JSONObject result = new JSONObject();
        switch (name) {
            case "load":
                runOnUiThread(() -> {
                    if (!loaded) loadUi();
                });
                break;
            case "coreView":
                setVisibility(bridge.getWebView(), command.optString("v"));
                break;
            case "uiView":
                setVisibility(ui, command.optString("v"));
                break;
            case "stream":
                if (intercept != null) intercept.streamVariant = command.optString("v", "block");
                break;
            case "stopServer":
                if (loopback != null) loopback.stop();
                break;
            default:
                break;
        }
        result.put("mode", mode);
        result.put("backend", backend);
        result.put("uiOrigin", uiOrigin);
        result.put("port", loopback == null ? 0 : loopback.port);
        result.put("taken", new org.json.JSONArray(loopback == null ? java.util.Collections.emptyList() : loopback.taken));
        result.put("createdAt", createdAt);
        result.put("coreReadyAt", coreReadyAt);
        result.put("uiLoadAt", uiLoadAt);
        result.put("pid", Process.myPid());
        result.put("sdk", Build.VERSION.SDK_INT);
        result.put("release", Build.VERSION.RELEASE);
        PackageInfo webView = WebViewCompat.getCurrentWebViewPackage(this);
        result.put("webView", webView == null ? "?" : webView.packageName + " " + webView.versionName);
        result.put("stream", intercept == null ? "" : intercept.streamVariant);
        result.put("guard", getIntent().getBooleanExtra("guard", false));
        result.put("coreVisibility", bridge.getWebView().getVisibility());
        return result;
    }

    private void setVisibility(View view, String how) {
        int visibility = how.equals("gone") ? View.GONE : how.equals("invisible") ? View.INVISIBLE : View.VISIBLE;
        runOnUiThread(() -> view.setVisibility(visibility));
    }

    private String asset(String path) {
        try (InputStream in = getAssets().open(path)) {
            ByteArrayOutputStream text = new ByteArrayOutputStream();
            byte[] buffer = new byte[8192];
            for (int read; (read = in.read(buffer)) != -1; ) text.write(buffer, 0, read);
            return text.toString(StandardCharsets.UTF_8.name());
        } catch (IOException e) {
            throw new IllegalStateException(e);
        }
    }

    private static String or(String value, String fallback) {
        return value == null || value.isEmpty() ? fallback : value;
    }
}
