package net.marinaraengine.app;

import android.content.Context;
import android.content.res.AssetManager;
import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;

/**
 * Where the Engine's core page (core/) and its interface (client/, client-headers.json) come from: the APK's assets, or
 * the folder of a release channel's bundle that ChannelBundles chose for this start of the core. CoreView and
 * InterfaceFiles read through it, by the same names the assets have.
 */
final class EngineFiles {

    private final AssetManager assets;
    /** The bundle's folder, or null for the APK's own assets. */
    final File folder;
    /** The bundle's manifest, or null for the APK's own assets. */
    final ChannelBundles.Manifest manifest;

    private EngineFiles(AssetManager assets, File folder, ChannelBundles.Manifest manifest) {
        this.assets = assets;
        this.folder = folder;
        this.manifest = manifest;
    }

    /** The files inside the APK. */
    static EngineFiles builtIn(Context context) {
        return new EngineFiles(context.getAssets(), null, null);
    }

    /** The files of a bundle that ChannelBundles unpacked and checked. */
    static EngineFiles bundle(Context context, File folder, ChannelBundles.Manifest manifest) {
        return new EngineFiles(context.getAssets(), folder, manifest);
    }

    /** Whether these are the APK's own files. */
    boolean isBuiltIn() {
        return folder == null;
    }

    /**
     * Opens a file by its name in assets/, such as core/index.html. Throws when there is none. The callers check the
     * name first (CoreView.assetPath); a name with an empty, "." or ".." part is refused here as well, so nothing
     * outside the bundle's folder is ever opened.
     */
    InputStream open(String name) throws IOException {
        for (String part : name.split("/", -1)) {
            if (part.isEmpty() || part.equals(".") || part.equals("..") || part.indexOf('\\') >= 0 || part.indexOf('\0') >= 0) {
                throw new IOException("Not a file of the Engine: " + name);
            }
        }
        if (folder == null) return assets.open(name);
        File file = new File(folder, name);
        if (!file.isFile()) throw new IOException("No such file in the bundle: " + name);
        return new FileInputStream(file);
    }
}
