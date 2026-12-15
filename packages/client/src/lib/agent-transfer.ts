import {
  isJsonRecord,
  BUILT_IN_AGENTS,
  DEFAULT_AGENT_TOOLS,
  getDefaultAgentPrompt,
  mergeBuiltInAgentSettings,
  CUSTOM_AGENT_IMPORT_SOURCE_SETTING,
  CUSTOM_AGENT_PERMISSIONS_EXPLICIT_SETTING,
  agentResultTypeSchema,
  createImportedAgentType,
  getFolderManifestConfig,
  normalizeCustomAgentCapabilities,
  normalizeAgentPhaseForType,
  normalizeAgentPhaseValue,
  sanitizeFolderSegment,
  type CustomAgentCapability,
} from "@marinara-engine/shared";
import type { AgentConfigRow } from "../hooks/use-agents";
import type { ZipFileInput } from "./download-zip";
import {
  getPackagePathBasename,
  normalizePackagePath,
  reservePackageFolderSegment,
  type FolderPackageImportEntry,
} from "./folder-package-transfer";

export type AgentTransferConfig = {
  type: string;
  name: string;
  description: string;
  phase: unknown;
  enabled: unknown;
  connectionId: null;
  imagePath: null;
  promptTemplate: string;
  settings: Record<string, unknown>;
  resultType?: unknown;
};

const TRANSFER_UNSAFE_AGENT_SETTING_KEYS = new Set([
  "spotifyAccessToken",
  "spotifyRefreshToken",
  "spotifyExpiresAt",
  "spotifyScope",
  "youtubeApiKey",
  // Music DJ folders are paths on this server device (#8901).
  "customMusicExternalFolder",
  "customMusicCharacterFolders",
  "sourceLorebookIds",
  "sourceFileIds",
  "writableLorebookId",
  "writableLorebookIds",
  "targetLorebookId",
  "imageConnectionId",
  "lorebookWriteEnabled",
  "customAgentRepositorySource",
  CUSTOM_AGENT_IMPORT_SOURCE_SETTING,
  CUSTOM_AGENT_PERMISSIONS_EXPLICIT_SETTING,
]);

const TRANSFER_UNSAFE_ENABLED_TOOLS = new Set(["save_lorebook_entry"]);
const AGENT_PACKAGE_ROOT_FILENAMES = new Set(["marinara-agent.json", "marinara-agents.json"]);

export function countSkippedAgentImportFunctions(
  agentEntries: FolderPackageImportEntry[],
  functionEntries: FolderPackageImportEntry[],
) {
  const claimedAgentPaths = new Set(agentEntries.map((entry) => normalizePackagePath(entry.path).toLowerCase()));
  return functionEntries.filter((entry) => {
    const path = normalizePackagePath(entry.path).toLowerCase();
    return (
      !claimedAgentPaths.has(path) && !AGENT_PACKAGE_ROOT_FILENAMES.has(getPackagePathBasename(path).toLowerCase())
    );
  }).length;
}

export function sanitizeAgentSettingsForTransfer(settings: Record<string, unknown>) {
  const sanitized = { ...settings };
  for (const key of TRANSFER_UNSAFE_AGENT_SETTING_KEYS) {
    delete sanitized[key];
  }

  if (Array.isArray(sanitized.enabledTools)) {
    sanitized.enabledTools = sanitized.enabledTools.filter(
      (tool): tool is string => typeof tool === "string" && !TRANSFER_UNSAFE_ENABLED_TOOLS.has(tool),
    );
  }

  return sanitized;
}

/** Snapshot package defaults before a copy receives its independent custom-agent type. */
export function createDuplicateAgentInput(agent: AgentConfigRow) {
  const builtIn = BUILT_IN_AGENTS.find((entry) => entry.id === agent.type);
  const effectiveSettings = mergeBuiltInAgentSettings(agent.type, agent.settings);
  if (builtIn && effectiveSettings.enabledTools === undefined && DEFAULT_AGENT_TOOLS[agent.type]?.length) {
    effectiveSettings.enabledTools = [...DEFAULT_AGENT_TOOLS[agent.type]];
  }
  const settings = sanitizeAgentSettingsForTransfer(effectiveSettings);
  if (typeof settings.author !== "string" || !settings.author.trim()) settings.author = "Unknown";
  const provider = settings.musicProvider ?? settings.musicPlayerSource;
  const packageTemplate =
    agent.type === "spotify" && Array.isArray(settings.promptTemplates)
      ? settings.promptTemplates.find(
          (option) =>
            !!option &&
            typeof option === "object" &&
            (provider === option.id || settings.musicPlayerSource === `package:${option.id}`) &&
            typeof option.promptTemplate === "string",
        )
      : null;
  const promptType =
    agent.type === "spotify" && (provider === "youtube" || provider === "custom")
      ? provider === "youtube"
        ? "youtube"
        : "local-music"
      : agent.type;
  const resultType = typeof settings.resultType === "string" ? settings.resultType : undefined;
  return {
    type: `${agent.type}-copy`,
    name: `${builtIn?.name ?? agent.name} (Copy)`,
    description: agent.description,
    phase: normalizeAgentPhaseForType(agent.type, agent.phase),
    enabled: true,
    connectionId: agent.connectionId,
    imagePath: agent.imagePath,
    promptTemplate: agent.promptTemplate.trim()
      ? agent.promptTemplate
      : (packageTemplate?.promptTemplate ?? getDefaultAgentPrompt(promptType)),
    settings,
    ...(resultType ? { resultType } : {}),
  };
}

