package net.marinaraengine.app;

import android.Manifest;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.net.Uri;
import android.net.http.SslError;
import android.os.Build;
import android.provider.Settings;
import android.view.View;
import android.view.Window;
import android.webkit.CookieManager;
import android.webkit.HttpAuthHandler;
import android.webkit.PermissionRequest;
import android.webkit.ServiceWorkerClient;
import android.webkit.ServiceWorkerController;
import android.webkit.SslErrorHandler;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.webkit.WebViewDatabase;
import android.widget.CheckBox;
import android.widget.EditText;
import androidx.activity.OnBackPressedCallback;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.appcompat.app.AlertDialog;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.content.ContextCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;
import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeWebChromeClient;
import com.getcapacitor.BridgeWebViewClient;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.net.HttpURLConnection;
import java.net.SocketTimeoutException;
import java.net.URL;
import java.net.UnknownHostException;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.function.Consumer;
import javax.net.ssl.SSLException;

/**
 * The Engine the app shows, and the connect screen's native half.
 *
 * <p>Capacitor's bridge serves only the app's own origin (https://localhost), where the connect screen runs. The app's
 * capacitor.config.json names no server.url and no allowNavigation, so Bridge.setAllowedOriginRules gives the bridge
 * script and its message listener to that origin alone. The chosen Engine loads into the same web view without the
 * bridge. The web view's pages stay on those two origins: any other page opens in the system browser. The Engine's page
 * gets one narrow channel of its own instead (EngineChannel): saving the files it downloads, and its colors for the
 * system bars. Its microphone requests over https go to Android's permission dialog when they come. The camera is the
 * connect screen's alone, for its scanner.
 *
 * <p>The Engine can also be the one on this phone (openInterface()): its interface at InterfaceServer's address on
 * 127.0.0.1, with its files from the APK (InterfaceFiles). Everything above then holds for that origin in place of the
 * saved Engine's, with the microphone too, and the web view reaches no other address on this device. The connect
 * screen's startOnPhone() is the one way a release build starts it (scripts/check-android-release.mjs reads that out of
 * the build); a debug build's CoreEntry is another.
 */
@CapacitorPlugin(name = "Host")
public class HostPlugin extends Plugin {

    /** The launcher shortcut's action (res/xml/shortcuts.xml): show the connect screen. */
    static final String ACTION_CHANGE_SERVER = "net.marinaraengine.app.CHANGE_SERVER";

    /**
     * The scheme of the link that the Engine's page asks for the connect screen with (Settings > Advanced). Android does
     * not know it: engine_page.js reads the tap and tells the app over the channel, and the web view opens no such link.
     */
    private static final String PAGE_SCHEME = "marinara-engine-app";

    private static final String BLANK = "about:blank";
    private static final String PREFERENCES = "host";
    private static final String ADDRESS = "address";
    /** Whether the Engine chosen last, which had answered, is the one on this phone. The address stays beside it. */
    private static final String PHONE = "phone";
    private static final int TIMEOUT_MS = 8000;
    private static final int MAX_REDIRECTS = 3;

    /** The saved Engine origin, such as http://192.168.1.50:7860, or null before the first connection. */
    private volatile String saved;
    /** Whether the connect screen opens the saved Engine without waiting for a tap. */
    private volatile boolean autoConnect;
    /** Why the connect screen is showing: an error code that mobile/connect/strings.mjs explains, or null. */
    private volatile String reason;
    /** Whether the person asked for another Engine while the one on this phone was theirs: the screen opens its box. */
    private volatile boolean change;
    /** Whether the Engine's page was asked to leave for BLANK (changeEngine()), also when the person then stayed. UI thread. */
    private boolean leaving;
    /** The same for the Engine on this phone: whether the screen starts it by itself, and why it is not running. */
    private volatile boolean autoStart;
    private volatile String phoneReason;
    private volatile String phoneDetail;
    /** Whether the web view shows, or is loading, the Engine rather than the connect screen. */
    private volatile boolean onHost;
    /** The interface's files and its origin while the web view shows the Engine on this phone's own core, or null. */
    private volatile InterfaceFiles files;
    private volatile String device;
    /** Set when the web view switches between the connect screen and the Engine: that page starts a new history. */
    private volatile boolean resetHistory;

    /** The connect screen's call that waits for the Engine on this phone to start, or null. UI thread. */
    private PluginCall starting;
    /**
     * The core that startOnPhone() started: "starting", "ready", or "failed" while its web view is still there. Null
     * when there is none. UI thread.
     */
    private String phoneCore;
    /** Which start of the core is the last, so that an earlier one's words are not taken for its. UI thread. */
    private int starts;
    /** Counts what the person picked on the connect screen: an address still being checked gives way. UI thread. */
    private int picked;
    /**
     * What the connect screen of the next activity does after the web views' renderer ended while this phone's Engine
     * ran: true starts it again, false says that it stopped, and null is for every other new activity. UI thread.
     */
    private static Boolean startAgain;

