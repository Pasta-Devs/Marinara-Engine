// GET /api/health, registered on the root app by both hosts' start-up (app.ts, core-entry.ts). The client polls it (the
// restart sheet, the storage banner, Android's keep-alive), an uptime check reads it and the freeze detector counts on
// it, so a section that cannot be read is left out or reported as unavailable, and the answer itself still comes.
import type { FastifyInstance } from "fastify";
import { APP_VERSION } from "@marinara-engine/shared";
import { isBasicAuthSatisfied } from "../middleware/basic-auth.js";
import { isAndroidLocalAuthSatisfied } from "../middleware/android-local-auth.js";
import { HEALTH_RATE_LIMIT } from "../middleware/rate-limit.js";
import { getBuildCommit, getBuildLabel } from "../config/build-info.js";
import { getWakeLockStatus } from "../config/runtime-config.js";
import { buildStorageHealthSection } from "../lib/runtime-diagnostics.js";
import { getLastFreeze } from "../lib/freeze-detector.js";
import { logRateLimited } from "../lib/log-rate-limit.js";
import { NotAvailableOnDeviceError } from "../lib/app-error.js";
import { describeServerOs } from "../platform/host-machine.js";
import { getRuntimeMemorySnapshot } from "../platform/runtime-memory.js";
import { getPreviousSessionStatus, getUncleanExitHistory } from "../platform/session-postmortem.js";
import { isRestartPending, restartExitCode } from "../platform/server-restart.js";
import { capabilityPackageManager } from "../services/capability-packages/package-manager.service.js";
import { buildSidecarHealthSection } from "../services/sidecar/sidecar-slot-report.js";

const SERVER_OS = describeServerOs();

export function registerHealthRoute(app: FastifyInstance) {
  app.get("/api/health", { config: { rateLimit: HEALTH_RATE_LIMIT } }, async (request, reply) => {
    // The restart sheet counts any answer after this as the new server.
    if (isRestartPending()) return reply.status(503).send({ status: "restarting" });
    // The probe is exempt from sign-in, so a caller who could not open the app itself (this machine,
    // a trusted network, or a signed-in browser) only learns that the server is up.
    if (!isBasicAuthSatisfied(request) || !isAndroidLocalAuthSatisfied(request)) return { status: "ok" };
    const commit = getBuildCommit();
    let capabilityPackages: Awaited<ReturnType<typeof capabilityPackageManager.diagnostics>> | null = null;
    try {
      capabilityPackages = await capabilityPackageManager.diagnostics();
    } catch (error) {
      // The client polls health; one line a minute is enough for a lasting failure.
      logRateLimited("warn", "health.capability-packages", error, "Capability package diagnostics are unavailable");
    }
    // A slot service that throws must not take the health endpoint down with it: this
    // response is also the freeze detector's signal and an uptime check's target.
    let sidecars: ReturnType<typeof buildSidecarHealthSection> | null = null;
    try {
      sidecars = buildSidecarHealthSection();
    } catch (error) {
      logRateLimited("warn", "health.sidecars", error, "Sidecar health diagnostics are unavailable");
    }
    let storage: ReturnType<typeof buildStorageHealthSection> | null = null;
    try {
      storage = buildStorageHealthSection();
    } catch (error) {
      logRateLimited("warn", "health.storage", error, "Storage health diagnostics are unavailable");
    }
    // A phone's web view cannot read its own memory use (#11270), so its answer has no memory section, which the
    // client reads as unavailable. Nothing is logged: that is how a phone is, not a failure.
    let memory: ReturnType<typeof getRuntimeMemorySnapshot> | null = null;
    try {
      memory = getRuntimeMemorySnapshot();
    } catch (error) {
      if (!(error instanceof NotAvailableOnDeviceError)) throw error;
    }
    return {
      status: "ok",
      // Settings disables Restart Server when nothing would start this server again.
      canRestart: restartExitCode() !== null,
      version: APP_VERSION,
      commit,
      build: getBuildLabel(),
      serverOs: SERVER_OS,
      ...(memory ? { memory } : {}),
      // Termux background-reliability telemetry (#5655/#5656): the launcher
      // exports its wake-lock outcome, and the freeze detector records the
      // most recent host-suspension it observed. Null on non-Termux hosts.
      wakeLock: getWakeLockStatus(),
      lastFreeze: getLastFreeze(),
      // #5506 diagnostics: how the PREVIOUS session ended. An external kill
      // (phantom process killer, battery manager, reboot) leaves no in-process
      // trace, so the next startup's heartbeat postmortem is the witness.
      // Tri-state by design: "unknown" is reported honestly rather than being
      // collapsed into a clean shutdown nobody observed.
      previousSession: getPreviousSessionStatus(),
      uncleanExitCount: getUncleanExitHistory().length,
      timestamp: new Date().toISOString(),
      capabilityPackages: {
        status: capabilityPackages
          ? capabilityPackages.every((item) => item.ready || item.status === "restart-required")
            ? "ok"
            : "degraded"
          : "error",
        packages: capabilityPackages ?? [],
      },
      // What the local model slots cost on the server's own GPU. The report's existing
      // GPU line is the *browser's* card, which says nothing about the machine running
      // the sidecars when the client is a phone or another PC. Served from a cached
      // probe: this endpoint is also the freeze detector's signal and must never wait
      // on nvidia-smi, so a probe that has not finished yet reports itself as pending.
      sidecars,
      storage,
    };
  });
}
