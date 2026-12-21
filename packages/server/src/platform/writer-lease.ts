// Writer lease for the table store: one writer process per storage folder, proven through owner.json, a liveness
// socket and the identity of this machine, boot and PID namespace.
import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readlinkSync,
  realpathSync,
  renameSync,
  rmSync,
  statfsSync,
  writeFileSync,
} from "node:fs";
import { createConnection, createServer, type Server, type Socket } from "node:net";
import { hostname, networkInterfaces, uptime } from "node:os";
import { join, resolve, sep } from "node:path";
import {
  getWindowsBootIdCachePath,
  isWindowsBootIdCacheEnabled,
  isWriterLeaseDockerFlagSet,
} from "../config/runtime-config.js";
import { logger } from "../lib/logger.js";
import { sha256Hex } from "../utils/sha256.js";
import { sleep } from "../utils/sleep.js";
// durable-file.ts imports this file's lease paths back; both sides use the other's names only inside functions.
import { PRIVATE_DIRECTORY_MODE, PRIVATE_FILE_MODE } from "./durable-file.js";
import { cachedBootId } from "./writer-boot-id-cache.js";

type StorageWriterLeaseRecord = {
  version: 1 | 2 | 3 | 4;
  pid: number;
  hostId: string | null;
  scopeId?: string;
  bootId?: string;
  pidNamespace?: string;
  hostname: string;
  token: string;
  acquiredAt: string;
};

type WriterLeaseLiveness = { server: Server; sockets: Set<Socket>; scopeId: string };
type ActiveStorageWriterLease = { path: string; token: string; liveness: WriterLeaseLiveness | null };

/** The store's test hooks that steer acquireWriterLease. */
type WriterLeaseTestHooks = {
  writerLeaseScopeId?: string;
  writerLeaseBootId?: string;
  /** Overrides this process's machine ID hash; null simulates a failed probe (#7801). */
  writerLeaseHostId?: string | null;
  /**
   * Overrides the filesystem check behind writerLeaseStorageIsMachineLocal (#5744). When set, that
   * proof also replaces the Windows proof on win32.
   */
  writerLeaseStorageIsMachineLocal?: boolean;
  /** Overrides the platform whose storage proof applies; "win32" selects the Windows proof (#7801). */
  writerLeasePlatform?: NodeJS.Platform;
  /** Overrides fs.realpathSync.native in the Windows storage proof (#7801). */
  writerLeaseRealpath?: (path: string) => string;
  /** Overrides the Windows drive type probe; null simulates a failed or timed-out probe (#7801). */
  writerLeaseDriveType?: (driveRoot: string) => string | null;
  /** Overrides the PID namespace recorded in and compared against the lease (#5744). */
  writerLeasePidNamespace?: string;
};

export const STORAGE_WRITER_LEASE_FILENAME = ".writer-lease";
export const STORAGE_WRITER_OWNER_FILENAME = "owner.json";
export const STORAGE_WRITER_LIVENESS_FILENAME = "live.sock";

export class StorageWriterLeaseError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "StorageWriterLeaseError";
  }
}

function writerLeasePath(rootDir: string) {
  return join(rootDir, STORAGE_WRITER_LEASE_FILENAME);
}

function writerLeaseOwnerPath(path: string) {
  return join(path, STORAGE_WRITER_OWNER_FILENAME);
}

function writerLeaseLivenessPath(path: string) {
  return join(path, STORAGE_WRITER_LIVENESS_FILENAME);
}

const CURRENT_HOSTNAME = hostname();
const CURRENT_LEGACY_HOST_ID = (() => {
  const machineId = ["/etc/machine-id", "/var/lib/dbus/machine-id"].flatMap((path) => {
    try {
      return [readFileSync(path, "utf8").trim()];
    } catch {
      return [];
    }
  })[0];
  const macs = Object.values(networkInterfaces())
    .flatMap((entries) => entries ?? [])
    .map((entry) => entry.mac.toLowerCase())
    .filter((mac) => mac !== "00:00:00:00:00:00")
    .sort();
  if (!machineId && macs.length === 0) return null;
  return sha256Hex([CURRENT_HOSTNAME, machineId ?? "", ...macs].join("\n"));
})();

