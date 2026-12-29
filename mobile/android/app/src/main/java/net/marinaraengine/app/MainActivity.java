package net.marinaraengine.app;

import android.content.Intent;
import android.os.Bundle;
import android.os.SystemClock;
import android.util.Log;
import android.view.ViewGroup;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.WebViewListener;
import java.io.IOException;
import java.util.ArrayDeque;
import java.util.function.Consumer;

/**
 * The app's only screen: Capacitor's web view, with the connect screen and the chosen Engine (see HostPlugin), and,
 * once started, the Engine's core in a web view of its own under it (CoreView), whose interface Capacitor's web view
 * then shows (openInterface()).
 */
public class MainActivity extends BridgeActivity implements CoreView.Owner {

    /** How many renderer deaths in RENDERER_WINDOW_MS the app recovers from; the next one ends the app, as before. */
    private static final int RENDERER_RESTARTS = 2;
    private static final long RENDERER_WINDOW_MS = 120_000;
    /** When the web views' renderer process ended, in this process. UI thread. */
    private static final ArrayDeque<Long> rendererDeaths = new ArrayDeque<>();

    /** Cores still writing their saves before they go, in this process, and the start that waits for them. UI thread. */
    private static int stopping;
    private static Runnable afterStopping;
    /** The switch of channel that waits for the core to stop (restartForChannel), kept apart from afterStopping. */
    private static Runnable channelRestart;

