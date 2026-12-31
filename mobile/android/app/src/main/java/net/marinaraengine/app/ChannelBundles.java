package net.marinaraengine.app;

import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;
import android.util.Base64;
import android.util.Log;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.KeyFactory;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.PublicKey;
import java.security.Signature;
import java.security.spec.X509EncodedKeySpec;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import java.util.regex.Pattern;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * The Android app's release channels (mobile/README.md, "Release channels on the phones"). The repository's list
 * (release-channels.json on staging) names the channels; for each one but Latest Stable, CI puts a bundle on a rolling
 * pre-release (.github/workflows/mobile-channel-bundles.yml): a ZIP of one commit's core page, core and interface, and
 * channel.json, the ZIP's manifest signed with the channel bundle key. Latest Stable is the APK's own files.
 *
 * <p>A switch downloads the ZIP into files/channels/, checks it against the signed manifest and unpacks it, and the
 * next start of the core runs it (forStart()). The interface asks for all of it over the app's own server
 * (ChannelApi), and the app restarts the core when it is told to.
 *
 * <p>What a bundle must pass, before anything in it runs:
 * <ul>
 *   <li>its manifest is signed with the key in res/raw/channel_bundle_key.txt, which only an APK brings, and names
 *       this app, the channel and the branch the list has;
 *   <li>the ZIP has the manifest's size and SHA-256, and holds only plain names under core/, client/ and
 *       client-headers.json;
 *   <li>its nativeShell is this APK's NATIVE_SHELL: a branch whose Java code says something new waits for an APK;
 *   <li>its storage format is at least the data's, so the data never goes back to an older format.
 * </ul>
 * A bundle whose core twice did not get to "ready" is left: the next start runs the APK's own files, and the interface
 * says why. Before the first start of a bundle with a newer storage format than the APK's own, the app copies the data
 * folder to files/engine/backups/, since Latest Stable could not open it after that.
 *
 * <p>Threads: the settings and the state are guarded by the class. Downloads run on a thread of their own, one at a
 * time.
 */
final class ChannelBundles {

    private static final String TAG = "MarinaraChannels";

    /**
     * What the native side and a bundle's page say to each other: the relay, files and HTTP protocols, the socket
     * invitation, the embedder's objects. It comes from mobile/native-shell.json (app/build.gradle), which
     * build-channel-bundle.mjs also writes into each manifest; raise it when a change to the Java code or to those
     * protocols needs both halves.
     */
    static final int NATIVE_SHELL = BuildConfig.NATIVE_SHELL;
    static final int MANIFEST_FORMAT = 1;
    static final String STABLE = "stable";
    private static final String REPOSITORY = "Pasta-Devs/Marinara-Engine";
    private static final String LIST_URL = "https://raw.githubusercontent.com/" + REPOSITORY + "/staging/release-channels.json";
    private static final String RELEASES = "https://github.com/" + REPOSITORY + "/releases/download/channel-";
    private static final int LIST_MAX = 64 * 1024;
    private static final int MAX_CHANNELS = 20;
    /** How long a list stays good before the interface's next look asks GitHub again. */
    private static final long LIST_MS = 5 * 60_000;
    private static final int TIMEOUT_MS = 15_000;
    /** How many starts of a bundle may end before "ready" before the app goes back to its own files. */
    static final int EARLY_STOPS = 2;

    private static final Pattern CHANNEL_ID = Pattern.compile("[a-z0-9](?:[a-z0-9-]{0,30}[a-z0-9])?");
    private static final Pattern COMMIT = Pattern.compile("[0-9a-f]{40}");
    private static final Pattern HASH = Pattern.compile("[0-9a-f]{64}");
    private static final Pattern BRANCH = Pattern.compile("[A-Za-z0-9._/-]{1,100}");

    private static final String PREFERENCES = "channels";
    /** The channel the person picked last, and its label. */
    private static final String CHOSEN = "chosen";
    private static final String CHOSEN_LABEL = "chosenLabel";
    /** The bundle folder the core runs from; none for the APK's own files. */
    private static final String ACTIVE = "active";
    /** What the next start runs: a bundle folder's name, or STABLE for the APK's own files. */
    private static final String PENDING = "pending";
    /** Starts of the active bundle since its core was last ready. */
    private static final String STARTS = "starts";
    /** Why the app last went back to its own files or refused a bundle, and what it said. */
    private static final String PROBLEM = "problem";
    /** The pending bundle whose backup is made, or that needs none: only such a bundle becomes active at a start. */
    private static final String BACKED_UP = "backedUp";
    private static final String PROBLEM_DETAIL = "problemDetail";

    /** A bundle's manifest, as build-channel-bundle.mjs writes it. */
    static final class Manifest {

        final String channel;
        final String branch;
        final String commit;
        final String version;
        final String file;
        final String sha256;
        final int storageFormat;
        final int nativeShell;
        final long size;
        final long files;
        final long unpacked;
        /** The signed channel.json it was read from, kept beside the unpacked files. */
        final byte[] signed;

