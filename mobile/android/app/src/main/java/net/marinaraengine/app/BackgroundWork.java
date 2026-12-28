package net.marinaraengine.app;

import android.content.Context;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;
import android.util.Log;
import android.view.View;
import android.webkit.WebView;
import java.util.function.Consumer;

/**
 * Lets the Engine on this phone finish what it has in hand (CoreView.sinceWork) once the app is off the screen: a reply,
 * a chapter, an import. Android 15 and later cut an app's connections about five seconds after the person leaves it, and
 * Android 11 and later freeze it some time after that, unless it runs a foreground service. So while there is work, the
 * app runs one (WorkService) and keeps the processor awake, which sleeps soon after the screen goes off whatever service
 * runs. As soon as the work is done and written, both go. With nothing in hand the core only writes its last changes,
 * and Android stops the app as it always did.
 *
 * <p>The web view's engine has rules of its own for a page out of sight: after a minute its timers run once a minute, and
 * after five it stops, its worker included. It counts anew each time the page comes in sight, so while there is work the
 * app tells it so for a moment before each minute is over. The page's timers then run once a second. Nobody is there to
 * see the page, and much of the interface goes by whether somebody is, such as a character's message to them. So as the
 * work starts the app tells the interface's page that the person is away, and its scripts then notice none of those
 * moments (engine_page.js). The core's page only writes its last changes each time it goes out of sight again.
 *
 * <p>Android lets an app start such a service within five seconds of leaving the screen, and no later. The app looks at
 * the work once a second for that long, so that a message sent right before the person left counts too. When Android
 * refuses, nothing else changes: the app stops as it did without the service.
 *
 * <p>Every way out ends both: the work is done, the person comes back, the core has gone or its renderer ended, the
 * activity is destroyed, Android's time for the service is over, or somebody stopped the service. A last write that the
 * storage refused ends both as well: every change that was open has been reported as not saved, the core does not make a
 * refused file change again by itself, and to stay awake would not help a storage that is full. One that failed on its
 * way means that the core has gone. All on the UI thread.
 *
 * <p>Once the person is away and nothing is in hand, an icon that they chose for the app takes the place of the one before
 * (AppIcon).
 */
final class BackgroundWork {

    private static final String TAG = "MarinaraWork";
    /** A chapter is several replies in a row: the work is done when this long has passed without any. */
    private static final long PAUSE_MS = 5_000;
    /** How often the app looks whether the work is done. */
    private static final long LOOK_MS = 1_000;
    /** How long the core may take to write its last changes before the service goes anyway. */
    private static final long WRITE_MS = 5_000;
    /** The same once Android has said that the service's time is over: it gives the app a few seconds then. */
    private static final long LAST_WRITE_MS = 2_000;
    /**
     * The longest the processor is kept awake for one absence. The service may run on after it, but with the screen off
     * the work then goes on only when something else wakes the phone.
     */
    private static final long AWAKE_MS = 60 * 60_000;
    /** How often, and for how long, the pages count as in sight while there is work. */
    private static final long GLIMPSE_EVERY_MS = 45_000;
    private static final long GLIMPSE_MS = 200;

    private final MainActivity activity;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final PowerManager.WakeLock awake;
    private final Runnable look = this::look;
    private final Runnable glimpse = this::glimpse;
    private final Runnable glimpsed = () -> inSight(false);
    /** Whether the app is off the screen, since when, and how often the person has left. */
    private boolean away;
    private long leftAt;
    private int leaves;
    /** Whether the service runs or was asked for, and whether it is over for as long as the person stays away. */
    private boolean on;
    private boolean over;
    /** When the next look at the work is due. */
    private long dueAt;
    /** Whether the interface's page was told that the person is away. */
    private boolean told;

