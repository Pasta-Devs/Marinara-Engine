// Profile exports: the profile JSON envelope and body, the compatible ZIP a character-card importer reads, the native
// ZIP's temporary file, and the JSON size limit the route answers 413 with. The native ZIP is written in
// platform/backup/profile-archive.ts.
import { MemoryZip } from "../../lib/zip-writer.js";
import { embedLorebookImages, LOREBOOK_EXPORT_IMAGE_MAX_BYTES } from "../lorebook/lorebook-images.js";
import { embedCardReferenceImages, embedExportedWardrobeImages } from "../lorebook/wardrobe-images.js";
import { putCompatibleCardComment } from "../characters/card-export.js";
import { flatPersonaRow } from "../storage/characters.storage.js";
import { createCharactersStorage } from "../storage/characters.storage.js";
import { createLorebooksStorage } from "../storage/lorebooks.storage.js";
import { stPosition, stSelectiveLogic } from "../lorebook/character-book-sync.js";
import { createPromptsStorage } from "../storage/prompts.storage.js";
import { createAgentsStorage } from "../storage/agents.storage.js";
import { createThemesStorage } from "../storage/themes.storage.js";
import {
  isJsonRecord,
  parseLorebookDecisionActivation,
  restoreBakedGreetingImages,
  type ExportEnvelope,
  withoutBlankGreetings,
} from "@marinara-engine/shared";
import { getDataDir } from "../../utils/data-dir.js";
import { uniqueExportName } from "../../utils/export-stream.js";
import { getProfileExportJsonLimitSetting } from "../../config/runtime-config.js";
import { parseJsonRecord } from "../../utils/large-json.js";
import { resolveInside, toSafeExportName } from "../../utils/security.js";
import type { DB } from "../../db/connection.js";
import {
  buildProfileStorageSnapshot,
  inlineFileExists,
  readInlineBase64File,
  writeNativeProfileZip,
} from "../../platform/backup/profile-archive.js";
import {
  archiveFileSize,
  createTemporaryArchivePath,
  removeTemporaryFolder,
} from "../../platform/backup/backup-route-files.js";
import {
  PROFILE_IMPORT_BODY_LIMIT_BYTES,
  ProfileJsonTooLargeError,
  type ProfileInlineJsonBudget,
} from "./profile-archive-rules.js";
import { redactAgentSecrets } from "./profile-rows.js";

export type ProfileExportEnvelopeOptions = {
  includeFileStorage?: boolean;
  inlineFileData?: boolean;
  includeLegacyAvatarBase64?: boolean;
  inlineJsonBudget?: ProfileInlineJsonBudget;
};

function asStringArray(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(String).filter(Boolean);
  if (typeof value === "string" && value.trim()) {
    try {
      const parsed = JSON.parse(value);
      if (Array.isArray(parsed)) return parsed.map(String).filter(Boolean);
    } catch {
      return value
        .split(",")
        .map((part) => part.trim())
        .filter(Boolean);
    }
  }
  return [];
}

function stRole(value: unknown): number {
  return value === "user" ? 1 : value === "assistant" ? 2 : 0;
}

export function buildCompatibleLorebookExport(lb: Record<string, any>) {
  const entries: Record<string, Record<string, unknown>> = {};
  (Array.isArray(lb.entries) ? lb.entries : []).forEach((entry: Record<string, unknown>, index: number) => {
    entries[String(index)] = {
      uid: index,
      key: asStringArray(entry.keys),
      keysecondary: asStringArray(entry.secondaryKeys),
      comment: String(entry.name ?? `Entry ${index + 1}`),
      content: String(entry.content ?? ""),
      disable: entry.enabled === false,
      constant: entry.constant === true,
      selective: entry.selective === true,
      selectiveLogic: stSelectiveLogic(entry.selectiveLogic),
      order: Number(entry.order ?? 100),
      position: stPosition(entry.position),
      outletName: String(entry.outletName ?? ""),
      depth: Number(entry.depth ?? 4),
      probability: entry.probability ?? null,
      scanDepth: entry.scanDepth ?? null,
      matchWholeWords: entry.matchWholeWords === true,
      caseSensitive: entry.caseSensitive === true,
      role: stRole(entry.role),
      group: String(entry.group ?? ""),
      groupWeight: entry.groupWeight ?? null,
      sticky: entry.sticky ?? null,
      cooldown: entry.cooldown ?? null,
      delay: entry.delay ?? null,
      useRegex: entry.useRegex === true,
      preventRecursion: entry.preventRecursion === true,
      excludeRecursion: entry.excludeRecursion === true,
      delayUntilRecursion: entry.delayUntilRecursion === true,
      extensions: { marinaraImages: entry.images ?? [] },
      ...parseLorebookDecisionActivation(entry),
    };
  });

  return {
    name: String(lb.name ?? "Lorebook"),
    characterId: lb.characterId ?? null,
    personaId: lb.personaId ?? null,
    chatId: lb.chatId ?? null,
    extensions: {
      marinara: {
        exportedAt: new Date().toISOString(),
        source: "Marinara Engine compatibility export",
      },
    },
    entries,
  };
}