        private Manifest(JSONObject json, byte[] signed) throws JSONException {
            channel = json.getString("channel");
            branch = json.getString("branch");
            commit = json.getString("commit");
            version = json.getString("version");
            file = json.getString("file");
            sha256 = json.getString("sha256");
            storageFormat = json.getInt("storageFormat");
            nativeShell = json.getInt("nativeShell");
            size = json.getLong("size");
            files = json.getLong("files");
            unpacked = json.getLong("unpacked");
            this.signed = signed;
        }

        /** The folder's name in files/channels/: the channel and the commit. */
        String folderName() {
            return channel + "-" + commit.substring(0, 12);
        }
    }

    /** A channel of the list, with its bundle's manifest when it has one that passed. */
    static final class Channel {

        final String id;
        final String branch;
        final String label;
        final String warning;
        Manifest manifest;
        /** Why the channel cannot be picked, or null: no_bundle, offline, bad_bundle, needs_newer_app, needs_older_app. */
        String unavailable;

        Channel(String id, String branch, String label, String warning) {
            this.id = id;
            this.branch = branch;
            this.label = label;
            this.warning = warning;
        }
    }

    /** A download on its way. */
    static final class Work {

        final String id;
        volatile String phase = "download";
        volatile long done;
        final long total;
        volatile boolean cancelled;

        Work(String id, long total) {
            this.id = id;
            this.total = total;
        }
    }

    /** Why a step is refused, with a code that the interface explains. */
    static final class Refused extends Exception {

        final String code;

        Refused(String code, String detail) {
            super(detail);
            this.code = code;
        }
    }

    private static Context context;
    /** What the core runs from in this process, from its last start. */
    private static EngineFiles running;
    private static List<Channel> listed;
    private static boolean listedOnline;
    private static long listedAt;
    private static Work work;
    /** The last download's failure, for the interface's next look. */
    private static String failed;
    private static String failedDetail;

    private ChannelBundles() {}

    /** The app's context, set once by MainActivity. */
    static synchronized void init(Context app) {
        if (context == null) context = app.getApplicationContext();
    }

    private static SharedPreferences settings() {
        return context.getSharedPreferences(PREFERENCES, Context.MODE_PRIVATE);
    }

    /** The installer of a copy from Google Play, which updates it by itself and runs no code it did not review. */
    private static final String GOOGLE_PLAY = "com.android.vending";

    /**
     * Whether this copy offers release channels: its APK carries the key that bundles are checked with, and Google Play
     * did not install it. A copy from Google Play gets its versions from there alone.
     */
    static synchronized boolean available() {
        return publicKey() != null && !fromGooglePlay();
    }

    /** Why available() is false, for the interface: unsigned_build or store_install. */
    private static String unavailableReason() {
        return fromGooglePlay() ? "store_install" : "unsigned_build";
    }

    @SuppressWarnings("deprecation") // getInstallerPackageName, used only before Android 11.
    private static boolean fromGooglePlay() {
        try {
            PackageManager packages = context.getPackageManager();
            String name = context.getPackageName();
            String installer = Build.VERSION.SDK_INT >= Build.VERSION_CODES.R
                ? packages.getInstallSourceInfo(name).getInstallingPackageName()
                : packages.getInstallerPackageName(name);
            return GOOGLE_PLAY.equals(installer);
        } catch (PackageManager.NameNotFoundException | RuntimeException e) {
            // An installer that cannot be read counts as Google Play: no channels rather than code Google Play did not get.
            Log.w(TAG, "Could not read which app installed this one", e);
            return true;
        }
    }

    // Starting

