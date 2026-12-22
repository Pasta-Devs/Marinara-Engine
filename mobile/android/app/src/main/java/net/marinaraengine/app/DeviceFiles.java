package net.marinaraengine.app;

import android.os.Build;
import android.system.ErrnoException;
import android.system.Int64Ref;
import android.system.Os;
import android.system.OsConstants;
import android.system.StructStat;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileDescriptor;
import java.io.IOException;
import java.io.InterruptedIOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.FileVisitResult;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.SimpleFileVisitor;
import java.nio.file.attribute.BasicFileAttributes;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;

/**
 * The Engine's data folder in the app's own storage, for the phone build's file layer
 * (packages/server/src/platform-web/device-files.ts). DeviceFilesPlugin carries the calls from the app's page.
 *
 * <p>Everything sits under files/engine: the data folder is files/engine/data, and files/engine/writing holds a write's
 * bytes until they replace the file, and a folder on its way out. Both are on one file system, so a rename from one to
 * the other is one step. A start clears files/engine/writing, which only a crash leaves anything in.
 *
 * <p>Each call is done and on disk when it returns: a write syncs its file, renames it over the old one and syncs the
 * folder, so a crash leaves the old file or the new one, never a part. A copy does the same with bytes the system copies.
 * remove, rename and makeFolder sync the folders they change. A part write and setSize are the exception: they change
 * the file in place and are on disk only once sync has synced it and its folder. Until then their changes survive the
 * app being stopped (the system holds them) but not the phone losing power. No call keeps a file open after it
 * returns.
 *
 * <p>A path is relative to the data folder, with "/" between names, and is refused (EACCES, nothing touched) when a
 * name is empty, "." or "..", when it holds a NUL or half of a UTF-16 pair, or when any part of it that exists is a
 * link. Links are never followed and never listed. Not thread-safe: the plugin calls it from one thread.
 */
final class DeviceFiles {

    /** A call that failed, with Node's name for the reason, which the page's backend passes on to the file layer. */
    static final class Failure extends Exception {

        final String code;

        Failure(String code, String message) {
            super(message);
            this.code = code;
        }
    }

    /** The codes the file layer reads (ERRORS in device-files.ts). Any other answers EIO. */
    private static final Set<String> CODES = new HashSet<>(
        Arrays.asList("EACCES", "EEXIST", "EINVAL", "EIO", "EISDIR", "ENOENT", "ENOSPC", "ENOTDIR", "ENOTEMPTY", "EPERM", "EROFS")
    );

    /** The largest position, length or size a call takes: what a JavaScript number holds exactly, 2^53 - 1. */
    static final long MOST = (1L << 53) - 1;

    final File root;
    private final File writing;
    /** Names the next temporary file or folder in files/engine/writing. */
    private long next;

    DeviceFiles(File filesDir) {
        File engine = new File(filesDir, "engine");
        root = new File(engine, "data");
        writing = new File(engine, "writing");
    }

    /** Clears what a crash left in files/engine/writing and makes both folders, on disk. Call before any other. */
    void open() throws IOException {
        if (writing.exists()) deleteTree(writing.toPath());
        for (File folder : new File[] { root, writing }) {
            if (!folder.isDirectory() && !folder.mkdirs()) throw new IOException("Could not make " + folder);
        }
        File engine = root.getParentFile();
        try {
            syncFolder(engine);
            syncFolder(engine.getParentFile());
        } catch (ErrnoException e) {
            throw e.rethrowAsIOException();
        }
    }

    // The eleven calls

