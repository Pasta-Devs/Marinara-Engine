package net.marinaraengine.app;

import android.content.Context;
import android.net.Uri;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.InetAddress;
import java.net.UnknownHostException;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Iterator;
import java.util.Locale;
import java.util.Map;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * What Capacitor's web view gets while it shows the Engine's interface on this phone's own core (#11270): the
 * interface's own files from the APK (assets/client/, the client build; mobile/build-client.mjs), the page around
 * YouTube's player, and a refusal for every other address on this device.
 *
 * <p>Its files. The web view opens at most six connections to one server, and the client's start asks for over a hundred
 * script files, so its first API requests would wait behind them. Answered here they need no connection, and
 * InterfaceServer has only /api/ to carry. The rules are the computer's (platform/client-static-config.ts): the same
 * headers (assets/client-headers.json, written from the server's code), index.html for a page that is no file, and a 404
 * for a script that is gone. sw.js is not in the APK, so no service worker is registered: these files are on the phone.
 *
 * <p>Other addresses on this device. The interface's secret is a cookie, and a cookie belongs to 127.0.0.1 whatever the
 * port, so a request to another port there would hand it to whatever app listens on it. Every request of the web view,
 * its frames and its service workers for a loopback address other than the interface's own origin gets a 403 and never
 * leaves the app. A redirect and a WebSocket do not come through here; the content security policy that these files and
 * the core's answers carry stops both (phoneSecurityHeadersHook in the server's security-headers.ts).
 *
 * <p>YouTube's player. YouTube wants to hear from an app which one it is: the Referer of its player must be an https
 * address made from the app's id. A page's requests name the page, so the player stands in a page of its own at that
 * address (res/raw/youtube_player.html), in a frame of the interface. Nothing else loads from there, no request to that
 * address leaves the app, and every other request of the interface names what it named before.
 */
final class InterfaceFiles {

    private static final String FOLDER = "client/";
    private static final String HEADERS = "client-headers.json";
    private static final Map<String, String> TYPES = new HashMap<>();

    static {
        TYPES.put("html", "text/html");
        TYPES.put("js", "text/javascript");
        TYPES.put("css", "text/css");
        TYPES.put("json", "application/json");
        TYPES.put("md", "text/markdown");
        TYPES.put("svg", "image/svg+xml");
        TYPES.put("webp", "image/webp");
        TYPES.put("png", "image/png");
        TYPES.put("jpg", "image/jpeg");
        TYPES.put("gif", "image/gif");
        TYPES.put("mp4", "video/mp4");
        TYPES.put("woff", "font/woff");
        TYPES.put("woff2", "font/woff2");
        TYPES.put("wasm", "application/wasm");
    }

    private final Context context;
    /** The APK's own interface, or a release channel's bundle (ChannelBundles). */
    private final EngineFiles source;
    private final String origin;
    /** The app's own address, made from its id, such as https://net.marinaraengine.app. */
    private final String app;
    /** What the Engine sends with every answer. */
    private final Map<String, String> common = new HashMap<>();

    /** @param origin the interface's origin, InterfaceServer's */
    InterfaceFiles(Context context, String origin, EngineFiles source) throws IOException {
        this.context = context;
        this.source = source;
        this.origin = origin;
        app = "https://" + context.getPackageName();
        try (InputStream in = source.open(HEADERS)) {
            ByteArrayOutputStream text = new ByteArrayOutputStream();
            byte[] buffer = new byte[4096];
            for (int read; (read = in.read(buffer)) != -1;) text.write(buffer, 0, read);
            JSONObject headers = new JSONObject(new String(text.toByteArray(), StandardCharsets.UTF_8));
            for (Iterator<String> names = headers.keys(); names.hasNext();) {
                String name = names.next();
                common.put(name, headers.getString(name));
            }
        } catch (JSONException e) {
            throw new IOException(e);
        }
    }

    /** The answer to a request of the web view, or null when it goes on: to InterfaceServer, or out to the web. */
    WebResourceResponse answer(WebResourceRequest request) {
        Uri url = request.getUrl();
        if (HostPlugin.sameOrigin(url, app)) return "/embed/".equals(url.getPath()) ? player() : refused();
        if (!HostPlugin.sameOrigin(url, origin)) return onThisDevice(url.getHost()) ? refused() : null;
        String path = url.getPath() == null ? "/" : url.getPath();
        String method = request.getMethod();
        if (path.equals("/api") || path.startsWith("/api/") || !(method.equals("GET") || method.equals("HEAD"))) return null;
        String name = CoreView.assetPath(path);
        InputStream in = name == null ? null : open(name);
        // Only a page falls back to index.html; a script or a picture that is not there must stay a 404.
        if (in == null && request.isForMainFrame() && !path.startsWith("/assets/")) in = open(name = "index.html");
        Map<String, String> headers = new HashMap<>(common);
        if (in == null) {
            headers.put("Cache-Control", "no-store");
            return new WebResourceResponse("application/json", "utf-8", 404, "Not Found", headers, text("{\"error\":\"Not Found\"}"));
        }
        // Vite names every file in assets/ after its content.
        if (name.startsWith("assets/")) headers.put("Cache-Control", "public, max-age=31536000, immutable");
        else if (name.endsWith(".html") || name.endsWith(".json")) headers.put("Cache-Control", "no-store");
        String extension = name.substring(name.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT);
        String type = TYPES.containsKey(extension) ? TYPES.get(extension) : "application/octet-stream";
        boolean textual = type.startsWith("text/") || type.equals("application/json");
        if (method.equals("HEAD")) {
            try {
                in.close();
            } catch (IOException ignored) {
                // Nothing was read from it.
            }
            in = text("");
        }
        return new WebResourceResponse(type, textual ? "utf-8" : null, 200, "OK", headers, in);
    }

    /** The page around YouTube's player, for a frame of the interface and nobody else. */
    private WebResourceResponse player() {
        Map<String, String> headers = new HashMap<>();
        headers.put("Cache-Control", "no-store");
        headers.put(
            "Content-Security-Policy",
            "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; frame-src https://www.youtube.com; " +
                "base-uri 'none'; form-action 'none'; frame-ancestors " +
                origin
        );
        InputStream page = context.getResources().openRawResource(R.raw.youtube_player);
        return new WebResourceResponse("text/html", "utf-8", 200, "OK", headers, page);
    }

    private InputStream open(String name) {
        try {
            return source.open(FOLDER + name);
        } catch (IOException e) {
            return null;
        }
    }

    /** Whether a URL's host is this device itself: a loopback address in any form, the unspecified one, or localhost. */
    static boolean onThisDevice(String host) {
        if (host == null) return false;
        String name = host.toLowerCase(Locale.ROOT).replaceAll("^\\[|\\]$|\\.$", "");
        if (name.equals("localhost") || name.endsWith(".localhost")) return true;
        // Only an address is read, never a name looked up. The web view writes 127.1 and the like out in full.
        if (!name.matches("[0-9.]+|[0-9a-f:.]*:[0-9a-f:.]*")) return false;
        try {
            InetAddress address = InetAddress.getByName(name);
            return address.isLoopbackAddress() || address.isAnyLocalAddress();
        } catch (UnknownHostException e) {
            return false;
        }
    }

    private static WebResourceResponse refused() {
        Map<String, String> headers = new HashMap<>();
        headers.put("Cache-Control", "no-store");
        return new WebResourceResponse("text/plain", "utf-8", 403, "Forbidden", headers, text(""));
    }

    private static InputStream text(String text) {
        return new ByteArrayInputStream(text.getBytes(StandardCharsets.UTF_8));
    }
}