    private OnBackPressedCallback back;
    private EngineChannel channel;
    private Ask microphone;
    private Ask storage;
    private Ask localNetwork;
    private Ask camera;
    /** Whether the Engine's page is light, so the icons of the bars it draws under are dark. UI thread. */
    private boolean lightBars;
    /** Which bars SystemBars last padded the window for (1 the status bar, 2 the navigation bar); -1 before a layout. */
    private int barPadding = -1;

    @Override
    public void load() {
        saved = preferences().getString(ADDRESS, null);
        boolean onPhone = preferences().getBoolean(PHONE, false);
        autoConnect = saved != null && !onPhone && startAgain == null;
        autoStart = startAgain == null ? onPhone : startAgain;
        if (Boolean.FALSE.equals(startAgain)) phoneReason = "crashed";
        startAgain = null;
        getBridge().setWebViewClient(new HostWebViewClient(getBridge()));
        // Permission launchers must be registered while the activity is created, which is when plugins load.
        microphone = new Ask(getActivity(), Manifest.permission.RECORD_AUDIO);
        storage = new Ask(getActivity(), Manifest.permission.WRITE_EXTERNAL_STORAGE);
        localNetwork = new Ask(getActivity(), LocalNetwork.PERMISSION);
        camera = new Ask(getActivity(), Manifest.permission.CAMERA);
        channel = new EngineChannel(this, pageScript());
        if (saved != null && bridgeStaysHome()) channel.attach(saved);
        getBridge().getWebView().setDownloadListener(channel::onDownloadStart);
        watchBarPadding();
        // Capacitor sets its own chrome client after the plugins load, so this one goes on right after.
        HostChromeClient chrome = new HostChromeClient(getBridge());
        getBridge().executeOnMainThread(() -> getBridge().getWebView().setWebChromeClient(chrome));
        // Back goes through the web view's history, then leaves the app.
        back = new OnBackPressedCallback(false) {
            @Override
            public void handleOnBackPressed() {
                if (!canGoBack()) return;
                if (onHost) getBridge().getWebView().goBack();
                else getBridge().getWebView().goBackOrForward(-1);
            }
        };
        getActivity().getOnBackPressedDispatcher().addCallback(getActivity(), back);
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        if (ACTION_CHANGE_SERVER.equals(intent.getAction())) changeEngine();
    }

    @Override
    protected void handleOnPause() {
        // The Engine's sign-in cookie lasts a year: write it to disk before Android may stop the app.
        CookieManager.getInstance().flush();
        // The connect screen's scanner lets go of the camera (scan.mjs). The page is hidden only when Android stops the
        // activity, which waits for whatever opens in its place, up to 10 seconds.
        if (!onHost) getBridge().triggerDocumentJSEvent("pause");
    }

    @Override
    protected void handleOnDestroy() {
        // The core stops with the activity, and what it still says is for nobody.
        starting = null;
        starts += 1;
        // The core's requests wait for this answer, each on a thread of its own.
        localNetwork.answer(false);
    }

    @Override
    protected void handleOnConfigurationChanged(Configuration newConfig) {
        // After a rotation or a switch to dark mode the SystemBars plugin sets its configured style again, in a post on
        // the decor view. Posting twice puts the page's own style back after it.
        View decor = getActivity().getWindow().getDecorView();
        decor.post(() -> decor.post(this::applyBars));
    }

    /**
     * What the connect screen shows when it opens: the saved address, whether to open it, and why it is showing; and, in
     * "phone", the same for the Engine on this phone. connect.mjs lists the fields.
     */
    @PluginMethod
    public void state(PluginCall call) {
        JSObject state = new JSObject();
        state.put("address", saved == null ? "" : saved);
        state.put("autoConnect", autoConnect);
        if (reason != null) state.put("error", reason);
        state.put("change", change);
        JSObject phone = new JSObject();
        JSObject unsupported = unsupported();
        phone.put("autoStart", autoStart && unsupported == null);
        if (unsupported != null) phone.put("unsupported", unsupported);
        if (phoneReason != null) phone.put("error", phoneReason);
        if (phoneDetail != null) phone.put("detail", phoneDetail);
        state.put("phone", phone);
        // Once: when the screen opens again (Change server, a reload) it waits for a tap.
        autoConnect = false;
        reason = null;
        change = false;
        autoStart = false;
        phoneReason = null;
        phoneDetail = null;
        // This is the first call a new connect screen makes. Capacitor's MessageHandler hands it to this thread before
        // it keeps the new page's reply channel, so an answer sent from here at once can go to the page before, which
        // is gone, and the screen waits forever. The main thread runs this after the handler has kept the channel.
        getBridge().executeOnMainThread(() -> call.resolve(state));
    }

