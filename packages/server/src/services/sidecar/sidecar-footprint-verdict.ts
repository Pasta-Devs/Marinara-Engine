/**
 * The pure half of `sidecar-footprint.ts`: reading `nvidia-smi` output, the memory a slot
 * is expected to want, and the verdict for a set of slots on one device. Everything comes
 * in as arguments and nothing here imports a Node module; `sidecar-footprint.ts` runs the
 * probe and re-exports these.
 */
import {
  SIDECAR_FOOTPRINT_HEADROOM_BYTES,
  type GpuDevice,
  type SidecarLoadAssessment,
  type SidecarSlotFootprint,
  type SidecarSlotKind,
} from "@marinara-engine/shared";

/**
 * Parse `nvidia-smi --query-compute-apps=pid,used_memory` into bytes by pid.
 *
 * This is what turns a running slot's footprint from arithmetic into a measurement.
 * A row that does not parse is dropped rather than recorded as a process using none.
 */
export function parseNvidiaSmiApps(output: string): Map<number, number> {
  const usage = new Map<number, number>();
  for (const line of output.split(/\r?\n/u)) {
    if (!line.trim()) continue;
    const parts = line.split(",").map((part) => part.trim());
    if (parts.length < 2) continue;
    const pid = Number(parts[0]);
    const usedMiB = Number(parts[1]);
    if (!Number.isFinite(pid) || !Number.isFinite(usedMiB) || usedMiB <= 0) continue;
    usage.set(pid, usedMiB * 1024 * 1024);
  }
  return usage;
}

/**
 * Parse `nvidia-smi --format=csv,noheader,nounits` output.
 *
 * Defensive on purpose: the tool's column set varies with driver version, and a row
 * that does not parse is dropped rather than turned into a zero that would read as a
 * GPU with no memory.
 */
export function parseNvidiaSmi(output: string): GpuDevice[] {
  const devices: GpuDevice[] = [];
  for (const line of output.split(/\r?\n/u)) {
    if (!line.trim()) continue;
    const parts = line.split(",").map((part) => part.trim());
    if (parts.length < 6) continue;
    const index = Number(parts[0]);
    const totalMiB = Number(parts[3]);
    const usedMiB = Number(parts[4]);
    if (!Number.isFinite(index) || !Number.isFinite(totalMiB) || totalMiB <= 0) continue;
    devices.push({
      index,
      uuid: parts[1] ?? "",
      name: parts[2] ?? "",
      totalBytes: totalMiB * 1024 * 1024,
      usedBytes: Number.isFinite(usedMiB) && usedMiB >= 0 ? usedMiB * 1024 * 1024 : 0,
      driverVersion: parts[5] ?? "",
      // Only a numeric major.minor counts. Older drivers omit the column, and a driver
      // that cannot read it prints `N/A` or `[N/A]`, which the version compare would
      // otherwise read as indeterminate and pass. Anything else stays unknown, and an
      // unknown capability refuses a download (see `meetsComputeCapability`).
      computeCapability: /^\d+\.\d+$/u.test(parts[6] ?? "") ? parts[6] : undefined,
    });
  }
  return devices;
}

/**
 * Compare two dotted driver versions.
 *
 * Returns a negative number when `version` is older than `minimum`. A string with a
 * segment that is not a number is indeterminate and compares equal, because a driver
 * string Marinara cannot parse is not a reason to tell the user their driver is too
 * old and block an install. A missing trailing segment is a real zero: 580.95 is
 * 580.95.0.
 */
function versionSegments(value: string): number[] | null {
  const parts = value.split(".").map((part) => Number(part.trim()));
  return parts.every((part) => Number.isFinite(part)) ? parts : null;
}

export function compareDriverVersions(version: string, minimum: string): number {
  const left = versionSegments(version);
  const right = versionSegments(minimum);
  if (!left || !right) return 0;
  for (let index = 0; index < Math.max(left.length, right.length); index++) {
    const difference = (left[index] ?? 0) - (right[index] ?? 0);
    if (difference !== 0) return difference;
  }
  return 0;
}

/**
 * Bytes of device memory a llama.cpp-style slot is expected to want.
 *
 * Weights plus a KV cache sized from the configured context.
 *
 * The per-token figure is measured, not assumed: the same GGUF loaded on one card at
 * 4,096 and at 32,768 tokens of context differed by 1,811 MiB, which is 64.7 KiB per
 * token. It varies with a model's layer and head counts, which a GGUF path alone does
 * not reveal, so this is a single broad figure — enough to separate "comfortable" from
 * "will not load", which is the only question the verdict answers.
 */
export const KV_CACHE_BYTES_PER_TOKEN = 64.7 * 1024;

export function estimateSlotBytes(args: {
  fileBytes: number | null;
  contextSize: number | null;
  measuredBytes?: number | null;
}): number | null {
  // A running slot has been measured, and a measurement beats arithmetic. llama.cpp
  // allocates the whole KV cache at load, so the reading is already complete rather
  // than a figure that will grow. It also corrects for architectures whose file size
  // is not their device footprint: a Gemma 4 E4B measured 5.2 GB on the card from an
  // 8.2 GB file, which the size-based estimate overstates by half.
  if (typeof args.measuredBytes === "number" && args.measuredBytes > 0) return args.measuredBytes;
  if (args.fileBytes === null || args.fileBytes <= 0) return null;
  return args.fileBytes + Math.max(0, args.contextSize ?? 0) * KV_CACHE_BYTES_PER_TOKEN;
}