function readStableMachineId() {
  if (process.platform === "darwin") {
    try {
      const output = execFileSync("/usr/sbin/ioreg", ["-rd1", "-c", "IOPlatformExpertDevice"], {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
        timeout: 1_000,
        maxBuffer: 64 * 1024,
      });
      return output.match(/"IOPlatformUUID"\s*=\s*"([^"]+)"/)?.[1] ?? null;
    } catch {
      return null;
    }
  }

  if (process.platform === "win32") {
    const executable = process.env.SystemRoot ? join(process.env.SystemRoot, "System32", "reg.exe") : "reg.exe";
    // The first reg.exe launch in a process can take about 2 s on some
    // machines, while later ones take milliseconds. Without a machine ID this
    // process cannot prove that a crashed writer's lease is its own (#7801),
    // so a timed-out probe gets one retry.
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const output = execFileSync(
          executable,
          ["query", "HKLM\\SOFTWARE\\Microsoft\\Cryptography", "/v", "MachineGuid"],
          {
            encoding: "utf8",
            stdio: ["ignore", "pipe", "ignore"],
            timeout: 2_000,
            maxBuffer: 64 * 1024,
            windowsHide: true,
          },
        );
        return output.match(/MachineGuid\s+REG_SZ\s+([^\r\n]+)/i)?.[1]?.trim() ?? null;
      } catch (err) {
        if ((err as NodeJS.ErrnoException).code !== "ETIMEDOUT") return null;
      }
    }
    return null;
  }

  return (
    ["/etc/machine-id", "/var/lib/dbus/machine-id"].flatMap((path) => {
      try {
        return [readFileSync(path, "utf8").trim()];
      } catch {
        return [];
      }
    })[0] ?? null
  );
}

function readBootId() {
  if (process.platform === "linux" || process.platform === "android") {
    try {
      return readFileSync("/proc/sys/kernel/random/boot_id", "utf8").trim() || null;
    } catch {
      return null;
    }
  }
  if (process.platform === "win32") {
    // The PowerShell probe below blocks startup for about 1.5 to 2 s on every
    // launch. Opt-in (STORAGE_CACHE_WINDOWS_BOOT_ID): reuse its exact output
    // for the rest of this OS boot, cached inside DATA_DIR.
    if (isWindowsBootIdCacheEnabled()) {
      return cachedBootId(getWindowsBootIdCachePath(), Date.now() - uptime() * 1000, probeWindowsBootId);
    }
    return probeWindowsBootId();
  }
  return null;
}

/** Exact LastBootUpTime string; its format must never change (writer leases compare it). */
function probeWindowsBootId(): string | null {
  try {
    const executable = process.env.SystemRoot
      ? join(process.env.SystemRoot, "System32", "WindowsPowerShell", "v1.0", "powershell.exe")
      : "powershell.exe";
    const output = execFileSync(
      executable,
      [
        "-NoProfile",
        "-NonInteractive",
        "-Command",
        "(Get-CimInstance Win32_OperatingSystem).LastBootUpTime.ToUniversalTime().ToString('o')",
      ],
      {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
        timeout: 2_000,
        maxBuffer: 8 * 1024,
        // Without this, a server started without a console (tray app,
        // shortcut, service) flashes a PowerShell window on every boot.
        windowsHide: true,
      },
    );
    return output.trim() || null;
  } catch {
    return null;
  }
}

// Windows prints LastBootUpTime from the current clock minus uptime, so one
// boot can print values seconds apart once the clock is corrected (#7801).
// Counting close values as one boot only skips the boot proof: the PID checks
// still decide, so a wider window never reclaims a lease whose writer is alive.
const WINDOWS_BOOT_ID_TOLERANCE_MS = 5 * 60_000;
const WINDOWS_BOOT_ID_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/u;

/** Whether a lease's recorded boot id names the same OS boot as `current`. */
export function writerLeaseBootIdsMatch(
  recorded: string | undefined,
  current: string,
  platform: NodeJS.Platform = process.platform,
) {
  if (recorded === current) return true;
  if (platform !== "win32" || !recorded) return false;
  if (!WINDOWS_BOOT_ID_PATTERN.test(recorded) || !WINDOWS_BOOT_ID_PATTERN.test(current)) return false;
  const recordedMs = Date.parse(recorded);
  const currentMs = Date.parse(current);
  return (
    Number.isFinite(recordedMs) &&
    Number.isFinite(currentMs) &&
    Math.abs(recordedMs - currentMs) <= WINDOWS_BOOT_ID_TOLERANCE_MS
  );
}

const CURRENT_HOST_ID = (() => {
  const machineId = readStableMachineId();
  if (!machineId) return null;
  return sha256Hex(`marinara-writer-lease-v2\n${process.platform}\n${machineId.toLowerCase()}`);
})();
const CURRENT_BOOT_ID = readBootId();
// PID liveness and start-time checks only mean something inside one PID
// namespace: sibling containers on the same host cannot see each other's
// processes. The lease records the writer's namespace so a later reader can
// tell whether those checks apply to it (#5744). The kernel can hand a freed
// namespace inode number to a new namespace, but only after the old one and
// every process in it are gone, so a matching value never describes a writer
// that is still alive somewhere else.
const CURRENT_PID_NAMESPACE = (() => {
  if (process.platform !== "linux" && process.platform !== "android") return null;
  try {
    return readlinkSync("/proc/self/ns/pid") || null;
  } catch {
    return null;
  }
})();
const CURRENT_CLOCK_TICKS_PER_SECOND = (() => {
  if (process.platform !== "linux" && process.platform !== "android") return null;
  try {
    const ticks = Number(execFileSync("getconf", ["CLK_TCK"], { encoding: "utf8", timeout: 1_000 }).trim());
    return Number.isSafeInteger(ticks) && ticks > 0 ? ticks : null;
  } catch {
    return null;
  }
})();