    /**
     * Checks that an address answers, then saves and opens it. Resolves with an error code when it does not. On Android
     * 17 the person is asked first when the address needs the local network permission, unless `launch` says that the
     * screen opens the saved address by itself: nothing is asked at a launch.
     */
    @PluginMethod
    public void connect(PluginCall call) {
        int[] pick = new int[1];
        getBridge()
            .executeOnMainThread(() -> {
                leaveStart();
                pick[0] = ++picked;
            });
        // Capacitor runs plugin methods on its own thread, so the check can wait for the network here.
        String origin = toOrigin(call.getString("address", ""));
        if (!bridgeStaysHome()) {
            finishConnect(call, pick, Check.failed("webview", 0));
        } else if (origin == null) {
            finishConnect(call, pick, Check.failed("invalid", 0));
        } else if (!LocalNetwork.blocks(getContext(), Uri.parse(origin).getHost())) {
            finishConnect(call, pick, check(origin));
        } else if (call.getBoolean("launch", false)) {
            finishConnect(call, pick, Check.failed("nearby_devices", 0));
        } else {
            getBridge()
                .executeOnMainThread(() ->
                    askForLocalNetwork(allowed ->
                        // Back to the plugins' thread for the check.
                        getBridge()
                            .execute(() -> finishConnect(call, pick, allowed ? check(origin) : Check.failed("nearby_devices", 0)))
                    )
                );
        }
    }

    /** Answers connect(), and opens the Engine when the check found one. */
    private void finishConnect(PluginCall call, int[] pick, Check check) {
        JSObject result = new JSObject();
        if (check.error != null) {
            result.put("error", check.error);
            if (check.status != 0) result.put("status", check.status);
            call.resolve(result);
            return;
        }
        call.resolve(result);
        getBridge()
            .executeOnMainThread(() -> {
                // The person picked something else while the check waited for the network.
                if (pick[0] != picked) return;
                preferences().edit().putString(ADDRESS, check.origin).remove(PHONE).apply();
                saved = check.origin;
                // A debug build's CoreEntry opened the interface on this phone's core meanwhile.
                if (device != null) return;
                // The Engine on this phone has no interface from here on: it writes its saves and stops.
                if (phoneCore != null) {
                    phoneCore = null;
                    starts += 1;
                    ((MainActivity) getActivity()).stopCore();
                }
                // An activity that ended while it showed the interface left the secret in the cookie store.
                withoutSecret(gone -> {
                    if (device != null) return;
                    if (!gone) {
                        showConnectScreen("load_failed");
                        return;
                    }
                    channel.attach(check.origin);
                    onHost = true;
                    resetHistory = true;
                    getBridge().getWebView().loadUrl(check.origin + "/");
                });
            });
    }

