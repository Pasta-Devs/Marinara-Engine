// Routes: Chat settings profiles (legacy route/storage names use "chat preset")
import type { FastifyInstance } from "fastify";
import { toSafeExportName } from "../utils/security.js";
import {
  chatModeSchema,
  chatPlayerFields,
  createChatPresetSchema,
  updateChatPresetSchema,
  chatPresetSettingsSchema,
  omitChatMetadataLocalDestinations,
  type ChatMode,
  type ChatPresetSettings,
  type ExportEnvelope,
} from "@marinara-engine/shared";
import { logger } from "../lib/logger.js";
import { createChatPresetsStorage } from "../services/storage/chat-presets.storage.js";
import { createCharactersStorage } from "../services/storage/characters.storage.js";
import { createChatsStorage } from "../services/storage/chats.storage.js";
import { prepareChatIdentityChange } from "../services/chats/chat-card-setup.js";
import { catchUpWhenMemoryRecallTurnsOn } from "../services/chats/chat-memory-recall.js";
import { parseChatMetadata } from "../services/chats/chat-records.js";
import {
  maskChatMetadataSecrets,
  maskChatRowSecrets,
  resolveChatMetadataSecretPlaceholders,
} from "../utils/stored-secrets.js";
import { notFound } from "../utils/not-found.js";

type ChatPresetResponse = { settings: ChatPresetSettings };

/** A profile for a response: its saved DeepL key and Discord webhook show only as saved (the mask). */
function maskPresetSecrets<T extends ChatPresetResponse | null | undefined>(preset: T): T {
  if (!preset?.settings?.metadata) return preset;
  return { ...preset, settings: { ...preset.settings, metadata: maskChatMetadataSecrets(preset.settings.metadata) } };
}

/**
 * Settings sent by the browser carry the mask where a secret is saved. It keeps the value of the chat the snapshot
 * was taken from (`?fromChatId=`), else the profile's own; an empty string clears it and a new value replaces it.
 */
async function resolvePresetSecrets(
  settings: ChatPresetSettings,
  sources: Array<Record<string, unknown> | null | undefined>,
): Promise<ChatPresetSettings> {
  if (!settings?.metadata) return settings;
  const metadata = { ...(settings.metadata as Record<string, unknown>) };
  resolveChatMetadataSecretPlaceholders(metadata, ...sources);
  return { ...settings, metadata: metadata as ChatPresetSettings["metadata"] };
}