function writerLeaseBelongsToCurrentHost(record: StorageWriterLeaseRecord, hostId: string | null) {
  if (record.version === 2 || record.version === 4) {
    return Boolean(hostId && record.hostId === hostId);
  }
  if (CURRENT_LEGACY_HOST_ID && record.hostId === CURRENT_LEGACY_HOST_ID) return true;

  // Version 1 used every visible MAC address in its fingerprint. On macOS,
  // VPN and virtual interfaces can change that list between launches. The
  // hostname fallback is intentionally limited to legacy macOS leases; v2
  // leases always require the stable platform UUID above.
  return process.platform === "darwin" && record.hostname === CURRENT_HOSTNAME;
}

async function startWriterLeaseLiveness(
  path: string,
  token: string,
  scopeId: string | null,
): Promise<WriterLeaseLiveness | null> {
  if (process.platform === "win32" || !scopeId) return null;

  const socketPath = writerLeaseLivenessPath(path);
  // Unix socket paths allow 107 bytes on Linux/Android, 103 on macOS.
  // The default Termux install needs 101; reject oversized paths before
  // Node can silently truncate them.
  const maxPathBytes = process.platform === "linux" || process.platform === "android" ? 107 : 103;
  if (Buffer.byteLength(socketPath) > maxPathBytes) return null;

  // Container PID namespaces can reuse the same internal PID after a recreation.
  // A socket on the shared data mount remains reachable while its writer lives,
  // and the kernel drops the listener even when that container is force-killed.
  const sockets = new Set<Socket>();
  const server = createServer((socket) => {
    sockets.add(socket);
    socket.once("close", () => sockets.delete(socket));
    socket.end(token);
  });
  try {
    await new Promise<void>((resolveListen, rejectListen) => {
      const onError = (error: Error) => rejectListen(error);
      server.once("error", onError);
      server.listen(socketPath, () => {
        server.off("error", onError);
        resolveListen();
      });
    });
  } catch (error) {
    rmSync(socketPath, { force: true });
    logger.debug(
      { err: error, path: socketPath },
      "[file-storage] Writer lease socket is unavailable; a stale writer lease may require manual recovery.",
    );
    return null;
  }

  server.on("error", (error) => {
    logger.error(error, "[file-storage] Writer lease socket failed");
  });
  server.unref();
  return { server, sockets, scopeId };
}

async function stopWriterLeaseLiveness(liveness: WriterLeaseLiveness | null) {
  if (!liveness) return;
  for (const socket of liveness.sockets) socket.destroy();
  await new Promise<void>((resolveClose, rejectClose) => {
    liveness.server.close((error) => {
      if (error && (error as NodeJS.ErrnoException).code !== "ERR_SERVER_NOT_RUNNING") rejectClose(error);
      else resolveClose();
    });
  });
}

async function probeWriterLeaseLiveness(path: string, token: string): Promise<"active" | "stale" | "uncertain"> {
  if (process.platform === "win32") return "uncertain";

  return new Promise((resolveProbe) => {
    let response = "";
    let settled = false;
    let timeout: ReturnType<typeof setTimeout> | null = null;
    const socket = createConnection(writerLeaseLivenessPath(path));
    const finish = (result: "active" | "stale" | "uncertain") => {
      if (settled) return;
      settled = true;
      if (timeout) clearTimeout(timeout);
      socket.destroy();
      resolveProbe(result);
    };
    timeout = setTimeout(() => finish("uncertain"), 1_000);
    timeout.unref();

    socket.setEncoding("utf8");
    socket.on("data", (chunk) => {
      response += chunk;
      if (response.length > 128) finish("uncertain");
    });
    socket.on("end", () => finish(response === token ? "active" : "uncertain"));
    socket.on("error", (error) => {
      const code = (error as NodeJS.ErrnoException).code;
      finish(code === "ECONNREFUSED" ? "stale" : "uncertain");
    });
  });
}

class WriterLeasePendingError extends Error {}

const WRITER_LEASE_RETRY_DELAY_MS = 10;

