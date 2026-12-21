// platform/local-models/sidecar-footprint.ts for the phone build (#11270). There is no nvidia-smi to probe, so the
// probe finds no NVIDIA GPU, as on a computer without one. The verdict helpers need no Node and come from the same
// file as on a computer.
import type * as Platform from "../../platform/local-models/sidecar-footprint.js";
import type { WebVersionOf } from "../shape.js";
import type * as Web from "./sidecar-footprint.js";

export type Shape = WebVersionOf<typeof Web, typeof Platform>;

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

export const getGpuProbe: typeof Platform.getGpuProbe = () => ({
  vendor: null,
  devices: [],
  pending: false,
  error: "no_nvidia_gpu",
});
export const awaitGpuProbe: typeof Platform.awaitGpuProbe = async () => getGpuProbe();
export const getMeasuredProcessBytes: typeof Platform.getMeasuredProcessBytes = () => null;