function parseMetadataRecord(raw: unknown): Record<string, unknown> | null {
  try {
    const parsed: unknown = typeof raw === "string" ? JSON.parse(raw) : raw;
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

interface ChatSettingsProfileExportPayload {
  name: string;
  mode: ChatMode | "visual_novel";
  settings: ChatPresetSettings;
}

/** Outside addresses and keys in a profile stay on this install: shared files neither carry nor bring them.
 * Persona and lorebook picks, and the preset variable choices keyed to a prompt preset id, are ids from this
 * install, so they stay too (released versions also refuse a file with presetVariables). */
function withoutLocalDestinations(settings: ChatPresetSettings): ChatPresetSettings {
  const { personaId: _personaId, lorebookIds: _lorebookIds, presetVariables: _presetVariables, ...shared } = settings;
  return shared.metadata ? { ...shared, metadata: omitChatMetadataLocalDestinations(shared.metadata) } : shared;
}

export async function chatPresetsRoutes(app: FastifyInstance) {
  const storage = createChatPresetsStorage(app.db);
  const chatsStorage = createChatsStorage(app.db);
  /** The stored metadata of the chat a settings snapshot was taken from, when the request names one. */
  const fromChatMetadata = async (req: { query: unknown }) => {
    const chatId = (req.query as { fromChatId?: unknown } | undefined)?.fromChatId;
    if (typeof chatId !== "string" || !chatId) return null;
    return parseMetadataRecord((await chatsStorage.getById(chatId))?.metadata);
  };

  // Make sure system defaults exist before serving any request.
  await storage.ensureDefaults();

  // List / Get

  app.get("/", async (req) => {
    const query = req.query as { mode?: string };
    if (query.mode) {
      const parsed = chatModeSchema.safeParse(query.mode);
      if (parsed.success) return (await storage.listByMode(parsed.data)).map(maskPresetSecrets);
    }
    return (await storage.list()).map(maskPresetSecrets);
  });

  app.get<{ Params: { mode: string } }>("/active/:mode", async (req, reply) => {
    const parsed = chatModeSchema.safeParse(req.params.mode);
    if (!parsed.success) return reply.status(400).send({ error: "Invalid chat mode" });
    return maskPresetSecrets((await storage.getActive(parsed.data)) ?? (await storage.getDefault(parsed.data)));
  });

  app.get<{ Params: { id: string } }>("/:id", async (req, reply) => {
    const preset = await storage.getById(req.params.id);
    if (!preset) return notFound(reply, "Settings profile not found");
    return maskPresetSecrets(preset);
  });

  // Create / Update

  app.post<{ Querystring: { fromChatId?: string } }>("/", async (req) => {
    const input = createChatPresetSchema.parse(req.body);
    const settings = await resolvePresetSecrets(input.settings as ChatPresetSettings, [await fromChatMetadata(req)]);
    return maskPresetSecrets(await storage.create({ ...input, settings }));
  });

  app.patch<{ Params: { id: string }; Querystring: { fromChatId?: string } }>("/:id", async (req, reply) => {
    const input = updateChatPresetSchema.parse(req.body);
    const existing = await storage.getById(req.params.id);
    if (!existing) return notFound(reply, "Settings profile not found");
    if (existing.isDefault && input.name !== undefined && input.name !== existing.name) {
      return reply.status(400).send({ error: "Cannot rename the Default settings profile" });
    }
    if (input.settings) {
      input.settings = await resolvePresetSecrets(input.settings as ChatPresetSettings, [
        await fromChatMetadata(req),
        existing.settings.metadata as Record<string, unknown> | undefined,
      ]);
    }
    const updated = await storage.update(req.params.id, input);
    return maskPresetSecrets(updated);
  });

  /** Save a settings snapshot into a profile (the "Save" button). */
  app.put<{ Params: { id: string }; Querystring: { fromChatId?: string } }>("/:id/settings", async (req, reply) => {
    const parsed = chatPresetSettingsSchema.parse(req.body ?? {});
    const existing = await storage.getById(req.params.id);
    if (!existing) return notFound(reply, "Settings profile not found");
    const input = await resolvePresetSecrets(parsed, [
      await fromChatMetadata(req),
      existing.settings.metadata as Record<string, unknown> | undefined,
    ]);
    const updated = await storage.saveSettings(req.params.id, input);
    if (!updated) return notFound(reply, "Settings profile not found");
    return maskPresetSecrets(updated);
  });

  /** Duplicate a profile (the "Save As" button). */
  app.post<{ Params: { id: string } }>("/:id/duplicate", async (req, reply) => {
    const body = (req.body ?? {}) as { name?: string };
    const duplicated = await storage.duplicate(req.params.id, body.name);
    if (!duplicated) return notFound(reply, "Settings profile not found");
    return maskPresetSecrets(duplicated);
  });

  /** Mark a profile as the active one for its mode. */
  app.post<{ Params: { id: string } }>("/:id/set-active", async (req, reply) => {
    const updated = await storage.setActive(req.params.id);
    if (!updated) return notFound(reply, "Settings profile not found");
    return maskPresetSecrets(updated);
  });

  /** Apply a profile's settings to an existing chat (replaces profile-controlled settings). */
  app.post<{ Params: { id: string; chatId: string } }>("/:id/apply/:chatId", async (req, reply) => {
    const [preset, chat] = await Promise.all([storage.getById(req.params.id), chatsStorage.getById(req.params.chatId)]);
    if (!preset || !chat) return notFound(reply, "Settings profile or chat not found");
    if (preset.mode !== chat.mode) {
      return reply.status(409).send({ error: "Settings profile mode does not match chat mode" });
    }
    const body = (req.body ?? {}) as {
      connectionId?: unknown;
      keepPersona?: unknown;
      keepModel?: unknown;
      keepPromptPreset?: unknown;
    };
    const connectionId =
      typeof body.connectionId === "string" ? body.connectionId : body.connectionId === null ? null : undefined;
    const keepPersona = body.keepPersona === true;
    // The profile's persona switches who the user plays the way Chat Settings does. applyToChat skips a card that
    // no longer exists (or, in a Game, one moved to Characters), so only a card it applies is a change. The card is
    // filed by its library, like applyToChat does (#10015).
    const personaId = keepPersona ? null : preset.settings.personaId;
    const profileCard = personaId ? await createCharactersStorage(app.db).getById(personaId) : null;
    const announceIdentityChange =
      profileCard && (chat.mode !== "game" || profileCard.library === "persona")
        ? await prepareChatIdentityChange(app.db, chat, chatPlayerFields(profileCard))
        : null;
    // The chats list's bulk apply keeps each chat's own Model and prompt preset unless asked to switch them (#10603).
    const updated = await storage.applyToChat(req.params.id, req.params.chatId, {
      connectionId,
      keepPersona,
      keepModel: body.keepModel === true,
      keepPromptPreset: body.keepPromptPreset === true,
    });
    if (!updated) return notFound(reply, "Settings profile or chat not found");
    catchUpWhenMemoryRecallTurnsOn(
      app.db,
      chatsStorage,
      chat,
      parseChatMetadata(chat.metadata),
      parseChatMetadata(updated.metadata),
    );
    await announceIdentityChange?.();
    return maskChatRowSecrets(updated);
  });

  /** After saving a profile, update the chat settings of the other chats that use it. */
  app.post<{ Params: { id: string } }>("/:id/apply-to-followers", async (req, reply) => {
    const preset = await storage.getById(req.params.id);
    if (!preset) return notFound(reply, "Settings profile not found");
    if (preset.isDefault) return reply.status(400).send({ error: "Cannot save into the Default settings profile" });
    const body = (req.body ?? {}) as { exceptChatId?: unknown };
    const { chatIds, failed } = await storage.applyToFollowers(
      preset.id,
      typeof body.exceptChatId === "string" ? body.exceptChatId : null,
    );
    logger.info("Updated %d chats that use settings profile %s (%d failed)", chatIds.length, preset.id, failed);
    return { updated: chatIds.length, chatIds, failed };
  });

  // Delete

  app.delete<{ Params: { id: string } }>("/:id", async (req, reply) => {
    const removed = await storage.remove(req.params.id);
    if (!removed) {
      const existing = await storage.getById(req.params.id);
      if (!existing) return notFound(reply, "Settings profile not found");
      return reply.status(400).send({ error: "Cannot delete the default settings profile" });
    }
    return reply.status(204).send();
  });

  // Export

  app.get<{ Params: { id: string } }>("/:id/export", async (req, reply) => {
    const preset = await storage.getById(req.params.id);
    if (!preset) return notFound(reply, "Settings profile not found");
    const payload: ChatSettingsProfileExportPayload = {
      name: preset.name,
      mode: preset.mode,
      settings: withoutLocalDestinations(preset.settings),
    };
    const envelope: ExportEnvelope<ChatSettingsProfileExportPayload> = {
      type: "marinara_chat_settings_profile",
      version: 1,
      exportedAt: new Date().toISOString(),
      data: payload,
    };
    return reply
      .header(
        "Content-Disposition",
        `attachment; filename="${encodeURIComponent(toSafeExportName(preset.name, "settings-profile"))}.marinara-settings-profile.json"`,
      )
      .header("Content-Type", "application/json")
      .send(envelope);
  });

  // Import

  app.post("/import", async (req, reply) => {
    const body = req.body as Partial<ExportEnvelope<ChatSettingsProfileExportPayload>> | null;
    if (
      !body ||
      (body.type !== "marinara_chat_settings_profile" && body.type !== "marinara_chat_preset") ||
      !body.data
    ) {
      return reply.status(400).send({ error: "Invalid settings profile file" });
    }
    const data = body.data;
    const modeParsed = chatModeSchema.safeParse(data.mode === "visual_novel" ? "roleplay" : data.mode);
    if (!modeParsed.success) return reply.status(400).send({ error: "Invalid chat mode in envelope" });
    if (typeof data.name !== "string" || !data.name.trim()) {
      return reply.status(400).send({ error: "Profile name is required" });
    }
    const settingsParsed = chatPresetSettingsSchema.safeParse(data.settings ?? {});
    if (!settingsParsed.success) {
      return reply.status(400).send({ error: "Invalid settings profile settings" });
    }
    const created = await storage.create({
      name: data.name.trim().slice(0, 120),
      mode: modeParsed.data,
      settings: withoutLocalDestinations(settingsParsed.data),
    });
    return maskPresetSecrets(created);
  });
}