/** Imported agents never receive tool access from the file they came from. */
export function sanitizeAgentSettingsForImport(settings: Record<string, unknown>) {
  const sanitized = sanitizeAgentSettingsForTransfer(settings);
  delete sanitized.enabledTools;
  return sanitized;
}

function parseAgentSettings(value: unknown): Record<string, unknown> {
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

export function normalizeAgentImportEntry(entry: unknown, resolveTextFile?: (path: unknown) => string | null) {
  const source = getFolderManifestConfig(entry);
  if (!isJsonRecord(source)) return null;

  const sourceType = typeof source.type === "string" ? source.type.trim() : "";
  const name = typeof source.name === "string" ? source.name.trim() : "";
  const description = typeof source.description === "string" ? source.description : "";
  if (!sourceType || !name) return null;
  const type = createImportedAgentType(sourceType);
  const phase = normalizeAgentPhaseForType(type, normalizeAgentPhaseValue(source.phase));

  const settingsText = resolveTextFile?.(source.settingsPath);
  const settings = sanitizeAgentSettingsForImport(parseAgentSettings(settingsText ?? source.settings));
  if (typeof source.author === "string" && !settings.author) {
    settings.author = source.author;
  }
  if (Array.isArray(source.promptTemplates) && settings.promptTemplates === undefined) {
    settings.promptTemplates = source.promptTemplates;
  }
  if (typeof settings.author !== "string" || !settings.author.trim()) {
    settings.author = "Unknown";
  }
  const parsedResultType = agentResultTypeSchema.safeParse(
    typeof source.resultType === "string" ? source.resultType : settings.resultType,
  );
  const resultType = parsedResultType.success ? parsedResultType.data : undefined;
  const permissionSettings = { ...settings };
  delete permissionSettings[CUSTOM_AGENT_PERMISSIONS_EXPLICIT_SETTING];
  if (resultType) permissionSettings.resultType = resultType;
  const requestedCapabilities = (
    Object.entries(normalizeCustomAgentCapabilities(permissionSettings)) as Array<[CustomAgentCapability, boolean]>
  )
    .filter(([, enabled]) => enabled === true)
    .map(([capability]) => capability);

  return {
    type,
    name,
    description,
    phase,
    enabled: true,
    connectionId: null,
    imagePath: null,
    promptTemplate:
      resolveTextFile?.(source.promptTemplatePath) ??
      (typeof source.promptTemplate === "string" ? source.promptTemplate : ""),
    settings,
    requestedCapabilities,
    ...(resultType ? { resultType } : {}),
  };
}

export function createAgentFolderPackageFiles(agents: AgentTransferConfig[]): ZipFileInput[] {
  const usedSegments = new Set<string>();
  const entries = agents.map((agent) => {
    const segment = reservePackageFolderSegment(agent.type || agent.name, "agent", usedSegments);
    const folderPath = `Agents/${segment}`;
    const promptTemplatePath = "prompt.md";
    const settingsPath = "settings.json";
    const config = {
      ...agent,
      promptTemplatePath,
      settingsPath,
    };
    const manifest = {
      kind: "marinara.agent",
      version: 1 as const,
      config,
    };
    return {
      folderPath,
      promptTemplatePath,
      settingsPath,
      entry: {
        path: `${folderPath}/manifest.json`,
        manifest,
      },
      manifest,
      config,
    };
  });
  const envelope = {
    kind: "marinara.agent-folder",
    version: 1 as const,
    exportedAt: new Date().toISOString(),
    folderName: "Agents",
    agents: entries.map(({ entry }) => entry),
  };

  return [
    { path: "marinara-agents.json", content: JSON.stringify(envelope, null, 2) },
    ...entries.flatMap(({ folderPath, promptTemplatePath, settingsPath, manifest, config }) => [
      { path: `${folderPath}/manifest.json`, content: JSON.stringify(manifest, null, 2) },
      { path: `${folderPath}/${promptTemplatePath}`, content: config.promptTemplate },
      { path: `${folderPath}/${settingsPath}`, content: JSON.stringify(config.settings, null, 2) },
    ]),
  ];
}

export function createAgentFolderPackageFilename(name: string, fallback = "marinara-agent") {
  return `${sanitizeFolderSegment(name, fallback)}.agent.zip`;
}

function parseTransferSettings(value: unknown): Record<string, unknown> {
  const isRecord = (input: unknown): input is Record<string, unknown> =>
    !!input && typeof input === "object" && !Array.isArray(input);
  if (isRecord(value)) return value;
  if (typeof value === "string" && value.trim()) {
    try {
      const parsed = JSON.parse(value);
      return isRecord(parsed) ? parsed : {};
    } catch {
      return {};
    }
  }
  return {};
}

/** An agent as an export file holds it (no connection, picture or enabled state of yours). */
export function serializeAgentConfig(agent: AgentConfigRow): AgentTransferConfig {
  const settings = sanitizeAgentSettingsForTransfer(parseTransferSettings(agent.settings));
  if (typeof settings.author !== "string" || !settings.author.trim()) {
    settings.author = "Unknown";
  }
  const resultType = typeof settings.resultType === "string" ? settings.resultType : undefined;
  return {
    type: agent.type,
    name: agent.name,
    description: agent.description,
    phase: normalizeAgentPhaseForType(agent.type, agent.phase),
    enabled: true,
    connectionId: null,
    imagePath: null,
    promptTemplate: agent.promptTemplate,
    settings,
    ...(resultType ? { resultType } : {}),
  };
}
