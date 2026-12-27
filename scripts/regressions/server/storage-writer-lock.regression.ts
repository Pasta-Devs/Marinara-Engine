import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { closeDB, getDB } from "../../../packages/server/src/db/connection.js";
import { createFileNativeDB, StorageWriterLeaseError } from "../../../packages/server/src/db/file-backed-store.js";
import {
  linuxProcessStartTimeMs,
  STORAGE_WRITER_LIVENESS_FILENAME,
  STORAGE_WRITER_LEASE_FILENAME,
  STORAGE_WRITER_OWNER_FILENAME,
  writerLeaseBootIdsMatch,
  writerLeaseStorageIsMachineLocal,
  writerLeaseWindowsStorageIsMachineLocal,
} from "../../../packages/server/src/platform/writer-lease.js";
import { appSettings, lorebookEntries, lorebooks } from "../../../packages/server/src/db/schema/index.js";
import { getMariDbService } from "../../../packages/server/src/services/mari-db/mari-db.service.js";
import { resolvePnpmRunner } from "../../pnpm-runner.mjs";

type LeaseRecord = {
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

const previousStorageDir = process.env.FILE_STORAGE_DIR;
const tempDirs: string[] = [];
const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");

function useTempStorage(label: string) {
  const dir = mkdtempSync(join(tmpdir(), `marinara-${label}-`));
  tempDirs.push(dir);
  process.env.FILE_STORAGE_DIR = dir;
  return dir;
}

function leasePath(dir: string) {
  return join(dir, STORAGE_WRITER_LEASE_FILENAME);
}

function ownerPath(dir: string) {
  return join(leasePath(dir), STORAGE_WRITER_OWNER_FILENAME);
}

function livenessPath(dir: string) {
  return join(leasePath(dir), STORAGE_WRITER_LIVENESS_FILENAME);
}

function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(path, "utf8")) as T;
}

async function exitedPid() {
  const child = spawn(process.execPath, ["-e", ""], { stdio: "ignore" });
  assert.ok(child.pid);
  await new Promise<void>((resolve, reject) => {
    child.once("error", reject);
    child.once("exit", () => resolve());
  });
  return child.pid!;
}

async function leaveStaleSocket(path: string) {
  const child = spawn(
    process.execPath,
    [
      "-e",
      'const net = require("node:net"); const server = net.createServer(); server.listen(process.argv[1], () => process.stdout.write("ready\\n"));',
      path,
    ],
    { stdio: ["ignore", "pipe", "inherit"] },
  );
  await new Promise<void>((resolveReady, rejectReady) => {
    child.once("error", rejectReady);
    child.once("exit", (code, signal) => {
      rejectReady(new Error(`Stale-socket helper exited before listening (code=${code}, signal=${signal})`));
    });
    child.stdout!.once("data", () => resolveReady());
  });
  child.kill("SIGKILL");
  await waitForExit(child);
}

async function waitForExit(child: ReturnType<typeof spawn>, timeoutMs = 15_000) {
  return new Promise<{ code: number | null; signal: NodeJS.Signals | null }>((resolveExit, reject) => {
    const timeout = setTimeout(
      () => reject(new Error(`Development watcher ${child.pid ?? "unknown"} did not exit`)),
      timeoutMs,
    );
    child.once("error", (error) => {
      clearTimeout(timeout);
      reject(error);
    });
    // Drain inherited stdout/stderr before checking the watcher's diagnostics.
    child.once("close", (code, signal) => {
      clearTimeout(timeout);
      resolveExit({ code, signal });
    });
  });
}

function forceStopProcessTree(child: ReturnType<typeof spawn>) {
  if (!child.pid || child.exitCode !== null || child.signalCode !== null) return;
  if (process.platform === "win32") {
    spawnSync("taskkill.exe", ["/pid", String(child.pid), "/t", "/f"], { stdio: "ignore" });
    return;
  }
  try {
    process.kill(-child.pid, "SIGKILL");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ESRCH") child.kill("SIGKILL");
  }
}