    /**
     * The files the core runs from at this start: the pending switch applied, the active bundle when it still passes,
     * else the APK's own. Counts the start, and ready() ends the count. UI thread, before the core's web view is made.
     */
    static synchronized EngineFiles forStart(Context activity) {
        init(activity);
        SharedPreferences settings = settings();
        SharedPreferences.Editor edit = settings.edit();
        String pending = settings.getString(PENDING, null);
        // A copy from Google Play runs only the APK's own core, also when a GitHub copy that Google Play updated had a
        // channel on (with the same signing key it can). With data newer than that core opens, it refuses it unchanged.
        boolean store = fromGooglePlay();
        if (store && (pending != null || settings.contains(BACKED_UP))) {
            edit.remove(PENDING).remove(BACKED_UP).commit();
            pending = null;
        }
        // A bundle that needs a backup first waits for restartForChannel, which makes it with the core stopped: a start
        // that comes another way (the app closed and opened again) keeps what ran before.
        if (pending != null && !pending.equals(STABLE) && !pending.equals(settings.getString(BACKED_UP, null))) {
            try {
                if (needsBackup(installed(pending))) pending = null;
            } catch (Refused e) {
                // Checked again as the active bundle below.
            }
        }
        if (pending != null) {
            if (pending.equals(STABLE)) edit.remove(ACTIVE);
            else edit.putString(ACTIVE, pending);
            edit.remove(PENDING).remove(BACKED_UP).putInt(STARTS, 0).remove(PROBLEM).remove(PROBLEM_DETAIL).commit();
        } else if (settings.contains(BACKED_UP)) {
            // The core starts on what ran before and changes the data: a backup made before this start is out of date.
            edit.remove(BACKED_UP).commit();
        }
        String active = settings.getString(ACTIVE, null);
        running = EngineFiles.builtIn(context);
        if (active == null) return running;
        String problem = null;
        String detail = null;
        Manifest manifest = null;
        try {
            if (store) throw new Refused("store_install", null);
            manifest = installed(active);
            // The native shell first: a bundle this APK cannot run never stays, however its starts went.
            if (manifest.nativeShell != NATIVE_SHELL) {
                problem = manifest.nativeShell > NATIVE_SHELL ? "needs_newer_app" : "needs_older_app";
            } else if (settings.getInt(STARTS, 0) >= EARLY_STOPS) {
                problem = "early_stops";
                detail = manifest.commit;
            } else {
                Integer stored = dataFormat();
                if (stored != null && manifest.storageFormat < stored) problem = "older_than_data";
            }
        } catch (Refused e) {
            problem = e.code;
            detail = e.getMessage();
        }
        Integer data = dataFormat();
        if ("early_stops".equals(problem) && data != null && data > builtInFormat()) {
            // The APK's core cannot open this data, so going back to it would only show why: the bundle is the one core
            // that can, and it keeps its chance at each start. The picker says it stopped, and an update may fix it.
            Log.w(TAG, "The bundle " + active + " stopped early, and the APK's core cannot open format " + data + " data");
            edit.putInt(STARTS, 1).putString(PROBLEM, problem).putString(PROBLEM_DETAIL, detail).commit();
            running = EngineFiles.bundle(context, new File(root(), active), manifest);
            return running;
        }
        if (problem != null) {
            // With data newer than the APK's core opens, that core refuses it and says so (storage-blocked-server.ts),
            // without changing it.
            Log.w(TAG, "The app runs its own Engine: the bundle " + active + " did not pass (" + problem + ")");
            edit.remove(ACTIVE).putInt(STARTS, 0).putString(PROBLEM, problem).putString(PROBLEM_DETAIL, detail).commit();
            return running;
        }
        edit.putInt(STARTS, settings.getInt(STARTS, 0) + 1).commit();
        running = EngineFiles.bundle(context, new File(root(), active), manifest);
        Log.i(TAG, "The core runs the " + manifest.channel + " bundle of " + manifest.commit);
        return running;
    }

    /** The core said it is ready: its start counted for nothing. UI thread. */
    static synchronized void ready() {
        if (context == null || running == null) return;
        if (!running.isBuiltIn()) settings().edit().putInt(STARTS, 0).apply();
        // What an earlier channel left: the bundle that runs and the one that waits stay.
        Thread clean = new Thread(ChannelBundles::removeOthers, "marinara-channel-clean");
        clean.setDaemon(true);
        clean.start();
    }

    /** What the core runs from now, for the interface's files. The APK's own before any start. */
    static synchronized EngineFiles running(Context app) {
        init(app);
        return running != null ? running : EngineFiles.builtIn(context);
    }

    /** The manifest of an unpacked bundle, checked again: signature, folder name and files. */
    private static Manifest installed(String name) throws Refused {
        File folder = new File(root(), name);
        byte[] signed;
        try (InputStream in = new java.io.FileInputStream(new File(folder, "channel.json"))) {
            signed = read(in, LIST_MAX);
        } catch (IOException e) {
            throw new Refused("missing", e.getMessage());
        }
        Manifest manifest = verify(signed);
        if (!manifest.folderName().equals(name) || !new File(folder, "core/index.html").isFile()) {
            throw new Refused("missing", "The bundle's folder is not whole");
        }
        return manifest;
    }

    // The list

