// ──────────────────────────────────────────────
// Routes: Prompts (Presets, Groups, Sections, Choices)
// ──────────────────────────────────────────────
import { applyChatModelOverride, readChatModelOverride } from "../services/generation/connection-resolution.js";
import type { FastifyInstance } from "fastify";
import { mkdir, readFile, unlink, writeFile } from "fs/promises";
import { extname, join } from "path";
import {
  createPromptPresetSchema,
  DEFAULT_GENERATION_PARAMS,
  updatePromptPresetSchema,
  createPromptSectionSchema,
  updatePromptSectionSchema,
  createPromptGroupSchema,
  updatePromptGroupSchema,
  createChoiceBlockSchema,
  updateChoiceBlockSchema,
  createFolderEntry,
  isStockMarinaraUniversalPreset,
  normalizeAdvancedMemorySettings,
  withoutPresetTokenLimits,
  type LorebookEntryTimingState,
} from "@marinara-engine/shared";
import type { ExportEnvelope } from "@marinara-engine/shared";
import { buildSillyTavernPreset } from "../services/prompt/st-preset-export.js";
import { linkedImpersonationPrompt } from "../services/import/st-prompt.importer.js";
import { createPromptsStorage } from "../services/storage/prompts.storage.js";
import { createRegexScriptsStorage } from "../services/storage/regex-scripts.storage.js";
import type { DB } from "../db/connection.js";
import { assemblePrompt, normalizeChatMacroVariables, type AssemblerInput } from "../services/prompt/index.js";
import { parsePresetParameters } from "../services/prompt/assembler.js";
import { parseStoredGenerationParameters } from "./generate/generate-route-utils.js";
import { resolveReasoningMacroValue } from "../services/generation/provider-generation-runtime.js";
import { cardPromptText, sendsPersonaPublicFace } from "../services/prompt/card-text.js";
import { resolveLorebookScopeExclusions } from "../services/lorebook/game-lorebook-scope.js";
import { hasCapabilityLorebookProvider } from "../services/capability-packages/capability-lorebook-claims.service.js";
import { capabilityPromptLocation } from "../services/generation/capability-prompt-runtime.js";
import { resolveOwnerSpatialProjection } from "../services/spatial-context/projection.js";
import { createChatsStorage } from "../services/storage/chats.storage.js";
import { createConnectionsStorage } from "../services/storage/connections.storage.js";
import { createCharactersStorage } from "../services/storage/characters.storage.js";
import { personaPromptFields, resolveChatUserIdentity } from "../services/chat-user-identity.js";
import { normalizeTimestampOverrides } from "../services/import/import-timestamps.js";
import AdmZip from "adm-zip";
import { DATA_DIR } from "../utils/data-dir.js";
import { extensionFromImageMime, isAllowedImageBuffer, resolveInside } from "../utils/security.js";
import { logger } from "../lib/logger.js";
import { forwardPromptPreview } from "./generate/prompt-preview.js";
import { notFound } from "../utils/not-found.js";
import { isStockPresetCustomized, restoreStockPresetDefaults } from "../db/seed.js";
import { registerLibraryTrashPurger } from "../services/storage/library-trash.js";

const PROMPT_IMAGES_DIR = join(DATA_DIR, "prompts", "images");
const PROMPT_IMAGE_URL_PREFIX = "/api/prompts/images/file/";
function parseImageUpload(image: string): { buffer: Buffer; hintedExt: string } {
  let base64 = image;
  let hintedExt = "png";
  if (base64.startsWith("data:")) {
    const match = base64.match(/^data:image\/([\w.+-]+);base64,/i);
    if (match?.[1]) {
      hintedExt = match[1].replace("+xml", "");
      base64 = base64.slice(base64.indexOf(",") + 1);
    }
  }
  return { buffer: Buffer.from(base64, "base64"), hintedExt };
}

function getSafePromptImagePath(filename: string): string | null {
  if (!filename || filename.includes("..") || filename.includes("/") || filename.includes("\\")) return null;
  try {
    return resolveInside(PROMPT_IMAGES_DIR, filename);
  } catch {
    return null;
  }
}

function getLocalPromptImagePath(imagePath: string | null): string | null {
  if (!imagePath?.startsWith(PROMPT_IMAGE_URL_PREFIX)) return null;
  return getSafePromptImagePath(imagePath.slice(PROMPT_IMAGE_URL_PREFIX.length));
}