    /**
     * Every file and folder under the data folder, the data folder itself left out, as UTF-8 text: four fields per
     * entry, each ended by a NUL, which no file name can hold. "D" or "F", the size in bytes (0 for a folder), the
     * time of the last change in milliseconds, and the path with "/". Links and anything that is not a file or a
     * folder are left out, and a link to a folder is not entered.
     */
    byte[] list() throws Failure {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        Path base = root.toPath();
        try {
            Files.walkFileTree(
                base,
                new SimpleFileVisitor<Path>() {
                    @Override
                    public FileVisitResult preVisitDirectory(Path dir, BasicFileAttributes attrs) {
                        if (!dir.equals(base)) entry(out, "D", 0, attrs, base.relativize(dir));
                        return FileVisitResult.CONTINUE;
                    }

                    @Override
                    public FileVisitResult visitFile(Path file, BasicFileAttributes attrs) {
                        if (attrs.isRegularFile()) entry(out, "F", attrs.size(), attrs, base.relativize(file));
                        return FileVisitResult.CONTINUE;
                    }
                }
            );
        } catch (IOException e) {
            // A folder the walk could not read: a list without it would tell the layer its files are gone.
            throw new Failure("EIO", "Could not list the data folder: " + e.getMessage());
        }
        return out.toByteArray();
    }

    private static void entry(ByteArrayOutputStream out, String kind, long size, BasicFileAttributes attrs, Path path) {
        String text = kind + '\0' + size + '\0' + attrs.lastModifiedTime().toMillis() + '\0' + path + '\0';
        byte[] bytes = text.getBytes(StandardCharsets.UTF_8);
        out.write(bytes, 0, bytes.length);
    }

    /** A file's bytes. */
    byte[] read(String path) throws Failure {
        File file = resolve(path);
        try {
            FileDescriptor fd = Os.open(file.getPath(), OsConstants.O_RDONLY | OsConstants.O_NOFOLLOW, 0);
            try {
                StructStat stat = fileOf(fd, path);
                if (stat.st_size > Integer.MAX_VALUE - 8) throw new Failure("EIO", path + " is too large to read at once");
                return readAt(fd, 0, (int) stat.st_size);
            } finally {
                Os.close(fd);
            }
        } catch (ErrnoException e) {
            throw failure(e, path);
        } catch (InterruptedIOException e) {
            throw new Failure("EIO", "Reading " + path + " was interrupted");
        } catch (OutOfMemoryError e) {
            throw new Failure("EIO", path + " does not fit in the app's memory");
        }
    }

    /** Up to `length` bytes from `position`: fewer at the end of the file, none at or past it. Only they are held. */
    byte[] readPart(String path, long position, long length) throws Failure {
        File file = resolve(path);
        try {
            FileDescriptor fd = Os.open(file.getPath(), OsConstants.O_RDONLY | OsConstants.O_NOFOLLOW, 0);
            try {
                long count = Math.max(0, Math.min(length, fileOf(fd, path).st_size - position));
                if (count > Integer.MAX_VALUE - 8) throw new Failure("EIO", "The part of " + path + " is too large to read at once");
                return readAt(fd, position, (int) count);
            } finally {
                Os.close(fd);
            }
        } catch (ErrnoException e) {
            throw failure(e, path);
        } catch (InterruptedIOException e) {
            throw new Failure("EIO", "Reading " + path + " was interrupted");
        } catch (OutOfMemoryError e) {
            throw new Failure("EIO", "The part of " + path + " does not fit in the app's memory");
        }
    }

    /**
     * Creates the file or replaces all of its bytes. The bytes go to a new file in files/engine/writing, which is synced
     * and then renamed over the file in one step, and the folder is synced. A failure before the rename leaves the file
     * as it was. When only the folder's sync fails, after the rename, the call fails with the new file in place, whole,
     * and a crash may still bring the old one back. Putting the old file back would need a second name for it kept
     * until the sync, a hard link, which Android's SELinux policy denies apps (app_neverallows.te), or an exchange
     * (renameat2's RENAME_EXCHANGE), which android.system.Os does not offer.
     */
    void write(String path, byte[] data, int offset, int length) throws Failure {
        File file = resolve(path);
        File temporary = new File(writing, "w" + next++);
        boolean renamed = false;
        try {
            FileDescriptor fd = Os.open(
                temporary.getPath(),
                OsConstants.O_WRONLY | OsConstants.O_CREAT | OsConstants.O_EXCL | OsConstants.O_NOFOLLOW,
                0600
            );
            try {
                for (int at = offset, end = offset + length; at < end; ) at += Os.write(fd, data, at, end - at);
                Os.fsync(fd);
            } finally {
                Os.close(fd);
            }
            // rename(2) replaces the old file in one step. A folder or a missing folder at the path fails here.
            Os.rename(temporary.getPath(), file.getPath());
            renamed = true;
            syncFolder(file.getParentFile());
        } catch (ErrnoException e) {
            Failure failure = failure(e, path);
            if (!renamed) throw failure;
            throw new Failure(failure.code, path + " holds the new bytes, but its folder could not be synced: " + e.getMessage());
        } catch (InterruptedIOException e) {
            throw new Failure("EIO", "Writing " + path + " was interrupted");
        } finally {
            if (!renamed) temporary.delete();
        }
    }