    /** The channels as the repository lists them, with their bundles; `fresh` asks GitHub again. Not the UI thread. */
    static List<Channel> channels(boolean fresh) {
        synchronized (ChannelBundles.class) {
            if (!fresh && listed != null && System.currentTimeMillis() - listedAt < LIST_MS) return listed;
        }
        List<Channel> channels = new ArrayList<>();
        boolean online = true;
        try {
            channels = parseList(new String(fetch(LIST_URL, LIST_MAX), StandardCharsets.UTF_8));
        } catch (IOException | JSONException e) {
            online = false;
        }
        // Latest Stable and Staging are there without a list, as on every install (release-channels.ts).
        if (channels.stream().noneMatch(one -> one.id.equals(STABLE))) channels.add(0, new Channel(STABLE, "main", "Latest Stable", null));
        if (channels.stream().noneMatch(one -> one.id.equals("staging"))) {
            channels.add(new Channel("staging", "staging", "Staging/UAT", null));
        }
        for (Channel channel : channels) {
            if (channel.id.equals(STABLE)) continue;
            try {
                byte[] signed = fetch(RELEASES + channel.id + "/channel.json", LIST_MAX);
                Manifest manifest = verify(signed);
                if (!manifest.channel.equals(channel.id) || !manifest.branch.equals(channel.branch)) {
                    throw new Refused("bad_bundle", "The bundle is another channel's");
                }
                channel.manifest = manifest;
                if (manifest.nativeShell > NATIVE_SHELL) channel.unavailable = "needs_newer_app";
                else if (manifest.nativeShell < NATIVE_SHELL) channel.unavailable = "needs_older_app";
            } catch (NotThere e) {
                channel.unavailable = "no_bundle";
            } catch (IOException e) {
                channel.unavailable = "offline";
            } catch (Refused e) {
                Log.w(TAG, "The " + channel.id + " bundle was refused: " + e.getMessage());
                channel.unavailable = "bad_bundle";
            }
        }
        synchronized (ChannelBundles.class) {
            listed = channels;
            listedOnline = online;
            listedAt = System.currentTimeMillis();
            return listed;
        }
    }

    /** release-channels.json, by the rules of release-channels.ts: an entry that breaks one is left out. */
    static List<Channel> parseList(String text) throws JSONException {
        JSONArray entries = new JSONObject(text).getJSONArray("channels");
        List<Channel> channels = new ArrayList<>();
        for (int index = 0; index < entries.length() && channels.size() < MAX_CHANNELS; index++) {
            JSONObject entry = entries.optJSONObject(index);
            if (entry == null) continue;
            String id = entry.optString("id");
            String branch = entry.optString("branch");
            String label = plain(entry.optString("label"), 60);
            if (!CHANNEL_ID.matcher(id).matches() || !safeBranch(branch) || label == null) continue;
            if (channels.stream().anyMatch(one -> one.id.equals(id))) continue;
            channels.add(new Channel(id, branch, label, plain(entry.optString("warning"), 300)));
        }
        return channels;
    }

    private static boolean safeBranch(String name) {
        if (!BRANCH.matcher(name).matches() || name.startsWith("-") || name.startsWith("/") || name.endsWith("/")) return false;
        if (name.endsWith(".") || name.startsWith(".") || name.contains("..") || name.contains("//") || name.contains("/.")) return false;
        for (String part : name.split("/")) if (part.endsWith(".lock")) return false;
        return !name.equals("HEAD");
    }

    /** One line of text of at most `max` characters, or null. */
    private static String plain(String text, int max) {
        if (text == null) return null;
        String line = text.replaceAll("[\\u0000-\\u001f\\u007f\\u061c\\u200e\\u200f\\u2028\\u2029\\u202a-\\u202e\\u2066-\\u2069]", " ").trim();
        return line.isEmpty() || line.length() > max ? null : line;
    }

    // Checking a manifest

    /** The key bundles are signed with, from res/raw; null in a build without one. */
    private static PublicKey publicKey() {
        if (context == null) return null;
        try (InputStream in = context.getResources().openRawResource(R.raw.channel_bundle_key)) {
            String text = new String(read(in, 4096), StandardCharsets.US_ASCII).replaceAll("\\s", "");
            if (text.isEmpty()) return null;
            return KeyFactory.getInstance("EC").generatePublic(new X509EncodedKeySpec(Base64.decode(text, Base64.DEFAULT)));
        } catch (Exception e) {
            Log.w(TAG, "The channel bundle key cannot be read", e);
            return null;
        }
    }

    /** A signed channel.json's manifest, once the signature and every field pass. */
    static Manifest verify(byte[] signed) throws Refused {
        PublicKey key = publicKey();
        if (key == null) throw new Refused("unsigned_build", "This build of the app has no channel bundle key");
        try {
            JSONObject outer = new JSONObject(new String(signed, StandardCharsets.UTF_8));
            byte[] manifest = Base64.decode(outer.getString("manifest"), Base64.DEFAULT);
            byte[] signature = Base64.decode(outer.getString("signature"), Base64.DEFAULT);
            Signature check = Signature.getInstance("SHA256withECDSA");
            check.initVerify(key);
            check.update(manifest);
            if (!check.verify(signature)) throw new Refused("bad_bundle", "The manifest's signature does not match");
            JSONObject json = new JSONObject(new String(manifest, StandardCharsets.UTF_8));
            if (json.getInt("format") != MANIFEST_FORMAT) throw new Refused("needs_newer_app", "A manifest of another format");
            if (!context.getPackageName().equals(json.getString("app"))) throw new Refused("bad_bundle", "A bundle for another app");
            Manifest read = new Manifest(json, signed);
            boolean fine =
                CHANNEL_ID.matcher(read.channel).matches() &&
                !read.channel.equals(STABLE) &&
                safeBranch(read.branch) &&
                COMMIT.matcher(read.commit).matches() &&
                HASH.matcher(read.sha256).matches() &&
                read.file.equals("bundle-" + read.commit.substring(0, 12) + ".zip") &&
                read.size > 0 &&
                read.files > 0 &&
                read.unpacked > 0 &&
                read.storageFormat > 0;
            if (!fine) throw new Refused("bad_bundle", "The manifest has a field out of its range");
            return read;
        } catch (JSONException | IllegalArgumentException | java.security.GeneralSecurityException e) {
            throw new Refused("bad_bundle", "The manifest cannot be read: " + e.getMessage());
        }
    }

