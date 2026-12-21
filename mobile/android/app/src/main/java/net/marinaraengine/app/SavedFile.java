package net.marinaraengine.app;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.webkit.MimeTypeMap;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.Locale;
import java.util.function.Consumer;

/**
 * A new file in the phone's shared Downloads folder. It never replaces a file that is there: Android 10 and later name
 * a second "notes.txt" "notes (1).txt" in MediaStore, and this class does the same on Android 8 and 9, where the app
 * writes the folder itself with the storage permission (MediaStore has no Downloads collection before Android 10).
 */
final class SavedFile {

    /** The name the file got, which may differ from the one asked for. */
    String name;
    final String mime;
    /** What Open shows: a MediaStore item. On Android 8 and 9, set when the media scanner has seen the file. */
    Uri uri;

    private final OutputStream out;
    private final File file;

    private SavedFile(String name, String mime, Uri uri, File file, OutputStream out) {
        this.name = name;
        this.mime = mime;
        this.uri = uri;
        this.file = file;
        this.out = out;
    }

    /** Creates the file, empty and hidden until finish(). Android 8 and 9 need the storage permission first. */
    @SuppressWarnings("deprecation") // Environment.getExternalStoragePublicDirectory, used only before Android 10.
    static SavedFile create(Context context, String name) throws IOException {
        String mime = mimeOf(name);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            ContentResolver resolver = context.getContentResolver();
            ContentValues values = new ContentValues();
            values.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
            values.put(MediaStore.MediaColumns.MIME_TYPE, mime);
            values.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
            values.put(MediaStore.MediaColumns.IS_PENDING, 1);
            Uri uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
            if (uri == null) throw new IOException("MediaStore did not create the file");
            try {
                OutputStream out = resolver.openOutputStream(uri);
                if (out == null) throw new IOException("MediaStore did not open the file");
                return new SavedFile(name, mime, uri, null, out);
            } catch (IOException | RuntimeException e) {
                // No pending item stays behind, hidden and holding the name.
                resolver.delete(uri, null, null);
                throw e;
            }
        }
        File folder = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS);
        if (!folder.isDirectory() && !folder.mkdirs()) throw new IOException("No Downloads folder");
        int dot = name.lastIndexOf('.');
        String base = dot > 0 ? name.substring(0, dot) : name;
        String extension = dot > 0 ? name.substring(dot) : "";
        for (int copy = 0; copy < 1000; copy++) {
            File file = new File(folder, copy == 0 ? name : base + " (" + copy + ")" + extension);
            // createNewFile is atomic: two saves of one name never get the same file.
            if (!file.createNewFile()) continue;
            try {
                return new SavedFile(file.getName(), mime, null, file, new FileOutputStream(file));
            } catch (IOException | RuntimeException e) {
                // No empty file stays behind in Downloads.
                file.delete();
                throw e;
            }
        }
        throw new IOException("No free name in Downloads");
    }

    void write(byte[] bytes) throws IOException {
        out.write(bytes);
    }

    void copy(InputStream in) throws IOException {
        byte[] buffer = new byte[64 * 1024];
        for (int read; (read = in.read(buffer)) != -1; ) out.write(buffer, 0, read);
    }

    /** Closes the file and shows it in Downloads, then calls back on some thread with this file, ready to open. */
    void finish(Context context, Consumer<SavedFile> done) throws IOException {
        out.close();
        if (file != null) {
            MediaScannerConnection.scanFile(context, new String[] { file.getPath() }, new String[] { mime }, (path, scanned) -> {
                uri = scanned;
                done.accept(this);
            });
            return;
        }
        ContentResolver resolver = context.getContentResolver();
        ContentValues values = new ContentValues();
        values.put(MediaStore.MediaColumns.IS_PENDING, 0);
        resolver.update(uri, values, null, null);
        try (Cursor cursor = resolver.query(uri, new String[] { MediaStore.MediaColumns.DISPLAY_NAME }, null, null, null)) {
            if (cursor != null && cursor.moveToFirst() && cursor.getString(0) != null) name = cursor.getString(0);
        }
        done.accept(this);
    }

    /** Deletes what was written. */
    void abort(Context context) {
        try {
            out.close();
        } catch (IOException ignored) {
            // The file goes anyway.
        }
        if (file != null) file.delete();
        else context.getContentResolver().delete(uri, null, null);
    }

    /**
     * A file name from a name a page gave, or from the server's answer: only a name, never a path. Separators and the
     * characters Android's shared storage refuses become "_", leading dots go (no hidden files, no ".."), and a long
     * name is cut before its extension.
     */
    static String safeName(String name) {
        String safe = name == null ? "" : name.replaceAll("[\\x00-\\x1f\\x7f/\\\\:*?\"<>|]", "_").trim();
        safe = safe.replaceFirst("^[.\\s]+", "");
        if (safe.isEmpty()) safe = "download";
        if (safe.length() > 120) {
            int dot = safe.lastIndexOf('.');
            String extension = dot > 0 && safe.length() - dot <= 16 ? safe.substring(dot) : "";
            safe = safe.substring(0, 120 - extension.length()) + extension;
        }
        return safe;
    }

    /**
     * The type that matches the name's extension, or a generic one. MediaStore adds an extension to a name whose
     * extension does not match the type it is given, so the type always comes from the name.
     */
    static String mimeOf(String name) {
        int dot = name.lastIndexOf('.');
        if (dot < 0) return "application/octet-stream";
        String type = MimeTypeMap.getSingleton().getMimeTypeFromExtension(name.substring(dot + 1).toLowerCase(Locale.ROOT));
        return type == null ? "application/octet-stream" : type;
    }
}