export async function buildCompatibleProfileZip(db: DB) {
  const envelope = await buildProfileExportEnvelope(db, {
    includeFileStorage: false,
    includeLegacyAvatarBase64: false,
  });
  const data = envelope.data as Record<string, any>;
  const zip = new MemoryZip();
  // Folder prefixes differ, so one set keeps every name in the archive unique.
  const usedNames = new Set<string>();
  const exportBudget = { remainingBytes: LOREBOOK_EXPORT_IMAGE_MAX_BYTES };

  for (const [index, character] of (Array.isArray(data.characters) ? data.characters : []).entries()) {
    // The embedded lorebook's pictures and the wardrobe's (#10239), as a single card export carries them.
    const embedded = await embedCardReferenceImages(
      typeof character.data === "string" ? JSON.parse(character.data) : character.data,
      exportBudget,
    );
    // Compatible cards carry no gallery, so baked greeting images go back to their web links (#7221).
    const restored = embedded ? restoreBakedGreetingImages(embedded) : embedded;
    const charData = isJsonRecord(restored) ? withoutBlankGreetings(restored) : restored;
    // A profile import writes rows as they are, so a card may have no extensions, or not be a card at all.
    if (isJsonRecord(charData)) {
      const extensions = { ...parseJsonRecord(charData.extensions) };
      delete extensions.bakedGreetingImages;
      putCompatibleCardComment(extensions, character.comment);
      charData.extensions = extensions;
    }
    zip.addFile(
      uniqueExportName(
        usedNames,
        `characters/${toSafeExportName(String(charData?.name ?? "character"), `character-${index + 1}`)}`,
        "json",
      ),
      Buffer.from(JSON.stringify({ spec: "chara_card_v2", spec_version: "2.0", data: charData }, null, 2), "utf8"),
    );
  }

  for (const [index, persona] of (Array.isArray(data.personas) ? data.personas : []).entries()) {
    const {
      id: _id,
      createdAt: _createdAt,
      updatedAt: _updatedAt,
      avatarPath: _avatarPath,
      avatarBase64: _avatarBase64,
      isActive: _isActive,
      ...flatPersona
    } = persona as Record<string, unknown>;
    // The wardrobe as an object with its pictures embedded, like a persona's own export (#10239).
    const personaData = await embedExportedWardrobeImages(flatPersona, exportBudget);
    zip.addFile(
      uniqueExportName(
        usedNames,
        `personas/${toSafeExportName(String(personaData.name ?? "persona"), `persona-${index + 1}`)}`,
        "json",
      ),
      Buffer.from(JSON.stringify(personaData, null, 2), "utf8"),
    );
  }

  for (const [index, lorebook] of (Array.isArray(data.lorebooks) ? data.lorebooks : []).entries()) {
    zip.addFile(
      uniqueExportName(
        usedNames,
        `lorebooks/${toSafeExportName(String(lorebook.name ?? "lorebook"), `lorebook-${index + 1}`)}`,
        "json",
      ),
      Buffer.from(
        JSON.stringify(
          buildCompatibleLorebookExport({
            ...lorebook,
            entries: await embedLorebookImages(lorebook.entries ?? [], exportBudget),
          }),
          null,
          2,
        ),
        "utf8",
      ),
    );
  }

  return zip;
}

function resolveProfileExportFilePath(dataDir: string, filePath: unknown) {
  if (typeof filePath !== "string" || !filePath.trim()) return null;
  const cleanPath = filePath.split("?")[0];
  if (!cleanPath) return null;
  try {
    return resolveInside(dataDir, cleanPath);
  } catch {
    return null;
  }
}

