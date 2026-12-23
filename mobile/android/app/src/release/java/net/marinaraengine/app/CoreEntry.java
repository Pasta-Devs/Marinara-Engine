package net.marinaraengine.app;

import android.content.Intent;
import android.os.Bundle;

/**
 * A release build's CoreEntry: nothing starts the Engine's core yet (#11270). A debug build has its own in src/debug/,
 * which starts it from an intent extra for the emulator checks; this source set holds none of that.
 */
final class CoreEntry {

    private CoreEntry() {}

    static void onCreate(MainActivity activity, Intent intent, Bundle saved) {}

    static void onIntent(MainActivity activity, Intent intent) {}

    static void onDestroy(MainActivity activity) {}
}
