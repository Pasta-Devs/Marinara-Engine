// The main local model's folder (#10605): where models/ and the model config are, how a configured model path
// resolves inside the folder, and the host's path rules for model file names. services/sidecar/sidecar-model.service.ts
// keeps the config rules and the download and selection flow.
import { basename, isAbsolute, join, relative, resolve, sep } from "node:path";
import { getDataDir } from "../../utils/data-dir.js";
import { dataPath } from "../data-layout.js";

export const MODELS_DIR = dataPath(getDataDir(), "models");
export const CUSTOM_MODELS_DIR = join(MODELS_DIR, "custom");
export const CONFIG_PATH = join(MODELS_DIR, "sidecar-config.json");
export const LEGACY_RUNTIME_STAMP_PATH = join(MODELS_DIR, "sidecar-runtime-stamp.txt");

function ensureWithinModelsDir(targetPath: string): string {
  const resolvedRoot = resolve(MODELS_DIR);
  const resolvedTarget = resolve(targetPath);
  if (resolvedTarget !== resolvedRoot && !resolvedTarget.startsWith(resolvedRoot + sep)) {
    throw new Error("Resolved model path escaped the sidecar models directory");
  }
  return resolvedTarget;
}

/** The model file at `modelPath`, relative to the models folder. Throws when it would leave the folder. */
export function resolveModelPath(modelPath: string): string {
  return ensureWithinModelsDir(join(MODELS_DIR, modelPath));
}

/** Whether `modelPath` names something inside the models folder, not the folder itself, without a ".." in it. */
export function isSafeRelativeModelPath(modelPath: string): boolean {
  try {
    const resolved = resolveModelPath(modelPath);
    const rel = relative(resolve(MODELS_DIR), resolved);
    return rel !== "" && !rel.startsWith("..") && !rel.split(/[\\/]/).includes("..");
  } catch {
    return false;
  }
}

/** Where a GGUF downloaded from a Hugging Face repository is kept, relative to the models folder, with "/". */
export function customModelRelativePath(repoSlug: string, filename: string): string {
  return join("custom", `${repoSlug}__${filename}`).replace(/\\/g, "/");
}

/** The last part of a path by this host's rules, without `extension` when it ends with it. */
export function modelFileName(path: string, extension?: string): string {
  return basename(path, extension);
}

/** Whether `path` is absolute by this host's rules. */
export function isAbsoluteModelPath(path: string): boolean {
  return isAbsolute(path);
}