function invalidWriterLeaseError(path: string, cause: unknown) {
  return new StorageWriterLeaseError(
    `The storage writer lease at ${path} is incomplete or invalid. Stop every Marinara Engine process using this data directory, remove only that lease directory, then retry.`,
    { cause },
  );
}

function parseWriterLease(path: string): { raw: string; record: StorageWriterLeaseRecord } {
  let raw: string;
  try {
    raw = readFileSync(writerLeaseOwnerPath(path), "utf8");
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") {
      throw new WriterLeasePendingError(`The storage writer lease at ${path} has no owner record yet.`);
    }
    throw new StorageWriterLeaseError(`Could not read the storage writer lease at ${path}.`, { cause: err });
  }
  try {
    const record = JSON.parse(raw) as StorageWriterLeaseRecord;
    if (
      (record.version !== 1 && record.version !== 2 && record.version !== 3 && record.version !== 4) ||
      !Number.isSafeInteger(record.pid) ||
      record.pid <= 0 ||
      (record.hostId !== null && typeof record.hostId !== "string") ||
      (record.version === 3 && (typeof record.scopeId !== "string" || record.scopeId.length === 0)) ||
      (record.version === 4 && (typeof record.bootId !== "string" || record.bootId.length === 0)) ||
      (record.pidNamespace !== undefined && typeof record.pidNamespace !== "string") ||
      typeof record.hostname !== "string" ||
      typeof record.token !== "string" ||
      typeof record.acquiredAt !== "string"
    ) {
      throw new Error("invalid lease fields");
    }
    return { raw, record };
  } catch (err) {
    throw invalidWriterLeaseError(path, err);
  }
}

function pidDefinitelyExited(pid: number) {
  try {
    process.kill(pid, 0);
    return false;
  } catch (err) {
    return (err as NodeJS.ErrnoException).code === "ESRCH";
  }
}

export function linuxProcessStartTimeMs(startTicks: number, bootTimeSeconds: number, ticksPerSecond: number) {
  if (
    !Number.isFinite(startTicks) ||
    !Number.isFinite(bootTimeSeconds) ||
    !Number.isSafeInteger(ticksPerSecond) ||
    ticksPerSecond <= 0
  ) {
    return null;
  }
  return bootTimeSeconds * 1_000 + (startTicks / ticksPerSecond) * 1_000;
}

/**
 * Program names a Marinara writer runs as on Windows: node.exe, the desktop app's Electron from a checkout or packaged
 * (productName in desktop/package.mjs), or whatever runs this server. A server on one of them must still see a live
 * writer on another, since a checkout's desktop app and `pnpm start` share the checkout's data folder.
 */
const WINDOWS_WRITER_PROGRAMS = new Set(
  ["node.exe", "electron.exe", "Marinara Engine.exe", process.execPath.split(/[\\/]/u).pop() ?? ""]
    .map((name) => name.toLowerCase())
    .filter(Boolean),
);

/** Whether a Windows program name (Win32_Process.Name) can be a Marinara server holding the writer lease. */
export function isWindowsWriterProgram(name: string) {
  return WINDOWS_WRITER_PROGRAMS.has(name.trim().toLowerCase());
}

/**
 * Windows answer for "is the process now holding this PID still the writer?". Windows hands freed
 * PIDs out again quickly, often to a service. Get-Process cannot read a service's StartTime
 * without admin rights and throws, so a crashed writer whose PID went to a service kept its lease
 * until a reboot: every launch said "Another Marinara Engine process (PID ...) may be using" with
 * nothing of ours running. Win32_Process gives any process's name and creation time to a normal
 * user. "other-program": the PID now runs something that cannot be a Marinara server. "newer":
 * it started after the lease. "gone": it exited between the two checks.
 */
function probeWindowsPidOwner(record: StorageWriterLeaseRecord, leaseTime: number) {
  const executable = process.env.SystemRoot
    ? join(process.env.SystemRoot, "System32", "WindowsPowerShell", "v1.0", "powershell.exe")
    : "powershell.exe";
  const run = (command: string) =>
    execFileSync(executable, ["-NoProfile", "-NonInteractive", "-Command", command], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
      // Only reached when a lease exists and its PID is alive, so a slow cold PowerShell start
      // (common right after a crash, while antivirus is busy) is worth waiting for.
      timeout: 10_000,
      maxBuffer: 8 * 1024,
      windowsHide: true,
    }).trim();
  try {
    const output = run(
      `$p = Get-CimInstance Win32_Process -Filter "ProcessId=${record.pid}" -ErrorAction Stop; ` +
        `if ($p) { $p.Name + '|' + $p.CreationDate.ToUniversalTime().ToString('o') }`,
    );
    if (!output) return "gone" as const;
    const separator = output.lastIndexOf("|");
    const name = output.slice(0, separator).trim().toLowerCase();
    const processTime = Date.parse(output.slice(separator + 1));
    if (separator > 0 && name && !isWindowsWriterProgram(name)) return "other-program" as const;
    if (Number.isFinite(leaseTime) && Number.isFinite(processTime) && processTime > leaseTime + 1_000)
      return "newer" as const;
    return null;
  } catch {
    // CIM unavailable: fall back to the older probe, which still works for our own processes.
  }
  try {
    const processTime = Date.parse(
      run(`(Get-Process -Id ${record.pid} -ErrorAction Stop).StartTime.ToUniversalTime().ToString('o')`),
    );
    return Number.isFinite(leaseTime) && Number.isFinite(processTime) && processTime > leaseTime + 1_000
      ? ("newer" as const)
      : null;
  } catch {
    return null;
  }
}

