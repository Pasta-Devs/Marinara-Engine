// Profile backups: the tables a profile carries, what each row leaves out on export, and how an imported row is made
// safe before it is written. Imports no Node module.
import {
  maskConnectionHeaderSecrets,
  resolveConnectionHeaderPlaceholders,
  sealConnectionHeaderSecrets,
} from "../../utils/stored-secrets.js";
import { FILE_BACKED_TABLES } from "../../db/file-backed-store.js";
import { legacyPersonaTables } from "../../db/legacy-persona-tables.js";
import { isProfileCardTable, toProfileCardTables } from "./profile-card-tables.js";
import { personaRowFromStored, type StoredPersonaRow } from "../personas/persona-card-storage.js";
import { getFileTableConfig, isFileTable, type AnyFileTable } from "../../db/file-schema.js";
import * as schema from "../../db/schema/index.js";
import { withoutUsageKeyTokens } from "../storage/connection-accounts.storage.js";
import { TRIPO_API_KEY_SETTING } from "../avatars/generation/tripo-key.js";
import { CUSTOM_AGENT_IMPORTS_SETTINGS_KEY } from "../agents/custom-agent-import-policy.service.js";
import { EXTERNAL_EXTENSIONS_SETTINGS_KEY } from "../extensions/personal-extension-policy.service.js";
import {
  ADULT_CONFIRMED_SETTINGS_KEY,
  CHAT_METADATA_LOCAL_DESTINATION_KEYS,
  MARI_PERMISSIONS_MODE_SETTINGS_KEY,
  MARI_RUNTIME_SETTINGS_KEY,
  MARI_SKILL_GATE_SETTINGS_KEY,
  MARINARA_UNIVERSAL_PRESET_SYSTEM_KEY,
  normalizePersonalExtensionCapabilities,
  PUSH_NOTIFICATION_SETTINGS_KEY,
  SPEECH_TO_TEXT_SETTINGS_KEY,
  TERMS_OF_USE_SETTINGS_KEY,
  TRANSLATOR_DEFAULTS_SETTINGS_KEY,
  TTS_SETTINGS_KEY,
  TTS_SOURCES,
  parseTagList,
  PROFESSOR_MARI_ID,
  withImportTags,
  type ImportTagOptions,
} from "@marinara-engine/shared";
import { isRecord } from "../../utils/large-json.js";
import type { DB } from "../../db/connection.js";
import { ENCRYPTED_WEBHOOK_PREFIX, encryptCustomToolWebhookUrl } from "../../utils/custom-tool-webhook.js";
import { computePersonalExtensionHash } from "../extensions/personal-extension-hash.js";

/**
 * The Undo record: the last import's copy and the rows and files it wrote. It lives in the database
 * so it commits or rolls back with the import itself, and it never leaves this install.
 */
export const PROFILE_IMPORT_UNDO_SETTING = "profile_import_undo";

export type ProfileTableSnapshots = Record<string, Array<Record<string, unknown>>>;

// An agent setting is a credential when its name ENDS in a credential word, optionally stored
// "Encrypted": token, spotifyAccessToken, youtubeApiKey, clientSecret, password, apiKeyEncrypted.
// Token counts end in plural "Tokens" or put "Token" first (maxTokens, existingNoteTokenBudget), and
// Secret Plot settings only start with "secret", so they export (#7661).
// ponytail: name-based, so a credential saved under a name that doesn't end in a credential word
// (e.g. "secretValue") still exports; give such a setting a credential-word ending or add it here.
const AGENT_CREDENTIAL_KEY_RE =
  /(?:token|(?:access|refresh|auth|api|bearer|session)[_-]?tokens|secrets?|passwords?|passwd|passphrase|credentials?|bearer|(?:api|access|private|secret)[_-]?keys?)(?:[_-]?encrypted)?$/i;