async function removePromptImageIfUnreferenced(
  storage: ReturnType<typeof createPromptsStorage>,
  imagePath: string | null,
): Promise<void> {
  const filepath = getLocalPromptImagePath(imagePath);
  if (!filepath) return;

  // A preset in Recently deleted still owns its picture: Restore brings it back with it.
  const presets = [...(await storage.list()), ...(await storage.listTrashed())];
  if (presets.some((preset) => preset.imagePath === imagePath)) return;

  try {
    await unlink(filepath);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      logger.warn(error, "Could not remove unreferenced preset image %s", filepath);
    }
  }
}

/**
 * Puts the bundled version back in the built-in preset, keeping its id and default star, and drops its picture.
 * Answers the restored preset and the stored selections it moved to new option text (a RestoredStockPreset).
 */
export async function restoreStockPreset(db: DB, presetId: string) {
  const { preset: restored, choiceRemaps, discardedImagePath } = await restoreStockPresetDefaults(db, presetId);
  await removePromptImageIfUnreferenced(createPromptsStorage(db), discardedImagePath);
  return { ...restored, choiceRemaps };
}

function safeAsciiDownloadName(value: string): string {
  const cleaned = value
    .normalize("NFKD")
    .replace(/[^\x20-\x7E]/g, "")
    .replace(/["\\/:*?<>|]+/g, "_")
    .replace(/\s+/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_+|_+$/g, "");
  return cleaned || "preset";
}

function parseIdList(value: unknown): string[] {
  if (typeof value !== "string") return [];
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string") : [];
  } catch {
    return [];
  }
}

/** The regex scripts linked to a preset, ready to travel with it (ids and character links stay home). */
async function presetRegexScriptsForExport(regexStorage: ReturnType<typeof createRegexScriptsStorage>, id: string) {
  const scripts = await regexStorage.list();
  return scripts
    .filter((script) => parseIdList(script.targetPromptPresetIds).includes(id))
    .map((script) => ({
      name: script.name,
      enabled: script.enabled === "true",
      findRegex: script.findRegex,
      replaceString: script.replaceString,
      trimStrings: parseIdList(script.trimStrings),
      ...(script.trimScope ? { trimScope: script.trimScope } : {}),
      placement: parseIdList(script.placement),
      flags: script.flags,
      promptOnly: script.promptOnly === "true",
      ...(script.applyMode ? { applyMode: script.applyMode } : {}),
      order: script.order,
      minDepth: script.minDepth,
      maxDepth: script.maxDepth,
    }));
}

async function buildPresetExportEnvelope(
  storage: ReturnType<typeof createPromptsStorage>,
  id: string,
  regexStorage?: ReturnType<typeof createRegexScriptsStorage>,
) {
  const preset = await storage.getById(id);
  if (!preset) return null;
  const exportedPreset = { ...preset } as Record<string, unknown>;
  delete exportedPreset.systemKey;
  // The built-in preset has no generation parameters; other presets carry theirs without token limits.
  if (isStockMarinaraUniversalPreset(preset)) delete exportedPreset.parameters;
  else exportedPreset.parameters = withoutPresetTokenLimits(parseStoredGenerationParameters(preset.parameters) ?? {});
  const [sections, groups, choiceBlocks, regexScripts] = await Promise.all([
    storage.listSections(id),
    storage.listGroups(id),
    storage.listChoiceBlocksForPreset(id),
    regexStorage ? presetRegexScriptsForExport(regexStorage, id) : Promise.resolve([]),
  ]);
  const envelope: ExportEnvelope = {
    type: "marinara_preset",
    version: 1,
    exportedAt: new Date().toISOString(),
    data: {
      preset: exportedPreset,
      sections,
      groups,
      choiceBlocks,
      ...(regexScripts.length ? { regexScripts } : {}),
    },
  };
  return { preset, envelope };
}

export async function promptsRoutes(app: FastifyInstance) {
  const storage = createPromptsStorage(app.db);
  const regexStorage = createRegexScriptsStorage(app.db);

  // ═══════════════════════════════════════════
  //  Presets
  // ═══════════════════════════════════════════

  app.get("/", async () => {
    return storage.listWithTokenEstimates();
  });

  app.get("/default", async () => {
    return storage.getDefault();
  });

  app.get<{ Params: { filename: string } }>("/images/file/:filename", async (req, reply) => {
    const filepath = getSafePromptImagePath(req.params.filename);
    if (!filepath) return notFound(reply, "Image not found");

    let buffer: Buffer;
    try {
      buffer = await readFile(filepath);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") {
        return notFound(reply, "Image not found");
      }
      throw error;
    }
    const imageInfo = isAllowedImageBuffer(buffer, extname(req.params.filename));
    if (!imageInfo) return notFound(reply, "Image not found");

    return reply
      .header("Content-Type", imageInfo.mimeType)
      .header("Cache-Control", "public, max-age=31536000, immutable")
      .send(buffer);
  });

  app.get<{ Params: { id: string } }>("/:id", async (req, reply) => {
    const preset = await storage.getById(req.params.id);
    if (!preset) return notFound(reply, "Preset not found");
    return preset;
  });

  /** Get a full preset with all its sections, groups, and choice blocks. */
  app.get<{ Params: { id: string } }>("/:id/full", async (req, reply) => {
    const preset = await storage.getById(req.params.id);
    if (!preset) return notFound(reply, "Preset not found");
    const [sections, groups, choiceBlocks] = await Promise.all([
      storage.listSections(req.params.id),
      storage.listGroups(req.params.id),
      storage.listChoiceBlocksForPreset(req.params.id),
    ]);
    // Only the built-in preset has defaults; the editor offers Restore defaults once it differs from them.
    const stockCustomized = isStockMarinaraUniversalPreset(preset)
      ? await isStockPresetCustomized(app.db, preset.id)
      : undefined;
    return { preset, sections, groups, choiceBlocks, stockCustomized };
  });

  app.post("/", async (req) => {
    const input = createPromptPresetSchema.parse(req.body);
    const body = req.body as Record<string, unknown>;
    return storage.create(
      input,
      normalizeTimestampOverrides({
        createdAt: body.createdAt,
        updatedAt: body.updatedAt,
      }),
    );
  });

  app.patch<{ Params: { id: string } }>("/:id", async (req) => {
    const input = updatePromptPresetSchema.parse(req.body);
    return storage.update(req.params.id, input);
  });

  app.post<{ Params: { id: string } }>("/:id/image", async (req, reply) => {
    const preset = await storage.getById(req.params.id);
    if (!preset) return notFound(reply, "Preset not found");
    const body = req.body as { image?: string };
    if (!body.image) return reply.status(400).send({ error: "No image data provided" });

    const { buffer, hintedExt } = parseImageUpload(body.image);
    const imageInfo = isAllowedImageBuffer(buffer, `.${hintedExt}`);
    if (!imageInfo) return reply.status(400).send({ error: "Unsupported or invalid preset image" });

    const ext = extensionFromImageMime(imageInfo.mimeType);
    await mkdir(PROMPT_IMAGES_DIR, { recursive: true });
    const safeId = req.params.id.replace(/[^a-zA-Z0-9_-]/g, "-");
    const filename = `preset-${safeId}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const filepath = resolveInside(PROMPT_IMAGES_DIR, filename);
    await writeFile(filepath, buffer);

    const nextImagePath = `${PROMPT_IMAGE_URL_PREFIX}${filename}`;
    const updated = await storage.update(req.params.id, { imagePath: nextImagePath });
    if (!updated) {
      await removePromptImageIfUnreferenced(storage, nextImagePath);
      return notFound(reply, "Preset not found");
    }
    await removePromptImageIfUnreferenced(storage, preset.imagePath);
    return updated;
  });

  app.post<{ Params: { id: string } }>("/:id/restore-defaults", async (req, reply) => {
    const preset = await storage.getById(req.params.id);
    if (!preset) return notFound(reply, "Preset not found");
    if (!isStockMarinaraUniversalPreset(preset)) {
      return reply.status(409).send({ error: "Only the built-in preset has defaults to restore." });
    }
    return restoreStockPreset(app.db, preset.id);
  });

  app.delete<{ Params: { id: string } }>("/:id", async (req, reply) => {
    const preset = await storage.getById(req.params.id);
    // Deleting the built-in preset restores its defaults, so the chats that use it keep it.
    if (preset && isStockMarinaraUniversalPreset(preset)) return restoreStockPreset(app.db, preset.id);
    // Others go to Recently deleted with their sections and picture (QC panel 7 p2-01); chats keep pointing at them.
    await storage.trash(req.params.id);
    return reply.status(204).send();
  });

  registerLibraryTrashPurger(app.db, "preset", async (id) => {
    const preset = await storage.getByIdIncludingTrashed(id);
    if (!preset?.deletedAt) return false;
    await storage.remove(id);
    await removePromptImageIfUnreferenced(storage, preset.imagePath ?? null);
    return true;
  });

  app.post<{ Params: { id: string } }>("/:id/duplicate", async (req, reply) => {
    const result = await storage.duplicate(req.params.id);
    if (!result) return notFound(reply, "Preset not found");
    return result;
  });

  app.post<{ Params: { id: string } }>("/:id/set-default", async (req, reply) => {
    const existing = await storage.getById(req.params.id);
    if (!existing) return notFound(reply, "Preset not found");
    const updated = await storage.setDefault(req.params.id);
    return updated;
  });

  // ── Export ──

  app.get<{ Params: { id: string }; Querystring: { format?: string } }>("/:id/export", async (req, reply) => {
    if (req.query.format === "compatible") {
      // A SillyTavern chat-completion preset, with the preset's own regex scripts in it.
      const preset = await storage.getById(req.params.id);
      if (!preset) return notFound(reply, "Preset not found");
      const [sections, groups, choiceBlocks, regexScripts] = await Promise.all([
        storage.listSections(preset.id),
        storage.listGroups(preset.id),
        storage.listChoiceBlocksForPreset(preset.id),
        presetRegexScriptsForExport(regexStorage, preset.id),
      ]);
      const { file } = buildSillyTavernPreset({
        preset,
        sections,
        groups,
        choiceBlocks,
        regexScripts,
        impersonationPrompt: await linkedImpersonationPrompt(app.db, preset.sillyTavernExtras),
      });
      const name = preset.name || "preset";
      return reply
        .header(
          "Content-Disposition",
          `attachment; filename="${safeAsciiDownloadName(name)}.json"; filename*=UTF-8''${encodeURIComponent(`${name}.json`)}`,
        )
        .send(file);
    }
    const result = await buildPresetExportEnvelope(storage, req.params.id, regexStorage);
    if (!result) return notFound(reply, "Preset not found");
    const originalFilename = `${result.preset.name || "preset"}.marinara.json`;
    const fallbackFilename = `${safeAsciiDownloadName(result.preset.name || "preset")}.marinara.json`;
    return reply
      .header(
        "Content-Disposition",
        `attachment; filename="${fallbackFilename}"; filename*=UTF-8''${encodeURIComponent(originalFilename)}`,
      )
      .send(result.envelope);
  });

  app.post("/export-bulk", async (req, reply) => {
    const { ids } = req.body as { ids?: string[] };
    if (!Array.isArray(ids) || ids.length === 0) {
      return reply.status(400).send({ error: "ids array is required" });
    }

    const zip = new AdmZip();
    const usedSegments = new Set<string>();
    let exportedCount = 0;
    for (const id of ids) {
      const result = await buildPresetExportEnvelope(storage, id, regexStorage);
      if (!result) continue;
      const entry = createFolderEntry({
        folderName: "Presets",
        itemName: result.preset.name || `preset-${exportedCount + 1}`,
        itemKind: "marinara.preset",
        config: result.envelope,
        fallbackName: `preset-${exportedCount + 1}`,
        usedSegments,
      });
      zip.addFile(entry.path, Buffer.from(JSON.stringify(entry.manifest, null, 2), "utf-8"));
      exportedCount++;
    }

    if (exportedCount === 0) {
      return notFound(reply, "No presets found for the provided ids");
    }

    return reply
      .header("Content-Type", "application/zip")
      .header("Content-Disposition", 'attachment; filename="marinara-presets.zip"')
      .send(zip.toBuffer());
  });

  // ═══════════════════════════════════════════
  //  Groups
  // ═══════════════════════════════════════════

  app.get<{ Params: { id: string } }>("/:id/groups", async (req) => {
    return storage.listGroups(req.params.id);
  });

  app.post<{ Params: { id: string } }>("/:id/groups", async (req) => {
    const input = createPromptGroupSchema.parse({
      ...(req.body as Record<string, unknown>),
      presetId: req.params.id,
    });
    return storage.createGroup(input);
  });

  app.patch<{ Params: { presetId: string; groupId: string } }>("/:presetId/groups/:groupId", async (req, reply) => {
    const group = await storage.getGroup(req.params.groupId);
    if (!group || group.presetId !== req.params.presetId) {
      return notFound(reply, "Prompt group not found");
    }
    const input = updatePromptGroupSchema.parse(req.body);
    return storage.updateGroup(group.id, input);
  });

  app.delete<{ Params: { presetId: string; groupId: string } }>("/:presetId/groups/:groupId", async (req, reply) => {
    const group = await storage.getGroup(req.params.groupId);
    if (!group || group.presetId !== req.params.presetId) {
      return notFound(reply, "Prompt group not found");
    }
    await storage.removeGroup(group.id);
    return reply.status(204).send();
  });

  app.put<{ Params: { id: string } }>("/:id/groups/reorder", async (req, reply) => {
    const { groupIds } = req.body as { groupIds: string[] };
    const ownedGroupIds = new Set((await storage.listGroups(req.params.id)).map((group) => group.id));
    if (groupIds.some((groupId) => !ownedGroupIds.has(groupId))) {
      return reply.status(400).send({ error: "Prompt group does not belong to this preset" });
    }
    await storage.reorderGroups(req.params.id, groupIds);
    return { success: true };
  });

  // ═══════════════════════════════════════════
  //  Sections
  // ═══════════════════════════════════════════

  app.get<{ Params: { id: string } }>("/:id/sections", async (req) => {
    return storage.listSections(req.params.id);
  });

  app.post<{ Params: { id: string } }>("/:id/sections", async (req) => {
    const input = createPromptSectionSchema.parse({
      ...(req.body as Record<string, unknown>),
      presetId: req.params.id,
    });
    return storage.createSection(input);
  });

  app.patch<{ Params: { presetId: string; sectionId: string } }>(
    "/:presetId/sections/:sectionId",
    async (req, reply) => {
      const section = await storage.getSection(req.params.sectionId);
      if (!section || section.presetId !== req.params.presetId) {
        return notFound(reply, "Prompt section not found");
      }
      const input = updatePromptSectionSchema.parse(req.body);
      return storage.updateSection(section.id, input);
    },
  );

  app.delete<{ Params: { presetId: string; sectionId: string } }>(
    "/:presetId/sections/:sectionId",
    async (req, reply) => {
      const section = await storage.getSection(req.params.sectionId);
      if (!section || section.presetId !== req.params.presetId) {
        return notFound(reply, "Prompt section not found");
      }
      await storage.removeSection(section.id);
      return reply.status(204).send();
    },
  );

  app.put<{ Params: { id: string } }>("/:id/sections/reorder", async (req, reply) => {
    const { sectionIds } = req.body as { sectionIds: string[] };
    const ownedSectionIds = new Set((await storage.listSections(req.params.id)).map((section) => section.id));
    if (sectionIds.some((sectionId) => !ownedSectionIds.has(sectionId))) {
      return reply.status(400).send({ error: "Prompt section does not belong to this preset" });
    }
    await storage.reorderSections(req.params.id, sectionIds);
    return { success: true };
  });

  // ═══════════════════════════════════════════
  //  Preset Variables (Choice Blocks)
  // ═══════════════════════════════════════════

  app.get<{ Params: { presetId: string } }>("/:presetId/variables", async (req) => {
    return storage.listChoiceBlocksForPreset(req.params.presetId);
  });

  app.post<{ Params: { presetId: string } }>("/:presetId/variables", async (req) => {
    const input = createChoiceBlockSchema.parse({
      ...(req.body as Record<string, unknown>),
      presetId: req.params.presetId,
    });
    return storage.createChoiceBlock(input);
  });

  app.patch<{ Params: { presetId: string; variableId: string } }>(
    "/:presetId/variables/:variableId",
    async (req, reply) => {
      const variable = await storage.getChoiceBlock(req.params.variableId);
      if (!variable || variable.presetId !== req.params.presetId) {
        return notFound(reply, "Preset variable not found");
      }
      const input = updateChoiceBlockSchema.parse(req.body);
      return storage.updateChoiceBlock(variable.id, input);
    },
  );

  app.delete<{ Params: { presetId: string; variableId: string } }>(
    "/:presetId/variables/:variableId",
    async (req, reply) => {
      const variable = await storage.getChoiceBlock(req.params.variableId);
      if (!variable || variable.presetId !== req.params.presetId) {
        return notFound(reply, "Preset variable not found");
      }
      await storage.removeChoiceBlock(variable.id);
      return reply.status(204).send();
    },
  );

  app.put<{ Params: { presetId: string } }>("/:presetId/variables/reorder", async (req) => {
    const { variableIds } = req.body as { variableIds: string[] };
    await storage.reorderVariables(req.params.presetId, variableIds);
    return { success: true };
  });

  // ═══════════════════════════════════════════
  //  Prompt Preview (Assembled)
  // ═══════════════════════════════════════════

  /**
   * POST /:id/preview — Preview the assembled prompt for a given chat.
   * Body: { chatId: string, choices?: Record<string, string> }
   */
  app.post<{ Params: { id: string } }>("/:id/preview", async (req, reply) => {
    const { chatId, choices } = req.body as { chatId: string; choices?: Record<string, string> };
    const preset = await storage.getById(req.params.id);
    if (!preset) return notFound(reply, "Preset not found");

    const chats = createChatsStorage(app.db);
    const chat = await chats.getById(chatId);
    if (!chat) return notFound(reply, "Chat not found");

    const characterIds: string[] = JSON.parse(chat.characterIds as string);
    let lorebookCharacterIds = characterIds;
    const chatMessages = await chats.listMessages(chatId);
    let chatMeta: Record<string, unknown> = {};
    try {
      chatMeta =
        typeof chat.metadata === "string"
          ? JSON.parse(chat.metadata)
          : ((chat.metadata as Record<string, unknown>) ?? {});
    } catch {
      chatMeta = {};
    }
    if (chat.mode === "roleplay" && normalizeAdvancedMemorySettings(chatMeta.advancedMemory).enabled) {
      const preview = await forwardPromptPreview(app, req, { chatId, presetId: preset.id, presetChoices: choices });
      if (preview.statusCode >= 400) return reply.status(preview.statusCode).send(preview.body);
      const messages = preview.body.prompt?.messages ?? [];
      return {
        messages,
        parameters: preview.body.parameters ?? {},
        messageCount: messages.length,
        advancedMemory: preview.body.prompt?.advancedMemory,
      };
    }
    // Lorebook providers run inside this preview's scan, so their claims apply. Prompt-context contributors and the
    // claimed-book fallback don't run here (the advanced-memory branch above forwards to the dry run, which runs them),
    // so a book claimed by a package without a provider stays in the native scan instead of vanishing.
    const ownerSpatialProjection = await resolveOwnerSpatialProjection(chatId, {}, chatMeta);
    const lorebookScopeExclusions = resolveLorebookScopeExclusions(chat.mode, chatMeta, {
      chatId,
      currentLocation: capabilityPromptLocation(ownerSpatialProjection, chat.mode),
    });
    // One selection for both exclusion and dispatch: a provider registered after this point isn't in the list, so
    // the scan neither runs it nor loses the book from the native scan it was never excluded from.
    const providerClaims = lorebookScopeExclusions.claims.filter((claim) =>
      hasCapabilityLorebookProvider(claim.packageId),
    );
    const previewExcludedLorebookIds = [
      ...new Set([
        ...lorebookScopeExclusions.unclaimedExcludedLorebookIds,
        ...providerClaims.flatMap((claim) => claim.lorebookIds),
      ]),
    ];
    const capabilityLorebookContext = lorebookScopeExclusions.capabilityProvider && {
      ...lorebookScopeExclusions.capabilityProvider,
      claims: providerClaims,
      claimsAreProviders: true,
    };
    const mappedMessages = chatMessages.map((m: any) => ({
      role: m.role === "narrator" ? ("system" as const) : (m.role as "user" | "assistant" | "system"),
      content: m.content as string,
    }));

    // Resolve persona
    const charStorage = createCharactersStorage(app.db);
    let personaId: string | null = null;
    let personaName = "User";
    let personaDescription = "";
    let personaFields: {
      example?: string;
      phoneticName?: string;
      personality?: string;
      scenario?: string;
      backstory?: string;
      appearance?: string;
      publicFace?: string;
      outfit?: string;
      currentWardrobe?: string;
      wardrobeTriggers?: string;
    } = {};
    // Get active persona
    const activePersona = await resolveChatUserIdentity(charStorage, chat);
    if (activePersona) {
      // A character-backed identity must stay in character scope so lorebook
      // and macro processing does not treat it as a persona record. [PR #5583]
      if (activePersona.source === "character") {
        if (!lorebookCharacterIds.includes(activePersona.id)) {
          lorebookCharacterIds = [...lorebookCharacterIds, activePersona.id];
        }
      } else {
        personaId = activePersona.id;
      }
      personaName = activePersona.name;
      personaDescription = cardPromptText(activePersona.description);
      personaFields = personaPromptFields(activePersona);
    }

    const [sections, groups, choiceBlocks] = await Promise.all([
      storage.listSections(req.params.id),
      storage.listGroups(req.params.id),
      storage.listChoiceBlocksForPreset(req.params.id),
    ]);

    const connections = createConnectionsStorage(app.db);
    const stored = chat.connectionId ? await connections.getById(chat.connectionId) : await connections.getDefault();
    // A preview shows what generation sends: the chat's catalog pick on its own Model.
    const connection = stored ? applyChatModelOverride(stored, readChatModelOverride(chat)) : null;
    const assemblerInput: AssemblerInput = {
      db: app.db,
      model: connection?.model,
      reasoning: connection
        ? resolveReasoningMacroValue({
            connection,
            chatMode: chat.mode,
            isSceneChat: chatMeta.sceneStatus === "active",
            chatParameters: chatMeta.chatParameters,
            baseReasoningEffort: isStockMarinaraUniversalPreset(preset)
              ? DEFAULT_GENERATION_PARAMS.reasoningEffort
              : (parsePresetParameters(preset.parameters).reasoningEffort ?? null),
          })
        : undefined,
      preset: preset as any,
      sections: sections as any,
      groups: groups as any,
      choiceBlocks: choiceBlocks as any,
      chatChoices: choices ?? {},
      // Chat variables win over built-in macros of the same name, as in generation.
      localVariables: normalizeChatMacroVariables(chatMeta.macroVariables),
      chatId,
      characterIds,
      lorebookCharacterIds,
      personaId,
      personaName,
      personaDescription,
      personaFields,
      sendPersonaPublicFace: sendsPersonaPublicFace(chat.mode, chatMeta, { impersonate: false }),
      chatMessages: mappedMessages,
      activeLorebookIds: Array.isArray(chatMeta.activeLorebookIds) ? (chatMeta.activeLorebookIds as string[]) : [],
      excludedLorebookIds: previewExcludedLorebookIds,
      excludedLorebookSourceAgentIds: lorebookScopeExclusions.excludedSourceAgentIds,
      capabilityLorebookContext,
      chatEmbedding: null,
      entryStateOverrides:
        (chatMeta.entryStateOverrides ?? chatMeta.lorebookEntryStateOverrides) &&
        typeof (chatMeta.entryStateOverrides ?? chatMeta.lorebookEntryStateOverrides) === "object"
          ? ((chatMeta.entryStateOverrides ?? chatMeta.lorebookEntryStateOverrides) as Record<
              string,
              { ephemeral?: number | null; enabled?: boolean }
            >)
          : undefined,
      entryTimingStates:
        (chatMeta.entryTimingStates ?? chatMeta.lorebookEntryTimingStates) &&
        typeof (chatMeta.entryTimingStates ?? chatMeta.lorebookEntryTimingStates) === "object"
          ? ((chatMeta.entryTimingStates ?? chatMeta.lorebookEntryTimingStates) as Record<
              string,
              LorebookEntryTimingState
            >)
          : undefined,
      lorebookTokenBudget: typeof chatMeta.lorebookTokenBudget === "number" ? chatMeta.lorebookTokenBudget : undefined,
      generationTriggers: Array.isArray(chatMeta.generationTriggers)
        ? (chatMeta.generationTriggers as string[])
        : undefined,
      previewOnly: true,
    };

    const result = await assemblePrompt(assemblerInput);
    return {
      messages: result.messages,
      parameters: result.parameters,
      messageCount: result.messages.length,
    };
  });
}
