package net.marinaraengine.app;

import android.app.Notification;
import android.content.Context;
import android.os.SystemClock;
import android.util.Log;
import androidx.core.app.NotificationChannelCompat;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import java.util.ArrayDeque;

/**
 * The notification that a reply is ready. The Engine's client decides which replies get one, by its System Notifications
 * settings, and names the chat's character in the title (EngineChannel). The app decides the rest: it shows none while
 * it is in front (HostPlugin), and it takes nothing else the page says of the reply. The title and the tag are the
 * page's own text, so they lose what is not plain text and end at a length, and a page gets a few notifications a
 * minute. A tap opens the app where it was. UI thread.
 */
final class ReplyNotifications {

    private static final String TAG = "MarinaraHost";
    private static final String CHANNEL = "replies";
    /** Beside WorkService's 1. The tag tells one chat's from another's. */
    private static final int NOTIFICATION = 2;
    private static final int MAX_TITLE = 100;
    private static final int MAX_TAG = 120;
    /** The most notifications a page gets in a minute. */
    private static final int MOST = 10;
    private static final long MINUTE_MS = 60_000;

    private final Context context;
    /** When each notification of the last minute was shown. */
    private final ArrayDeque<Long> shown = new ArrayDeque<>();

    ReplyNotifications(Context context) {
        this.context = context;
    }

    /** Whether Android shows them: the person can switch off the app's notifications, or this kind alone. */
    boolean allowed() {
        NotificationManagerCompat manager = NotificationManagerCompat.from(context);
        NotificationChannelCompat channel = manager.getNotificationChannelCompat(CHANNEL);
        return (
            manager.areNotificationsEnabled() &&
            (channel == null || channel.getImportance() != NotificationManagerCompat.IMPORTANCE_NONE)
        );
    }

    /** Shows one, in the place of an earlier one with the same tag, and with a sound again. */
    void show(String title, String tag) {
        String name = plain(title, MAX_TITLE);
        if (name.isEmpty() || !allowed()) return;
        long now = SystemClock.elapsedRealtime();
        while (!shown.isEmpty() && now - shown.peekFirst() > MINUTE_MS) shown.pollFirst();
        if (shown.size() >= MOST) {
            Log.w(TAG, "Refused a notification: " + MOST + " in a minute");
            return;
        }
        shown.addLast(now);
        NotificationManagerCompat manager = NotificationManagerCompat.from(context);
        manager.createNotificationChannel(
            new NotificationChannelCompat.Builder(CHANNEL, NotificationManagerCompat.IMPORTANCE_DEFAULT)
                .setName(context.getString(R.string.reply_channel))
                .build()
        );
        Notification notification = new NotificationCompat.Builder(context, CHANNEL)
            .setSmallIcon(R.drawable.ic_notification)
            .setColor(context.getColor(R.color.accent))
            .setContentTitle(name)
            .setContentText(context.getString(R.string.reply_text))
            .setContentIntent(WorkService.openApp(context))
            .setCategory(NotificationCompat.CATEGORY_MESSAGE)
            .setAutoCancel(true)
            .build();
        try {
            manager.notify(plain(tag, MAX_TAG), NOTIFICATION, notification);
        } catch (SecurityException e) {
            // The person took the permission back at this moment.
            Log.w(TAG, "Android refused a notification", e);
        }
    }

    /**
     * A page's text on one line, `most` characters at most: without control characters, and without those that turn the
     * direction of the text around them.
     */
    private static String plain(String text, int most) {
        String line = text.replaceAll("[\\p{Cc}\\p{Zl}\\p{Zp}\\u202A-\\u202E\\u2066-\\u2069]+", " ").trim();
        if (line.length() <= most) return line;
        // Not in the middle of an emoji.
        return line.substring(0, Character.isHighSurrogate(line.charAt(most - 1)) ? most - 1 : most);
    }
}