    private CoreView core;
    /** What the core does once the person has left the app. */
    private BackgroundWork work;
    private boolean created;
    /** This activity's answer to its renderer's death, which every web view of it hears. UI thread. */
    private Boolean rendererAnswer;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(HostPlugin.class);
        // Capacitor's web view asks its listeners when the renderer ends. On the builder, before the bridge is made: the
        // builder replaces the bridge's list after the plugins load, so a plugin's listener would never be asked.
        bridgeBuilder.addWebViewListener(
            new WebViewListener() {
                @Override
                public boolean onRenderProcessGone(WebView webView, RenderProcessGoneDetail detail) {
                    return rendererGone(webView);
                }
            }
        );
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        work = new BackgroundWork(this);
        ChannelApi.attach(this);
        created = true;
        CoreEntry.onCreate(this, getIntent(), savedInstanceState);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        // Capacitor calls this from onCreate too, with the launch intent, which onCreate hands over itself.
        if (created) CoreEntry.onIntent(this, intent);
    }

    @Override
    public void onPause() {
        super.onPause();
        // Android may end the app from here on: the core writes what it has not saved yet, and keeps running.
        if (core != null) core.pause();
    }

    @Override
    public void onStart() {
        super.onStart();
        work.back();
    }

    @Override
    public void onStop() {
        super.onStop();
        // Off the screen: what the core has in hand goes on until it is done.
        work.left();
    }

    @Override
    public void onDestroy() {
        ChannelApi.detach(this);
        work.end();
        stopCore();
        CoreEntry.onDestroy(this);
        super.onDestroy();
    }

    /**
     * Starts the Engine's core in its own web view under Capacitor's, replacing one already running. The connect
     * screen's HostPlugin.startOnPhone() calls it, and in a debug build CoreEntry (src/debug/);
     * check-android-release.mjs fails when a release build has another caller. Returns why the core cannot run in the
     * installed WebView, without starting it, or null once it is starting. A core that is stopping first writes its
     * pending saves, and the new one starts after it has gone, so two never share the files. UI thread.
     *
     * @param page  the page in assets/core/: CoreView.PAGE, or a debug build's check page; null only stops the core
     * @param text  base64 text in place of ArrayBuffers on every channel, as a WebView without WEB_MESSAGE_ARRAY_BUFFER
     * @param floor the lowest WebView major version: CoreView.WEBVIEW_FLOOR, or another for a debug build's check
     */
    CoreView.Unsupported startCore(String page, boolean text, int floor, CoreRelay.StateListener listener) {
        stopCore();
        if (page == null) return null;
        CoreView.Unsupported unsupported = CoreView.unsupported(this, floor);
        if (unsupported != null) return unsupported;
        Runnable make = () -> {
            if (isDestroyed() || core != null) return;
            // The Engine's own page runs from a release channel's bundle when one is chosen; a check page from the APK.
            EngineFiles source = page.equals(CoreView.PAGE) ? ChannelBundles.forStart(this) : EngineFiles.builtIn(this);
            CoreRelay.StateListener counted = (state, why) -> {
                if (state.equals("ready")) ChannelBundles.ready();
                listener.onState(state, why);
            };
            core = new CoreView(this, getBridge().getWebView(), page, text, counted, this, source);
            InterfaceServer.serve(core.relay);
        };
        if (stopping == 0) make.run();
        else afterStopping = make;
        return null;
    }

    /** Asks the running core to write its saves and stop, and counts it until its web view has gone. UI thread. */
    void stopCore() {
        afterStopping = null;
        if (core == null) return;
        CoreView stopped = core;
        core = null;
        InterfaceServer.serve(null);
        stopping += 1;
        stopped.destroy(() -> {
            stopping -= 1;
            if (stopping != 0) return;
            // A switch of channel goes first: a core start that waits (an activity made again) waits for its backup.
            Runnable restart = channelRestart;
            if (restart != null) {
                channelRestart = null;
                restart.run();
                return;
            }
            Runnable next = afterStopping;
            if (next != null) {
                afterStopping = null;
                next.run();
            }
        });
    }

    /**
     * Starts the Engine on this phone again on what the Release channel section chose (ChannelApi): stops the core,
     * which writes its saves, copies the data first when the new bundle has a newer storage format than the APK's own,
     * and makes the activity again, whose connect screen starts the core on the chosen files. UI thread.
     */
    void restartForChannel() {
        host().restartOnPhone();
        stopCore();
        Runnable restart = () -> {
            // The copy counts as a core that is stopping: an activity made again meanwhile (a turn of the phone, or
            // Android's own) waits in afterStopping, so no core writes to the data while it is copied.
            stopping += 1;
            Thread backup = new Thread(
                () -> {
                    try {
                        ChannelBundles.backUpForPending();
                    } catch (IOException | RuntimeException e) {
                        Log.w("MarinaraChannels", "The data could not be copied, so the switch waits", e);
                        ChannelBundles.backupFailed(e.getMessage());
                    }
                    MainActivity activity = this;
                    new android.os.Handler(android.os.Looper.getMainLooper()).post(() -> {
                        stopping -= 1;
                        // A second switch asked for during this copy runs now, with a backup of its own if it needs one.
                        Runnable again = channelRestart;
                        if (again != null) {
                            channelRestart = null;
                            again.run();
                            return;
                        }
                        Runnable next = afterStopping;
                        if (!activity.isDestroyed()) {
                            afterStopping = null;
                            activity.recreate();
                        } else if (stopping == 0 && next != null) {
                            afterStopping = null;
                            next.run();
                        }
                    });
                },
                "marinara-channel-backup"
            );
            backup.start();
        };
        // Not in afterStopping: an activity made again while the core stops (a turn of the phone) replaces that one.
        if (stopping == 0) restart.run();
        else channelRestart = restart;
    }

    /**
     * Shows the Engine's interface on this phone's core in Capacitor's web view, in place of the connect screen or
     * another Engine. Call it once startCore()'s listener hears "ready": the interface's requests would wait for the
     * core, but every file the core reads as it starts goes through the threads that load and draw the interface, which
     * slows both. The same two call it as startCore(). The CHANGE_SERVER shortcut leads back to the connect screen. UI thread.
     */
    void openInterface() throws IOException {
        host().openInterface();
    }

    /** Whether the web view shows the interface on this phone's core. */
    boolean showsInterface() {
        return host().onThisPhone();
    }

    @Override
    public void askForLocalNetwork(Consumer<Boolean> then) {
        host().askForLocalNetwork(then);
    }

    private HostPlugin host() {
        return (HostPlugin) getBridge().getPlugin("Host").getInstance();
    }

    /** Tells the Engine's page that the person is away while the core works on, or that they are back. UI thread. */
    void tellAway(boolean away) {
        host().tellAway(away);
    }

    /** The core's web view and its relay, or null before a start. UI thread. */
    CoreView core() {
        return core;
    }

    /**
     * Every web view of the app shares one renderer process, so when it ends, the connect screen or the Engine's page
     * ends with the core's page. Without the core nothing changes: the answer is false and Android ends the app, as it
     * always did. With the core, both web views are dead and Capacitor's cannot be replaced in place, so both leave the
     * window at once and the activity is made again: the connect screen opens the Engine it showed again, and a core
     * that a debug build's CoreEntry started starts again as it did. A page that ends its renderer at every load must
     * not loop, so the third death in two minutes is different: after an Engine that the connect screen started on this
     * phone, the screen comes back, says why and waits for a tap, and otherwise Android ends the app. UI thread; each
     * web view calls it, and the first call decides for all.
     */
    @Override
    public boolean rendererGone(WebView view) {
        if (rendererAnswer != null) return rendererAnswer;
        if (core == null) return rendererAnswer = false;
        long now = SystemClock.elapsedRealtime();
        while (!rendererDeaths.isEmpty() && now - rendererDeaths.peekFirst() > RENDERER_WINDOW_MS) rendererDeaths.pollFirst();
        rendererDeaths.addLast(now);
        rendererAnswer = rendererDeaths.size() <= RENDERER_RESTARTS;
        if (host().rendererGone(rendererAnswer)) rendererAnswer = true;
        core.rendererGone();
        work.end();
        if (!rendererAnswer) return false;
        // A dead web view must not be drawn or used again. Capacitor destroys its own once it is out of the window.
        WebView capacitor = getBridge().getWebView();
        if (capacitor.getParent() instanceof ViewGroup) ((ViewGroup) capacitor.getParent()).removeView(capacitor);
        getWindow().getDecorView().post(this::recreate);
        return true;
    }
}