/**
 * Returns why the lease's PID no longer belongs to its writer, or null when that can't be shown.
 * An unreadable acquiredAt only rules out the start-time comparison: the Windows program-name
 * check doesn't depend on it.
 */
function pidWasReused(
  record: StorageWriterLeaseRecord,
  options: { programOnly?: boolean } = {},
): "newer" | "other-program" | "gone" | null {
  const leaseTime = Date.parse(record.acquiredAt);

  if (process.platform === "win32") {
    const owner = probeWindowsPidOwner(record, leaseTime);
    // The program check holds even under the weaker Windows storage proof: a PID now running some
    // other program is not a Marinara writer, whatever else is uncertain.
    if (options.programOnly) return owner === "other-program" || owner === "gone" ? owner : null;
    return owner;
  }
  // The program check is Windows-only; elsewhere programOnly callers keep the lease.
  if (options.programOnly || !Number.isFinite(leaseTime)) return null;

  if (process.platform === "linux" || process.platform === "android") {
    try {
      const stat = readFileSync(`/proc/${record.pid}/stat`, "utf8");
      const startTicks = Number(stat.slice(stat.lastIndexOf(")") + 2).split(" ")[19]);
      const bootTime = Number(readFileSync("/proc/stat", "utf8").match(/^btime (\d+)$/m)?.[1]);
      if (!CURRENT_CLOCK_TICKS_PER_SECOND) return null;
      const processTime = linuxProcessStartTimeMs(startTicks, bootTime, CURRENT_CLOCK_TICKS_PER_SECOND);
      return processTime !== null && processTime > leaseTime + 1_000 ? "newer" : null;
    } catch {
      return null;
    }
  }

  return null;
}

function isTermuxPrivateHomeStorage(rootDir: string) {
  if (process.platform !== "android" || !process.env.HOME) return false;
  try {
    const home = realpathSync(resolve(process.env.HOME));
    const storage = realpathSync(resolve(rootDir));
    return storage === home || storage.startsWith(`${home}${sep}`);
  } catch {
    return false;
  }
}

// Filesystem magic numbers (linux/magic.h) of single-host filesystems: ones
// that are only ever mounted by the one kernel holding their block device or
// memory. A lease directory on one of these cannot be reached by a second
// machine at the same time, so a writer that left a lease there necessarily
// ran on this host. Network and cluster filesystems, FUSE mounts, and anything
// unrecognised are deliberately absent: an unknown type keeps the
// manual-recovery behavior. The one shape this cannot see is a non-cluster
// filesystem on a multi-attached block device (shared SAN LUN, multi-attach
// cloud volume) mounted read-write by two hosts at once; that setup corrupts
// the filesystem itself and is outside what any of these proofs cover.
const MACHINE_LOCAL_FILESYSTEM_MAGICS = new Set<number>([
  0xef53, // ext2 / ext3 / ext4
  0x58465342, // xfs
  0x9123683e, // btrfs
  0xf2f52010, // f2fs
  0x2fc12fc1, // zfs
  0xca451a4e, // bcachefs
  0x794c7630, // overlayfs
  0x01021994, // tmpfs
  0x858458f6, // ramfs
  0xe0f5e1e2, // erofs
  0x73717368, // squashfs
  0x5346544e, // ntfs / ntfs3
  0x2011bab0, // exfat
  0x4d44, // msdos / vfat
  0x3153464a, // jfs
]);

/**
 * Whether the storage directory sits on a filesystem that no other machine can
 * mount concurrently. A writer lease whose record carries `hostId: null` was
 * written by a process that could not read a stable machine ID — every Docker
 * and Podman container, and Linux hosts without /etc/machine-id — so the host
 * comparison can never match it. When the storage is machine-local, that
 * writer provably ran here and the same staleness proofs as a same-host lease
 * apply (#5744). The same holds when this process is the one without an ID
 * (#7801). Only Linux and Android expose the statfs magic reliably; Windows
 * uses writerLeaseWindowsStorageIsMachineLocal instead, and other platforms
 * keep the strict path.
 */
