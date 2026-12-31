// Import profile for profiles from before profile snapshots (#10605): their counts, and adding their items next to what
// is here.
import { personaWriteFromEncoded } from "../personas/persona-card-storage.js";
import { createCharactersStorage } from "../storage/characters.storage.js";
import { createLorebooksStorage } from "../storage/lorebooks.storage.js";
import { createPromptsStorage } from "../storage/prompts.storage.js";
import { createAgentsStorage } from "../storage/agents.storage.js";
import { createThemesStorage } from "../storage/themes.storage.js";
import {
  canReparentFolder,
  normalizeNameAliases,
  parseTagList,
  withImportTags,
  type ImportTagOptions,
} from "@marinara-engine/shared";
import { writeFileAtomic } from "../../platform/atomic-write.js";
import { getDataDir } from "../../utils/data-dir.js";
import { dataPath } from "../../platform/data-layout.js";
import { normalizeTimestampOverrides } from "../import/import-timestamps.js";
import type { DB } from "../../db/connection.js";
import { assertInsideDir, resolveInside } from "../../utils/security.js";
import { logger } from "../../lib/logger.js";
import { createAvatarsFolder, removeAvatarFile, writeAvatarFile } from "../../platform/backup/backup-route-files.js";
import type { ProfileImportWarning } from "./profile-archive-rules.js";
import type { ProfileImportProgressReporter, ProfileImportStats } from "./profile-import.js";
import { addProfileImportSecurityWarnings, isProfileImportActiveFlag } from "./profile-import-security.js";

function normalizeLorebookScope(value: unknown): { mode: "all" | "disabled" | "specific"; chatIds: string[] } {
  if (!value || typeof value !== "object") return { mode: "all", chatIds: [] };
  const raw = value as Record<string, unknown>;
  const mode = raw.mode === "disabled" || raw.mode === "specific" ? raw.mode : "all";
  const chatIds = Array.isArray(raw.chatIds)
    ? raw.chatIds.filter((chatId): chatId is string => typeof chatId === "string" && chatId.trim().length > 0)
    : [];
  return { mode, chatIds: Array.from(new Set(chatIds)) };
}

function resolveAvatarWritePath(dataDir: string, avatarPath: unknown) {
  if (typeof avatarPath !== "string" || !avatarPath.trim()) return null;
  const filename = avatarPath.split("?")[0]?.split("/").filter(Boolean).pop();
  if (!filename) return null;
  return assertInsideDir(dataPath(dataDir, "avatars"), dataPath(dataDir, "avatars", filename));
}

export function addLegacyProfileThemeSecurityWarning(data: Record<string, any>, warnings: ProfileImportWarning[]) {
  const activeThemes = Array.isArray(data.themes)
    ? data.themes.filter((theme: Record<string, unknown>) => isProfileImportActiveFlag(theme?.isActive)).length
    : 0;
  if (activeThemes === 0) return;
  addProfileImportSecurityWarnings(warnings, {
    connectionsQuarantined: 0,
    customToolsQuarantined: 0,
    mariInstructionsQuarantined: 0,
    personalExtensionsQuarantined: 0,
    customThemesQuarantined: activeThemes,
  });
}

export function previewLegacyProfileImportStats(
  data: Record<string, any>,
  warnings: ProfileImportWarning[],
): ProfileImportStats {
  addLegacyProfileThemeSecurityWarning(data, warnings);
  return {
    characters: Array.isArray(data.characters) ? data.characters.length : 0,
    personas: Array.isArray(data.personas) ? data.personas.length : 0,
    lorebooks: Array.isArray(data.lorebooks) ? data.lorebooks.length : 0,
    presets: Array.isArray(data.presets) ? data.presets.length : 0,
    agents: Array.isArray(data.agents) ? data.agents.length : 0,
    themes: Array.isArray(data.themes) ? data.themes.length : 0,
    files: 0,
  };
}

export function countLegacyProfileImportItems(data: Record<string, any>) {
  return ["characters", "personas", "lorebooks", "presets", "agents", "themes"].reduce((count, key) => {
    const value = data[key];
    return count + (Array.isArray(value) ? value.length : 0);
  }, 0);
}