export function redactAgentSecrets(agent: any) {
  const redactSettings = (settings: unknown): unknown => {
    if (Array.isArray(settings)) return settings.map(redactSettings);
    if (!settings || typeof settings !== "object") return settings;
    const out: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(settings)) {
      if (AGENT_CREDENTIAL_KEY_RE.test(key)) {
        out[key] = null;
      } else if (value && typeof value === "object") {
        out[key] = redactSettings(value);
      } else {
        out[key] = value;
      }
    }
    return out;
  };

  if (typeof agent.settings === "string") {
    try {
      return { ...agent, settings: redactSettings(JSON.parse(agent.settings)) };
    } catch {
      return { ...agent, settings: null };
    }
  }

  return { ...agent, settings: redactSettings(agent.settings) };
}

function schemaTableName(table: AnyFileTable) {
  return getFileTableConfig(table).name;
}

export function schemaPrimaryKeyColumn(table: AnyFileTable) {
  return getFileTableConfig(table).columns.find((column) => column.primary) ?? null;
}

/**
 * Profile export/import covers the ENGINE's tables only, and this map is how
 * that boundary is enforced: it is built from the schema barrel, so a table a
 * capability package registered at runtime (file-backed-store's registerTables)
 * has no entry here and every loop below skips it.
 *
 * That exclusion is deliberate, not an oversight to "fix" by consulting the
 * live registry. A profile snapshot is portable user data that may be restored
 * into a different Engine install, where the package that owns those rows may
 * not exist — importing them would be a restore-time failure or a silent orphan
 * with no schema to validate against. Package data still persists normally and
 * is captured by a full data-directory backup, which is scoped to one install.
 */
export const profileTableObjects = new Map<string, AnyFileTable>();
// The legacy persona tables stay profile tables: profiles carry personas in their format-11 shape
// (services/backup/profile-card-tables.ts), and import maps them into the character tables.
for (const candidate of [...Object.values(schema), ...Object.values(legacyPersonaTables)]) {
  if (!isFileTable(candidate)) continue;
  const tableName = schemaTableName(candidate);
  if (tableName && FILE_BACKED_TABLES.includes(tableName)) {
    profileTableObjects.set(tableName, candidate);
  }
}

/**
 * Where profile rows hold the chat settings that stay on one install (CHAT_METADATA_LOCAL_DESTINATION_KEYS:
 * the Discord mirror, translator address and key, haptics server, a chat's music folder): chat metadata, a
 * settings profile's metadata and the translator defaults for new chats. Like the connection keys, profiles are
 * exported without them and an import brings none; a row restored over this install's own keeps its values.
 */
export const PROFILE_LOCAL_DESTINATION_ROWS: Record<string, { key: string; column: string }> = {
  chats: { key: "id", column: "metadata" },
  chat_presets: { key: "id", column: "settings" },
  app_settings: { key: "key", column: "value" },
};

/**
 * App settings that belong to this install, like the connection keys: the Tripo key, the Undo record, where push
 * notifications go, Professor Mari's permissions mode, runtime and skill gate, the switches that allow custom
 * Agent imports and External Extensions, and the answers to the first start's screen. A profile is exported without
 * them, and an import keeps this install's own.
 */
const PROFILE_INSTALL_ONLY_SETTINGS = new Set<string>([
  TRIPO_API_KEY_SETTING,
  PROFILE_IMPORT_UNDO_SETTING,
  PUSH_NOTIFICATION_SETTINGS_KEY,
  MARI_PERMISSIONS_MODE_SETTINGS_KEY,
  MARI_RUNTIME_SETTINGS_KEY,
  MARI_SKILL_GATE_SETTINGS_KEY,
  CUSTOM_AGENT_IMPORTS_SETTINGS_KEY,
  EXTERNAL_EXTENSIONS_SETTINGS_KEY,
  ADULT_CONFIRMED_SETTINGS_KEY,
  TERMS_OF_USE_SETTINGS_KEY,
]);

/** A settings row a profile carries: one keyed by text (the app reads settings by it) and not one of the above. */
export const isPortableProfileSetting = (row: Record<string, unknown> | null | undefined) =>
  typeof row?.key === "string" && !PROFILE_INSTALL_ONLY_SETTINGS.has(row.key);

