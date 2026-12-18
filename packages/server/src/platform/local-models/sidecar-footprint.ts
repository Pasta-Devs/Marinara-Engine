/**
 * How much device memory the local model slots are expected to want, and whether that
 * is more than the machine has.
 *
 * One module for three callers: the preflight that runs before a download, the recheck
 * that runs before a launch, and the sidecar section of support diagnostics. The probe
 * output and the slot configuration are injected into the pure half
 * (`sidecar-footprint-verdict.ts`), so a regression can drive every verdict from
 * recorded `nvidia-smi` output on a machine with no GPU.
 *
 * Every number is an estimate. The UI says so, and the launch-time recheck is the
 * backstop for a machine whose conditions changed after an install.
 */
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { GpuProbe } from "@marinara-engine/shared";
import { parseNvidiaSmi, parseNvidiaSmiApps } from "../../services/sidecar/sidecar-footprint-verdict.js";

export {
  assessSidecarLoad,
  compareDriverVersions,
  estimateSlotBytes,
  KV_CACHE_BYTES_PER_TOKEN,
  meetsComputeCapability,
  parseNvidiaSmi,
  parseNvidiaSmiApps,
  resolveSharedDevice,
} from "../../services/sidecar/sidecar-footprint-verdict.js";

const execFileAsync = promisify(execFile);

/**
 * Two queries, because `compute_cap` is not available on every driver and
 * `nvidia-smi` rejects the WHOLE query when one field is unknown rather than
 * omitting it. Asking for it unconditionally would report "no NVIDIA GPU" on an
 * older driver, taking the preflight and the existing diagnostics down with it.
 */
const NVIDIA_SMI_BASE_QUERY = "index,uuid,name,memory.total,memory.used,driver_version";
const NVIDIA_SMI_QUERY = `${NVIDIA_SMI_BASE_QUERY},compute_cap`;
const NVIDIA_SMI_APPS_QUERY = "pid,used_memory";
const PROBE_TIMEOUT_MS = 4000;
/** Matches detectCapabilities' own cache, so a slow probe is never on a request path. */
const PROBE_CACHE_MS = 60_000;

// the probe

let cached: { probe: GpuProbe; usageByPid: Map<number, number>; at: number } | null = null;
let inFlight: Promise<{ probe: GpuProbe; usageByPid: Map<number, number> }> | null = null;

async function runProbe(): Promise<{ probe: GpuProbe; usageByPid: Map<number, number> }> {
  try {
    const [gpus, apps] = await Promise.all([
      execFileAsync("nvidia-smi", [`--query-gpu=${NVIDIA_SMI_QUERY}`, "--format=csv,noheader,nounits"], {
        timeout: PROBE_TIMEOUT_MS,
        windowsHide: true,
      }).catch(() =>
        // Without compute capability the preflight cannot rule a GPU generation out.
        // Keeping the device is still better than losing the probe entirely: the
        // preflight refuses a download it cannot vouch for, and a model already on
        // disk can still be weighed for memory and launched.
        execFileAsync("nvidia-smi", [`--query-gpu=${NVIDIA_SMI_BASE_QUERY}`, "--format=csv,noheader,nounits"], {
          timeout: PROBE_TIMEOUT_MS,
          windowsHide: true,
        }),
      ),
      // Best effort: some drivers and container setups report no per-process usage,
      // and the slot lines fall back to the size-based estimate rather than failing.
      execFileAsync("nvidia-smi", [`--query-compute-apps=${NVIDIA_SMI_APPS_QUERY}`, "--format=csv,noheader,nounits"], {
        timeout: PROBE_TIMEOUT_MS,
        windowsHide: true,
      }).catch(() => ({ stdout: "" })),
    ]);
    const devices = parseNvidiaSmi(gpus.stdout);
    return {
      probe:
        devices.length > 0
          ? { vendor: "nvidia", devices, pending: false }
          : { vendor: null, devices: [], pending: false, error: "no_nvidia_gpu" },
      usageByPid: parseNvidiaSmiApps(apps.stdout),
    };
  } catch {
    // A missing or failing nvidia-smi means no usable NVIDIA GPU, which is a fact
    // about this machine rather than an error to surface as a broken probe.
    return { probe: { vendor: null, devices: [], pending: false, error: "no_nvidia_gpu" }, usageByPid: new Map() };
  }
}

/**
 * The cached GPU probe, refreshed in the background at most once a minute.
 *
 * `/api/health` has a ten-second client timeout and is also the freeze detector's
 * signal, so it must never wait on `nvidia-smi`. This returns a pending probe rather
 * than blocking when no result exists yet, and the report says "probe pending".
 */
function refresh(): void {
  const now = Date.now();
  if (cached && now - cached.at <= PROBE_CACHE_MS) return;
  inFlight ??= runProbe()
    .then((result) => {
      cached = { ...result, at: Date.now() };
      return result;
    })
    .finally(() => {
      // Safe only because nothing clears `inFlight` from outside: this promise is
      // always the one in the slot when it settles. Anything that invalidates the
      // cache mid-flight needs a generation token so a stale probe cannot repopulate
      // `cached` or clear a newer request's promise.
      inFlight = null;
    });
}

export function getGpuProbe(): GpuProbe {
  refresh();
  return cached?.probe ?? { vendor: null, devices: [], pending: true };
}

/** Device memory the given process holds, from the same cached probe. */
export function getMeasuredProcessBytes(pid: number | null | undefined): number | null {
  if (typeof pid !== "number") return null;
  refresh();
  return cached?.usageByPid.get(pid) ?? null;
}

/**
 * The probe, waiting for it when it has not run yet.
 *
 * `/api/health` must never block, which is why `getGpuProbe` returns a pending
 * result. A preflight is the opposite case: it is answering "can this machine run
 * this", and a pending probe there reads as "no NVIDIA GPU", which is a verdict
 * rather than a delay.
 */
export async function awaitGpuProbe(options: { fresh?: boolean } = {}): Promise<GpuProbe> {
  if (options.fresh) {
    // A reading taken before a process was stopped still counts its memory, which is
    // the whole thing a launch-time recheck is trying not to do. Any probe already in
    // flight started earlier, so it is waited out and then a new one is taken.
    await inFlight?.catch(() => null);
    cached = null;
  }
  refresh();
  if (cached) return cached.probe;
  return (await inFlight)?.probe ?? { vendor: null, devices: [], pending: true };
}
