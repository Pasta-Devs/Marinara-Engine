// platform/background-remover.ts for the phone build (#11270). The optional AI background remover is a Python program,
// so sprite cleanup uses its built-in matte on a phone, as on a computer where the remover is not installed.
import type * as Platform from "../platform/background-remover.js";
import { getDataDir } from "../utils/data-dir.js";
import { dataPath } from "../platform/data-layout.js";
import { NotAvailableOnDeviceError } from "./not-available.js";
import type { WebVersionOf } from "./shape.js";
import type * as Web from "./background-remover.js";

export type Shape = WebVersionOf<typeof Web, typeof Platform>;

const FEATURE = "The AI background remover";

export const findExecutableOnPath: typeof Platform.findExecutableOnPath = () => null;

export const getBackgroundRemoverStatus: typeof Platform.getBackgroundRemoverStatus = () => ({
  engine: "auto",
  installed: false,
  command: null,
  source: null,
  runtimeDir: dataPath(getDataDir(), "backgroundRemover"),
  reason: new NotAvailableOnDeviceError(FEATURE).message,
});

/** Null when the caller can do without it, as on a computer where it is not installed; a refusal when required. */
export const tryRemoveBackgroundWithBackgroundRemover: typeof Platform.tryRemoveBackgroundWithBackgroundRemover =
  async (_input, options = {}) => {
    if (options.required) throw new NotAvailableOnDeviceError(FEATURE);
    return null;
  };