    // Formats

    /** The storage format of the data on this phone, or null before the core's first start. */
    static Integer dataFormat() {
        File store = new File(context.getFilesDir(), "engine/data/storage");
        for (String name : new String[] { "manifest.json", "manifest.json.bak" }) {
            try (InputStream in = new java.io.FileInputStream(new File(store, name))) {
                JSONObject manifest = new JSONObject(new String(read(in, 1 << 20), StandardCharsets.UTF_8));
                if (manifest.has("version")) return manifest.getInt("version");
            } catch (IOException | JSONException e) {
                // The other one.
            }
        }
        return null;
    }

    /** The storage format of the APK's own core (assets/core/storage-format.json). */
    static int builtInFormat() {
        try (InputStream in = context.getAssets().open("core/storage-format.json")) {
            return new JSONObject(new String(read(in, 4096), StandardCharsets.UTF_8)).getInt("storageFormat");
        } catch (IOException | JSONException e) {
            return 0;
        }
    }

    // State, for the interface

    /** Everything the interface's Release channel section shows (ChannelApi). Not the UI thread: it may ask GitHub. */
    static JSONObject state(boolean fresh) throws JSONException {
        JSONObject state = new JSONObject();
        boolean available = available();
        state.put("available", available);
        if (!available) return state.put("reason", unavailableReason());
        List<Channel> channels = channels(fresh);
        Integer data = dataFormat();
        int own = builtInFormat();
        JSONArray list = new JSONArray();
        for (Channel channel : channels) {
            JSONObject one = new JSONObject().put("id", channel.id).put("label", channel.label).put("branch", channel.branch);
            if (channel.warning != null) one.put("warning", channel.warning);
            String unavailable = channel.unavailable;
            if (channel.manifest != null) {
                one.put("commit", channel.manifest.commit).put("version", channel.manifest.version).put("size", channel.manifest.size);
                if (unavailable == null && data != null && channel.manifest.storageFormat < data) unavailable = "older_than_data";
                if (unavailable == null && channel.manifest.storageFormat > own) one.put("newerFormat", true);
            }
            if (channel.id.equals(STABLE) && data != null && data > own) unavailable = "stable_too_old";
            if (unavailable != null) one.put("unavailable", unavailable);
            list.put(one);
        }
        state.put("channels", list).put("online", listedOnline);
        synchronized (ChannelBundles.class) {
            SharedPreferences settings = settings();
            EngineFiles now = running != null ? running : EngineFiles.builtIn(context);
            JSONObject current = new JSONObject();
            if (now.isBuiltIn()) current.put("id", STABLE);
            else current.put("id", now.manifest.channel).put("commit", now.manifest.commit).put("version", now.manifest.version);
            state.put("running", current);
            state.put("chosen", settings.getString(CHOSEN, STABLE));
            String pending = settings.getString(PENDING, null);
            if (pending != null) {
                JSONObject next = new JSONObject();
                if (pending.equals(STABLE)) next.put("id", STABLE);
                else {
                    try {
                        Manifest manifest = installed(pending);
                        next.put("id", manifest.channel).put("commit", manifest.commit).put("backup", needsBackup(manifest));
                    } catch (Refused e) {
                        next = null;
                    }
                }
                if (next != null) state.put("pending", next);
            }
            String problem = failed != null ? failed : settings.getString(PROBLEM, null);
            if (problem != null) {
                String detail = failed != null ? failedDetail : settings.getString(PROBLEM_DETAIL, null);
                state.put("problem", new JSONObject().put("code", problem).put("detail", detail == null ? JSONObject.NULL : detail));
            }
            if (work != null) {
                state.put("work", new JSONObject().put("id", work.id).put("phase", work.phase).put("done", work.done).put("total", work.total));
            }
            String chosen = settings.getString(CHOSEN, STABLE);
            if (!now.isBuiltIn() && pending == null && work == null) {
                for (Channel channel : channels) {
                    if (!channel.id.equals(chosen) || channel.manifest == null || channel.unavailable != null) continue;
                    if (!channel.manifest.commit.equals(now.manifest.commit)) {
                        state.put("update", new JSONObject().put("id", channel.id).put("commit", channel.manifest.commit));
                    }
                }
            }
        }
        return state;
    }