    /**
     * Writes `length` bytes of `data` from `offset` at `position`, in place (pwrite), in the file or in a new one whose
     * folder exists. A position past the end leaves zeros before the part; an empty part makes a missing file and
     * changes no size. Not all or nothing: a failure or a crash may leave some of the part written, the file made or
     * longer, and changes no byte outside the part. Not synced: on disk once sync has run. Each call opens and closes
     * the file.
     */
    void writePart(String path, long position, byte[] data, int offset, int length) throws Failure {
        if (position > MOST - length) throw new Failure("EINVAL", "A part write of " + path + " ending past 2^53 - 1");
        File file = resolve(path);
        try {
            FileDescriptor fd;
            try {
                fd = Os.open(file.getPath(), OsConstants.O_WRONLY | OsConstants.O_NOFOLLOW, 0);
            } catch (ErrnoException e) {
                if (e.errno != OsConstants.ENOENT) throw e;
                // Not there: made new, where a missing folder fails with ENOENT again.
                int flags = OsConstants.O_WRONLY | OsConstants.O_CREAT | OsConstants.O_EXCL | OsConstants.O_NOFOLLOW;
                fd = Os.open(file.getPath(), flags, 0600);
            }
            try {
                fileOf(fd, path);
                for (int at = 0; at < length; ) at += Os.pwrite(fd, data, offset + at, length - at, position + at);
            } finally {
                Os.close(fd);
            }
        } catch (ErrnoException e) {
            throw failure(e, path);
        } catch (InterruptedIOException e) {
            throw new Failure("EIO", "Writing " + path + " was interrupted");
        }
    }

    /**
     * Makes a file `size` bytes long (ftruncate): shorter drops its end, longer adds zeros. The file exists. Not synced:
     * on disk once sync has run.
     */
    void setSize(String path, long size) throws Failure {
        File file = resolve(path);
        try {
            FileDescriptor fd = Os.open(file.getPath(), OsConstants.O_WRONLY | OsConstants.O_NOFOLLOW, 0);
            try {
                fileOf(fd, path);
                Os.ftruncate(fd, size);
            } finally {
                Os.close(fd);
            }
        } catch (ErrnoException e) {
            throw failure(e, path);
        }
    }

    /**
     * Puts what part writes and setSize did to a file on disk: syncs the file (every change to it, through any
     * descriptor), then its folder, which holds the name of a file a part write made. The file exists.
     */
    void sync(String path) throws Failure {
        File file = resolve(path);
        try {
            FileDescriptor fd = Os.open(file.getPath(), OsConstants.O_RDONLY | OsConstants.O_NOFOLLOW, 0);
            try {
                fileOf(fd, path);
                Os.fsync(fd);
            } finally {
                Os.close(fd);
            }
            syncFolder(file.getParentFile());
        } catch (ErrnoException e) {
            throw failure(e, path);
        }
    }

    /**
     * Removes a file, or a folder with everything in it. A folder is first renamed into files/engine/writing in one
     * step, so it is gone whole even when a crash stops the removal of what it held, which the next start clears.
     */
    void remove(String path) throws Failure {
        File file = resolve(path);
        try {
            if (!OsConstants.S_ISDIR(Os.lstat(file.getPath()).st_mode)) {
                Os.remove(file.getPath());
                syncFolder(file.getParentFile());
                return;
            }
            File away = new File(writing, "r" + next++);
            Os.rename(file.getPath(), away.getPath());
            syncFolder(file.getParentFile());
            try {
                deleteTree(away.toPath());
            } catch (IOException e) {
                // It is out of the data folder already; the next start clears what is left.
            }
        } catch (ErrnoException e) {
            throw failure(e, path);
        }
    }

