package net.marinaraengine.app;

import android.annotation.SuppressLint;
import android.net.Uri;
import android.view.ViewGroup;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Debug builds only (src/debug/): a web view of its own for the measurement of a loopback socket, through CoreDriver
 * (mobile/scripts/emulator-sockets.mjs). It is set up as CoreView's is, at the core's origin and under Capacitor's web
 * view, and may load from the network when the script says so. CoreView itself is not touched, and this page has none of
 * its channels. Its one page is a script that the driver hands over; every other request gets a 403 here, as the core's
 * would, but for the probe's own server (SocketProbeServer).
 */
final class SocketProbe {

    private static SocketProbeServer server;
    private static WebView view;
    /** The page's script, and the policy its page and script go out with, or null for none. */
    private static volatile String script;
    private static volatile String policy;
    /** What shouldInterceptRequest was asked for since "seen" last read it. Guarded by itself. */
    private static final List<String> asked = new ArrayList<>();

    private SocketProbe() {}

    /**
     * {"do":"start","script"} opens the server and the web view, and answers the ports, the secret and the policy. {"do":"load",
     * "policy":bool,"block":bool} loads the page anew: with the core page's policy and the server's address in its
     * connect-src, or with none, and with setBlockNetworkLoads(block). {"do":"seen"} answers what asked meanwhile.
     * {"do":"stop"} closes both. UI thread.
     */
    static JSONObject command(MainActivity activity, JSONObject command) throws IOException, JSONException {
        String what = command.getString("do");
        if (what.equals("start")) {
            stop();
            server = new SocketProbeServer(CoreView.ORIGIN);
            script = command.getString("script");
            make(activity);
        }
        JSONObject answer = new JSONObject();
        if (what.equals("stop")) {
            stop();
        } else if (what.equals("seen")) {
            synchronized (asked) {
                answer.put("app", new JSONArray(asked));
                asked.clear();
            }
            answer.put("server", new JSONArray(server.asked()));
        } else {
            String address = SocketProbeServer.HOST + ":" + server.port;
            String widened = CoreView.pagePolicy(activity).replace("connect-src 'self'", "connect-src 'self' ws://" + address + " http://" + address);
            policy = command.optBoolean("policy") ? widened : null;
            view.getSettings().setBlockNetworkLoads(command.optBoolean("block"));
            view.loadUrl(CoreView.ORIGIN + "/socket-probe");
            answer.put("port", server.port).put("otherPort", server.otherPort).put("secret", server.secret).put("policy", widened);
        }
        return answer;
    }

    private static void stop() throws IOException {
        if (server != null) server.close();
        server = null;
        release();
    }

    private static void release() {
        if (view == null) return;
        if (view.getParent() instanceof ViewGroup) ((ViewGroup) view.getParent()).removeView(view);
        view.destroy();
        view = null;
    }

    @SuppressLint("SetJavaScriptEnabled")
    private static void make(MainActivity activity) {
        view = new WebView(activity);
        WebSettings settings = view.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setDomStorageEnabled(false);
        settings.setCacheMode(WebSettings.LOAD_NO_CACHE);
        view.setFocusable(false);
        view.setWebViewClient(new Client(activity));
        WebView above = activity.getBridge().getWebView();
        ViewGroup parent = (ViewGroup) above.getParent();
        parent.addView(view, parent.indexOfChild(above), new ViewGroup.LayoutParams(1, 1));
    }

    private static final class Client extends WebViewClient {

        private final MainActivity activity;

        Client(MainActivity activity) {
            this.activity = activity;
        }

        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri url = request.getUrl();
            SocketProbeServer running = server;
            boolean own = running != null && HostPlugin.sameOrigin(url, "http://" + SocketProbeServer.HOST + ":" + running.port);
            boolean page = HostPlugin.sameOrigin(url, CoreView.ORIGIN);
            // The measurement's own requests, hundreds of them, are not listed.
            if (!own || url.getQueryParameter("as") != null) {
                String address = running == null ? url.toString() : url.toString().replace("/" + running.secret, "");
                synchronized (asked) {
                    asked.add(request.getMethod() + " " + address);
                }
            }
            if (own) return null;
            if (!page) return answer(403, "Forbidden", "text/plain", "");
            if (url.getPath().equals("/probe.mjs")) return answer(200, "OK", "text/javascript", script);
            return answer(200, "OK", "text/html", "<!doctype html><title>Socket probe</title><script type=\"module\" src=\"/probe.mjs\"></script>");
        }

        private WebResourceResponse answer(int status, String reason, String type, String text) {
            Map<String, String> headers = new HashMap<>();
            headers.put("Cache-Control", "no-store");
            // So the page can tell the app's refusal from the web view's.
            headers.put("Access-Control-Allow-Origin", "*");
            if (policy != null) headers.put("Content-Security-Policy", policy);
            return new WebResourceResponse(type, "utf-8", status, reason, headers, new ByteArrayInputStream(text.getBytes(StandardCharsets.UTF_8)));
        }

        @Override
        public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
            release();
            return activity.rendererGone(view);
        }
    }
}