    // Switching

    /**
     * Picks a channel: Latest Stable at once, another one once its bundle is downloaded and checked, on a thread of its
     * own. Returns "restart" when the next start runs it, or "downloading". Not the UI thread.
     */
    static String switchTo(String id) throws Refused {
        if (!available()) throw new Refused(unavailableReason(), null);
        Channel channel = null;
        for (Channel one : channels(false)) if (one.id.equals(id)) channel = one;
        if (channel == null) throw new Refused("not_listed", id);
        Integer data = dataFormat();
        synchronized (ChannelBundles.class) {
            if (work != null) throw new Refused("busy", work.id);
            failed = null;
            failedDetail = null;
            settings().edit().remove(PROBLEM).remove(PROBLEM_DETAIL).apply();
            if (id.equals(STABLE)) {
                if (data != null && data > builtInFormat()) throw new Refused("stable_too_old", String.valueOf(data));
                settings().edit().putString(PENDING, STABLE).remove(BACKED_UP).putString(CHOSEN, STABLE).remove(CHOSEN_LABEL).commit();
                return "restart";
            }
        }
        if (channel.unavailable != null) throw new Refused(channel.unavailable, null);
        Manifest manifest = channel.manifest;
        if (data != null && manifest.storageFormat < data) throw new Refused("older_than_data", String.valueOf(data));
        long room = root().getUsableSpace();
        long needed = manifest.size + manifest.unpacked + (64L << 20);
        if (room < needed) throw new Refused("no_room", String.valueOf(needed));
        String label = channel.label;
        synchronized (ChannelBundles.class) {
            try {
                installed(manifest.folderName());
                settings().edit().putString(PENDING, manifest.folderName()).remove(BACKED_UP).putString(CHOSEN, id).putString(CHOSEN_LABEL, label).commit();
                return "restart";
            } catch (Refused notYet) {
                // Downloaded next.
            }
            // Another switch may have started since the check above, which left the lock.
            if (work != null) throw new Refused("busy", work.id);
            Work started = work = new Work(id, manifest.size);
            Thread thread = new Thread(() -> download(started, manifest, label), "marinara-channel");
            thread.setDaemon(true);
            thread.start();
        }
        return "downloading";
    }

    /** Stops the download on its way, if there is one. */
    static synchronized void cancel() {
        if (work != null) work.cancelled = true;
    }

    private static void download(Work started, Manifest manifest, String label) {
        File root = root();
        File part = new File(root, ".download-" + manifest.folderName() + ".zip");
        File unpacking = new File(root, ".unpack-" + manifest.folderName());
        File folder = new File(root, manifest.folderName());
        try {
            removeAll(part);
            removeAll(unpacking);
            MessageDigest sha = MessageDigest.getInstance("SHA-256");
            HttpURLConnection connection = open(RELEASES + manifest.channel + "/" + manifest.file);
            try (InputStream in = connection.getInputStream(); OutputStream out = new FileOutputStream(part)) {
                byte[] buffer = new byte[64 * 1024];
                for (int read; (read = in.read(buffer)) != -1;) {
                    if (started.cancelled) throw new Refused("cancelled", null);
                    started.done += read;
                    if (started.done > manifest.size) throw new Refused("bad_bundle", "The ZIP is larger than its manifest says");
                    sha.update(buffer, 0, read);
                    out.write(buffer, 0, read);
                }
            } finally {
                connection.disconnect();
            }
            if (started.done != manifest.size || !hex(sha.digest()).equals(manifest.sha256)) {
                throw new Refused("bad_bundle", "The ZIP is not the one its manifest names");
            }
            started.phase = "unpack";
            unpack(part, unpacking, manifest, started);
            try (FileOutputStream out = new FileOutputStream(new File(unpacking, "channel.json"))) {
                out.write(manifest.signed);
                out.getFD().sync();
            }
            // The folder and PENDING change under the lock that removeOthers takes, so it never sees one without the other,
            // and a cancel that came during the last file still counts.
            synchronized (ChannelBundles.class) {
                if (started.cancelled) throw new Refused("cancelled", null);
                removeAll(folder);
                if (!unpacking.renameTo(folder)) throw new IOException("The bundle's folder could not be moved into place");
                settings()
                    .edit()
                    .putString(PENDING, manifest.folderName())
                    .remove(BACKED_UP)
                    .putString(CHOSEN, manifest.channel)
                    .putString(CHOSEN_LABEL, label)
                    .commit();
            }
            Log.i(TAG, "The " + manifest.channel + " bundle of " + manifest.commit + " is ready for the next start");
        } catch (Refused e) {
            fail(e.code, e.getMessage());
        } catch (IOException | NoSuchAlgorithmException | RuntimeException e) {
            Log.w(TAG, "The " + manifest.channel + " bundle did not download", e);
            fail(started.cancelled ? "cancelled" : "download_failed", e.getMessage());
        } finally {
            removeAll(part);
            removeAll(unpacking);
            synchronized (ChannelBundles.class) {
                if (work == started) work = null;
            }
        }
    }

