package net.marinaraengine.app;

import android.app.Notification;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;
import androidx.annotation.RequiresApi;
import androidx.core.app.NotificationChannelCompat;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.app.ServiceCompat;
import androidx.core.content.ContextCompat;

/**
 * The foreground service behind BackgroundWork, which starts and stops it and does the rest. While it runs, Android
 * neither freezes the app nor cuts its connections. Its type is dataSync: a reply is data fetched over the network. From
 * Android 15 such services may run for six hours in a day, counted anew whenever the person opens the app, and then
 * onTimeout() has a few seconds to stop this one.
 *
 * <p>Android demands a notification. From Android 12 it shows it only after ten seconds, so a short reply shows none.
 * From Android 13 an app may show notifications only after the person allowed it, and this one asks only for the
 * notification that a reply is ready (ReplyNotifications): without that the service runs all the same, and Android's list
 * of active apps names it. UI thread.
 */
public final class WorkService extends Service {

    private static final String CHANNEL = "work";
    private static final int NOTIFICATION = 1;

    /** What needs the service, or null. */
    private static BackgroundWork wantedBy;
    /** The service, once it runs. */
    private static WorkService running;

    /** Throws when Android does not let the app start it. */
    static void start(Context context, BackgroundWork by) {
        ContextCompat.startForegroundService(context, new Intent(context, WorkService.class));
        wantedBy = by;
    }

    /**
     * A service that was asked for and does not run yet stops itself once it does (onStartCommand): Android ends an app
     * whose service goes before it has shown its notification.
     */
    static void stop(BackgroundWork by) {
        if (wantedBy != by) return;
        wantedBy = null;
        if (running != null) running.stopSelf();
        running = null;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        try {
            ServiceCompat.startForeground(this, NOTIFICATION, notification(), ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC);
            running = this;
            // No error, and no foreground service either: that is what an app gets whose battery use the person restricted.
            if (Build.VERSION.SDK_INT >= 29 && getForegroundServiceType() == 0) throw new IllegalStateException("not in the foreground");
        } catch (RuntimeException e) {
            if (wantedBy != null) wantedBy.refused(e);
        }
        if (wantedBy == null) {
            // The person may come back and leave again before onDestroy(), which must not end the next service's work.
            running = null;
            stopSelf();
        }
        // An app that Android ended does not come back by itself: the reply went with it.
        return START_NOT_STICKY;
    }

    @Override
    @RequiresApi(35)
    public void onTimeout(int startId, int type) {
        if (wantedBy != null) wantedBy.stopped();
        else stopSelf();
    }

    @Override
    public void onDestroy() {
        if (running != this) return;
        running = null;
        if (wantedBy != null) wantedBy.stopped();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    /** What a tap on a notification does: it opens the app where it was, and tells it nothing. */
    static PendingIntent openApp(Context context) {
        Intent open = new Intent(context, MainActivity.class).setAction(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER);
        return PendingIntent.getActivity(context, 0, open, PendingIntent.FLAG_IMMUTABLE);
    }

    private Notification notification() {
        NotificationManagerCompat.from(this).createNotificationChannel(
            new NotificationChannelCompat.Builder(CHANNEL, NotificationManagerCompat.IMPORTANCE_LOW)
                .setName(getString(R.string.work_channel))
                .setShowBadge(false)
                .build()
        );
        return new NotificationCompat.Builder(this, CHANNEL)
            .setSmallIcon(R.drawable.ic_notification)
            .setColor(getColor(R.color.accent))
            .setContentTitle(getString(R.string.work_title))
            .setContentIntent(openApp(this))
            .setCategory(NotificationCompat.CATEGORY_PROGRESS)
            .setOngoing(true)
            .setShowWhen(false)
            .build();
    }
}
