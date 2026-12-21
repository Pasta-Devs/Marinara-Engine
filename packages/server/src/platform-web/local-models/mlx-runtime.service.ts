// platform/local-models/mlx-runtime.service.ts for the phone build (#11270). MLX runs local models on a Mac.
import type * as Platform from "../../platform/local-models/mlx-runtime.service.js";
import { refuse } from "../not-available.js";
import type { PublicPart, WebVersionOf } from "../shape.js";
import type * as Web from "./mlx-runtime.service.js";

export type Shape = WebVersionOf<typeof Web, typeof Platform>;

const FEATURE = "The MLX runtime";

const service: PublicPart<typeof Platform.mlxRuntimeService> = {
  /** Not installed, and no build for this device, as on a computer that is not an Apple silicon Mac. */
  getStatus: () => ({
    installed: false,
    build: null,
    variant: null,
    backend: "mlx",
    source: "bundled",
    systemPath: null,
  }),
  hasModelCache: () => false,
  // Nothing is installing or cached, so there is nothing to cancel or delete.
  cancelInstall: () => {},
  resetRuntime: () => {},
  clearModelCache: () => {},
  ensureInstalled: async () => refuse(FEATURE),
  downloadModel: async () => refuse(FEATURE),
};

export const mlxRuntimeService = service as typeof Platform.mlxRuntimeService;