    /** Moves a file or folder, replacing a file or an empty folder at `to`. Syncs both folders. */
    void rename(String from, String to) throws Failure {
        File source = resolve(from);
        File target = resolve(to);
        try {
            Os.rename(source.getPath(), target.getPath());
            syncFolder(target.getParentFile());
            if (!source.getParentFile().equals(target.getParentFile())) syncFolder(source.getParentFile());
        } catch (ErrnoException e) {
            throw failure(e, from + " -> " + to);
        }
    }

    /**
     * Copies a file to `to`, making or replacing a file there, all or nothing as write is: the system copies the bytes
     * (sendfile, never through the app's memory or the page's) to a new file in files/engine/writing, which is synced
     * and renamed over `to`, and `to`'s folder is synced. A folder at `to`, or no folder for it, is refused before any
     * byte is copied.
     */
    void copy(String from, String to) throws Failure {
        File source = resolve(from);
        File target = resolve(to);
        File temporary = new File(writing, "c" + next++);
        boolean renamed = false;
        try {
            FileDescriptor in = Os.open(source.getPath(), OsConstants.O_RDONLY | OsConstants.O_NOFOLLOW, 0);
            try {
                long size = fileOf(in, from).st_size;
                try {
                    if (OsConstants.S_ISDIR(Os.lstat(target.getPath()).st_mode)) throw new Failure("EISDIR", to + " is a folder");
                } catch (ErrnoException e) {
                    if (e.errno != OsConstants.ENOENT) throw e;
                    // Nothing there yet: its folder must be (ENOENT or ENOTDIR when it is not).
                    Os.lstat(target.getParent());
                }
                FileDescriptor out = Os.open(
                    temporary.getPath(),
                    OsConstants.O_WRONLY | OsConstants.O_CREAT | OsConstants.O_EXCL | OsConstants.O_NOFOLLOW,
                    0600
                );
                try {
                    copyBytes(in, out, size);
                    Os.fsync(out);
                } finally {
                    Os.close(out);
                }
            } finally {
                Os.close(in);
            }
            Os.rename(temporary.getPath(), target.getPath());
            renamed = true;
            syncFolder(target.getParentFile());
        } catch (ErrnoException e) {
            Failure failure = failure(e, from + " -> " + to);
            if (!renamed) throw failure;
            throw new Failure(failure.code, to + " holds the copy, but its folder could not be synced: " + e.getMessage());
        } catch (InterruptedIOException e) {
            throw new Failure("EIO", "Copying " + from + " was interrupted");
        } finally {
            if (!renamed) temporary.delete();
        }
    }

    /**
     * Makes one folder. A folder already there is kept, and its parent is synced again, in case the call that made it
     * failed to; a file there answers EEXIST.
     */
    void makeFolder(String path) throws Failure {
        File folder = resolve(path);
        try {
            try {
                Os.mkdir(folder.getPath(), 0700);
            } catch (ErrnoException e) {
                if (e.errno != OsConstants.EEXIST || !OsConstants.S_ISDIR(Os.lstat(folder.getPath()).st_mode)) throw e;
            }
            syncFolder(folder.getParentFile());
        } catch (ErrnoException e) {
            throw failure(e, path);
        }
    }

    // Bytes

    /** An open file's stat; a folder is refused with EISDIR and anything that is not a file with EIO. */
    private static StructStat fileOf(FileDescriptor fd, String path) throws ErrnoException, Failure {
        StructStat stat = Os.fstat(fd);
        if (OsConstants.S_ISDIR(stat.st_mode)) throw new Failure("EISDIR", path + " is a folder");
        if (!OsConstants.S_ISREG(stat.st_mode)) throw new Failure("EIO", path + " is not a file");
        return stat;
    }

