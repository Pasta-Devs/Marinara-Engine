// Professor Mari's Home threads: internal conversation chats the chat list hides, one of them active at a time.
import { logger } from "../../lib/logger.js";
import { getMariDbService } from "../mari-db/mari-db.service.js";
import { deletePendingForChat } from "./workspace-pending-store.js";
import { PROFESSOR_MARI_ID } from "@marinara-engine/shared";
import { ChatRequestError } from "../chats/chat-request-error.js";
import type { DB } from "../../db/connection.js";
import {
  parseChatMetadata,
  normalizeChatForResponse,
  resolveChatCharacterIds,
  type ChatsStorage,
} from "../chats/chat-records.js";

const PROFESSOR_MARI_INTERNAL_CHAT_MARKER = "professor-mari";

export function isHomeProfessorMariChat(chat: { metadata?: unknown }) {
  return parseChatMetadata(chat.metadata).internalAssistant === PROFESSOR_MARI_INTERNAL_CHAT_MARKER;
}

function isActiveHomeProfessorMariChat(chat: { metadata?: unknown }) {
  const metadata = parseChatMetadata(chat.metadata);
  return (
    metadata.internalAssistant === PROFESSOR_MARI_INTERNAL_CHAT_MARKER &&
    metadata.professorMariArchived !== true &&
    metadata.professorMariActive !== false
  );
}

function sortProfessorMariChats<T extends { updatedAt?: string | null; createdAt?: string | null }>(items: T[]) {
  return [...items].sort((a, b) => {
    const left = Date.parse(a.updatedAt ?? a.createdAt ?? "") || 0;
    const right = Date.parse(b.updatedAt ?? b.createdAt ?? "") || 0;
    return right - left;
  });
}

function formatProfessorMariStashName(date = new Date()) {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  const hh = String(date.getHours()).padStart(2, "0");
  const min = String(date.getMinutes()).padStart(2, "0");
  return `Chat from ${yyyy}-${mm}-${dd} ${hh}:${min}`;
}

export function hasProfessorMariCharacter(chat: { characterIds?: unknown }) {
  return resolveChatCharacterIds(chat.characterIds).includes(PROFESSOR_MARI_ID);
}

export function shouldHideProfessorMariChat(chat: { metadata?: unknown }) {
  return isHomeProfessorMariChat(chat);
}

export type ProfessorMariRestartQuery = {
  connectionId?: string;
  personaId?: string;
  contextKey?: string;
  contextLabel?: string;
  name?: string;
};

export async function listProfessorMariChats(storage: ChatsStorage) {
  const allChats = sortProfessorMariChats((await storage.list()).filter(isHomeProfessorMariChat));
  return Promise.all(
    allChats.map(async (chat) => {
      const metadata = parseChatMetadata(chat.metadata);
      return normalizeChatForResponse({
        ...chat,
        metadata,
        messageCount: await storage.countMessages(chat.id),
      });
    }),
  );
}

export async function openProfessorMariChat(
  storage: ChatsStorage,
  query: { connectionId?: string; personaId?: string },
) {
  const professorChats = sortProfessorMariChats((await storage.list()).filter(isHomeProfessorMariChat));
  const existing = professorChats.find(isActiveHomeProfessorMariChat) ?? professorChats[0] ?? null;
  const hasConnectionOverride = "connectionId" in query;
  const hasPersonaOverride = "personaId" in query;
  const connectionId = typeof query.connectionId === "string" && query.connectionId ? query.connectionId : null;
  const personaId = typeof query.personaId === "string" && query.personaId ? query.personaId : null;

  if (existing) {
    const nextConnectionId = hasConnectionOverride ? connectionId : (existing.connectionId ?? null);
    const nextPersonaId = hasPersonaOverride ? personaId : (existing.personaId ?? null);
    await storage.update(existing.id, {
      characterIds: [PROFESSOR_MARI_ID],
      connectionId: nextConnectionId,
      personaId: nextPersonaId,
      promptPresetId: null,
    });
    const updated = await storage.patchMetadata(existing.id, {
      internalAssistant: PROFESSOR_MARI_INTERNAL_CHAT_MARKER,
      professorMariActive: true,
      professorMariArchived: false,
      enableAgents: false,
      autonomousMessages: false,
      characterExchanges: false,
      tags: ["internal"],
    });
    return normalizeChatForResponse(updated ?? existing);
  }

  const created = await storage.create({
    name: "Professor Mari",
    mode: "conversation",
    characterIds: [PROFESSOR_MARI_ID],
    groupId: null,
    personaId,
    promptPresetId: null,
    connectionId,
  });
  if (!created) return created;
  const updated = await storage.patchMetadata(created.id, {
    internalAssistant: PROFESSOR_MARI_INTERNAL_CHAT_MARKER,
    professorMariActive: true,
    professorMariArchived: false,
    enableAgents: false,
    autonomousMessages: false,
    characterExchanges: false,
    tags: ["internal"],
  });
  return normalizeChatForResponse(updated ?? created);
}

