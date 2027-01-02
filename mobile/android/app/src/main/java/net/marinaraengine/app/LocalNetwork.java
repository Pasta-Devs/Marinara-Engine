package net.marinaraengine.app;

import android.Manifest;
import android.content.Context;
import android.content.pm.PackageManager;
import android.net.ConnectivityManager;
import android.net.LinkProperties;
import android.net.Network;
import android.net.RouteInfo;
import android.os.Build;
import android.system.ErrnoException;
import android.system.OsConstants;
import java.io.IOException;
import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.InetAddress;
import java.net.UnknownHostException;
import java.util.Locale;

/**
 * Android 17's local network permission ("Nearby devices" in Android's settings). Without it Android drops what an app
 * that targets SDK 37 sends to the network the phone is on, the web view's own requests included. A connection then
 * hears nothing and times out, so the app finds out first whether an address needs the permission, and asks for it
 * then (HostPlugin.askForLocalNetwork). Earlier Android versions have no such permission, and nothing here runs there.
 */
final class LocalNetwork {

    static final String PERMISSION = Manifest.permission.ACCESS_LOCAL_NETWORK;
    /** The discard port. */
    private static final int NO_SERVICE = 9;

    private LocalNetwork() {}

    /**
     * Whether Android keeps the app from a host, a name or an IP address, until the person allows the local network.
     * It may look the name up, so never on the UI thread. A name that does not resolve is not blocked: the request
     * that follows says so.
     */
    static boolean blocks(Context context, String host) {
        if (allowed(context)) return false;
        if (isLocalName(host)) return true;
        try {
            for (InetAddress address : InetAddress.getAllByName(host)) {
                if (blocks(context, address)) return true;
            }
        } catch (UnknownHostException e) {
            return false;
        }
        return false;
    }

    /** Whether a name is looked up on the local network itself: Android documents that this needs the permission too. */
    private static boolean isLocalName(String host) {
        String name = host.toLowerCase(Locale.ROOT);
        return name.endsWith(".local") || name.endsWith(".local.");
    }

    /** The same for one address. Not on the UI thread. */
    static boolean blocks(Context context, InetAddress address) {
        return !allowed(context) && mayBeLocal(context, address) && drops(address);
    }

    private static boolean allowed(Context context) {
        return (
            Build.VERSION.SDK_INT < Build.VERSION_CODES.CINNAMON_BUN ||
            context.checkSelfPermission(PERMISSION) == PackageManager.PERMISSION_GRANTED
        );
    }

    /**
     * Whether an address is private or link-local, or on a network the phone is on, where IPv6 ones are often public. All
     * networks count, because behind a VPN the active one is the VPN's.
     */
    @SuppressWarnings("deprecation") // getAllNetworks: only a callback, which answers later, would list them otherwise.
    private static boolean mayBeLocal(Context context, InetAddress address) {
        if (address.isLoopbackAddress()) return false;
        if (address.isSiteLocalAddress() || address.isLinkLocalAddress()) return true;
        byte[] bytes = address.getAddress();
        // 100.64.0.0/10, a provider's private addresses, which Android's documentation counts too.
        if (bytes.length == 4 && bytes[0] == 100 && (bytes[1] & 0xc0) == 64) return true;
        ConnectivityManager connectivity = context.getSystemService(ConnectivityManager.class);
        for (Network network : connectivity.getAllNetworks()) {
            LinkProperties link = connectivity.getLinkProperties(network);
            if (link == null) continue;
            for (RouteInfo route : link.getRoutes()) {
                if (!route.hasGateway() && !route.isDefaultRoute() && route.matches(address)) return true;
            }
        }
        return false;
    }

    /**
     * Whether Android drops what the app sends to an address: it answers an empty UDP packet with EPERM, at once, and
     * the packet does not leave the phone. Only Android can tell. Its documentation counts every private address on
     * Wi-Fi, while Android 17's first images count only the phone's own subnet, and never an address behind a VPN
     * such as Tailscale's. A private address that needs no permission gets the empty packet.
     */
    private static boolean drops(InetAddress address) {
        try (DatagramSocket socket = new DatagramSocket()) {
            socket.send(new DatagramPacket(new byte[0], 0, address, NO_SERVICE));
            return false;
        } catch (IOException e) {
            Throwable cause = e.getCause();
            return cause instanceof ErrnoException && ((ErrnoException) cause).errno == OsConstants.EPERM;
        }
    }
}
