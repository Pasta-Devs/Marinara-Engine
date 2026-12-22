package net.marinaraengine.app;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

/** The app's only screen: Capacitor's web view, with the connect screen and the chosen Engine (see HostPlugin). */
public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(HostPlugin.class);
        registerPlugin(DeviceFilesPlugin.class);
        registerPlugin(HostHttpPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
    }
}