export async function buildProfileExportEnvelope(
  db: DB,
  options: ProfileExportEnvelopeOptions = {},
): Promise<ExportEnvelope> {
  const includeFileStorage = options.includeFileStorage ?? true;
  const inlineFileData = options.inlineFileData ?? true;
  const includeLegacyAvatarBase64 = options.includeLegacyAvatarBase64 ?? true;
  const inlineJsonBudget = options.inlineJsonBudget;
  const chars = createCharactersStorage(db);
  const lbs = createLorebooksStorage(db);
  const presets = createPromptsStorage(db);
  const agents = createAgentsStorage(db);
  const themes = createThemesStorage(db);
  const dataDir = getDataDir();

  const allChars = await chars.list();
  const characterExports = await Promise.all(
    allChars.map(async (c: any) => {
      let avatarBase64: string | null = null;
      const avatarPath = resolveProfileExportFilePath(dataDir, c.avatarPath);
      if (includeLegacyAvatarBase64 && avatarPath && inlineFileExists(avatarPath)) {
        avatarBase64 = await readInlineBase64File(avatarPath, inlineJsonBudget);
      }
      return { ...c, avatarBase64 };
    }),
  );

  // Profile exports keep the flat persona row (legacy readers import it).
  const allPersonaRows = (await chars.listPersonas()).map(flatPersonaRow);
  const allPersonas = await Promise.all(
    (allPersonaRows as any[]).map(async (p: any) => {
      let avatarBase64: string | null = null;
      const avatarPath = resolveProfileExportFilePath(dataDir, p.avatarPath);
      if (includeLegacyAvatarBase64 && avatarPath && inlineFileExists(avatarPath)) {
        avatarBase64 = await readInlineBase64File(avatarPath, inlineJsonBudget);
      }
      return { ...p, avatarBase64 };
    }),
  );

  const allLorebooks = await lbs.list();
  const lorebookExports = await Promise.all(
    (allLorebooks as any[]).map(async (lb: any) => {
      const folders = await lbs.listFolders(lb.id);
      const entries = await lbs.listEntries(lb.id);
      return { ...lb, folders, entries };
    }),
  );

  const allPresets = await presets.list();
  const presetExports = await Promise.all(
    (allPresets as any[]).map(async (p: any) => {
      const groups = await presets.listGroups(p.id);
      const sections = await presets.listSections(p.id);
      const choices = await presets.listChoiceBlocksForPreset(p.id);
      return { ...p, groups, sections, choices };
    }),
  );

  const allAgents = (await agents.list()).map(redactAgentSecrets);
  // Starter themes ship with the app, so a profile doesn't carry copies of them.
  const allThemes = (await themes.list()).filter((theme) => !theme.builtIn);
  const data: Record<string, unknown> = {
    characters: characterExports,
    personas: allPersonas,
    lorebooks: lorebookExports,
    presets: presetExports,
    agents: allAgents,
    themes: allThemes,
  };
  if (includeFileStorage) {
    data.fileStorage = await buildProfileStorageSnapshot(db, { inlineFileData, inlineJsonBudget });
  }

  return {
    type: "marinara_profile",
    version: 1,
    exportedAt: new Date().toISOString(),
    data,
  };
}

export function getProfileJsonExportLimitBytes() {
  const configured = getProfileExportJsonLimitSetting();
  return Number.isFinite(configured) && configured > 0 ? configured : PROFILE_IMPORT_BODY_LIMIT_BYTES;
}

export function estimateJsonStringLength(value: unknown, seen = new WeakSet<object>()): number {
  if (value === null || value === undefined) return 4;
  if (typeof value === "string") return value.length + 2;
  if (typeof value === "number" || typeof value === "boolean") return String(value).length;
  if (typeof value !== "object") return 2;

  if (seen.has(value)) return 2;
  seen.add(value);

  if (Array.isArray(value)) {
    return 2 + value.reduce((total, item) => total + estimateJsonStringLength(item, seen) + 1, 0);
  }

  return (
    2 +
    Object.entries(value).reduce(
      (total, [key, item]) => total + key.length + 3 + estimateJsonStringLength(item, seen) + 1,
      0,
    )
  );
}

export function isJsonStringSizeError(err: unknown) {
  return (
    err instanceof RangeError &&
    /invalid string length|cannot create a string longer than|failed to allocate string/i.test(err.message)
  );
}

/**
 * The profile as JSON, the way Profile Export sends it, or the size it would take and the limit when that is more than
 * the JSON limit (the route answers 413 and offers the ZIP).
 */
export async function buildNativeProfileJsonExport(
  db: DB,
): Promise<{ body: string; bytes: number } | { tooLarge: { estimatedBytes: number; limitBytes: number } }> {
  const limitBytes = getProfileJsonExportLimitBytes();
  const tooLarge = (estimatedBytes: number) => ({ tooLarge: { estimatedBytes, limitBytes } });
  const inlineJsonBudget: ProfileInlineJsonBudget = { limitBytes, estimatedBytes: 0 };
  let envelope: ExportEnvelope;
  try {
    envelope = await buildProfileExportEnvelope(db, {
      inlineFileData: true,
      includeLegacyAvatarBase64: true,
      inlineJsonBudget,
    });
  } catch (err) {
    if (err instanceof ProfileJsonTooLargeError) {
      return tooLarge(err.estimatedBytes);
    }
    if (isJsonStringSizeError(err)) {
      return tooLarge(inlineJsonBudget.estimatedBytes);
    }
    throw err;
  }
  const estimatedBytes = Math.ceil(estimateJsonStringLength(envelope) * 1.05);

  if (estimatedBytes > limitBytes) {
    return tooLarge(estimatedBytes);
  }

  let body: string;
  try {
    body = JSON.stringify(envelope);
  } catch (err) {
    if (isJsonStringSizeError(err)) {
      return tooLarge(estimatedBytes);
    }
    throw err;
  }

  const bodyBytes = Buffer.byteLength(body);
  if (bodyBytes > limitBytes) {
    return tooLarge(bodyBytes);
  }
  return { body, bytes: bodyBytes };
}

/** The profile ZIP in a temporary folder, which the caller removes once the download is sent. */
export async function writeProfileZipExport(db: DB) {
  const { dir: tempDir, path: archivePath } = await createTemporaryArchivePath(
    "marinara-profile-export-",
    "marinara-profile.zip",
  );
  try {
    await writeNativeProfileZip(db, archivePath);
    return { tempDir, archivePath, size: await archiveFileSize(archivePath) };
  } catch (err) {
    await removeTemporaryFolder(tempDir).catch(() => {});
    throw err;
  }
}