try {
  assert.equal(
    linuxProcessStartTimeMs(625, 1_700_000_000, 250),
    1_700_000_002_500,
    "Linux process start time uses the configured clock-tick rate",
  );

  // The ordinary lorebook path remains durable, while a second live writer
  // for the exact same root fails before loading or mutating any data.
  {
    const dir = useTempStorage("writer-lock");
    const containerLeaseHooks = { writerLeaseScopeId: "writer-lock-container-host" };
    const db = await createFileNativeDB(containerLeaseHooks);
    const leaseTemplate = readJson<LeaseRecord>(ownerPath(dir));
    const socketPathIsSupported =
      process.platform !== "win32" &&
      Buffer.byteLength(livenessPath(dir)) <=
        (process.platform === "linux" || process.platform === "android" ? 107 : 103);
    assert.equal(
      leaseTemplate.version,
      leaseTemplate.bootId ? 4 : socketPathIsSupported ? 3 : 2,
      "new leases record the current boot identity when it is available",
    );
    assert.equal(existsSync(livenessPath(dir)), socketPathIsSupported);
    if (socketPathIsSupported) {
      writeFileSync(ownerPath(dir), JSON.stringify({ ...leaseTemplate, hostname: "another-container" }, null, 2));
    }
    await assert.rejects(
      createFileNativeDB(containerLeaseHooks),
      (error: unknown) =>
        error instanceof StorageWriterLeaseError &&
        error.message.includes(String(process.pid)) &&
        error.message.includes(dir),
      "a second live writer is rejected with owner and data-directory details",
    );
    if (socketPathIsSupported) {
      writeFileSync(ownerPath(dir), JSON.stringify(leaseTemplate, null, 2));
    }

    const pnpmRunner = resolvePnpmRunner();
    // The watcher's own command line is how this test sees the guarded flag, and pnpm prints it only
    // when it reports. A run started with `pnpm -s` passes `npm_config_reporter=silent` down to every
    // pnpm below it, so the watcher gets pnpm's ordinary reporter whatever this run was started with.
    const { npm_config_reporter: _reporter, npm_config_loglevel: _loglevel, ...inherited } = process.env;
    // The server asks its watcher to stop, and the watcher ends the server at once. The line that names the conflict must
    // be out by then in both log formats: JSON on a pipe, and the readable lines `pnpm dev` prints, which a worker writes.
    for (const format of ["json", "pretty"]) {
      const watcher = spawn(pnpmRunner.command, [...pnpmRunner.args, "--filter", "@marinara-engine/server", "dev"], {
        cwd: repositoryRoot,
        env: {
          ...inherited,
          FILE_STORAGE_DIR: dir,
          MARINARA_ENV_FILE: join(dir, ".watcher.env"),
          NODE_ENV: "production",
          LOG_FORMAT: format,
          PORT: String(20_000 + (process.pid % 10_000)),
        },
        stdio: ["ignore", "pipe", "pipe"],
        windowsHide: true,
        detached: process.platform !== "win32",
      });
      let watcherOutput = "";
      watcher.stdout?.on("data", (chunk) => {
        watcherOutput += chunk.toString();
      });
      watcher.stderr?.on("data", (chunk) => {
        watcherOutput += chunk.toString();
      });
      try {
        await waitForExit(watcher);
        assert.match(watcherOutput, /--marinara-dev-watch/u, "the competing process must use the guarded dev watcher");
        assert.match(
          watcherOutput,
          /StorageWriterLeaseError/u,
          `the watcher must exit because it lost the writer lease (${format})`,
        );
        assert.equal(
          existsSync(leasePath(dir)),
          true,
          "the healthy writer keeps its lease after rejecting the watcher",
        );
        assert.equal(
          readJson<LeaseRecord>(ownerPath(dir)).pid,
          process.pid,
          "the healthy writer remains the lease owner",
        );
      } finally {
        forceStopProcessTree(watcher);
      }
    }

    const timestamp = "2026-08-14T00:00:00.000Z";
    await db
      .insert(lorebooks)
      .values({ id: "durable-book", name: "Durable Book", createdAt: timestamp, updatedAt: timestamp });
    await db.insert(lorebookEntries).values({
      id: "durable-entry",
      lorebookId: "durable-book",
      name: "Durable Entry",
      content: "Must survive",
      createdAt: timestamp,
      updatedAt: timestamp,
    });
    await db._fileStore.flush();
    await db._fileStore.close();
    assert.equal(existsSync(leasePath(dir)), false, "a clean close removes its verified lease");

    const externallyReleased = await createFileNativeDB(containerLeaseHooks);
    rmSync(leasePath(dir), { recursive: true });
    await externallyReleased._fileStore.close();

    if (socketPathIsSupported) {
      mkdirSync(leasePath(dir));
      await leaveStaleSocket(livenessPath(dir));
      writeFileSync(
        ownerPath(dir),
        JSON.stringify({
          ...leaseTemplate,
          version: 3,
          pid: process.pid,
          scopeId: "another-host-scope",
          hostname: "replaced-container",
          token: "stale-container-token",
          acquiredAt: "2026-08-13T00:00:00.000Z",
        }),
      );
      await assert.rejects(
        createFileNativeDB(containerLeaseHooks),
        StorageWriterLeaseError,
        "a stale-looking socket from another host scope remains locked",
      );
      writeFileSync(
        ownerPath(dir),
        JSON.stringify({
          ...leaseTemplate,
          version: 3,
          pid: process.pid,
          hostname: "replaced-container",
          token: "stale-container-token",
          acquiredAt: "2026-08-13T00:00:00.000Z",
        }),
      );
      const afterContainerReplacement = await createFileNativeDB(containerLeaseHooks);
      assert.notEqual(readJson<LeaseRecord>(ownerPath(dir)).token, "stale-container-token");
      await afterContainerReplacement._fileStore.close();

      mkdirSync(leasePath(dir));
      writeFileSync(
        ownerPath(dir),
        JSON.stringify({
          ...leaseTemplate,
          hostname: "missing-owner-socket",
          token: "missing-owner-socket-token",
        }),
      );
      await assert.rejects(
        createFileNativeDB(containerLeaseHooks),
        StorageWriterLeaseError,
        "a missing owner socket remains locked because it does not prove the previous writer exited",
      );
      rmSync(leasePath(dir), { recursive: true });
    }

    // A same-host stale lock is reclaimed only after its PID is definitely
    // absent. Restricted hosts without a stable host ID deliberately require
    // manual stale-lock removal instead.
    if (leaseTemplate.hostId) {
      mkdirSync(leasePath(dir));
      writeFileSync(
        ownerPath(dir),
        JSON.stringify({
          ...leaseTemplate,
          version: 2,
          pid: await exitedPid(),
          token: "stale-owner-token",
          acquiredAt: "2026-08-13T00:00:00.000Z",
        }),
      );
      const afterCrash = await createFileNativeDB();
      assert.notEqual(readJson<LeaseRecord>(ownerPath(dir)).token, "stale-owner-token");
      await afterCrash._fileStore.close();
    }

    if (leaseTemplate.hostId) {
      mkdirSync(leasePath(dir));
      writeFileSync(
        ownerPath(dir),
        JSON.stringify({
          ...leaseTemplate,
          version: 4,
          pid: process.pid,
          scopeId: undefined,
          bootId: "writer-lock-previous-boot",
          token: "stale-reused-pid-token",
        }),
      );
      const afterReboot = await createFileNativeDB({ writerLeaseBootId: "writer-lock-current-boot" });
      assert.notEqual(readJson<LeaseRecord>(ownerPath(dir)).token, "stale-reused-pid-token");
      await afterReboot._fileStore.close();
    }

    // macOS has no process-start-time proof; exercise PID reuse only where
    // the runtime implements it, using a valid v4 boot identity on each host.
    if (leaseTemplate.hostId && leaseTemplate.bootId) {
      mkdirSync(leasePath(dir));
      writeFileSync(
        ownerPath(dir),
        JSON.stringify({
          ...leaseTemplate,
          version: 4,
          pid: process.pid,
          scopeId: undefined,
          bootId: leaseTemplate.bootId,
          token: "stale-reused-pid-same-boot-token",
          acquiredAt: "2000-01-01T00:00:00.000Z",
        }),
      );
      const afterPidReuse = await createFileNativeDB({ writerLeaseBootId: leaseTemplate.bootId });
      assert.notEqual(readJson<LeaseRecord>(ownerPath(dir)).token, "stale-reused-pid-same-boot-token");
      await afterPidReuse._fileStore.close();
    }

    // A writer that could not read a stable machine ID leaves `hostId: null`
    // (every Docker/Podman container, Linux hosts without /etc/machine-id).
    // Such a lease never matched any host and could only be removed by hand
    // (#5744). On storage that only this machine can mount the writer
    // necessarily ran here, so the boot and liveness proofs apply, and the
    // PID proofs apply once the lease records our own PID namespace (sibling
    // containers cannot see each other's PIDs). On storage a second machine
    // could share, the lease stays locked exactly as before, and a lease
    // naming a different machine never uses the storage proof.
    {
      const pidNamespace = "writer-lock-pid-ns";
      const localStorage = { writerLeaseStorageIsMachineLocal: true, writerLeasePidNamespace: pidNamespace };
      const sharedStorage = { ...localStorage, writerLeaseStorageIsMachineLocal: false };
      const writeUnidentifiedLease = (overrides: Partial<LeaseRecord>) => {
        mkdirSync(leasePath(dir));
        writeFileSync(
          ownerPath(dir),
          JSON.stringify(
            {
              ...leaseTemplate,
              version: 2,
              hostId: null,
              scopeId: undefined,
              bootId: undefined,
              pidNamespace: undefined,
              ...overrides,
            },
            null,
            2,
          ),
        );
      };

      const linuxLikePlatform = process.platform === "linux" || process.platform === "android";
      if (linuxLikePlatform) {
        assert.match(
          leaseTemplate.pidNamespace ?? "",
          /^pid:\[\d+\]$/u,
          "new leases record the writer's PID namespace on Linux",
        );
      } else {
        assert.equal(leaseTemplate.pidNamespace, undefined, "PID namespaces are recorded on Linux and Android only");
      }

      writeUnidentifiedLease({
        pid: await exitedPid(),
        pidNamespace,
        token: "unidentified-exited-pid-token",
        acquiredAt: "2026-08-20T00:00:00.000Z",
      });
      const afterUnidentifiedCrash = await createFileNativeDB(localStorage);
      assert.notEqual(
        readJson<LeaseRecord>(ownerPath(dir)).token,
        "unidentified-exited-pid-token",
        "an exited unidentified writer on machine-local storage is reclaimed",
      );
      await afterUnidentifiedCrash._fileStore.close();

      writeUnidentifiedLease({
        version: 4,
        pid: process.pid,
        bootId: "writer-lock-previous-boot",
        token: "unidentified-previous-boot-token",
      });
      const afterUnidentifiedReboot = await createFileNativeDB({
        ...localStorage,
        writerLeaseBootId: "writer-lock-current-boot",
      });
      assert.notEqual(
        readJson<LeaseRecord>(ownerPath(dir)).token,
        "unidentified-previous-boot-token",
        "an unidentified writer from an earlier boot is reclaimed on machine-local storage",
      );
      await afterUnidentifiedReboot._fileStore.close();

      writeUnidentifiedLease({ pid: process.pid, pidNamespace, token: "unidentified-live-pid-token" });
      await assert.rejects(
        createFileNativeDB(localStorage),
        StorageWriterLeaseError,
        "a live unidentified writer on machine-local storage keeps its lease",
      );
      rmSync(leasePath(dir), { recursive: true });

      writeUnidentifiedLease({
        pid: await exitedPid(),
        pidNamespace: "another-container-pid-ns",
        token: "unidentified-foreign-pid-namespace-token",
      });
      await assert.rejects(
        createFileNativeDB(localStorage),
        StorageWriterLeaseError,
        "a PID that exited in our namespace proves nothing about a writer from another PID namespace",
      );
      rmSync(leasePath(dir), { recursive: true });

      writeUnidentifiedLease({ pid: await exitedPid(), token: "unidentified-no-pid-namespace-token" });
      await assert.rejects(
        createFileNativeDB(localStorage),
        StorageWriterLeaseError,
        "a lease that never recorded a PID namespace is not judged by PID checks",
      );
      rmSync(leasePath(dir), { recursive: true });

      writeUnidentifiedLease({
        pid: await exitedPid(),
        pidNamespace,
        token: "unidentified-shared-storage-token",
      });
      await assert.rejects(
        createFileNativeDB(sharedStorage),
        StorageWriterLeaseError,
        "storage another machine could mount still requires manual lease removal",
      );
      rmSync(leasePath(dir), { recursive: true });

      writeUnidentifiedLease({
        pid: await exitedPid(),
        pidNamespace,
        hostId: "stable-id-from-another-machine",
        token: "foreign-host-local-storage-token",
      });
      await assert.rejects(
        createFileNativeDB(localStorage),
        StorageWriterLeaseError,
        "a lease naming a different machine is never reclaimed through the storage proof",
      );
      rmSync(leasePath(dir), { recursive: true });

      // The mirror case (#7801): the lease recorded a machine ID, but this
      // process could not read its own (a timed-out Windows probe), so the ID
      // comparison can never match. On machine-local storage the writer ran
      // here, so the PID checks decide: an exited writer's lease is
      // reclaimed, a live one keeps it, and shared storage stays locked.
      const unidentifiedSelf = {
        ...localStorage,
        writerLeaseHostId: null,
        writerLeaseBootId: "writer-lock-current-boot",
      };
      const writeIdentifiedLease = (overrides: Partial<LeaseRecord>) =>
        writeUnidentifiedLease({
          version: 4,
          pidNamespace,
          hostId: "stable-id-recorded-by-the-previous-run",
          bootId: "writer-lock-current-boot",
          ...overrides,
        });

      writeIdentifiedLease({ pid: await exitedPid(), token: "identified-exited-pid-token" });
      const afterProbeTimeout = await createFileNativeDB(unidentifiedSelf);
      assert.notEqual(
        readJson<LeaseRecord>(ownerPath(dir)).token,
        "identified-exited-pid-token",
        "an exited writer's lease is reclaimed when this process cannot read its own machine ID",
      );
      await afterProbeTimeout._fileStore.close();

      writeIdentifiedLease({ pid: process.pid, token: "identified-live-pid-token" });
      await assert.rejects(
        createFileNativeDB(unidentifiedSelf),
        StorageWriterLeaseError,
        "a live writer keeps its lease when this process cannot read its own machine ID",
      );
      rmSync(leasePath(dir), { recursive: true });

      writeIdentifiedLease({ pid: await exitedPid(), token: "identified-shared-storage-token" });
      await assert.rejects(
        createFileNativeDB({ ...unidentifiedSelf, writerLeaseStorageIsMachineLocal: false }),
        StorageWriterLeaseError,
        "without its own machine ID, this process still never reclaims a lease on shared storage",
      );
      rmSync(leasePath(dir), { recursive: true });

      // Windows boot ids are LastBootUpTime timestamps that drift by seconds
      // within one boot (#7801); only there do near values count as one boot.
      const bootA = "2026-10-15T19:54:17.5000180Z";
      const bootAJittered = "2026-10-15T19:54:23.2735070Z";
      assert.equal(
        writerLeaseBootIdsMatch(bootA, bootAJittered, "win32"),
        true,
        "Windows boot time jitter is one boot",
      );
      assert.equal(
        writerLeaseBootIdsMatch(bootA, "2026-10-15T21:54:17.5000180Z", "win32"),
        false,
        "a Windows boot hours later is a different boot",
      );
      assert.equal(writerLeaseBootIdsMatch(bootA, bootAJittered, "linux"), false, "other platforms compare exactly");
      assert.equal(
        writerLeaseBootIdsMatch("writer-lock-previous-boot", "writer-lock-current-boot", "win32"),
        false,
        "non-timestamp boot ids compare exactly on Windows",
      );

      // Windows has no filesystem magic, so its storage proof (#7801) resolves
      // the storage path and asks for the drive type. Only a Fixed drive
      // counts. A share, a mapped network drive (it resolves to its share), any
      // other drive type, and a failed or timed-out probe keep the lease locked.
      const windowsStorage = "C:\\Users\\me\\Marinara-Engine\\packages\\server\\data\\storage";
      let driveProbes: string[] = [];
      const driveType = (type: string | null) => (driveRoot: string) => {
        driveProbes.push(driveRoot);
        return type;
      };
      const windowsLocal = (realpath: string, type: string | null) =>
        writerLeaseWindowsStorageIsMachineLocal(dir, () => realpath, driveType(type));

      assert.equal(windowsLocal(windowsStorage, "Fixed"), true, "a Fixed drive is machine-local");
      assert.deepEqual(driveProbes, ["C:\\"], "the probe is asked about the storage path's drive root");
      assert.equal(windowsLocal("d:\\Marinara\\storage", "Fixed"), true, "a lower-case drive letter is a drive path");
      assert.equal(windowsLocal("\\\\?\\C:\\Marinara\\storage", "Fixed"), true, "a long-path prefix keeps its drive");
      assert.deepEqual(driveProbes, ["C:\\", "D:\\", "C:\\"], "drive roots are passed upper-case");
      driveProbes = [];
      for (const notADrivePath of [
        "\\\\nas\\marinara\\storage",
        "\\\\?\\UNC\\nas\\marinara\\storage",
        "\\\\?\\Volume{0b7a2a1e-0000-0000-0000-100000000000}\\storage",
        "\\\\.\\C:\\Marinara\\storage",
        "Marinara\\storage",
      ]) {
        assert.equal(windowsLocal(notADrivePath, "Fixed"), false, `${notADrivePath} is not machine-local`);
      }
      assert.deepEqual(driveProbes, [], "a path without a drive letter is never sent to the drive probe");
      for (const type of ["Network", "Removable", "CDRom", "Ram", "Unknown", "NoRootDirectory", null]) {
        assert.equal(
          windowsLocal(windowsStorage, type),
          false,
          `a ${type ?? "failed or timed-out"} drive is not local`,
        );
      }
      assert.equal(
        writerLeaseWindowsStorageIsMachineLocal(
          dir,
          () => windowsStorage,
          () => {
            throw new Error("probe crashed");
          },
        ),
        false,
        "a probe that throws proves nothing",
      );
      assert.equal(
        writerLeaseWindowsStorageIsMachineLocal(
          dir,
          () => {
            throw Object.assign(new Error("gone"), { code: "ENOENT" });
          },
          driveType("Fixed"),
        ),
        false,
        "storage whose path cannot be resolved is not local",
      );

      // Both remaining #7801 cases, on the Windows decision path:
      // (a) this process's MachineGuid probe timed out (host id null), and the
      //     lease recorded a machine ID;
      // (b) the lease came from a process whose probe failed (hostId null, the
      //     reporter's current lease), and this process has an ID.
      // Windows has no PID namespaces, so once the drive proof holds, an exited
      // PID frees the lease and a live one keeps it, even if possibly reused.
      // Boot ids are the reporter's two values for one boot.
      const windowsSelf = (hostId: string | null) => ({
        writerLeasePlatform: "win32" as const,
        writerLeaseRealpath: () => windowsStorage,
        writerLeaseDriveType: driveType("Fixed"),
        writerLeaseHostId: hostId,
        writerLeaseBootId: bootAJittered,
      });
      const writeWindowsLease = (overrides: Partial<LeaseRecord>) =>
        writeUnidentifiedLease({
          version: 4,
          bootId: bootA,
          // Before this process started, so a PID-reuse check would call
          // our own live PID reused (on Linux, where that check reads /proc).
          acquiredAt: "2026-10-17T17:14:37.977Z",
          ...overrides,
        });
      const windowsCases = [
        {
          label: "(a)",
          self: windowsSelf(null),
          recordedHostId: "5d914b1b1f5420a42c3fbb67f110ce87f8740085653b2e790c4114fb2c94ea5b",
        },
        { label: "(b)", self: windowsSelf("current-machine-guid-hash"), recordedHostId: null },
      ];
      for (const { label, self, recordedHostId } of windowsCases) {
        writeWindowsLease({ hostId: recordedHostId, pid: await exitedPid(), token: `windows-${label}-exited` });
        const afterWindowsCrash = await createFileNativeDB(self);
        assert.notEqual(
          readJson<LeaseRecord>(ownerPath(dir)).token,
          `windows-${label}-exited`,
          `case ${label}: an exited Windows writer's lease on a Fixed drive is reclaimed`,
        );
        await afterWindowsCrash._fileStore.close();

        writeWindowsLease({ hostId: recordedHostId, pid: process.pid, token: `windows-${label}-live` });
        await assert.rejects(
          createFileNativeDB(self),
          StorageWriterLeaseError,
          `case ${label}: a live Windows writer keeps its lease, even if its PID might have been reused`,
        );
        rmSync(leasePath(dir), { recursive: true });

        writeWindowsLease({ hostId: recordedHostId, pid: await exitedPid(), token: `windows-${label}-network` });
        await assert.rejects(
          createFileNativeDB({ ...self, writerLeaseDriveType: driveType("Network") }),
          StorageWriterLeaseError,
          `case ${label}: a lease on a network drive is never reclaimed`,
        );
        await assert.rejects(
          createFileNativeDB({ ...self, writerLeaseRealpath: () => "\\\\nas\\marinara\\storage" }),
          StorageWriterLeaseError,
          `case ${label}: a mapped drive that resolves to a share is never reclaimed`,
        );
        await assert.rejects(
          createFileNativeDB({ ...self, writerLeaseDriveType: driveType(null) }),
          StorageWriterLeaseError,
          `case ${label}: a failed or timed-out drive probe never reclaims`,
        );
        rmSync(leasePath(dir), { recursive: true });
      }

      // A Windows writer from an earlier boot of this machine is gone, whatever
      // now runs under its PID.
      writeWindowsLease({
        hostId: null,
        bootId: "2026-10-14T08:00:00.0000000Z",
        pid: process.pid,
        token: "windows-old",
      });
      const afterWindowsReboot = await createFileNativeDB(windowsSelf("current-machine-guid-hash"));
      assert.notEqual(
        readJson<LeaseRecord>(ownerPath(dir)).token,
        "windows-old",
        "a Windows writer from an earlier boot is reclaimed on a Fixed drive",
      );
      await afterWindowsReboot._fileStore.close();

      // The Fixed drive proves where the files are, not who wrote them. A Linux
      // writer on the same disk (WSL, Docker Desktop, a VM share) has its own
      // PIDs and boot id, and another PC can reach this disk through a share;
      // their leases stay locked, and the drive is not even probed for them.
      // A lease without a Windows boot id cannot show that Windows wrote it,
      // so it keeps the manual-recovery path too.
      driveProbes = [];
      for (const [foreignWriter, overrides] of [
        ["a Linux writer", { bootId: "3f1c2d7e-8b6a-4c1e-9f0a-5d2b7e8c9a10", pidNamespace: "pid:[4026531836]" }],
        ["a containerised writer", { bootId: "3f1c2d7e-8b6a-4c1e-9f0a-5d2b7e8c9a10", scopeId: "container-scope" }],
        ["another PC", { hostname: `${leaseTemplate.hostname}-OTHER` }],
        ["a writer whose boot id probe failed", { version: 2 as const, bootId: undefined }],
      ] as const) {
        writeWindowsLease({ hostId: null, pid: await exitedPid(), token: "foreign-writer", ...overrides });
        await assert.rejects(
          createFileNativeDB(windowsSelf("current-machine-guid-hash")),
          StorageWriterLeaseError,
          `the Windows storage proof never reclaims a lease from ${foreignWriter}`,
        );
        rmSync(leasePath(dir), { recursive: true });
      }
      assert.deepEqual(driveProbes, [], "the drive is probed only for a lease a native Windows writer left");

      const freshWindowsStart = await createFileNativeDB(windowsSelf(null));
      assert.deepEqual(driveProbes, [], "a start that finds no lease never probes the drive");
      await freshWindowsStart._fileStore.close();

      if (linuxLikePlatform) {
        assert.equal(
          writerLeaseStorageIsMachineLocal(dir),
          true,
          "a temporary directory on the local disk is recognised as machine-local storage",
        );
        const linkedStorage = join(dir, "linked-storage");
        symlinkSync(dir, linkedStorage, "dir");
        assert.equal(
          writerLeaseStorageIsMachineLocal(linkedStorage),
          true,
          "the storage check follows a symlinked data directory to its target filesystem",
        );
        rmSync(linkedStorage);
      } else {
        assert.equal(
          writerLeaseStorageIsMachineLocal(dir),
          false,
          "the storage proof is limited to Linux and Android hosts",
        );
      }
    }

    if (process.platform !== "win32") {
      // Legacy macOS leases fingerprinted every visible network interface.
      // A changed VPN/virtual-interface set must not strand a dead same-host
      // lease, while v2 leases still require the stable machine identity.
      const platformDescriptor = Object.getOwnPropertyDescriptor(process, "platform")!;
      try {
        Object.defineProperty(process, "platform", { ...platformDescriptor, value: "darwin" });
        mkdirSync(leasePath(dir));
        writeFileSync(
          ownerPath(dir),
          JSON.stringify({
            ...leaseTemplate,
            version: 1,
            pid: process.pid,
            hostId: "legacy-fingerprint-before-network-change",
            token: "legacy-macos-live-token",
          }),
        );
        await assert.rejects(createFileNativeDB(), StorageWriterLeaseError);
        rmSync(leasePath(dir), { recursive: true });

        mkdirSync(leasePath(dir));
        writeFileSync(
          ownerPath(dir),
          JSON.stringify({
            ...leaseTemplate,
            version: 1,
            pid: await exitedPid(),
            hostId: "legacy-fingerprint-before-network-change",
            token: "legacy-macos-stale-token",
          }),
        );
        const afterNetworkChange = await createFileNativeDB();
        assert.notEqual(readJson<LeaseRecord>(ownerPath(dir)).token, "legacy-macos-stale-token");
        await afterNetworkChange._fileStore.close();

        mkdirSync(leasePath(dir));
        writeFileSync(
          ownerPath(dir),
          JSON.stringify({
            ...leaseTemplate,
            version: 2,
            pid: await exitedPid(),
            hostId: "stable-id-from-another-machine",
            token: "foreign-v2-token",
          }),
        );
        await assert.rejects(createFileNativeDB(), StorageWriterLeaseError);
        rmSync(leasePath(dir), { recursive: true });
      } finally {
        Object.defineProperty(process, "platform", platformDescriptor);
      }
    }

    // Windows cannot faithfully simulate Android's POSIX permission semantics;
    // retain this Termux-specific proof on real POSIX-capable hosts.
    if (process.platform !== "win32") {
      // Termux has no stable machine ID on some Android devices. Its HOME is
      // app-private, so an exited lease there is safe to reclaim after reboot;
      // the same fallback must not apply to storage outside that HOME (which
      // then depends on the machine-local storage proof alone - held to
      // "shareable" here so the HOME rule is what this proves).
      const platformDescriptor = Object.getOwnPropertyDescriptor(process, "platform")!;
      const previousHome = process.env.HOME;
      // Keep the real socket path at the 101 bytes used by the reported
      // default Termux install, even on macOS with its longer temp directory.
      const termuxHome = mkdtempSync("/tmp/me-termux-");
      tempDirs.push(termuxHome);
      const termuxStorage = join(termuxHome, "s".repeat(101 - Buffer.byteLength(livenessPath(termuxHome)) - 1));
      assert.equal(Buffer.byteLength(livenessPath(termuxStorage)), 101);
      const termuxHooks = { writerLeaseBootId: "termux-current-boot" };
      process.env.FILE_STORAGE_DIR = termuxStorage;
      mkdirSync(leasePath(termuxStorage), { recursive: true });
      writeFileSync(
        ownerPath(termuxStorage),
        JSON.stringify({
          ...leaseTemplate,
          version: 2,
          pid: await exitedPid(),
          hostId: null,
          token: "stale-termux-token",
        }),
      );
      let termuxDb: Awaited<ReturnType<typeof createFileNativeDB>> | undefined;
      try {
        Object.defineProperty(process, "platform", { ...platformDescriptor, value: "android" });
        process.env.HOME = termuxHome;
        termuxDb = await createFileNativeDB(termuxHooks);
        assert.notEqual(readJson<LeaseRecord>(ownerPath(termuxStorage)).token, "stale-termux-token");
        const termuxLease = readJson<LeaseRecord>(ownerPath(termuxStorage));
        assert.ok(termuxLease.scopeId, "Termux private-home leases enable the existing liveness proof");
        assert.equal(existsSync(livenessPath(termuxStorage)), true, "the default Termux path fits a real socket");
        await assert.rejects(
          createFileNativeDB(termuxHooks),
          StorageWriterLeaseError,
          "a live Termux writer stays locked",
        );
        assert.equal(readJson<LeaseRecord>(ownerPath(termuxStorage)).token, termuxLease.token);
        await termuxDb._fileStore.close();
        termuxDb = undefined;
        assert.equal(existsSync(leasePath(termuxStorage)), false, "clean Termux shutdown releases the lease");

        // A real force-killed socket owner leaves ECONNREFUSED. Name our live
        // PID with a fresh timestamp so neither PID proof can reclaim it.
        mkdirSync(leasePath(termuxStorage));
        await leaveStaleSocket(livenessPath(termuxStorage));
        const crashedLease = { ...termuxLease, hostId: null, pid: process.pid, acquiredAt: new Date().toISOString() };
        writeFileSync(ownerPath(termuxStorage), JSON.stringify({ ...crashedLease, scopeId: "another-boot" }));
        await assert.rejects(
          createFileNativeDB(termuxHooks),
          StorageWriterLeaseError,
          "a foreign socket scope stays locked",
        );
        writeFileSync(ownerPath(termuxStorage), JSON.stringify(crashedLease));
        termuxDb = await createFileNativeDB(termuxHooks);
        assert.notEqual(readJson<LeaseRecord>(ownerPath(termuxStorage)).token, crashedLease.token);
        await termuxDb._fileStore.close();
        termuxDb = undefined;

        mkdirSync(leasePath(termuxStorage));
        writeFileSync(ownerPath(termuxStorage), JSON.stringify(crashedLease));
        await assert.rejects(
          createFileNativeDB(termuxHooks),
          StorageWriterLeaseError,
          "a missing socket is not proof of exit",
        );
        writeFileSync(ownerPath(termuxStorage), JSON.stringify({ ...crashedLease, scopeId: undefined }));
        await assert.rejects(
          createFileNativeDB(termuxHooks),
          StorageWriterLeaseError,
          "an uncertain legacy owner without a socket stays locked",
        );
        rmSync(leasePath(termuxStorage), { recursive: true });

        termuxDb = await createFileNativeDB({ writerLeaseBootId: "" });
        assert.equal(
          readJson<LeaseRecord>(ownerPath(termuxStorage)).scopeId,
          undefined,
          "no boot identity means no socket scope",
        );
        await termuxDb._fileStore.close();
        termuxDb = undefined;

        if (platformDescriptor.value === "linux" || platformDescriptor.value === "android") {
          for (const pathBytes of [107, 108]) {
            const storage = join(termuxHome, "s".repeat(pathBytes - Buffer.byteLength(livenessPath(termuxHome)) - 1));
            process.env.FILE_STORAGE_DIR = storage;
            termuxDb = await createFileNativeDB(termuxHooks);
            assert.equal(
              existsSync(livenessPath(storage)),
              pathBytes === 107,
              "Linux socket paths respect the kernel byte limit",
            );
            assert.equal(Boolean(readJson<LeaseRecord>(ownerPath(storage)).scopeId), pathBytes === 107);
            await termuxDb._fileStore.close();
            termuxDb = undefined;
          }
        }

        const outsideHome = useTempStorage("termux-outside-home");
        mkdirSync(leasePath(outsideHome));
        writeFileSync(
          ownerPath(outsideHome),
          JSON.stringify({
            ...leaseTemplate,
            version: 2,
            pid: await exitedPid(),
            hostId: null,
            token: "outside-termux-home-token",
          }),
        );
        const linkedOutsideHome = join(termuxHome, "shared-storage");
        symlinkSync(outsideHome, linkedOutsideHome, "dir");
        process.env.FILE_STORAGE_DIR = linkedOutsideHome;
        await assert.rejects(createFileNativeDB({ writerLeaseStorageIsMachineLocal: false }), StorageWriterLeaseError);
        rmSync(leasePath(outsideHome), { recursive: true });
        termuxDb = await createFileNativeDB(termuxHooks);
        assert.equal(
          readJson<LeaseRecord>(ownerPath(outsideHome)).scopeId,
          undefined,
          "a symlink outside Termux HOME does not enable its liveness scope",
        );
      } finally {
        if (termuxDb) await termuxDb._fileStore.close();
        Object.defineProperty(process, "platform", platformDescriptor);
        if (previousHome === undefined) delete process.env.HOME;
        else process.env.HOME = previousHome;
      }
    } else {
      process.stdout.write("Skipping Termux-specific writer-lock proof on Windows.\n");
    }
    process.env.FILE_STORAGE_DIR = dir;

    // Counts are diagnostics only: a stale value cannot hide a valid row and
    // startup heals it from the rows actually loaded from disk.
    const manifestPath = join(dir, "manifest.json");
    const staleManifest = readJson<{ tables: Record<string, number> }>(manifestPath);
    staleManifest.tables.lorebook_entries = 0;
    writeFileSync(manifestPath, JSON.stringify(staleManifest, null, 2));
    const reopened = await createFileNativeDB();
    try {
      const entries = await reopened.select().from(lorebookEntries);
      assert.deepEqual(
        entries.map((entry) => entry.id),
        ["durable-entry"],
      );
      assert.equal(
        readJson<{ tables: Record<string, number> }>(manifestPath).tables.lorebook_entries,
        1,
        "startup repairs the stale diagnostic count",
      );
    } finally {
      await reopened._fileStore.close();
    }
  }

  // Closing rejects new writes, waits for a transaction that already started,
  // and lets that transaction finish while the lease is still held.
  {
    useTempStorage("writer-close-transaction");
    const db = await createFileNativeDB();
    let finishTransaction!: () => void;
    let transactionStarted!: () => void;
    const finishGate = new Promise<void>((resolve) => {
      finishTransaction = resolve;
    });
    const startedGate = new Promise<void>((resolve) => {
      transactionStarted = resolve;
    });
    const transaction = db.transaction(async (tx) => {
      await tx.insert(appSettings).values({ key: "tx-before-close", value: "one", updatedAt: "2026-08-14" });
      transactionStarted();
      await finishGate;
      await tx.insert(appSettings).values({ key: "tx-after-close", value: "two", updatedAt: "2026-08-14" });
    });
    await startedGate;
    const closing = db._fileStore.close();
    await assert.rejects(
      db.insert(appSettings).values({ key: "new-after-close", value: "blocked", updatedAt: "2026-08-14" }),
      /closing or closed/,
    );
    finishTransaction();
    await transaction;
    await closing;
    const reopened = await createFileNativeDB();
    assert.deepEqual((await reopened.select().from(appSettings)).map((row) => row.key).sort(), [
      "tx-after-close",
      "tx-before-close",
    ]);
    await reopened._fileStore.close();
  }

  // A shutdown write failure still removes the process-owned lease so the
  // next clean start is not blocked by a store that has already detached.
  {
    const dir = useTempStorage("writer-close-failure");
    let failWrites = false;
    const db = await createFileNativeDB({
      beforeTableWrite: () => {
        if (failWrites) throw new Error("forced shutdown write failure");
      },
    });
    await db.insert(appSettings).values({ key: "local", value: "two", updatedAt: "2026-08-14" });
    failWrites = true;
    await assert.rejects(db._fileStore.close(), /forced shutdown write failure/);
    assert.equal(existsSync(leasePath(dir)), false, "a failed close still releases its writer lease");
    await assert.rejects(
      db.insert(appSettings).values({ key: "after-close", value: "blocked", updatedAt: "2026-08-14" }),
      /closing or closed/,
    );
    await assert.rejects(db._fileStore.flush(), /closing or closed/);
    const reopened = await createFileNativeDB();
    await reopened._fileStore.close();
  }

  // The Professor Mari service follows the current DB identity after a clean
  // close/reopen instead of retaining a service bound to the closed store.
  {
    useTempStorage("mari-db-rebind");
    const firstDb = await getDB();
    const firstService = getMariDbService(firstDb);
    assert.strictEqual(getMariDbService(firstDb), firstService, "the same DB keeps one Mari service");
    await closeDB();
    const secondDb = await getDB();
    const secondService = getMariDbService(secondDb);
    assert.notStrictEqual(secondService, firstService, "Mari rebinds to the reopened DB");
    await closeDB();
  }

  console.info("Storage writer-lock regressions passed.");
} finally {
  await closeDB();
  if (previousStorageDir === undefined) delete process.env.FILE_STORAGE_DIR;
  else process.env.FILE_STORAGE_DIR = previousStorageDir;
  for (const dir of tempDirs) rmSync(dir, { recursive: true, force: true });
}