export async function restartProfessorMariChat(storage: ChatsStorage, query: ProfessorMariRestartQuery) {
  // The screen the new thread is about, so the next door from there continues it.
  const contextKey = typeof query.contextKey === "string" ? query.contextKey.trim().slice(0, 300) : "";
  // Quick answer hand-off: the new thread is named after the question it starts with.
  const name = typeof query.name === "string" ? query.name.trim().slice(0, 120) : "";
  const contextLabel = typeof query.contextLabel === "string" ? query.contextLabel.trim().slice(0, 120) : "";
  const professorChats = sortProfessorMariChats((await storage.list()).filter(isHomeProfessorMariChat));
  const active = professorChats.find(isActiveHomeProfessorMariChat) ?? professorChats[0] ?? null;
  const connectionId =
    typeof query.connectionId === "string" && query.connectionId ? query.connectionId : (active?.connectionId ?? null);
  const personaId =
    typeof query.personaId === "string" && query.personaId ? query.personaId : (active?.personaId ?? null);

  const activeMessageCount = active ? await storage.countMessages(active.id) : 0;
  // An empty thread about nothing yet (the one opening her made) becomes the new one,
  // instead of leaving an empty "general" thread behind in her Chats list.
  if (active && activeMessageCount === 0 && !parseChatMetadata(active.metadata).mariContextKey) {
    await storage.update(active.id, { connectionId, personaId, ...(name ? { name } : {}) });
    const reused = await storage.patchMetadata(active.id, {
      internalAssistant: PROFESSOR_MARI_INTERNAL_CHAT_MARKER,
      professorMariActive: true,
      professorMariArchived: false,
      mariContextKey: contextKey || null,
      mariContextLabel: contextKey ? contextLabel || null : null,
    });
    return normalizeChatForResponse(reused ?? active);
  }
  if (active && activeMessageCount > 0) {
    const metadata = parseChatMetadata(active.metadata);
    const currentName = typeof active.name === "string" && active.name.trim() ? active.name.trim() : "";
    const shouldRename = currentName === "Professor Mari";
    await storage.update(active.id, {
      name: shouldRename ? formatProfessorMariStashName() : active.name,
      characterIds: [PROFESSOR_MARI_ID],
      connectionId: active.connectionId ?? null,
      personaId: active.personaId ?? null,
      promptPresetId: null,
    });
    await storage.patchMetadata(active.id, {
      ...metadata,
      internalAssistant: PROFESSOR_MARI_INTERNAL_CHAT_MARKER,
      professorMariActive: false,
      professorMariArchived: true,
      enableAgents: false,
      autonomousMessages: false,
      characterExchanges: false,
      tags: ["internal"],
    });
  } else if (active) {
    await storage.patchMetadata(active.id, {
      internalAssistant: PROFESSOR_MARI_INTERNAL_CHAT_MARKER,
      professorMariActive: false,
      professorMariArchived: true,
    });
  }

  const created = await storage.create({
    name: name || "Professor Mari",
    mode: "conversation",
    characterIds: [PROFESSOR_MARI_ID],
    groupId: null,
    personaId,
    promptPresetId: null,
    connectionId,
  });
  if (!created) return created;
  const updated = await storage.patchMetadata(created.id, {
    internalAssistant: PROFESSOR_MARI_INTERNAL_CHAT_MARKER,
    professorMariActive: true,
    professorMariArchived: false,
    enableAgents: false,
    autonomousMessages: false,
    characterExchanges: false,
    tags: ["internal"],
    mariContextKey: contextKey || null,
    mariContextLabel: contextKey ? contextLabel || null : null,
  });
  return normalizeChatForResponse(updated ?? created);
}

export async function activateProfessorMariChat(storage: ChatsStorage, chatId: string) {
  const professorChats = (await storage.list()).filter(isHomeProfessorMariChat);
  const target = professorChats.find((chat) => chat.id === chatId);
  if (!target) throw new ChatRequestError(404, { error: "Professor Mari chat not found" });

  for (const chat of professorChats) {
    await storage.patchMetadata(chat.id, {
      internalAssistant: PROFESSOR_MARI_INTERNAL_CHAT_MARKER,
      professorMariActive: chat.id === target.id,
      professorMariArchived: chat.id === target.id ? false : true,
      enableAgents: false,
      autonomousMessages: false,
      characterExchanges: false,
      tags: ["internal"],
    });
  }
  const updated = await storage.update(target.id, {
    characterIds: [PROFESSOR_MARI_ID],
    promptPresetId: null,
  });
  return normalizeChatForResponse(updated ?? target);
}

export async function renameProfessorMariChat(
  storage: ChatsStorage,
  chatId: string,
  body: { name?: unknown } | undefined,
) {
  const target = (await storage.list()).find((chat) => chat.id === chatId && isHomeProfessorMariChat(chat));
  if (!target) throw new ChatRequestError(404, { error: "Professor Mari chat not found" });
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  if (!name) throw new ChatRequestError(400, { error: "Name is required" });
  const updated = await storage.update(target.id, { name });
  return normalizeChatForResponse(updated ?? target);
}

export async function deleteProfessorMariChat(db: DB, storage: ChatsStorage, chatId: string) {
  const professorChats = (await storage.list()).filter(isHomeProfessorMariChat);
  const target = professorChats.find((chat) => chat.id === chatId);
  if (!target) throw new ChatRequestError(404, { error: "Professor Mari chat not found" });
  const wasActive = isActiveHomeProfessorMariChat(target);
  await storage.remove(target.id);
  // #6842: the chat's Keep/Restore cards go with it. Its changes stay applied.
  await getMariDbService(db).keepReviewsForChat(target.id);
  // Messages queued for her in this chat go too. Best effort: a leftover file never fails the delete.
  await deletePendingForChat(target.id).catch((err) =>
    logger.warn(err, "[professor-mari] Could not delete the queued messages for chat %s", target.id),
  );
  if (wasActive) {
    const remaining = sortProfessorMariChats((await storage.list()).filter(isHomeProfessorMariChat));
    const next = remaining[0];
    if (next) {
      await storage.patchMetadata(next.id, {
        internalAssistant: PROFESSOR_MARI_INTERNAL_CHAT_MARKER,
        professorMariActive: true,
        professorMariArchived: false,
      });
    }
  }
}