/**
 * Imports a profile from before profile snapshots: each card, persona, lorebook, preset, agent and theme is added next
 * to what is here, and one that fails is skipped. Returns how many of each were added.
 */
export async function importLegacyProfile(
  db: DB,
  data: Record<string, any>,
  warnings: ProfileImportWarning[],
  totalItems: number,
  onProgress: ProfileImportProgressReporter | undefined,
  /** The "Tag imported" / "Tag source" checkboxes; left out, nothing is tagged. */
  importTags?: ImportTagOptions,
) {
  const chars = createCharactersStorage(db);
  const lbs = createLorebooksStorage(db);
  const presets = createPromptsStorage(db);
  const agents = createAgentsStorage(db);
  const themes = createThemesStorage(db);

  const stats = { characters: 0, personas: 0, lorebooks: 0, presets: 0, agents: 0, themes: 0 };
  addLegacyProfileThemeSecurityWarning(data, warnings);
  let completedItems = 0;
  const emitLegacyProgress = (phase: string, label: string) => {
    if (!onProgress) return;
    onProgress({
      phase,
      label,
      completedItems,
      totalItems,
      imported: { ...stats },
    });
  };

  // Import characters
  if (Array.isArray(data.characters)) {
    for (const c of data.characters) {
      try {
        emitLegacyProgress("characters", "Importing characters");
        const parsedCharData = typeof c.data === "string" ? JSON.parse(c.data) : c.data;
        const charData =
          parsedCharData && typeof parsedCharData === "object"
            ? { ...parsedCharData, tags: withImportTags(parseTagList(parsedCharData.tags), "backup", importTags) }
            : parsedCharData;
        const result = await chars.create(
          charData,
          c.avatarPath ?? undefined,
          normalizeTimestampOverrides({ createdAt: c.createdAt, updatedAt: c.updatedAt }),
          typeof c.comment === "string" ? c.comment : undefined,
        );
        // Restore avatar from base64 if provided
        if (c.avatarBase64 && result?.avatarPath) {
          const dataDir = getDataDir();
          const avatarDir = dataPath(dataDir, "avatars");
          await createAvatarsFolder(avatarDir);
          // The name comes from the backup, so it may replace an avatar already on this install.
          const avatarFile = resolveAvatarWritePath(dataDir, result.avatarPath);
          if (avatarFile) {
            await writeFileAtomic(avatarFile, Buffer.from(c.avatarBase64, "base64"));
          }
        }
        stats.characters++;
      } catch {
        /* skip failed entries */
      }
      completedItems++;
      emitLegacyProgress("characters", "Importing characters");
    }
  }

  // Import personas
  if (Array.isArray(data.personas)) {
    for (const p of data.personas) {
      try {
        emitLegacyProgress("personas", "Importing personas");
        const created = await chars.createPersona(
          personaWriteFromEncoded({
            name: p.name,
            description: p.description ?? "",
            comment: p.comment,
            creator: p.creator,
            personaVersion: p.personaVersion,
            versioningEnabled: p.versioningEnabled === false || p.versioningEnabled === "false" ? "false" : "true",
            creatorNotes: p.creatorNotes,
            phoneticName: typeof p.phoneticName === "string" ? p.phoneticName : "",
            cardFieldAlternatives:
              typeof p.cardFieldAlternatives === "string"
                ? p.cardFieldAlternatives
                : JSON.stringify(p.cardFieldAlternatives ?? []),
            summary: typeof p.summary === "string" ? p.summary : "",
            mes_example: typeof p.mes_example === "string" ? p.mes_example : "",
            personality: p.personality,
            backstory: p.backstory,
            appearance: p.appearance,
            publicFace: typeof p.publicFace === "string" ? p.publicFace : "",
            scenario: p.scenario,
            nameColor: p.nameColor,
            dialogueColor: p.dialogueColor,
            boxColor: p.boxColor,
            trackerCardColors:
              typeof p.trackerCardColors === "string"
                ? p.trackerCardColors
                : JSON.stringify(p.trackerCardColors ?? { mode: "chat" }),
            personaStats: p.personaStats,
            trackerCustomFieldDefaults:
              typeof p.trackerCustomFieldDefaults === "string" ? p.trackerCustomFieldDefaults : "",
            tags: JSON.stringify(withImportTags(parseTagList(p.tags), "backup", importTags)),
            savedStatusOptions:
              typeof p.savedStatusOptions === "string"
                ? p.savedStatusOptions
                : JSON.stringify(p.savedStatusOptions ?? []),
            nameAliases: JSON.stringify(normalizeNameAliases(p.nameAliases)),
            convoDisplayName: typeof p.convoDisplayName === "string" ? p.convoDisplayName : "",
            aboutMe: typeof p.aboutMe === "string" ? p.aboutMe : "",
            convoBehavior: typeof p.convoBehavior === "string" ? p.convoBehavior : "",
            avatarCrop: typeof p.avatarCrop === "string" ? p.avatarCrop : JSON.stringify(p.avatarCrop ?? null),
          }),
          { timestampOverrides: normalizeTimestampOverrides({ createdAt: p.createdAt, updatedAt: p.updatedAt }) },
        );
        stats.personas++;

        if (created && p.avatarBase64) {
          let avatarFile: string | null = null;
          try {
            const dataDir = getDataDir();
            const avatarDir = dataPath(dataDir, "avatars");
            await createAvatarsFolder(avatarDir);
            const avatarName = `persona-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.png`;
            const avatarPath = `avatars/${avatarName}`;
            avatarFile = resolveInside(avatarDir, avatarName);
            await writeAvatarFile(avatarFile, Buffer.from(p.avatarBase64, "base64"));
            const updated = await chars.updatePersona(created.id, { avatarPath }, { skipVersionSnapshot: true });
            if (!updated) throw new Error("Imported persona disappeared before its avatar could be attached");
          } catch (err) {
            if (avatarFile) {
              try {
                await removeAvatarFile(avatarFile);
              } catch (cleanupErr) {
                logger.warn(cleanupErr, "[backup] Failed to remove unattached legacy Persona avatar");
              }
            }
            logger.warn(err, "[backup] Skipped optional avatar restoration for imported Persona %s", created.id);
          }
        }
      } catch {
        /* skip */
      }
      completedItems++;
      emitLegacyProgress("personas", "Importing personas");
    }
  }

  // Import lorebooks + entries
  if (Array.isArray(data.lorebooks)) {
    for (const lb of data.lorebooks) {
      try {
        emitLegacyProgress("lorebooks", "Importing lorebooks");
        const created = await lbs.create(
          {
            name: lb.name,
            description: lb.description ?? "",
            tags: withImportTags(parseTagList(lb.tags), "backup", importTags),
            category: lb.category ?? "uncategorized",
            scanDepth: lb.scanDepth,
            tokenBudget: lb.tokenBudget,
            entryLimit: lb.entryLimit,
            recursiveScanning: lb.recursiveScanning,
            maxRecursionDepth: lb.maxRecursionDepth,
            excludeFromVectorization: lb.excludeFromVectorization ?? false,
            vectorQueryDepth: lb.vectorQueryDepth ?? 10,
            vectorIncludeAssistant: lb.vectorIncludeAssistant === true,
            vectorScoreThreshold: lb.vectorScoreThreshold ?? 0.3,
            vectorMaxResults: lb.vectorMaxResults ?? 10,
            enabled: lb.enabled ?? true,
            characterId: lb.characterId ?? null,
            characterIds: Array.isArray(lb.characterIds)
              ? lb.characterIds.filter((value: unknown): value is string => typeof value === "string")
              : typeof lb.characterId === "string"
                ? [lb.characterId]
                : [],
            personaId: lb.personaId ?? null,
            personaIds: Array.isArray(lb.personaIds)
              ? lb.personaIds.filter((value: unknown): value is string => typeof value === "string")
              : typeof lb.personaId === "string"
                ? [lb.personaId]
                : [],
            chatId: lb.chatId ?? null,
            isGlobal: lb.isGlobal ?? false,
            scope: normalizeLorebookScope(lb.scope),
            generatedBy: lb.generatedBy ?? null,
            sourceAgentId: lb.sourceAgentId ?? null,
          },
          normalizeTimestampOverrides({ createdAt: lb.createdAt, updatedAt: lb.updatedAt }),
        );
        const folderIdMap = new Map<string, string>();
        if (created && Array.isArray(lb.folders)) {
          // Pass 1: create all folders without parent references
          for (const folder of lb.folders) {
            const oldId = typeof folder.id === "string" ? folder.id : null;
            const createdFolder = (await lbs.createFolder((created as any).id, {
              name: folder.name ?? "Folder",
              enabled: folder.enabled === "true" || folder.enabled === true,
              parentFolderId: null,
              order: folder.order ?? 0,
            })) as { id?: string } | null;
            if (oldId && createdFolder?.id) folderIdMap.set(oldId, createdFolder.id);
          }
          // Pass 2: restore nesting using the fully-populated map (same
          // parent→child pattern as the preset group import below). lbs
          // writes through storage without the PATCH route's validation,
          // so each move is gated with canReparentFolder against a mirror
          // of the applied state — a malformed export cannot persist a
          // self-parent or cycle; an invalid link leaves that folder at root.
          const folderRows = Array.from(folderIdMap.values()).map((id) => ({
            id,
            lorebookId: (created as any).id as string,
            parentFolderId: null as string | null,
          }));
          const rowById = new Map(folderRows.map((row) => [row.id, row]));
          for (const folder of lb.folders) {
            const oldId = typeof folder.id === "string" ? folder.id : null;
            const oldParentId = typeof folder.parentFolderId === "string" ? folder.parentFolderId : null;
            if (!oldId || !oldParentId) continue;
            const newId = folderIdMap.get(oldId);
            const newParentId = folderIdMap.get(oldParentId);
            if (!newId || !newParentId) continue;
            const check = canReparentFolder(folderRows, newId, newParentId);
            if (!check.ok) {
              logger.warn(
                "[backup] Skipping invalid folder parent link in legacy import (folder %s): %s",
                oldId,
                check.reason,
              );
              continue;
            }
            try {
              await lbs.updateFolder(newId, { parentFolderId: newParentId }, (created as any).id);
              const row = rowById.get(newId);
              if (row) row.parentFolderId = newParentId;
            } catch (err) {
              logger.warn(err, "[backup] Failed to restore folder nesting during legacy import");
            }
          }
        }
        if (created && Array.isArray(lb.entries)) {
          for (const entry of lb.entries) {
            const folderId =
              typeof entry.folderId === "string" && folderIdMap.has(entry.folderId)
                ? folderIdMap.get(entry.folderId)
                : null;
            await lbs.createEntry({
              ...entry,
              lorebookId: (created as any).id,
              folderId,
              sourceAgentId: null,
              sourceMessageRefs: [],
            });
          }
        }
        stats.lorebooks++;
      } catch {
        /* skip */
      }
      completedItems++;
      emitLegacyProgress("lorebooks", "Importing lorebooks");
    }
  }

  // Import presets with full hierarchy (groups, sections, choice blocks)
  if (Array.isArray(data.presets)) {
    for (const p of data.presets) {
      try {
        emitLegacyProgress("presets", "Importing presets");
        const existing = await presets.getById(p.id);
        if (!existing) {
          const created = await presets.create(
            {
              // Its own name: where it came from is a tag ("Imported", "Backup"), not "(imported)".
              name: p.name,
              description: p.description ?? "",
              tags: withImportTags(parseTagList(p.tags), "backup", importTags),
              parameters:
                typeof p.parameters === "string" ? JSON.parse(p.parameters) : (p.parameters ?? p.generationParams),
              variableGroups:
                typeof p.variableGroups === "string" ? JSON.parse(p.variableGroups) : (p.variableGroups ?? []),
              variableValues:
                typeof p.variableValues === "string" ? JSON.parse(p.variableValues) : (p.variableValues ?? {}),
            },
            normalizeTimestampOverrides({ createdAt: p.createdAt, updatedAt: p.updatedAt }),
          );
          if (created) {
            const newPresetId = (created as any).id;
            // Map old group IDs → new group IDs for section groupId references
            const groupIdMap = new Map<string, string>();

            // Import groups — two passes to handle parent→child ordering
            if (Array.isArray(p.groups)) {
              // Pass 1: create all groups without parent references
              for (const g of p.groups) {
                try {
                  const newGroup = await presets.createGroup({
                    presetId: newPresetId,
                    name: g.name,
                    parentGroupId: null,
                    order: g.order ?? 100,
                    enabled: g.enabled === "true" || g.enabled === true,
                  });
                  if (newGroup) groupIdMap.set(g.id, (newGroup as any).id);
                } catch {
                  /* skip individual group */
                }
              }
              // Pass 2: fix parent references using the fully-populated map
              for (const g of p.groups) {
                if (g.parentGroupId && groupIdMap.has(g.id) && groupIdMap.has(g.parentGroupId)) {
                  try {
                    await presets.updateGroup(groupIdMap.get(g.id)!, {
                      parentGroupId: groupIdMap.get(g.parentGroupId)!,
                    });
                  } catch {
                    /* skip */
                  }
                }
              }
            }

            // Import sections
            if (Array.isArray(p.sections)) {
              for (const s of p.sections) {
                try {
                  await presets.createSection({
                    presetId: newPresetId,
                    identifier: s.identifier,
                    name: s.name,
                    content: s.content ?? "",
                    role: s.role ?? "system",
                    enabled: s.enabled === "true" || s.enabled === true,
                    isMarker: s.isMarker === "true" || s.isMarker === true,
                    groupId: s.groupId ? (groupIdMap.get(s.groupId) ?? null) : null,
                    markerConfig:
                      typeof s.markerConfig === "string" ? JSON.parse(s.markerConfig) : (s.markerConfig ?? null),
                    injectionPosition: s.injectionPosition ?? "ordered",
                    injectionDepth: s.injectionDepth ?? 0,
                    injectionOrder: s.injectionOrder ?? 100,
                    forbidOverrides: s.forbidOverrides === "true" || s.forbidOverrides === true,
                    skipWrap: s.skipWrap === "true" || s.skipWrap === true,
                  });
                } catch {
                  /* skip individual section */
                }
              }
            }

            // Import choice blocks
            if (Array.isArray(p.choices)) {
              for (const cb of p.choices) {
                try {
                  await presets.createChoiceBlock({
                    presetId: newPresetId,
                    variableName: cb.variableName,
                    question: cb.question,
                    options: typeof cb.options === "string" ? JSON.parse(cb.options) : (cb.options ?? []),
                    multiSelect: cb.multiSelect === "true" || cb.multiSelect === true,
                    separator: cb.separator ?? ", ",
                    randomPick: cb.randomPick === "true" || cb.randomPick === true,
                    displayMode: cb.displayMode === "buttons" || cb.displayMode === "listbox" ? cb.displayMode : "auto",
                    optionSort: cb.optionSort === "alphabetical" ? "alphabetical" : "manual",
                  });
                } catch {
                  /* skip individual choice block */
                }
              }
            }

            stats.presets++;
          }
        }
      } catch {
        /* skip */
      }
      completedItems++;
      emitLegacyProgress("presets", "Importing presets");
    }
  }

  // Import agent configs
  if (Array.isArray(data.agents)) {
    for (const a of data.agents) {
      try {
        emitLegacyProgress("agents", "Importing agents");
        // Only import if this agent type doesn't already exist
        const existing = await agents.getByType(a.type);
        if (!existing) {
          await agents.create({
            type: a.type,
            name: a.name,
            description: a.description ?? "",
            phase: a.phase,
            enabled: true,
            connectionId: a.connectionId ?? null,
            imagePath: a.imagePath ?? null,
            promptTemplate: a.promptTemplate ?? "",
            settings: typeof a.settings === "string" ? JSON.parse(a.settings) : (a.settings ?? {}),
          });
          stats.agents++;
        }
      } catch {
        /* skip */
      }
      completedItems++;
      emitLegacyProgress("agents", "Importing agents");
    }
  }

  // Import synced custom themes
  if (Array.isArray(data.themes)) {
    for (const theme of data.themes) {
      try {
        emitLegacyProgress("themes", "Importing themes");
        const duplicate = await themes.findDuplicate(theme.name ?? "", theme.css ?? "");
        const syncedTheme =
          duplicate ??
          (await themes.create({
            name: theme.name ?? "Imported theme",
            css: theme.css ?? "",
            installedAt: theme.installedAt,
          }));

        if (!duplicate && syncedTheme) {
          stats.themes++;
        }
      } catch {
        /* skip */
      }
      completedItems++;
      emitLegacyProgress("themes", "Importing themes");
    }
  }

  return stats;
}
