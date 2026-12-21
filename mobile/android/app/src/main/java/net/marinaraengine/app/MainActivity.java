package net.marinaraengine.app;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

/** The app's only screen: Capacitor's web view, with the connect screen and the chosen Engine (see HostPlugin). */
public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(HostPlugin.class);
        // MEASUREMENT ONLY (chore/phone-storage-measure, not for merge): way A3 of mobile/scripts/storage-measure.
        registerPlugin(FilesPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
    }
}