    private static synchronized void fail(String code, String detail) {
        if ("cancelled".equals(code)) return;
        failed = code;
        failedDetail = detail;
    }

    /** Unpacks the checked ZIP: only names that build-channel-bundle.mjs's isBundleEntry takes, within the manifest's sizes. */
    private static void unpack(File zip, File into, Manifest manifest, Work started) throws IOException, Refused {
        long files = 0;
        long bytes = 0;
        // Room for a little more than the manifest says, since it counts a file's bytes and not the folder's.
        long most = manifest.unpacked + (1L << 20);
        byte[] buffer = new byte[64 * 1024];
        try (ZipInputStream in = new ZipInputStream(new java.io.FileInputStream(zip))) {
            for (ZipEntry entry; (entry = in.getNextEntry()) != null;) {
                if (started.cancelled) throw new Refused("cancelled", null);
                String name = entry.getName();
                if (entry.isDirectory()) continue;
                if (!isBundleEntry(name)) throw new Refused("bad_bundle", "The ZIP holds " + name);
                if (++files > manifest.files) throw new Refused("bad_bundle", "The ZIP holds more files than its manifest says");
                File file = new File(into, name);
                File parent = file.getParentFile();
                if (parent != null && !parent.isDirectory() && !parent.mkdirs()) throw new IOException("No folder for " + name);
                try (OutputStream out = new FileOutputStream(file)) {
                    for (int read; (read = in.read(buffer)) != -1;) {
                        bytes += read;
                        if (bytes > most) throw new Refused("bad_bundle", "The ZIP unpacks to more than its manifest says");
                        out.write(buffer, 0, read);
                    }
                }
            }
        }
        if (files != manifest.files || !new File(into, "core/index.html").isFile() || !new File(into, "client/index.html").isFile()) {
            throw new Refused("bad_bundle", "The ZIP lacks files its manifest names");
        }
    }

    /** The rule of isBundleEntry in mobile/build-channel-bundle.mjs. */
    static boolean isBundleEntry(String name) {
        if (name == null || name.isEmpty() || name.length() > 1024) return false;
        String[] parts = name.split("/", -1);
        for (String part : parts) {
            if (part.isEmpty() || part.equals(".") || part.equals("..") || part.indexOf('\\') >= 0 || part.indexOf('\0') >= 0) {
                return false;
            }
        }
        if (parts.length == 1) return parts[0].equals("client-headers.json");
        return parts[0].equals("core") || parts[0].equals("client");
    }

    // Restarting

    /** Whether the first start of this bundle must copy the data first: its format is newer than the data's. */
    static boolean needsBackup(Manifest manifest) {
        Integer data = dataFormat();
        return data != null && manifest.storageFormat > data;
    }

    /**
     * Copies the data folder to files/engine/backups/before-<channel>-<time> when the pending bundle needs it. Call with
     * the core stopped. Not the UI thread. Throws when the copy fails, and the switch then waits.
     */
    static void backUpForPending() throws IOException {
        String pending;
        synchronized (ChannelBundles.class) {
            pending = settings().getString(PENDING, null);
            // A second request for the same switch while the core stays stopped: its copy is made already.
            if (pending != null && pending.equals(settings().getString(BACKED_UP, null))) return;
        }
        if (pending == null || pending.equals(STABLE)) return;
        Manifest manifest;
        try {
            manifest = installed(pending);
        } catch (Refused e) {
            return;
        }
        if (!needsBackup(manifest)) {
            backedUp(pending);
            return;
        }
        File data = new File(context.getFilesDir(), "engine/data");
        String time = new SimpleDateFormat("yyyyMMdd-HHmmss", Locale.ROOT).format(new Date());
        File backup = new File(context.getFilesDir(), "engine/backups/before-" + manifest.channel + "-" + time);
        File partial = new File(backup.getPath() + ".partial");
        removePartialBackups();
        copying = true;
        try {
            copyAll(data, partial);
            if (!partial.renameTo(backup)) throw new IOException("The backup could not be moved into place");
        } catch (IOException | RuntimeException e) {
            // A full phone stops the copy: what was copied goes, so that the space is there for the next try.
            removeAll(partial);
            throw e;
        } finally {
            copying = false;
        }
        backedUp(pending);
        Log.i(TAG, "The data was copied to " + backup + " before the first start of the " + manifest.channel + " bundle");
    }

    /** A backup is being copied: the cleanup after a start leaves its .partial folder alone. */
    private static volatile boolean copying;