export function writerLeaseStorageIsMachineLocal(rootDir: string) {
  if (process.platform !== "linux" && process.platform !== "android") return false;
  try {
    // `>>> 0` recovers the unsigned magic from a possibly sign-extended statfs
    // `type`; magics at or above 0x80000000 (btrfs, f2fs, erofs, ...) need it.
    return MACHINE_LOCAL_FILESYSTEM_MAGICS.has(Number(statfsSync(rootDir).type) >>> 0);
  } catch {
    return false;
  }
}

// Windows exposes no filesystem magic, so its proof asks for the drive type
// (#7801). DriveType prints an enum name (Fixed, Network, Removable, CDRom,
// Ram, NoRootDirectory, Unknown), which is never localized. The answer is
// cached per drive for the life of the process, failures included.
const windowsDriveTypes = new Map<string, string | null>();

function probeWindowsDriveType(driveRoot: string): string | null {
  try {
    const executable = process.env.SystemRoot
      ? join(process.env.SystemRoot, "System32", "WindowsPowerShell", "v1.0", "powershell.exe")
      : "powershell.exe";
    const output = execFileSync(
      executable,
      ["-NoProfile", "-NonInteractive", "-Command", `[System.IO.DriveInfo]::new('${driveRoot}').DriveType`],
      {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
        timeout: 5_000,
        maxBuffer: 8 * 1024,
        windowsHide: true,
      },
    );
    return output.trim() || null;
  } catch (err) {
    logger.warn(err, "[file-storage] Could not read the drive type of %s; treating it as shared storage.", driveRoot);
    return null;
  }
}

function cachedWindowsDriveType(driveRoot: string) {
  if (!windowsDriveTypes.has(driveRoot)) windowsDriveTypes.set(driveRoot, probeWindowsDriveType(driveRoot));
  return windowsDriveTypes.get(driveRoot) ?? null;
}

/**
 * Whether a Windows storage directory sits on a fixed disk of this machine
 * (#7801). The path is resolved first, so a mapped network drive or a link to
 * a share shows up as the UNC path it really is. Only a resolved `X:\` path
 * on a Fixed drive counts: UNC and volume GUID paths, network, removable,
 * optical, RAM and unknown drives, and any failed or timed-out probe do not.
 * The caller asks only when a lease blocks startup, never at module load.
 */
export function writerLeaseWindowsStorageIsMachineLocal(
  rootDir: string,
  realpath: (path: string) => string = realpathSync.native,
  driveType: (driveRoot: string) => string | null = cachedWindowsDriveType,
) {
  try {
    let storage = realpath(rootDir);
    // `\\?\C:\...` is a drive path; `\\?\UNC\server\share\...` is a share.
    if (storage.startsWith("\\\\?\\")) storage = storage.slice(4);
    const drive = /^([a-z]):\\/iu.exec(storage)?.[1];
    if (!drive) return false;
    return driveType(`${drive.toUpperCase()}:\\`) === "Fixed";
  } catch {
    return false;
  }
}

/**
 * Whether a lease was written by a native Windows process on a machine with
 * our name. Only probeWindowsBootId writes a LastBootUpTime boot id, while a
 * Linux writer reaching the same disk (WSL, Docker Desktop, a VM share)
 * records a UUID boot id and a PID namespace. The Windows storage proof
 * covers only these records: the boot and PID checks it unlocks say nothing
 * about a writer in another kernel or on another PC using a share (#7801).
 */
function writerLeaseWrittenByWindowsHere(record: StorageWriterLeaseRecord) {
  return (
    record.version === 4 &&
    WINDOWS_BOOT_ID_PATTERN.test(record.bootId ?? "") &&
    record.pidNamespace === undefined &&
    record.scopeId === undefined &&
    record.hostname === CURRENT_HOSTNAME
  );
}