    /** Up to `count` bytes from `position`, fewer if the file ends first. */
    private static byte[] readAt(FileDescriptor fd, long position, int count) throws ErrnoException, InterruptedIOException {
        byte[] bytes = new byte[count];
        int at = 0;
        while (at < count) {
            int read = Os.pread(fd, bytes, at, count - at, position + at);
            if (read <= 0) break;
            at += read;
        }
        return at == count ? bytes : Arrays.copyOf(bytes, at);
    }

    /**
     * Copies `size` bytes from the start of `in` to `out` in the kernel (sendfile). Android 8, whose android.system.Os
     * has no sendfile, copies 1 MiB at a time through the app's memory instead.
     */
    private static void copyBytes(FileDescriptor in, FileDescriptor out, long size) throws ErrnoException, InterruptedIOException {
        if (Build.VERSION.SDK_INT >= 28) {
            Int64Ref at = new Int64Ref(0);
            while (at.value < size && Os.sendfile(out, in, at, size - at.value) > 0) {
                // sendfile moves `at` on by what it copied.
            }
            return;
        }
        byte[] buffer = new byte[1 << 20];
        for (int read; (read = Os.read(in, buffer, 0, buffer.length)) > 0; ) {
            for (int done = 0; done < read; ) done += Os.write(out, buffer, done, read - done);
        }
    }

    // Paths, links and errors

    /**
     * The file a path from the page names, inside the data folder. Refuses (EACCES) a path that is empty, starts or
     * ends with "/", has an empty name, ".", "..", a NUL or half of a UTF-16 pair, or passes through a link.
     */
    File resolve(String path) throws Failure {
        if (path == null || path.isEmpty()) throw refused(path);
        for (int at = 0; at < path.length(); at++) {
            char c = path.charAt(at);
            if (c == '\0') throw refused(path);
            if (Character.isHighSurrogate(c) && at + 1 < path.length() && Character.isLowSurrogate(path.charAt(at + 1))) at++;
            else if (Character.isSurrogate(c)) throw refused(path);
        }
        File file = root;
        boolean exists = true;
        for (String name : path.split("/", -1)) {
            if (name.isEmpty() || name.equals(".") || name.equals("..")) throw refused(path);
            file = new File(file, name);
            if (!exists) continue;
            try {
                if (OsConstants.S_ISLNK(Os.lstat(file.getPath()).st_mode)) throw refused(path);
            } catch (ErrnoException e) {
                // Nothing further along exists, so nothing further along is a link.
                if (e.errno == OsConstants.ENOENT || e.errno == OsConstants.ENOTDIR) exists = false;
                else throw failure(e, path);
            }
        }
        if (!file.getPath().startsWith(root.getPath() + "/")) throw refused(path);
        return file;
    }

    private static Failure refused(String path) {
        return new Failure("EACCES", "Refused a path outside the data folder or through a link: " + path);
    }

    /** Node's name for an errno the file layer reads, ENOSPC for a full quota, else EIO. */
    static Failure failure(ErrnoException e, String path) {
        String name = e.errno == OsConstants.EDQUOT ? "ENOSPC" : OsConstants.errnoName(e.errno);
        return new Failure(name != null && CODES.contains(name) ? name : "EIO", path + ": " + e.getMessage());
    }

    /** Puts a folder's changed entries on disk (fsync of the folder). */
    private static void syncFolder(File folder) throws ErrnoException {
        FileDescriptor fd = Os.open(folder.getPath(), OsConstants.O_RDONLY, 0);
        try {
            Os.fsync(fd);
        } finally {
            Os.close(fd);
        }
    }

    /** Deletes a folder and what it holds. A link inside is deleted itself, never what it points to. */
    private static void deleteTree(Path folder) throws IOException {
        Files.walkFileTree(
            folder,
            new SimpleFileVisitor<Path>() {
                @Override
                public FileVisitResult visitFile(Path file, BasicFileAttributes attrs) throws IOException {
                    Files.delete(file);
                    return FileVisitResult.CONTINUE;
                }

                @Override
                public FileVisitResult postVisitDirectory(Path dir, IOException e) throws IOException {
                    if (e != null) throw e;
                    Files.delete(dir);
                    return FileVisitResult.CONTINUE;
                }
            }
        );
    }
}