    /** Deletes the copies that a stopped backup left in files/engine/backups (the app ended during the copy). */
    static void removePartialBackups() {
        File[] all = new File(context.getFilesDir(), "engine/backups").listFiles();
        if (all == null) return;
        for (File folder : all) {
            if (folder.getName().startsWith("before-") && folder.getName().endsWith(".partial")) removeAll(folder);
        }
    }

    private static synchronized void backedUp(String pending) {
        if (pending.equals(settings().getString(PENDING, null))) settings().edit().putString(BACKED_UP, pending).commit();
    }

    /** The backup before a switch failed: the switch is dropped, and the interface says why. */
    static synchronized void backupFailed(String detail) {
        settings().edit().remove(PENDING).putString(PROBLEM, "backup_failed").putString(PROBLEM_DETAIL, detail).commit();
    }

    /** Deletes every bundle but the one that runs and the one that waits. Returns the bytes freed. */
    static synchronized long removeOthers() {
        if (!copying) removePartialBackups();
        String active = settings().getString(ACTIVE, null);
        String pending = settings().getString(PENDING, null);
        File[] all = root().listFiles();
        long freed = 0;
        if (all == null) return 0;
        for (File folder : all) {
            if (work != null && folder.getName().startsWith(".")) continue;
            if (folder.getName().equals(active) || folder.getName().equals(pending)) continue;
            freed += sizeOf(folder);
            removeAll(folder);
        }
        return freed;
    }

    // Files and the network

    private static File root() {
        File root = new File(context.getFilesDir(), "channels");
        if (!root.isDirectory() && !root.mkdirs()) Log.w(TAG, "files/channels cannot be made");
        return root;
    }

    /** A 404 of GitHub's: the channel has no bundle yet. */
    private static final class NotThere extends IOException {

        NotThere(String url) {
            super(url);
        }
    }

    private static HttpURLConnection open(String address) throws IOException {
        HttpURLConnection connection = (HttpURLConnection) new URL(address).openConnection();
        connection.setConnectTimeout(TIMEOUT_MS);
        connection.setReadTimeout(TIMEOUT_MS);
        connection.setInstanceFollowRedirects(true);
        connection.setUseCaches(false);
        connection.setRequestProperty("User-Agent", "MarinaraEngineApp");
        int status = connection.getResponseCode();
        if (status == 404) {
            connection.disconnect();
            throw new NotThere(address);
        }
        if (status != 200) {
            connection.disconnect();
            throw new IOException("GitHub answered " + status);
        }
        return connection;
    }

    private static byte[] fetch(String address, int most) throws IOException {
        HttpURLConnection connection = open(address);
        try (InputStream in = connection.getInputStream()) {
            return read(in, most);
        } finally {
            connection.disconnect();
        }
    }

    private static byte[] read(InputStream in, int most) throws IOException {
        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        byte[] buffer = new byte[8192];
        for (int read; (read = in.read(buffer)) != -1;) {
            bytes.write(buffer, 0, read);
            if (bytes.size() > most) throw new IOException("Larger than " + most + " bytes");
        }
        return bytes.toByteArray();
    }

    private static String hex(byte[] bytes) {
        StringBuilder text = new StringBuilder(bytes.length * 2);
        for (byte one : bytes) text.append(String.format(Locale.ROOT, "%02x", one));
        return text.toString();
    }

    /** Copies a folder with everything in it; links are left out. */
    private static void copyAll(File from, File to) throws IOException {
        if (java.nio.file.Files.isSymbolicLink(from.toPath())) return;
        if (from.isDirectory()) {
            if (!to.isDirectory() && !to.mkdirs()) throw new IOException("No folder " + to);
            File[] children = from.listFiles();
            // An unreadable folder must not pass for an empty one: the backup would miss it.
            if (children == null) throw new IOException("The folder " + from + " cannot be read");
            for (File child : children) copyAll(child, new File(to, child.getName()));
            return;
        }
        if (!from.isFile()) return;
        java.nio.file.Files.copy(from.toPath(), to.toPath(), java.nio.file.StandardCopyOption.REPLACE_EXISTING);
    }

    private static long sizeOf(File file) {
        if (java.nio.file.Files.isSymbolicLink(file.toPath())) return 0;
        if (!file.isDirectory()) return file.length();
        long size = 0;
        File[] children = file.listFiles();
        if (children != null) for (File child : children) size += sizeOf(child);
        return size;
    }

    /** Removes a file or a folder with everything in it, never what a link points to. */
    static void removeAll(File file) {
        if (file.isDirectory() && !java.nio.file.Files.isSymbolicLink(file.toPath())) {
            File[] children = file.listFiles();
            if (children != null) for (File child : children) removeAll(child);
        }
        if (file.exists() || java.nio.file.Files.isSymbolicLink(file.toPath())) {
            if (!file.delete()) Log.w(TAG, "Could not delete " + file);
        }
    }
}