/** Takes the writer lease on rootDir's storage, reclaiming one a stale writer left; throws when a live writer holds it. */
export async function acquireWriterLease(
  rootDir: string,
  testHooks?: WriterLeaseTestHooks,
): Promise<ActiveStorageWriterLease> {
  const path = writerLeasePath(rootDir);
  const writerBootId = testHooks?.writerLeaseBootId ?? CURRENT_BOOT_ID;
  // Container PID reuse and Android's restricted process visibility can
  // make PID ownership uncertain. Reuse the kernel-owned socket proof,
  // scoped to this boot; Termux enables it only for its app-private HOME.
  const useLiveness =
    (process.platform === "linux" && isWriterLeaseDockerFlagSet()) || isTermuxPrivateHomeStorage(rootDir);
  const writerScopeId =
    testHooks?.writerLeaseScopeId ??
    (useLiveness && writerBootId ? sha256Hex(`marinara-writer-lease-boot\n${writerBootId}`) : null);
  const writerPidNamespace = testHooks?.writerLeasePidNamespace ?? CURRENT_PID_NAMESPACE;
  const writerHostId = testHooks?.writerLeaseHostId !== undefined ? testHooks.writerLeaseHostId : CURRENT_HOST_ID;
  const writerPlatform = testHooks?.writerLeasePlatform ?? process.platform;
  for (let attempt = 0; attempt < 10; attempt++) {
    const token = crypto.randomUUID();
    let created = false;
    try {
      mkdirSync(path, { mode: PRIVATE_DIRECTORY_MODE });
      created = true;
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== "EEXIST") {
        throw new StorageWriterLeaseError(`Could not acquire the storage writer lease at ${path}.`, {
          cause: err,
        });
      }
    }

    if (created) {
      const liveness = await startWriterLeaseLiveness(path, token, writerScopeId);
      try {
        const record: StorageWriterLeaseRecord = {
          version: writerBootId ? 4 : liveness ? 3 : 2,
          pid: process.pid,
          hostId: writerHostId,
          ...(liveness ? { scopeId: liveness.scopeId } : {}),
          ...(writerBootId ? { bootId: writerBootId } : {}),
          ...(writerPidNamespace ? { pidNamespace: writerPidNamespace } : {}),
          hostname: CURRENT_HOSTNAME,
          token,
          acquiredAt: new Date().toISOString(),
        };
        writeFileSync(writerLeaseOwnerPath(path), JSON.stringify(record, null, 2), {
          encoding: "utf8",
          flag: "wx",
          mode: PRIVATE_FILE_MODE,
        });
        return { path, token, liveness };
      } catch (err) {
        try {
          await stopWriterLeaseLiveness(liveness).catch(() => undefined);
        } finally {
          rmSync(path, { recursive: true, force: true });
        }
        throw new StorageWriterLeaseError(`Could not acquire the storage writer lease at ${path}.`, {
          cause: err,
        });
      }
    }

    let existing: ReturnType<typeof parseWriterLease>;
    try {
      existing = parseWriterLease(path);
    } catch (err) {
      if (err instanceof WriterLeasePendingError) {
        if (attempt < 9) {
          await sleep(WRITER_LEASE_RETRY_DELAY_MS);
          continue;
        }
        throw invalidWriterLeaseError(path, err);
      }
      throw err;
    }

    let staleReason: "boot" | "liveness" | "pid" | "pid-reused" | null = null;
    let pidOwner: ReturnType<typeof pidWasReused> = null;
    // Same-host proof, in order of strength: the recorded machine ID matches
    // ours; the storage is Termux's app-private HOME; or one side could not
    // identify its machine (the writer left hostId null, #5744, or this
    // process could not read its own ID, #7801) and the lease sits on
    // storage only this machine can mount. A lease that names a machine
    // other than our known one never qualifies for the storage-based proof.
    // On Windows that storage is a Fixed drive, and the lease must come from
    // a native Windows writer with our machine name (#7801).
    let hostProof: "host-id" | "termux-home" | "local-storage" | "windows-local-storage" | null = null;
    if (writerLeaseBelongsToCurrentHost(existing.record, writerHostId)) hostProof = "host-id";
    else if (isTermuxPrivateHomeStorage(rootDir)) hostProof = "termux-home";
    else if (existing.record.hostId === null || writerHostId === null) {
      const storageIsMachineLocal = testHooks?.writerLeaseStorageIsMachineLocal;
      if (writerPlatform === "win32" && storageIsMachineLocal === undefined) {
        if (
          writerLeaseWrittenByWindowsHere(existing.record) &&
          writerLeaseWindowsStorageIsMachineLocal(
            rootDir,
            testHooks?.writerLeaseRealpath,
            testHooks?.writerLeaseDriveType,
          )
        ) {
          hostProof = "windows-local-storage";
        }
      } else if (storageIsMachineLocal ?? writerLeaseStorageIsMachineLocal(rootDir)) {
        hostProof = "local-storage";
      }
    }
    const sameHost = hostProof !== null;
    // A machine-ID or Termux proof comes from a native process, so it shares
    // our PID namespace. The storage-based proof also covers sibling
    // containers on this host, whose PIDs are invisible to each other, so
    // the PID checks below additionally require the lease to record our own
    // namespace; older or foreign-namespace records rely on the boot and
    // liveness proofs alone (#5744). Windows has no PID namespaces, and its
    // storage proof accepts only native Windows writers, so there the PID
    // checks apply directly (#7801).
    const pidProofUsable =
      hostProof !== "local-storage" ||
      (writerPidNamespace !== null && existing.record.pidNamespace === writerPidNamespace);
    if (
      existing.record.version === 4 &&
      sameHost &&
      writerBootId &&
      !writerLeaseBootIdsMatch(existing.record.bootId, writerBootId, writerPlatform)
    ) {
      staleReason = "boot";
    } else if (existing.record.version === 3 || (existing.record.version === 4 && existing.record.scopeId)) {
      // A socket refusal is proof only within the same host kernel. Shared
      // network storage may expose the socket path to a different machine.
      if (
        writerScopeId &&
        existing.record.scopeId === writerScopeId &&
        (await probeWriterLeaseLiveness(path, existing.record.token)) === "stale"
      ) {
        staleReason = "liveness";
      }
    } else if (sameHost && pidProofUsable) {
      if (pidDefinitelyExited(existing.record.pid)) staleReason = "pid";
      // On the Windows storage proof a live PID keeps the lease even if it
      // may have been reused (#7801), unless it now runs a different program.
      else {
        pidOwner = pidWasReused(existing.record, { programOnly: hostProof === "windows-local-storage" });
        if (pidOwner) staleReason = "pid-reused";
      }
    }
    if (!staleReason) {
      throw new StorageWriterLeaseError(
        `Another Marinara Engine process (PID ${existing.record.pid}, host ${existing.record.hostname}) may be using ${rootDir}. ` +
          `Close it before retrying. If it no longer exists, verify every process is stopped and remove only ${path}.`,
      );
    }

    const stalePath = `${path}.stale-${token}`;
    try {
      renameSync(path, stalePath);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === "ENOENT") continue;
      throw new StorageWriterLeaseError(`Could not safely reclaim the exited writer's lease at ${path}.`, {
        cause: err,
      });
    }
    let moved: ReturnType<typeof parseWriterLease>;
    try {
      moved = parseWriterLease(stalePath);
    } catch (err) {
      if (!existsSync(path)) renameSync(stalePath, path);
      throw err;
    }
    if (moved.raw !== existing.raw || moved.record.token !== existing.record.token) {
      if (!existsSync(path)) renameSync(stalePath, path);
      throw new StorageWriterLeaseError(`The storage writer lease at ${path} changed during stale recovery.`);
    }
    rmSync(stalePath, { recursive: true });
    logger.warn(
      { previousPid: existing.record.pid, path, staleReason, pidOwner, hostProof },
      staleReason === "boot"
        ? "[file-storage] Reclaimed the writer lease after detecting that the previous owner belonged to an earlier boot."
        : staleReason === "liveness"
          ? "[file-storage] Reclaimed the writer lease after confirming the previous owner was no longer listening."
          : pidOwner === "newer"
            ? "[file-storage] Reclaimed the writer lease after confirming its recorded PID belongs to a newer process."
            : pidOwner === "other-program"
              ? "[file-storage] Reclaimed the writer lease after confirming its recorded PID now runs a different program."
              : "[file-storage] Reclaimed the writer lease after confirming its same-host PID exited.",
    );
  }
  throw new StorageWriterLeaseError(`The storage writer lease at ${path} changed repeatedly; retry startup.`);
}