/**
 * The verdict for a set of slots on one device.
 *
 * `candidate` is the slot being added, when this is answering "can I install this".
 * Without one, the question is "is what I already run too heavy", which is the same
 * arithmetic and the same thresholds.
 */
export function assessSidecarLoad(args: {
  slots: SidecarSlotFootprint[];
  device: GpuDevice | null;
  candidate?: SidecarSlotKind;
  /** Free bytes on the data directory's filesystem, when a download is being weighed. */
  freeDiskBytes?: number | null;
  /** Bytes the candidate needs on disk, download plus install. */
  requiredDiskBytes?: number | null;
  /** Set when the platform itself rules the candidate out. */
  unsupportedReason?: string | null;
}): SidecarLoadAssessment {
  const counted = args.slots.filter((slot) => slot.configured && !slot.onCpu);
  const slotBytes = counted.reduce((sum, slot) => sum + (slot.estimatedBytes ?? 0), 0);
  const capacityBytes = args.device?.totalBytes ?? null;

  // A card is rarely empty. A desktop compositor, a browser or a game holds memory
  // this engine will never see, and ignoring it reports "recommended" for a model
  // that cannot load. Whatever a running slot of ours holds is already inside the
  // card's `used` figure, so subtract it first rather than counting it twice.
  const ourRunningBytes = counted.reduce((sum, slot) => sum + (slot.running ? (slot.estimatedBytes ?? 0) : 0), 0);
  const otherUsageBytes = Math.max(0, (args.device?.usedBytes ?? 0) - ourRunningBytes);
  const totalBytes = slotBytes + otherUsageBytes;
  const headroomBytes = capacityBytes === null ? null : capacityBytes - totalBytes;

  if (args.unsupportedReason)
    return { verdict: "unsupported", totalBytes, capacityBytes, headroomBytes, reason: args.unsupportedReason };

  if (
    typeof args.requiredDiskBytes === "number" &&
    typeof args.freeDiskBytes === "number" &&
    args.freeDiskBytes < args.requiredDiskBytes
  )
    return { verdict: "not_enough_disk", totalBytes, capacityBytes, headroomBytes, reason: "free_disk" };

  if (capacityBytes === null) return { verdict: "recommended", totalBytes, capacityBytes, headroomBytes };

  const candidate = args.candidate ? (counted.find((slot) => slot.slot === args.candidate) ?? null) : null;
  // "Won't fit" is a property of the model and the card: it stays true however much
  // is freed up, which is what separates it from the verdicts below.
  const candidateBytes = candidate?.estimatedBytes ?? 0;

  // The candidate alone exceeding the card is a different answer from the candidate
  // not fitting beside what is already loaded: the first cannot be fixed by stopping
  // anything, the second can.
  if (candidate && candidateBytes > capacityBytes)
    return { verdict: "wont_fit", totalBytes, capacityBytes, headroomBytes, blockingSlot: candidate.slot };
  if (totalBytes > capacityBytes) {
    if (!candidate) return { verdict: "wont_fit", totalBytes, capacityBytes, headroomBytes };
    const other = counted.find((slot) => slot.slot !== candidate.slot && (slot.estimatedBytes ?? 0) > 0);
    return {
      verdict: "wont_fit_beside_sidecar",
      totalBytes,
      capacityBytes,
      headroomBytes,
      ...(other ? { blockingSlot: other.slot } : {}),
    };
  }
  return {
    verdict: headroomBytes! < SIDECAR_FOOTPRINT_HEADROOM_BYTES ? "tight" : "recommended",
    totalBytes,
    capacityBytes,
    headroomBytes,
  };
}

/**
 * Which device a slot lands on.
 *
 * The main sidecar is steered by Vulkan device index and a PyTorch-based slot by CUDA
 * index, and on a laptop with an integrated GPU the same card is Vulkan 1 and `cuda:0`.
 * Indices are therefore never compared: with one NVIDIA GPU everything shares it, and
 * with several the match is by name from the slot's launch diagnostics.
 */
/**
 * Does this card have kernels in the runtime's wheels?
 *
 * The pinned PyTorch build ships `sm_75` and up. A Pascal card has plenty of memory
 * and a current driver and still cannot run it, so without this check the preflight
 * would approve a ten gigabyte download that fails at load.
 *
 * Null when the probe could not read the capability. Every driver new enough for the
 * runtime reports it, so an unknown value usually means the detailed query failed
 * and the fallback answered. What to do about that depends on whether anything is
 * still to be downloaded, so the caller decides.
 */
export function meetsComputeCapability(device: GpuDevice, minimum: string): boolean | null {
  if (!device.computeCapability) return null;
  return compareDriverVersions(device.computeCapability, minimum) >= 0;
}

export function resolveSharedDevice(devices: GpuDevice[], deviceName: string | null): GpuDevice | null {
  if (devices.length === 0) return null;
  if (devices.length === 1) return devices[0]!;
  if (!deviceName) return null;
  const needle = deviceName.toLowerCase();
  return devices.find((device) => device.name.toLowerCase().includes(needle)) ?? null;
}
