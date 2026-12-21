// platform/local-models/sidecar-model-folder.ts for the phone build (#11270). The models folder and its path rules,
// repeated with the phone's POSIX paths, since services/sidecar/sidecar-model.service.ts uses them and the platform
// module cannot be imported without Node. scripts/regressions/server/web-core-off-switches.regression.ts keeps them
// equal.
import type * as Platform from "../../platform/local-models/sidecar-model-folder.js";
import { dataPath } from "../../platform/data-layout.js";
import { getDataDir } from "../../utils/data-dir.js";
import { basename, isAbsolute, join, relative, resolve, sep } from "../host-path.js";
import type { WebVersionOf } from "../shape.js";
import type * as Web from "./sidecar-model-folder.js";

export type Shape = WebVersionOf<typeof Web, typeof Platform>;

export const MODELS_DIR = dataPath(getDataDir(), "models");
export const CUSTOM_MODELS_DIR = join(MODELS_DIR, "custom");
export const CONFIG_PATH = join(MODELS_DIR, "sidecar-config.json");
export const LEGACY_RUNTIME_STAMP_PATH = join(MODELS_DIR, "sidecar-runtime-stamp.txt");

export const resolveModelPath: typeof Platform.resolveModelPath = (modelPath) => {
  const resolvedRoot = resolve(MODELS_DIR);
  const resolvedTarget = resolve(join(MODELS_DIR, modelPath));
  if (resolvedTarget !== resolvedRoot && !resolvedTarget.startsWith(resolvedRoot + sep)) {
    throw new Error("Resolved model path escaped the sidecar models directory");
  }
  return resolvedTarget;
};

export const isSafeRelativeModelPath: typeof Platform.isSafeRelativeModelPath = (modelPath) => {
  try {
    const rel = relative(resolve(MODELS_DIR), resolveModelPath(modelPath));
    return rel !== "" && !rel.startsWith("..") && !rel.split(/[\\/]/).includes("..");
  } catch {
    return false;
  }
};

export const customModelRelativePath: typeof Platform.customModelRelativePath = (repoSlug, filename) =>
  join("custom", `${repoSlug}__${filename}`).replace(/\\/g, "/");
export const modelFileName: typeof Platform.modelFileName = (path, extension) => basename(path, extension);
export const isAbsoluteModelPath: typeof Platform.isAbsoluteModelPath = (path) => isAbsolute(path);
