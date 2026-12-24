package net.marinaraengine.app;

import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import androidx.webkit.JavaScriptReplyProxy;
import java.util.concurrent.Executor;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;

/**
 * The core's end of one of the three channels between the app and the Engine's core (#11270): who sent a message, and
 * where the answer goes. The relay (CoreRelay), the files (DeviceFilesPlugin) and the HTTP (HostHttpPlugin) speak the
 * same messages over either of two roads:
 * - a socket of the core's worker (CoreSockets), which passes neither the app's UI thread nor the page's main thread;
 * - the web message listener that CoreView adds to the core's web view (Page, below), whose messages the web view hands
 *   over on the UI thread and takes on it alone. The core starts on it when a socket does not open, and a channel whose
 *   socket breaks goes on over it.
 */
abstract class CoreLink {

    /** What a channel does with the core's messages, whichever road brings them. */
    interface Receiver {
        /**
         * A message of the core's: `text`, or `bytes` when that is null. Any thread, in the order they were sent. It only
         * queues the message, since a socket hands it over under its server's lock.
         */
        void receive(CoreLink from, String text, byte[] bytes);

        /** `from` has closed and brings nothing more. Only a socket says so. Any thread. */
        void gone(CoreLink from);
    }

    private static final String TAG = "MarinaraCore";
    private static final Handler MAIN = new Handler(Looper.getMainLooper());

    /** Whether it carries bytes as they are, or as base64 text. */
    final boolean bytes;
    /** For the log: "a socket" or "the web view's message listener". */
    final String road;

    CoreLink(boolean bytes, String road) {
        this.bytes = bytes;
        this.road = road;
    }

    /** Sends a message, after those sent before it. When the other end has gone, nothing comes of it. Not the UI thread. */
    abstract void send(String text);

    abstract void send(byte[] bytes);

    /** Tells the log which road a channel has taken. */
    final void took(String channel) {
        Log.i(TAG, "The core's " + channel + " goes over " + road);
    }

    /** A thread of a channel's own, on which it does one thing after another. It ends when there is nothing to do. */
    static Executor thread(String name) {
        ThreadPoolExecutor thread = new ThreadPoolExecutor(1, 1, 10, TimeUnit.SECONDS, new LinkedBlockingQueue<>(), work -> {
            Thread made = new Thread(work, name);
            made.setDaemon(true);
            return made;
        });
        thread.allowCoreThreadTimeOut(true);
        return thread;
    }

    /** The page, through its web message listener. Two are equal when the web view gave them the same reply proxy. */
    static final class Page extends CoreLink {

        private final JavaScriptReplyProxy reply;

        Page(JavaScriptReplyProxy reply, boolean bytes) {
            super(bytes, "the web view's message listener");
            this.reply = reply;
        }

        @Override
        void send(String text) {
            post(() -> reply.postMessage(text));
        }

        @Override
        void send(byte[] bytes) {
            post(() -> reply.postMessage(bytes));
        }

        private static void post(Runnable message) {
            MAIN.post(() -> {
                try {
                    message.run();
                } catch (RuntimeException e) {
                    // The page has gone.
                    Log.w(TAG, "Could not send the core's page a message: " + e);
                }
            });
        }

        @Override
        public boolean equals(Object other) {
            return other instanceof Page && ((Page) other).reply == reply;
        }

        @Override
        public int hashCode() {
            return System.identityHashCode(reply);
        }
    }
}