    /** Opens the app's page in Android's settings, where the person can allow what they refused. */
    @PluginMethod
    public void openSettings(PluginCall call) {
        Uri app = Uri.fromParts("package", getContext().getPackageName(), null);
        getActivity().startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, app));
        call.resolve();
    }

    /**
     * Starts the Engine on this phone, and shows its interface in place of the connect screen once it is ready. Resolves
     * then, or with an error code and what the core said when it does not start. A core that still runs from before
     * (Change server leaves it running) is used again. A second call while the first waits is the person's "Try again"
     * after a long wait, and starts the core anew.
     *
     * <p>In a release build nothing else starts the core or opens its server. Capacitor hands this method the calls of
     * its own origin's main frame alone, where the connect screen is.
     */
    @PluginMethod
    public void startOnPhone(PluginCall call) {
        getBridge()
            .executeOnMainThread(() -> {
                String page = getBridge().getWebView().getUrl();
                if (page == null || !sameOrigin(Uri.parse(page), getBridge().getLocalUrl())) {
                    call.reject("Only the connect screen starts the Engine on this phone");
                    return;
                }
                boolean anew = starting != null;
                leaveStart();
                picked += 1;
                starting = call;
                if (phoneCore != null && !phoneCore.equals("failed") && !anew) {
                    if (phoneCore.equals("ready")) openOnPhone();
                    return;
                }
                phoneCore = "starting";
                int start = ++starts;
                CoreView.Unsupported unsupported = ((MainActivity) getActivity()).startCore(
                    CoreView.PAGE,
                    false,
                    CoreEntry.floor(),
                    (state, why) -> {
                        if (start != starts) return;
                        // "closed" follows a stop that the app asked for, or the renderer's end (rendererGone()).
                        phoneCore = state.equals("closed") ? null : state;
                        if (state.equals("ready")) openOnPhone();
                        else if (state.equals("failed")) failedOnPhone(why);
                    }
                );
                if (unsupported != null) {
                    phoneCore = null;
                    failedOnPhone(unsupported.toString());
                }
            });
    }

    /** The core is ready: shows its interface when the connect screen still waits for it. UI thread. */
    private void openOnPhone() {
        PluginCall waiting = starting;
        if (waiting == null) return;
        try {
            ((MainActivity) getActivity()).openInterface();
        } catch (IOException e) {
            failedOnPhone(e.getMessage());
            return;
        }
        starting = null;
        preferences().edit().putBoolean(PHONE, true).apply();
        waiting.resolve(new JSObject());
    }

    /** The Engine on this phone did not start, or stopped while its interface was open. UI thread. */
    private void failedOnPhone(String why) {
        PluginCall waiting = starting;
        starting = null;
        if (waiting != null) {
            JSObject result = new JSObject();
            result.put("error", storageFull() ? "storage_full" : "start_failed");
            if (why != null) result.put("detail", why);
            waiting.resolve(result);
        } else if (onThisPhone()) {
            showConnectScreen("load_failed");
            phoneDetail = why;
        }
    }

    /** Whether the phone's storage holds too little for a first start, which writes about 30 MB. */
    private boolean storageFull() {
        return getContext().getFilesDir().getUsableSpace() < 40L << 20;
    }

    /** The connect screen no longer waits for the Engine on this phone, which goes on starting. UI thread. */
    private void leaveStart() {
        if (starting != null) starting.resolve(new JSObject());
        starting = null;
    }

    /**
     * The web views' renderer ended and the activity is about to be made again (MainActivity). When the connect screen
     * started the Engine on this phone, the next activity's does so again, or with `again` false says that it stopped
     * and waits for a tap. Returns false when it did not, and nothing changes. UI thread.
     */
    boolean rendererGone(boolean again) {
        if (starting == null && (phoneCore == null || !onThisPhone())) return false;
        startAgain = again;
        // The new activity gets this one's intent. A Change server that was answered long ago would show the screen.
        getActivity().getIntent().setAction(Intent.ACTION_MAIN);
        return true;
    }

    /**
     * Why the installed WebView cannot run the Engine on this phone, for the connect screen to say, or null when it can:
     * the app that provides it (Chrome on some phones with Android 8 and 9), its version, and the version it takes.
     */
    private JSObject unsupported() {
        CoreView.Unsupported unsupported = CoreView.unsupported(getContext(), CoreEntry.floor());
        if (unsupported == null && bridgeStaysHome()) return null;
        JSObject what = new JSObject();
        PackageInfo webView = WebViewCompat.getCurrentWebViewPackage(getContext());
        what.put("app", webView == null ? "" : webView.packageName);
        if (webView != null && webView.versionName != null) what.put("installed", webView.versionName);
        what.put("needed", String.valueOf(unsupported == null ? CoreView.WEBVIEW_FLOOR : unsupported.floor));
        return what;
    }

    /**
     * Shows the Engine's interface on this phone's own core, in place of the connect screen or another Engine. Throws
     * when the interface cannot be shown: a WebView without what the channel needs, or no port to serve it at. UI
     * thread.
     */
    void openInterface() throws IOException {
        if (!bridgeStaysHome()) throw new IOException("The installed WebView is too old for the Engine's interface");
        InterfaceServer server = InterfaceServer.open();
        InterfaceFiles own = new InterfaceFiles(getContext(), server.origin);
        reason = null;
        autoConnect = false;
        autoStart = false;
        onHost = true;
        resetHistory = true;
        files = own;
        device = server.origin;
        channel.attach(server.origin);
        // Service workers ask the web view's process-wide client, not this one's: the same refusals, then Capacitor's.
        ServiceWorkerController.getInstance().setServiceWorkerClient(
            new ServiceWorkerClient() {
                @Override
                public WebResourceResponse shouldInterceptRequest(WebResourceRequest request) {
                    WebResourceResponse answer = files == null ? null : own.answer(request);
                    return answer != null ? answer : getBridge().getLocalServer().shouldInterceptRequest(request);
                }
            }
        );
        // The secret is in the web view's store before the first request that needs it.
        CookieManager.getInstance().setCookie(server.origin + "/", server.cookie(), kept -> {
            if (!server.origin.equals(device) || !onHost) return;
            if (kept) getBridge().getWebView().loadUrl(server.origin + "/");
            else showConnectScreen("load_failed");
        });
    }

    /**
     * Shows the connect screen, with the reason it is showing (an error code) or null when the user asked for it. While
     * the Engine on this phone shows, any reason is that it stopped.
     */
    void showConnectScreen(String why) {
        leaving = false;
        leaveStart();
        boolean onPhone = onThisPhone();
        reason = onPhone ? null : why;
        phoneReason = !onPhone || why == null ? null : storageFull() ? "storage_full" : "stopped";
        phoneDetail = null;
        change = why == null && (onPhone || preferences().getBoolean(PHONE, false));
        autoConnect = false;
        autoStart = false;
        onHost = false;
        resetHistory = true;
        channel.leave();
        // The connect screen is dark.
        setLightBars(false);
        String local = getBridge().getLocalUrl() + "/";
        // The refusals of InterfaceFiles hold until the secret has gone.
        withoutSecret(gone -> {
            if (onHost) return;
            files = null;
            device = null;
            getBridge().getWebView().loadUrl(local);
        });
    }

    /**
     * The person asks for another Engine: Change server, or the link in the Engine's page. The page leaves first, as when
     * a browser goes to another one, while the app still answers it: it saves what it has not yet, and with unsaved edits
     * the web view asks whether to stay. Then nothing has changed. UI thread.
     */
    void changeEngine() {
        if (!onHost) {
            showConnectScreen(null);
            return;
        }
        leaving = true;
        getBridge().getWebView().loadUrl(BLANK);
    }

    /**
     * Whether Back has a page to go to. On the connect screen the entry before counts even when the page made its own
     * without a tap, which canGoBack() leaves out: the app opened the connect box, and Back closes it. The list is right
     * at once, while canGoBackOrForward(-1) at times still says no when the web view reports the new entry.
     */
    private boolean canGoBack() {
        WebView webView = getBridge().getWebView();
        return onHost ? webView.canGoBack() : webView.copyBackForwardList().getCurrentIndex() > 0;
    }

    /**
     * Takes the interface's secret out of the web view's cookie store, then tells `then` whether it is gone; at once
     * when this process never opened the interface. The next Engine may be at another port of 127.0.0.1 (Termux), and a
     * cookie does not know ports. UI thread.
     */
    private static void withoutSecret(Consumer<Boolean> then) {
        String origin = InterfaceServer.openedAt();
        if (origin == null) {
            then.accept(true);
            return;
        }
        CookieManager cookies = CookieManager.getInstance();
        cookies.setCookie(origin + "/", InterfaceServer.NO_COOKIE, set -> {
            String left = cookies.getCookie(origin + "/");
            then.accept(left == null || left.equals(InterfaceServer.withoutSecret(left)));
        });
    }

    /** Tells the Engine's page that the person is away while the core works on, or that they are back. UI thread. */
    void tellAway(boolean away) {
        channel.tell(away ? "away" : "back", null);
    }

    /** Whether the Engine the web view shows is the one on this phone. */
    boolean onThisPhone() {
        return onHost && device != null;
    }

    /** The origin of the Engine the web view shows or opens: the one on this phone while it is open, else the saved one. */
    private String engine() {
        String own = device;
        return own != null ? own : saved;
    }

    /**
     * Whether Capacitor could keep its bridge to the app's origin. An old Android System WebView (it updates from
     * Google Play) without these features gets the bridge as addJavascriptInterface, which every page and frame can
     * call, so the app never opens an Engine in it.
     */
    private static boolean bridgeStaysHome() {
        return (
            WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER) &&
            WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)
        );
    }

    private SharedPreferences preferences() {
        return getContext().getSharedPreferences(PREFERENCES, Context.MODE_PRIVATE);
    }

    /** The Engine page's half of the channel, res/raw/engine_page.js. */
    private String pageScript() {
        try (InputStream in = getContext().getResources().openRawResource(R.raw.engine_page)) {
            ByteArrayOutputStream text = new ByteArrayOutputStream();
            byte[] buffer = new byte[8192];
            for (int read; (read = in.read(buffer)) != -1; ) text.write(buffer, 0, read);
            return text.toString("UTF-8");
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    // The system bars, the permissions and what a page may use

    /** Light icons on a dark page, dark icons on a light one, in the status bar and the navigation bar. UI thread. */
    void setLightBars(boolean light) {
        lightBars = light;
        applyBars();
    }

    /**
     * A bar follows the page only where the page draws under it. SystemBars pads the window instead when the page has
     * no viewport-fit=cover or the WebView is older than 140, and then the bar sits on the app's dark background.
     */
    private void applyBars() {
        Window window = getActivity().getWindow();
        View decor = window.getDecorView();
        WindowInsetsControllerCompat bars = WindowCompat.getInsetsController(window, decor);
        bars.setAppearanceLightStatusBars(lightBars && decor.getPaddingTop() == 0);
        bars.setAppearanceLightNavigationBars(lightBars && decor.getPaddingBottom() == 0);
    }

    /** Applies the bars again when SystemBars changes the window's padding, as it does when a page loads. */
    private void watchBarPadding() {
        View decor = getActivity().getWindow().getDecorView();
        decor
            .getViewTreeObserver()
            .addOnGlobalLayoutListener(() -> {
                int padded = (decor.getPaddingTop() > 0 ? 1 : 0) | (decor.getPaddingBottom() > 0 ? 2 : 0);
                if (padded == barPadding) return;
                barPadding = padded;
                applyBars();
            });
    }

    /**
     * Whether the app may write to the shared Downloads folder. Android 10 and later need no permission for a new file
     * there (MediaStore); Android 8 and 9 ask for the storage permission the first time a file is saved. UI thread.
     */
    void askForStorage(Consumer<Boolean> then) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) then.accept(true);
        else storage.then(getContext(), then);
    }

    /** Asks for Android 17's local network permission, for an address that LocalNetwork.blocks(). UI thread. */
    void askForLocalNetwork(Consumer<Boolean> then) {
        askOnce(localNetwork, then);
    }

    /**
     * Asks for a permission once: after a no the answer stays no, without Android's dialog, until the person allows it in
     * Android's settings, which holds at once. Android itself remembers a "Don't allow", and the app remembers a dialog
     * closed with Back until its screen goes. With the app in the background there is no screen to ask on, and the answer
     * is no for this time. UI thread.
     */
    private void askOnce(Ask ask, Consumer<Boolean> then) {
        boolean refused = ask.refused || getActivity().shouldShowRequestPermissionRationale(ask.permission);
        if (!ask.granted(getContext()) && (refused || !getBridge().getApp().isActive())) {
            then.accept(false);
            return;
        }
        ask.then(getContext(), granted -> {
            ask.refused = !granted;
            then.accept(granted);
        });
    }

    /** A runtime permission, asked for when something needs it. Everyone who waits hears the one answer. */
    private static final class Ask {

        private final String permission;
        private final ActivityResultLauncher<String> launcher;
        private final List<Consumer<Boolean>> waiting = new ArrayList<>();
        /** Whether the person answered Android's question without a yes (askOnce()). UI thread. */
        private boolean refused;

        Ask(AppCompatActivity activity, String permission) {
            this.permission = permission;
            launcher = activity.registerForActivityResult(new ActivityResultContracts.RequestPermission(), this::answer);
        }

        void answer(boolean granted) {
            List<Consumer<Boolean>> answered = new ArrayList<>(waiting);
            waiting.clear();
            for (Consumer<Boolean> then : answered) then.accept(granted);
        }

        boolean granted(Context context) {
            return ContextCompat.checkSelfPermission(context, permission) == PackageManager.PERMISSION_GRANTED;
        }

        void then(Context context, Consumer<Boolean> then) {
            if (granted(context)) {
                then.accept(true);
                return;
            }
            waiting.add(then);
            if (waiting.size() == 1) launcher.launch(permission);
        }
    }

    /**
     * Capacitor's chrome client, which also lets the Engine's page use the microphone: over https, or on this phone's own
     * core, whose page is at 127.0.0.1. The camera is for the connect screen's scanner and for no other page.
     */
    private class HostChromeClient extends BridgeWebChromeClient {

        HostChromeClient(Bridge bridge) {
            super(bridge);
        }

        @Override
        public void onPermissionRequest(PermissionRequest request) {
            String[] resources = request.getResources();
            Uri from = request.getOrigin();
            if (Arrays.asList(resources).contains(PermissionRequest.RESOURCE_VIDEO_CAPTURE)) {
                if (onHost || resources.length != 1 || !sameOrigin(from, getBridge().getLocalUrl())) request.deny();
                else askOnce(camera, granted -> answer(request, granted));
                return;
            }
            boolean engineMicrophone =
                onHost &&
                resources.length == 1 &&
                PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(resources[0]) &&
                from != null &&
                ("https".equalsIgnoreCase(from.getScheme()) || device != null) &&
                sameOrigin(from, engine());
            if (!engineMicrophone) {
                // Capacitor's rules, unchanged: the microphone for the app's own origin only.
                super.onPermissionRequest(request);
                return;
            }
            // Android asks the user now, unless the app already has the permission or the user said not to ask again.
            microphone.then(getContext(), granted -> answer(request, granted));
        }

        private void answer(PermissionRequest request, boolean granted) {
            if (granted) request.grant(request.getResources());
            else request.deny();
        }

        /**
         * A file field that wants a new photo or video ("capture") gets Android's picker unless the person has allowed the
         * camera. With the permission in the manifest Capacitor would ask for it here, and after a no the field would get
         * nothing; another app's camera refuses an app that names the permission and does not have it.
         */
        @Override
        public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> chosen, FileChooserParams asked) {
            return super.onShowFileChooser(view, chosen, camera.granted(getContext()) ? asked : new WithoutCapture(asked));
        }
    }

    /** What a page's file field asks for, but for the camera. */
    private static final class WithoutCapture extends WebChromeClient.FileChooserParams {

        private final WebChromeClient.FileChooserParams asked;

        WithoutCapture(WebChromeClient.FileChooserParams asked) {
            this.asked = asked;
        }

        @Override
        public boolean isCaptureEnabled() {
            return false;
        }

        @Override
        public int getMode() {
            return asked.getMode();
        }

        @Override
        public String[] getAcceptTypes() {
            return asked.getAcceptTypes();
        }

        @Override
        public CharSequence getTitle() {
            return asked.getTitle();
        }

        @Override
        public String getFilenameHint() {
            return asked.getFilenameHint();
        }

        @Override
        public Intent createIntent() {
            return asked.createIntent();
        }
    }

    private void openOutside(Uri url) {
        try {
            getContext().startActivity(new Intent(Intent.ACTION_VIEW, url));
        } catch (ActivityNotFoundException ignored) {
            // No app opens web pages: the link does nothing.
        }
    }

    // The address check

    static final class Check {

        String origin;
        String error;
        int status;

        static Check failed(String error, int status) {
            Check check = new Check();
            check.error = error;
            check.status = status;
            return check;
        }
    }

    /**
     * Whether an Engine answers at an origin. Any HTTP answer below 500 counts: a 401 or 403 means the host wants a
     * sign-in, which the web view then shows. /api/health answers even a device the Engine refuses. A redirect to the
     * same host (http to https, another port) moves the origin, so the web view does not leave it on the first page.
     * A redirect within the origin (a proxy's sign-in page) counts too. Any other redirect fails: the web view would
     * send the Engine's first page to the system browser.
     */
    static Check check(String origin) {
        String current = origin;
        for (int redirects = 0; ; redirects++) {
            HttpURLConnection connection = null;
            try {
                connection = (HttpURLConnection) new URL(current + "/api/health").openConnection();
                connection.setInstanceFollowRedirects(false);
                connection.setConnectTimeout(TIMEOUT_MS);
                connection.setReadTimeout(TIMEOUT_MS);
                connection.setUseCaches(false);
                int status = connection.getResponseCode();
                String moved = status >= 300 && status < 400 ? movedOrigin(current, connection.getHeaderField("Location")) : null;
                if (moved != null && !moved.equals(current) && redirects < MAX_REDIRECTS) {
                    current = moved;
                    continue;
                }
                if (status >= 300 && status < 400 && !current.equals(moved)) return Check.failed("redirect", 0);
                if (status >= 500) return Check.failed("server", status);
                Check check = new Check();
                check.origin = current;
                return check;
            } catch (UnknownHostException e) {
                return Check.failed("not_found", 0);
            } catch (SocketTimeoutException e) {
                return Check.failed("timeout", 0);
            } catch (SSLException e) {
                return Check.failed("certificate", 0);
            } catch (IOException | RuntimeException e) {
                return Check.failed("unreachable", 0);
            } finally {
                if (connection != null) connection.disconnect();
            }
        }
    }

    /** The origin of an http or https address that holds nothing else, or null. The page sends URL.origin. */
    static String toOrigin(String address) {
        Uri uri = Uri.parse(address.trim());
        String scheme = uri.getScheme();
        String path = uri.getPath();
        boolean bare =
            uri.getHost() != null &&
            !uri.getHost().isEmpty() &&
            uri.getUserInfo() == null &&
            (path == null || path.isEmpty() || path.equals("/")) &&
            uri.getQuery() == null &&
            uri.getFragment() == null;
        return bare && ("http".equals(scheme) || "https".equals(scheme)) ? scheme + "://" + uri.getEncodedAuthority() : null;
    }

    /** Where a redirect from origin/api/health goes, as an origin, when it stays on the same host; else null. */
    static String movedOrigin(String origin, String location) {
        if (location == null) return null;
        try {
            URL from = new URL(origin);
            URL to = new URL(new URL(origin + "/api/health"), location);
            boolean web = to.getProtocol().equals("http") || to.getProtocol().equals("https");
            if (!web || to.getUserInfo() != null || !to.getHost().equalsIgnoreCase(from.getHost())) return null;
            return to.getProtocol() + "://" + to.getAuthority();
        } catch (IOException e) {
            return null;
        }
    }

    /** Whether a URL has an origin's scheme, host and port. */
    static boolean sameOrigin(Uri url, String origin) {
        if (url == null || origin == null || url.getScheme() == null || url.getHost() == null) return false;
        Uri other = Uri.parse(origin);
        return (
            url.getScheme().equalsIgnoreCase(other.getScheme()) &&
            url.getHost().equalsIgnoreCase(other.getHost()) &&
            port(url) == port(other)
        );
    }

    private static int port(Uri uri) {
        if (uri.getPort() != -1) return uri.getPort();
        return "https".equalsIgnoreCase(uri.getScheme()) ? 443 : 80;
    }

    // Sign-in for a host that answers with an HTTP Basic challenge

    private void askForSignIn(HttpAuthHandler handler, String host, String realm) {
        // Only the chosen Engine may ask; another site's challenge is refused without a dialog.
        String engineHost = saved == null || device != null ? null : Uri.parse(saved).getHost();
        if (host == null || !host.equalsIgnoreCase(engineHost)) {
            handler.cancel();
            return;
        }
        // Android's own store for web view sign-ins, in the app's private data. The app never logs them.
        WebViewDatabase passwords = WebViewDatabase.getInstance(getContext());
        if (handler.useHttpAuthUsernamePassword()) {
            String[] remembered = passwords.getHttpAuthUsernamePassword(host, realm);
            if (remembered != null && remembered[0] != null && remembered[1] != null) {
                channel.signedIn(host, remembered[0], remembered[1]);
                handler.proceed(remembered[0], remembered[1]);
                return;
            }
        }
        View form = View.inflate(getContext(), R.layout.sign_in, null);
        EditText user = form.findViewById(R.id.sign_in_user);
        EditText password = form.findViewById(R.id.sign_in_password);
        CheckBox remember = form.findViewById(R.id.sign_in_remember);
        new AlertDialog.Builder(getActivity())
            .setTitle(R.string.sign_in_title)
            .setMessage(getContext().getString(R.string.sign_in_message, host))
            .setView(form)
            .setPositiveButton(R.string.sign_in_button, (dialog, which) -> {
                String name = user.getText().toString();
                String secret = password.getText().toString();
                if (remember.isChecked()) passwords.setHttpAuthUsernamePassword(host, realm, name, secret);
                else passwords.clearHttpAuthUsernamePassword();
                // The app's own requests for the Engine's files sign in the same way (EngineChannel).
                channel.signedIn(host, name, secret);
                handler.proceed(name, secret);
            })
            .setNegativeButton(R.string.sign_in_cancel, (dialog, which) -> handler.cancel())
            .setOnCancelListener(dialog -> handler.cancel())
            .show();
    }

    private static String reasonFor(int errorCode) {
        switch (errorCode) {
            case WebViewClient.ERROR_HOST_LOOKUP:
                return "not_found";
            case WebViewClient.ERROR_TIMEOUT:
                return "timeout";
            case WebViewClient.ERROR_FAILED_SSL_HANDSHAKE:
                return "certificate";
            case WebViewClient.ERROR_CONNECT:
                return "unreachable";
            default:
                return "load_failed";
        }
    }

    private class HostWebViewClient extends BridgeWebViewClient {

        HostWebViewClient(Bridge bridge) {
            super(bridge);
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri url = request.getUrl();
            String scheme = url.getScheme();
            // engine_page.js has told the app of a tap. Nobody else gets the link, another app that takes it neither.
            if (PAGE_SCHEME.equalsIgnoreCase(scheme)) return true;
            boolean web = "http".equalsIgnoreCase(scheme) || "https".equalsIgnoreCase(scheme);
            // Frames inside a page load as in a browser (they never get the bridge); so does the Engine itself.
            if (web && (!request.isForMainFrame() || sameOrigin(url, engine()))) return false;
            // Capacitor's own rules for its origin and for other schemes: data: and blob: stay, mailto: and the
            // like go to the app that handles them.
            if (!web || sameOrigin(url, getBridge().getLocalUrl())) return super.shouldOverrideUrlLoading(view, request);
            openOutside(url);
            return true;
        }

        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            // The interface on this phone's core: its files, and no other address on this device but the app's own page.
            InterfaceFiles own = files;
            boolean appPage = request.isForMainFrame() && sameOrigin(request.getUrl(), getBridge().getLocalUrl());
            WebResourceResponse answer = own == null || appPage ? null : own.answer(request);
            if (answer != null) return answer;
            // Page loads under /api/ in the main frame, which may answer with a file that works once (EngineChannel).
            WebResourceResponse engine = onHost ? channel.intercept(request) : null;
            return engine != null ? engine : super.shouldInterceptRequest(view, request);
        }

        @Override
        public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
            super.onReceivedError(view, request, error);
            // The Engine's page did not load: the connect screen explains why, never the web view's error page.
            // ERR_ABORTED is a load that another navigation replaced, not a failure.
            boolean aborted = String.valueOf(error.getDescription()).contains("ERR_ABORTED");
            if (request.isForMainFrame() && onHost && !aborted && sameOrigin(request.getUrl(), engine())) {
                showConnectScreen(reasonFor(error.getErrorCode()));
            }
        }

        @Override
        public void onReceivedSslError(WebView view, SslErrorHandler handler, SslError error) {
            // The app never loads past a certificate the system does not trust, and has no way to accept one.
            handler.cancel();
            if (onHost && sameOrigin(Uri.parse(error.getUrl()), engine())) showConnectScreen("certificate");
        }

        @Override
        public void onReceivedHttpAuthRequest(WebView view, HttpAuthHandler handler, String host, String realm) {
            askForSignIn(handler, host, realm);
        }

        @Override
        public void doUpdateVisitedHistory(WebView view, String url, boolean isReload) {
            super.doUpdateVisitedHistory(view, url, isReload);
            if (leaving && BLANK.equals(url)) {
                showConnectScreen(null);
                return;
            }
            if (resetHistory && sameOrigin(Uri.parse(url), onHost ? engine() : getBridge().getLocalUrl())) {
                // The first page after a switch starts the history, so Back from it leaves the app.
                resetHistory = false;
                view.clearHistory();
            }
            back.setEnabled(canGoBack());
        }
    }
}
