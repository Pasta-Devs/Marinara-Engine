package net.marinaraengine.app;

import android.content.Intent;
import android.os.Bundle;

/**
 * A release build's CoreEntry, which starts nothing: there the connect screen alone starts the Engine's core
 * (HostPlugin.startOnPhone()). A debug build has its own in src/debug/, which also starts it from an intent extra for
 * the emulator checks; this source set holds none of that.
 */
final class CoreEntry {

    private CoreEntry() {}

    static void onCreate(MainActivity activity, Intent intent, Bundle saved) {}

    static void onIntent(MainActivity activity, Intent intent) {}

    static void onDestroy(MainActivity activity) {}

    /** The lowest WebView major version the connect screen offers the Engine on this phone with. */
    static int floor() {
        return CoreView.WEBVIEW_FLOOR;
    }

    /** Whether the core's channels may go over sockets (CoreSockets). */
    static boolean sockets() {
        return true;
    }
}
