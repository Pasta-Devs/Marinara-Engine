import { getFolderManifestConfig, isJsonRecord, isStoredSecretMask } from "@marinara-engine/shared";
import type { CustomToolRow } from "../hooks/use-custom-tools";
import { translate } from "../localization/i18n";
import type { ZipFileInput } from "./download-zip";
import {
  reservePackageFolderSegment,
  resolvePackageTextPaths,
  type FolderPackageImportEntry,
} from "./folder-package-transfer";

type JsonRecord = Record<string, unknown>;

export type CustomToolTransferConfig = {
  name: string;
  description: string;
  parametersSchema: JsonRecord;
  executionType: "webhook" | "static" | "script";
  webhookUrl: string | null;
  staticResult: string | null;
  scriptBody: string | null;
  includeHiddenContext: boolean;
  enabled: boolean;
};

export type CustomToolImportReview = {
  name: string;
  executionType: "webhook" | "script";
  destinationOrigin: string | null;
  requestedEnabled: boolean;
  requestedHiddenContext: boolean;
};

export type PreparedCustomToolImport = {
  config: CustomToolTransferConfig;
  review: CustomToolImportReview | null;
};

export type CustomToolFolderPackageEntry = {
  entry: {
    path: string;
    manifest: {
      kind: "marinara.function";
      version: 1;
      config: Record<string, unknown>;
    };
  };
  files: ZipFileInput[];
};

export function parseBooleanValue(value: unknown, fallback = true) {
  if (typeof value === "boolean") return value;
  if (typeof value === "string") return value === "true" || value === "1";
  return fallback;
}

function parseToolParametersSchema(value: unknown): JsonRecord {
  if (isJsonRecord(value)) return value;
  if (typeof value === "string" && value.trim()) {
    try {
      const parsed = JSON.parse(value);
      return isJsonRecord(parsed) ? parsed : {};
    } catch {
      return {};
    }
  }
  return {};
}

function parseToolParametersSchemaFile(
  resolveTextFile: ((path: unknown) => string | null) | undefined,
  value: unknown,
) {
  const text = resolvePackageTextPaths(resolveTextFile ?? (() => null), value);
  return text ? parseToolParametersSchema(text) : null;
}

/** The webhook URL an export carries: none in place of the mask the server sends for a saved one. */
export function exportableWebhookUrl(executionType: string, webhookUrl: string | null): string | null {
  return executionType === "webhook" && webhookUrl && !isStoredSecretMask(webhookUrl) ? webhookUrl : null;
}

export function serializeCustomToolForTransfer(tool: CustomToolRow): CustomToolTransferConfig {
  const executionType =
    tool.executionType === "webhook" || tool.executionType === "script" || tool.executionType === "static"
      ? tool.executionType
      : "static";
  return {
    name: tool.name,
    description: tool.description,
    parametersSchema: parseToolParametersSchema(tool.parametersSchema),
    executionType,
    webhookUrl: executionType === "webhook" ? tool.webhookUrl : null,
    staticResult: executionType === "static" ? tool.staticResult : null,
    scriptBody: executionType === "script" ? tool.scriptBody : null,
    includeHiddenContext: parseBooleanValue(tool.includeHiddenContext, false),
    enabled: parseBooleanValue(tool.enabled),
  };
}