    BackgroundWork(MainActivity activity) {
        this.activity = activity;
        PowerManager power = (PowerManager) activity.getSystemService(Context.POWER_SERVICE);
        awake = power.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "MarinaraEngine:reply");
        awake.setReferenceCounted(false);
    }

    /** The app is off the screen: another app, Home or the lock is in front. */
    void left() {
        away = true;
        over = false;
        leaves += 1;
        leftAt = dueAt = SystemClock.elapsedRealtime();
        look();
    }

    /** The person is back. The page is in sight from here on, also when one of the moments was not over. */
    void back() {
        end();
        main.removeCallbacks(glimpsed);
        if (told) activity.tellAway(false);
        told = false;
    }

    /** The person is back, or the core or the activity has gone. */
    void end() {
        away = false;
        rest();
    }

    /** Android ends the service: its time is over, or somebody stopped it. The core writes what it has. */
    void stopped() {
        over = true;
        if (on) write(LAST_WRITE_MS);
    }

    private void look() {
        main.removeCallbacks(look);
        if (!away || over) return;
        long now = SystemClock.elapsedRealtime();
        if (sinceWork() <= PAUSE_MS) {
            if (!on) start();
        } else if (on) {
            write(WRITE_MS);
            return;
        } else if (now - leftAt > PAUSE_MS) {
            // A look that comes late was held up with the whole app, and the person may be on their way back.
            if (now - dueAt < PAUSE_MS) AppIcon.settle(activity);
            return;
        }
        dueAt = now + LOOK_MS;
        main.postDelayed(look, LOOK_MS);
    }

    private long sinceWork() {
        CoreView core = activity.core();
        return core == null ? Long.MAX_VALUE : core.sinceWork();
    }

    private void start() {
        awake.acquire(AWAKE_MS);
        on = true;
        told = true;
        activity.tellAway(true);
        main.postDelayed(glimpse, GLIMPSE_EVERY_MS);
        try {
            WorkService.start(activity, this);
        } catch (RuntimeException e) {
            refused(e);
        }
    }

    /** Android does not let the service run: too long since the app was on the screen, or the person forbade it. */
    void refused(RuntimeException why) {
        Log.w(TAG, "Android does not let the app finish its work: " + why);
        over = true;
        rest();
    }

    /**
     * The core writes every pending save. Then the app rests, unless there is work again. The next look changes the icon,
     * so there is none after a save that failed or takes too long: that change can close the app's screen.
     */
    private void write(long atMost) {
        CoreView core = activity.core();
        if (core == null) {
            rest();
            return;
        }
        int leave = leaves;
        boolean[] done = { false };
        Consumer<Boolean> written = saved -> {
            if (done[0] || leave != leaves || !on) return;
            done[0] = true;
            boolean more = !over && sinceWork() <= PAUSE_MS;
            if (!more) rest();
            dueAt = SystemClock.elapsedRealtime();
            if (more || saved) look();
        };
        main.postDelayed(() -> written.accept(false), atMost);
        core.pause().whenComplete((error, failure) -> main.post(() -> written.accept(error == null && failure == null)));
    }

    private void glimpse() {
        inSight(true);
        main.postDelayed(glimpsed, GLIMPSE_MS);
        main.postDelayed(glimpse, GLIMPSE_EVERY_MS);
    }

    /** Tells the interface's page and the core's that they are in sight, or what is so. */
    private void inSight(boolean glimpsed) {
        CoreView core = activity.core();
        WebView[] pages = { activity.getBridge().getWebView(), core == null ? null : core.webView() };
        for (WebView page : pages) {
            if (page == null || !page.isAttachedToWindow()) continue;
            page.dispatchWindowVisibilityChanged(glimpsed ? View.VISIBLE : page.getWindowVisibility());
        }
    }

    /** Neither the service nor the processor is kept any longer. */
    private void rest() {
        main.removeCallbacks(look);
        main.removeCallbacks(glimpse);
        on = false;
        WorkService.stop(this);
        if (awake.isHeld()) awake.release();
    }
}