/** A JSON column (text or an object) as a copy, so the row it came from is never changed; null when it is not one. */
function readProfileJsonRecord(value: unknown): Record<string, unknown> | null {
  try {
    const parsed: unknown = JSON.parse(typeof value === "string" ? value : (JSON.stringify(value) ?? ""));
    return isRecord(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function readProfileLocalDestinations(tableName: string, row: Record<string, unknown> | undefined) {
  const field = PROFILE_LOCAL_DESTINATION_ROWS[tableName];
  if (!field || !row || (tableName === "app_settings" && row.key !== TRANSLATOR_DEFAULTS_SETTINGS_KEY)) return null;
  const parsed = readProfileJsonRecord(row[field.column]);
  const holder = tableName === "chat_presets" && parsed ? parsed.metadata : parsed;
  return parsed && isRecord(holder) ? { column: field.column, parsed, holder } : null;
}

/**
 * The Text to Speech and speech-to-text settings with this install's server addresses and API keys, or blank ones
 * when there is no `local`. Voices and the other speech settings travel. Text to Speech keeps an address and key for
 * each source, the chosen source's at the top level; a source the row doesn't carry keeps this install's settings.
 */
function withLocalSpeechServers(row: Record<string, unknown>, local?: Record<string, unknown>) {
  const config = readProfileJsonRecord(row.value);
  // Other text, such as "[]", would replace this install's addresses and keys, so this install's row stays.
  if (!config) return { ...row, value: typeof local?.value === "string" ? local.value : "{}" };
  const localConfig = readProfileJsonRecord(local?.value);
  const keep = (target: Record<string, unknown>, kept: unknown) => {
    for (const field of ["baseUrl", "apiKey"]) {
      // Blank rather than missing: an empty address means the source's own default.
      target[field] = isRecord(kept) && typeof kept[field] === "string" ? kept[field] : "";
    }
  };
  if (row.key === SPEECH_TO_TEXT_SETTINGS_KEY) {
    keep(config, localConfig);
    return { ...row, value: JSON.stringify(config) };
  }
  const sourceOf = (settings: Record<string, unknown>) =>
    typeof settings.source === "string" ? settings.source : "openai";
  const localProfiles = isRecord(localConfig?.sourceProfiles) ? localConfig.sourceProfiles : {};
  const localServer = (source: string) =>
    localConfig && sourceOf(localConfig) === source ? localConfig : localProfiles[source];
  keep(config, localServer(sourceOf(config)));
  const profiles = isRecord(config.sourceProfiles) ? config.sourceProfiles : {};
  for (const source of TTS_SOURCES) {
    const kept = localServer(source);
    if (!isRecord(profiles[source])) {
      if (!isRecord(kept)) continue;
      profiles[source] = isRecord(localProfiles[source]) ? { ...localProfiles[source] } : {};
    }
    keep(profiles[source] as Record<string, unknown>, kept);
  }
  config.sourceProfiles = profiles;
  return { ...row, value: JSON.stringify(config) };
}

/** `row` with `local`'s values for the settings that stay on one install, or none when there is no `local`. */
export function withProfileLocalDestinations(
  tableName: string,
  row: Record<string, unknown>,
  local?: Record<string, unknown>,
): Record<string, unknown> {
  const column = PROFILE_LOCAL_DESTINATION_ROWS[tableName]?.column;
  // Exports write this column as JSON text. Another value, such as an array holding that text, would pass the checks
  // below as it is, and a reader's JSON.parse turns it back into the text, so this install's value takes its place.
  if (column && typeof row[column] !== "string" && !readProfileJsonRecord(row[column])) {
    row = { ...row, [column]: typeof local?.[column] === "string" ? local[column] : "{}" };
  }
  if (tableName === "app_settings" && (row.key === TTS_SETTINGS_KEY || row.key === SPEECH_TO_TEXT_SETTINGS_KEY)) {
    return withLocalSpeechServers(row, local);
  }
  const target = readProfileLocalDestinations(tableName, row);
  if (!target) return row;
  const kept = readProfileLocalDestinations(tableName, local)?.holder;
  for (const key of CHAT_METADATA_LOCAL_DESTINATION_KEYS) {
    if (kept && Object.prototype.hasOwnProperty.call(kept, key)) target.holder[key] = kept[key];
    else delete target.holder[key];
  }
  return { ...row, [target.column]: JSON.stringify(target.parsed) };
}

export function sanitizeProfileTableRows(tableName: string, rows: Array<Record<string, unknown>>) {
  if (tableName === "noodler_fan_activity_state") return [];
  // A profile is a portable file that an older install may import. Personas leave in the flat shape
  // every build reads (storage format 11 keeps them as a card in `data`); import converts them back.
  if (tableName === "personas") {
    rows = rows.map(
      (row) => personaRowFromStored(row as unknown as StoredPersonaRow) as unknown as Record<string, unknown>,
    );
  }
  if (PROFILE_LOCAL_DESTINATION_ROWS[tableName]) {
    rows = rows.map((row) => withProfileLocalDestinations(tableName, row));
  }
  if (tableName === "chats") {
    return rows.map((row) => {
      if (typeof row.metadata !== "string") return row;
      try {
        const metadata = JSON.parse(row.metadata) as unknown;
        if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) return row;
        const sanitized = { ...(metadata as Record<string, unknown>) };
        delete sanitized.branchParentChatId;
        delete sanitized.branchParentMessageId;
        delete sanitized.branchMessageId;
        return { ...row, metadata: JSON.stringify(sanitized) };
      } catch {
        return row;
      }
    });
  }
  if (tableName === "api_connections") {
    // The saved model list is a cache the provider can rebuild, like Noodle fan activity above, so
    // it stays out of portable profiles. Pinned models are settings and travel with the row.
    // Custom header values often carry credentials too: a profile keeps each header's name with the mask.
    return rows.map((row) => ({
      ...row,
      apiKeyEncrypted: "",
      managementTokenEncrypted: "",
      savedModels: null,
      defaultParameters: maskConnectionHeaderSecrets(row.defaultParameters),
    }));
  }
  if (tableName === "connection_accounts") {
    // Accounts hold the shared key and management token, so they stay on this install like the rows above.
    // Their saved model lists are a cache too, like the rows' lists above. Pasted usage keys stay too; links travel.
    return rows.map((row) => ({
      ...row,
      apiKeyEncrypted: "",
      managementTokenEncrypted: "",
      modelCatalogs: null,
      usageKeys: withoutUsageKeyTokens(row.usageKeys),
    }));
  }
  if (tableName === "app_settings") {
    return rows.filter(isPortableProfileSetting);
  }
  if (tableName === "agent_configs") {
    return rows.map((row) => redactAgentSecrets(row));
  }
  // custom_tools.webhookUrl is a bearer credential for executionType="webhook" tools
  // (a Discord webhook URL embeds its token in the path), so blank it on every
  // export sink, mirroring the api_connections.apiKeyEncrypted branch above. Only
  // webhookUrl is redacted: scriptBody/staticResult are user-authored tool bodies,
  // not credentials.
  if (tableName === "custom_tools") {
    return rows.map((row) => ({ ...row, webhookUrl: "" }));
  }
  if (tableName === "installed_extensions") {
    return rows.map(quarantineProfilePersonalExtensionRow);
  }
  return rows;
}

export function quarantineProfilePersonalExtensionRow(row: Record<string, unknown>) {
  const runtime = row.runtime === "server" ? "server" : "client";
  const capabilities =
    runtime === "client"
      ? (() => {
          try {
            return normalizePersonalExtensionCapabilities(
              typeof row.capabilities === "string" ? JSON.parse(row.capabilities) : row.capabilities,
            );
          } catch {
            return [];
          }
        })()
      : [];
  const contentHash = computePersonalExtensionHash({
    runtime,
    capabilities,
    css: runtime === "client" && typeof row.css === "string" ? row.css : null,
    js: runtime === "client" && typeof row.js === "string" ? row.js : null,
    serverJs: runtime === "server" && typeof row.serverJs === "string" ? row.serverJs : null,
  });
  return {
    ...row,
    runtime,
    capabilities: JSON.stringify(capabilities),
    enabled: "false",
    contentHash,
    approvedHash: null,
    source: "profile_import",
    revisions: typeof row.revisions === "string" ? row.revisions : "[]",
  };
}

export function quarantineProfileCustomToolRow(row: Record<string, unknown>) {
  const importedWebhookUrl =
    typeof row.webhookUrl === "string" && !row.webhookUrl.startsWith(ENCRYPTED_WEBHOOK_PREFIX)
      ? encryptCustomToolWebhookUrl(row.webhookUrl)
      : null;
  const secured: Record<string, unknown> = {
    ...row,
    webhookUrl: importedWebhookUrl,
  };
  if (row.executionType === "static") return secured;
  return { ...secured, enabled: "false", includeHiddenContext: "false" };
}

const PROFILE_CONNECTION_CREDENTIAL_IDENTITY_FIELDS = [
  "provider",
  "baseUrl",
  "embeddingBaseUrl",
  "imageGenerationSource",
  "imageService",
  "imageEndpointId",
  "videoGenerationSource",
  "videoService",
  "audioSource",
  "audioGenerationSource",
  "decisionSource",
  "credentialsFromConnectionId",
] as const;

const PROFILE_CONNECTION_AUTOMATIC_SELECTION_FIELDS = [
  "isDefault",
  "fallbackForMain",
  "useForRandom",
  "defaultForAgents",
  "fallbackForAgents",
] as const;

function profileConnectionIdentityValue(value: unknown) {
  return value === null || value === undefined ? "" : String(value).trim();
}

function profileConnectionCredentialIdentityMatches(
  existing: Record<string, unknown>,
  imported: Record<string, unknown>,
) {
  return PROFILE_CONNECTION_CREDENTIAL_IDENTITY_FIELDS.every((field) => {
    if (
      field === "audioGenerationSource" &&
      existing.provider === "audio_generation" &&
      imported.provider === "audio_generation"
    ) {
      // Match the resolver's nullish default; blank, padded and unknown sources are not inferred.
      return (existing[field] ?? "elevenlabs") === (imported[field] ?? "elevenlabs");
    }
    return profileConnectionIdentityValue(existing[field]) === profileConnectionIdentityValue(imported[field]);
  });
}

export type ProfileApiConnectionImportPlan = {
  row: Record<string, unknown>;
  trustedIdentity: boolean;
};

function resolveImportedConnectionHeaders(raw: unknown, existing: Record<string, unknown> | undefined): unknown {
  if (typeof raw !== "string" && (!raw || typeof raw !== "object" || Array.isArray(raw))) return raw;
  let parsed: unknown = raw;
  if (typeof raw === "string") {
    try {
      parsed = JSON.parse(raw);
    } catch {
      return raw;
    }
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return raw;
  const resolved = sealConnectionHeaderSecrets(
    resolveConnectionHeaderPlaceholders(parsed as Record<string, unknown>, existing?.defaultParameters),
  );
  return typeof raw === "string" ? JSON.stringify(resolved) : resolved;
}

export function quarantineProfileApiConnectionRow(
  row: Record<string, unknown>,
  existing?: Record<string, unknown>,
): ProfileApiConnectionImportPlan {
  const existingCredential = typeof existing?.apiKeyEncrypted === "string" ? existing.apiKeyEncrypted : "";
  const existingManagementToken =
    typeof existing?.managementTokenEncrypted === "string" ? existing.managementTokenEncrypted : "";
  const trustedIdentity = !!existing && profileConnectionCredentialIdentityMatches(existing, row);
  const secured: Record<string, unknown> = {
    ...row,
    apiKeyEncrypted: trustedIdentity ? existingCredential : "",
    managementTokenEncrypted: trustedIdentity ? existingManagementToken : "",
    // Like the key: the local saved model list still applies only to the same endpoint.
    savedModels: trustedIdentity ? (existing?.savedModels ?? null) : null,
    // Exported header values are masks: like the key, the same endpoint keeps this install's values and any other
    // row gets none (the header names stay for the user to fill in).
    defaultParameters: resolveImportedConnectionHeaders(row.defaultParameters, trustedIdentity ? existing : undefined),
    profileImportReviewRequired: trustedIdentity ? "false" : "true",
    // A trusted row keeps its local account. Any other row keeps its exported account id: linkConnectionAccounts
    // keeps it there only while that account is the imported one with the same blank key and origin, and
    // otherwise regroups it with the rows of the same exported account (two keys on one endpoint stay apart).
    // The review flag keeps it out of every trusted account that has a key.
    accountId: trustedIdentity
      ? (existing?.accountId ?? null)
      : typeof row.accountId === "string"
        ? row.accountId
        : null,
    // Migration aliases are host provenance, never a binding a profile may invent.
    audioGenerationLegacyConnectionId: trustedIdentity ? (existing?.audioGenerationLegacyConnectionId ?? null) : null,
  };
  if (trustedIdentity) return { row: secured, trustedIdentity };
  for (const field of PROFILE_CONNECTION_AUTOMATIC_SELECTION_FIELDS) secured[field] = "false";
  return { row: secured, trustedIdentity };
}

export async function planProfileApiConnectionImports(
  db: DB,
  rows: Array<Record<string, unknown>>,
): Promise<ProfileApiConnectionImportPlan[]> {
  const existingRows = (await db.select().from(schema.apiConnections)) as Array<Record<string, unknown>>;
  const existingById = new Map<unknown, Record<string, unknown>>(existingRows.map((row) => [row.id, row]));
  return rows.map((row) => quarantineProfileApiConnectionRow(row, existingById.get(row.id)));
}

export function quarantineProfileConnectionAccountRow(
  row: Record<string, unknown>,
  existing?: Record<string, unknown>,
): Record<string, unknown> {
  const trusted =
    !!existing &&
    existing.profileImportReviewRequired !== "true" &&
    existing.id === row.id &&
    profileConnectionIdentityValue(existing.provider) === profileConnectionIdentityValue(row.provider) &&
    profileConnectionIdentityValue(existing.baseUrl) === profileConnectionIdentityValue(row.baseUrl);
  const text = (value: unknown) => (typeof value === "string" ? value : "");
  return {
    ...row,
    apiKeyEncrypted: trusted ? text(existing?.apiKeyEncrypted) : "",
    managementTokenEncrypted: trusted ? text(existing?.managementTokenEncrypted) : "",
    // Like the key: the local saved model lists still apply only to the same endpoint.
    modelCatalogs: trusted ? (existing?.modelCatalogs ?? null) : null,
    // Like the key: a pasted usage key never comes from a file; an untrusted row keeps only its links.
    usageKeys: trusted ? (existing?.usageKeys ?? null) : withoutUsageKeyTokens(row.usageKeys),
    profileImportReviewRequired: trusted ? "false" : "true",
  };
}

export async function planProfileConnectionAccountImports(db: DB, rows: Array<Record<string, unknown>>) {
  const existingRows = (await db.select().from(schema.connectionAccounts)) as Array<Record<string, unknown>>;
  const existingById = new Map<unknown, Record<string, unknown>>(existingRows.map((row) => [row.id, row]));
  return rows.map((row) => quarantineProfileConnectionAccountRow(row, existingById.get(row.id)));
}

export function quarantineProfileMariInstructionRow(row: Record<string, unknown>) {
  return { ...row, enabled: 0, persistent: 0 };
}

export function quarantineProfileThemeRow(row: Record<string, unknown>) {
  return { ...row, isActive: "false" };
}

/** The request header that carries the "Tag imported" / "Tag source" checkboxes of a profile import. */
export const PROFILE_IMPORT_TAGS_HEADER = "x-import-tags";

function parseJsonText(value: unknown): unknown {
  if (typeof value !== "string") return value;
  try {
    return JSON.parse(value);
  } catch {
    return undefined;
  }
}

/**
 * "Imported" and "Backup" on the characters, personas, lorebooks, presets and chats a profile import
 * brings in, when those checkboxes are on. Professor Mari and the Engine's own presets stay untagged.
 */
export function tagProfileImportRow(
  tableName: string,
  row: Record<string, unknown>,
  importTags: ImportTagOptions | undefined,
): Record<string, unknown> {
  if (!importTags || (importTags.imported === false && importTags.source === false)) return row;
  const tag = (tags: unknown) => withImportTags(parseTagList(tags), "backup", importTags);
  switch (tableName) {
    case "characters": {
      if (row.id === PROFESSOR_MARI_ID) return row;
      const data = parseJsonText(row.data);
      if (!data || typeof data !== "object" || Array.isArray(data)) return row;
      const card = data as Record<string, unknown>;
      return { ...row, data: JSON.stringify({ ...card, tags: tag(card.tags) }) };
    }
    case "personas":
    case "lorebooks":
      return { ...row, tags: JSON.stringify(tag(row.tags)) };
    case "prompt_presets":
      if (typeof row.systemKey === "string" && row.systemKey) return row;
      return { ...row, tags: JSON.stringify(tag(row.tags)) };
    case "chats": {
      const metadata = parseJsonText(row.metadata);
      const record = metadata && typeof metadata === "object" && !Array.isArray(metadata) ? metadata : {};
      const current = record as Record<string, unknown>;
      return { ...row, metadata: JSON.stringify({ ...current, tags: tag(current.tags) }) };
    }
    default:
      return row;
  }
}

export function normalizeProfilePromptPresetRow(
  row: Record<string, unknown>,
  localStockPresetId: string | null,
): Record<string, unknown> {
  if (localStockPresetId && row.id === localStockPresetId) {
    return { ...row, systemKey: MARINARA_UNIVERSAL_PRESET_SYSTEM_KEY };
  }
  if (!localStockPresetId || row.systemKey !== MARINARA_UNIVERSAL_PRESET_SYSTEM_KEY) return row;
  return { ...row, systemKey: "" };
}

// Secret-bearing columns to omit on the conflict-UPDATE path so an existing row
// keeps its stored secret (the file store leaves an unmentioned column untouched); only
// the fresh-insert path carries the export's redacted values. For custom_tools the
// export blanks the whole column; for agent_configs the export redacts secret keys
// *inside* the settings JSON, so we
// omit the entire settings column on update rather than overwrite live secrets
// with the redacted blob (an existing row's non-secret settings are left as-is). API
// connection credentials are handled separately: they are retained only when the
// imported credential destination matches the existing row exactly.
const REDACTED_UPDATE_COLUMNS: Record<string, string> = {
  agent_configs: "settings",
  custom_tools: "webhookUrl",
};

export function buildProfileUpdateSet(tableName: string, cleanRow: Record<string, unknown>): Record<string, unknown> {
  const updateSet: Record<string, unknown> = { ...cleanRow };
  const secretColumn = REDACTED_UPDATE_COLUMNS[tableName];
  if (secretColumn) delete updateSet[secretColumn];
  return updateSet;
}

export async function buildProfileTableSnapshot(db: DB): Promise<ProfileTableSnapshots> {
  const tables: ProfileTableSnapshots = {};

  const cardTables = await selectProfileCardTables(db);
  for (const tableName of FILE_BACKED_TABLES) {
    const table = profileTableObjects.get(tableName);
    if (!table) continue;
    const rows = isProfileCardTable(tableName)
      ? (cardTables[tableName] ?? [])
      : ((await db.select().from(table as any)) as Array<Record<string, unknown>>);
    tables[tableName] = sanitizeProfileTableRows(tableName, rows);
  }

  return tables;
}

/** The card tables in the profile's shape: personas in the format-11 persona tables. */
export async function selectProfileCardTables(db: DB) {
  const [characters, characterCardVersions, characterImages, characterGroups] = await Promise.all([
    db.select().from(schema.characters),
    db.select().from(schema.characterCardVersions),
    db.select().from(schema.characterImages),
    db.select().from(schema.characterGroups),
  ]);
  return toProfileCardTables({
    characters: characters as Array<Record<string, unknown>>,
    character_card_versions: characterCardVersions as Array<Record<string, unknown>>,
    character_images: characterImages as Array<Record<string, unknown>>,
    character_groups: characterGroups as Array<Record<string, unknown>>,
  });
}