/** A value compared as data: object keys sorted, so a reopened schema with the same content is not a change. */
function stableJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(",")}]`;
  if (value && typeof value === "object") {
    const entries = Object.entries(value as JsonRecord).sort(([a], [b]) => a.localeCompare(b));
    return `{${entries.map(([key, item]) => `${JSON.stringify(key)}:${stableJson(item)}`).join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

/**
 * The PATCH for saving an existing tool: only the fields the editor changed. A tool stored with a value the editor
 * would reject (from a profile import or Professor Mari) stays editable, since an untouched field is never re-sent and
 * re-validated.
 */
export function buildCustomToolPatch(
  stored: CustomToolRow,
  next: CustomToolTransferConfig,
): Partial<CustomToolTransferConfig> {
  const before = serializeCustomToolForTransfer(stored);
  const patch: Partial<CustomToolTransferConfig> = {};
  for (const key of Object.keys(next) as Array<keyof CustomToolTransferConfig>) {
    if (stableJson(next[key]) !== stableJson(before[key])) (patch as JsonRecord)[key] = next[key];
  }
  return patch;
}

function normalizeCustomToolImportCandidate(
  entry: unknown,
  resolveTextFile?: (path: unknown) => string | null,
): CustomToolTransferConfig | null {
  const source = getFolderManifestConfig(entry);
  if (!isJsonRecord(source)) return null;
  const name = typeof source.name === "string" ? source.name.trim() : "";
  const description = typeof source.description === "string" ? source.description.trim() : "";
  if (!name || !description) return null;
  const executionType =
    source.executionType === "webhook" || source.executionType === "script" || source.executionType === "static"
      ? source.executionType
      : "static";
  const parametersSchema =
    parseToolParametersSchemaFile(resolveTextFile, source.parametersSchemaPath ?? source.parametersPath) ??
    parseToolParametersSchema(source.parametersSchema ?? source.parameters);
  const staticResultFromFile = resolvePackageTextPaths(resolveTextFile ?? (() => null), source.staticResultPath);
  const scriptBodyFromFile = resolvePackageTextPaths(
    resolveTextFile ?? (() => null),
    source.scriptBodyPath ?? source.scriptPath ?? source.scriptPaths,
  );

  return {
    name,
    description,
    parametersSchema,
    executionType,
    webhookUrl: executionType === "webhook" && typeof source.webhookUrl === "string" ? source.webhookUrl : null,
    staticResult:
      executionType === "static"
        ? (staticResultFromFile ?? (typeof source.staticResult === "string" ? source.staticResult : null))
        : null,
    scriptBody:
      executionType === "script"
        ? (scriptBodyFromFile ?? (typeof source.scriptBody === "string" ? source.scriptBody : null))
        : null,
    includeHiddenContext: parseBooleanValue(source.includeHiddenContext, false),
    enabled: parseBooleanValue(source.enabled),
  };
}

function getWebhookOrigin(webhookUrl: string | null): string | null {
  if (!webhookUrl) return null;
  try {
    const parsed = new URL(webhookUrl.trim());
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? parsed.origin : null;
  } catch {
    return null;
  }
}

export function prepareCustomToolImportEntry(
  entry: unknown,
  resolveTextFile?: (path: unknown) => string | null,
): PreparedCustomToolImport | null {
  const candidate = normalizeCustomToolImportCandidate(entry, resolveTextFile);
  if (!candidate) return null;
  if (candidate.executionType === "static") {
    return { config: candidate, review: null };
  }

  return {
    config: {
      ...candidate,
      enabled: false,
      includeHiddenContext: false,
    },
    review: {
      name: candidate.name,
      executionType: candidate.executionType,
      destinationOrigin: candidate.executionType === "webhook" ? getWebhookOrigin(candidate.webhookUrl) : null,
      requestedEnabled: candidate.enabled,
      requestedHiddenContext: candidate.includeHiddenContext,
    },
  };
}

export function createCustomToolFolderPackageEntries(
  tools: CustomToolTransferConfig[],
  folderName = "Function Calls",
): CustomToolFolderPackageEntry[] {
  const usedSegments = new Set<string>();
  return tools.map((tool) => {
    const segment = reservePackageFolderSegment(tool.name, "function", usedSegments);
    const folderPath = `${folderName}/${segment}`;
    const parametersSchemaPath = "parameters.schema.json";
    const config: Record<string, unknown> = {
      name: tool.name,
      description: tool.description,
      parametersSchemaPath,
      executionType: tool.executionType,
      webhookUrl: exportableWebhookUrl(tool.executionType, tool.webhookUrl),
      staticResult: tool.executionType === "static" ? tool.staticResult : null,
      includeHiddenContext: tool.includeHiddenContext,
      enabled: tool.enabled,
    };
    const files: ZipFileInput[] = [
      { path: `${folderPath}/${parametersSchemaPath}`, content: JSON.stringify(tool.parametersSchema, null, 2) },
    ];

    if (tool.executionType === "script" && tool.scriptBody) {
      config.scriptBodyPath = "script.js";
      files.push({ path: `${folderPath}/script.js`, content: tool.scriptBody });
    } else {
      config.scriptBody = tool.executionType === "script" ? tool.scriptBody : null;
    }

    if (tool.executionType === "static" && tool.staticResult && tool.staticResult.length > 2000) {
      config.staticResultPath = "static-result.txt";
      config.staticResult = null;
      files.push({ path: `${folderPath}/static-result.txt`, content: tool.staticResult });
    }

    const manifest = {
      kind: "marinara.function" as const,
      version: 1 as const,
      config,
    };

    return {
      entry: {
        path: `${folderPath}/manifest.json`,
        manifest,
      },
      files: [{ path: `${folderPath}/manifest.json`, content: JSON.stringify(manifest, null, 2) }, ...files],
    };
  });
}

export function createCustomToolFolderPackageFiles(tools: CustomToolTransferConfig[]): ZipFileInput[] {
  const entries = createCustomToolFolderPackageEntries(tools);
  return [
    {
      path: "marinara-functions.json",
      content: JSON.stringify(
        {
          kind: "marinara.function-folder",
          version: 1,
          exportedAt: new Date().toISOString(),
          folderName: "Function Calls",
          functions: entries.map(({ entry }) => entry),
        },
        null,
        2,
      ),
    },
    ...entries.flatMap(({ files }) => files),
  ];
}

/** Creates each entry. What did not come in has a line for the reader: `failed` when it was refused, else `skipped`. */
export async function importCustomToolEntries(
  entries: FolderPackageImportEntry[],
  createCustomTool: { mutateAsync: (data: Record<string, unknown>) => Promise<unknown> },
) {
  const importedNames: string[] = [];
  const failed: string[] = [];
  const skipped: string[] = [];
  const reviews: CustomToolImportReview[] = [];
  for (const [index, entry] of entries.entries()) {
    const number = index + 1;
    const prepared = prepareCustomToolImportEntry(entry.raw, entry.resolveTextFile);
    if (!prepared) {
      const reason = translate("ui.panels.functionssection.importEntryMissingFields");
      skipped.push(translate("ui.regex.importEntryRejected", { number, reason }));
      continue;
    }
    try {
      await createCustomTool.mutateAsync(prepared.config);
      importedNames.push(prepared.config.name);
      if (prepared.review) reviews.push(prepared.review);
    } catch (error) {
      const { name } = prepared.config;
      const reason =
        error instanceof Error ? error.message : translate("ui.panels.functionssection.importFailed", { name });
      failed.push(translate("ui.panels.regexsection.importEntryFailed", { number, name, error: reason }));
    }
  }
  return { imported: importedNames.length, importedNames, failed, skipped, reviews };
}