/** Releases a lease from acquireWriterLease. Resolves once it is gone; throws, leaving it held, when it changed hands. */
export async function releaseWriterLease(active: ActiveStorageWriterLease | null) {
  if (!active) return;
  await stopWriterLeaseLiveness(active.liveness);
  if (!existsSync(active.path)) {
    logger.warn({ path: active.path }, "[file-storage] The writer lease was already removed.");
    return;
  }
  let current: ReturnType<typeof parseWriterLease>;
  try {
    current = parseWriterLease(active.path);
  } catch (err) {
    if (err instanceof WriterLeasePendingError) throw invalidWriterLeaseError(active.path, err);
    throw err;
  }
  if (current.record.token !== active.token) {
    throw new StorageWriterLeaseError(`The storage writer lease at ${active.path} belongs to another process.`);
  }
  const releasedPath = `${active.path}.released-${active.token}`;
  try {
    renameSync(active.path, releasedPath);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") {
      return;
    }
    throw err;
  }
  let moved: ReturnType<typeof parseWriterLease>;
  try {
    moved = parseWriterLease(releasedPath);
  } catch (err) {
    if (!existsSync(active.path)) renameSync(releasedPath, active.path);
    throw err;
  }
  if (moved.record.token !== active.token) {
    if (!existsSync(active.path)) renameSync(releasedPath, active.path);
    throw new StorageWriterLeaseError(`The storage writer lease at ${active.path} changed during release.`);
  }
  rmSync(releasedPath, { recursive: true });
}

export { writerLeaseLivenessPath, writerLeasePath };
export type { ActiveStorageWriterLease, WriterLeaseTestHooks };
