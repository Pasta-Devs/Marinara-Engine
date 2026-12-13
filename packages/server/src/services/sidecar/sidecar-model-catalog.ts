// The model service's logic that needs no Node module: the shapes of Hugging Face's listings, repository names and
// download links, and the range checks the saved settings pass through. sidecar-model.service.ts reads and writes the
// model files and the settings file.
import {
  SIDECAR_EMBEDDING_POOLING_TYPES,
  SIDECAR_RUNTIME_PREFERENCES,
  type SidecarConfig,
} from "@marinara-engine/shared";

export interface HuggingFaceTreeEntry {
  type?: string;
  path?: string;
  size?: number;
  lfs?: { size?: number };
}

export interface HuggingFaceModelApiResponse {
  id?: string;
  library_name?: string | null;
  tags?: string[];
  gguf?: unknown;
  safetensors?: { total?: number } | null;
  config?: {
    quantization_config?: {
      bits?: number;
    };
  } | null;
}

export function normalizeRepoPath(repo: string): string {
  return repo.trim().replace(/^\/+|\/+$/g, "");
}

export function isValidRepoPath(repo: string): boolean {
  return /^[^/\s]+\/[^/\s]+$/.test(repo);
}

export function buildHuggingFaceDownloadUrl(repo: string, modelPath: string): string {
  const encodedPath = modelPath
    .split("/")
    .filter(Boolean)
    .map((segment) => encodeURIComponent(segment))
    .join("/");
  return `https://huggingface.co/${repo}/resolve/main/${encodedPath}`;
}

export function slugifyRepo(repo: string): string {
  return repo.replace(/[^A-Za-z0-9._-]+/g, "__");
}

export function repoLeaf(repo: string): string {
  return repo.split("/").filter(Boolean).pop() ?? repo;
}

export function isRuntimePreference(value: unknown): value is SidecarConfig["runtimePreference"] {
  return typeof value === "string" && (SIDECAR_RUNTIME_PREFERENCES as readonly string[]).includes(value);
}

export function isEmbeddingPooling(value: unknown): value is SidecarConfig["embeddingPooling"] {
  return typeof value === "string" && (SIDECAR_EMBEDDING_POOLING_TYPES as readonly string[]).includes(value);
}

export function normalizeIntegerSetting(value: unknown, fallback: number, min: number, max?: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  const rounded = Math.max(min, Math.round(value));
  return max === undefined ? rounded : Math.min(max, rounded);
}

export function normalizeFloatSetting(value: unknown, fallback: number, min: number, max: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

export function normalizeBooleanSetting(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}
