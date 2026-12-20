import { z } from "zod";
import { normalizeAdvancedMemorySettings, normalizeChatSummaryEntries } from "@marinara-engine/shared";
import type { DB } from "../db/connection.js";
import { advancedMemoryRecords } from "../db/schema/advanced-memory.js";
import { newId } from "../utils/id-generator.js";
import {
  advancedMemorySourceFingerprint,
  createAdvancedMemoryService,
  type AdvancedMemoryMessage,
} from "./advanced-memory.js";

const transferRecordSchema = z.object({
  valid: z.boolean(),
  sourceDigest: z.string(),
  record: z.object({
    id: z.string().min(1),
    sceneId: z.string().min(1),
    kind: z.enum(["scene", "continuity", "temporary", "excerpt", "recollection"]),
    status: z.enum(["open", "closed"]),
    startMessageId: z.string().min(1),
    endMessageId: z.string().min(1),
    messageIds: z.array(z.string().min(1)).min(1),
    audienceCharacterIds: z.array(z.string().min(1)),
    content: z.string(),
    title: z.string(),
    timeline: z.string().nullable(),
    enabled: z.boolean(),
    manualOverride: z.boolean(),
    sourceFingerprint: z.string(),
    dependencies: z.array(z.object({ id: z.string(), revision: z.string() })),
    createdAt: z.string(),
    updatedAt: z.string(),
  }),
});

/**
 * Keep explicit knowledge permissions, never turn an unavailable anchor into "from the beginning". `sourceCharacterIds`
 * maps the source chat's character ids to this chat's (an import on another install), before the roster decides.
 */
export function remapAdvancedMemoryMetadata(
  metadata: Record<string, unknown>,
  messageIds: ReadonlyMap<string, string>,
  characterIds: readonly string[],
  preserveKnowledgeConfirmation = false,
  sourceCharacterIds: ReadonlyMap<string, string> = new Map(),
): Record<string, unknown> {
  const result = { ...metadata };
  const character = (id: string) => sourceCharacterIds.get(id) ?? id;
  delete result.advancedMemoryState;
  delete result.advancedMemoryTransfer;
  if (metadata.advancedMemory) {
    const settings = normalizeAdvancedMemorySettings(metadata.advancedMemory);
    const knowledgeStarts: Record<string, string | null> = {};
    for (const [sourceId, anchor] of Object.entries(settings.knowledgeStarts)) {
      const characterId = character(sourceId);
      if (!characterIds.includes(characterId)) continue;
      if (anchor === null) knowledgeStarts[characterId] = null;
      else if (messageIds.has(anchor)) knowledgeStarts[characterId] = messageIds.get(anchor)!;
    }
    result.advancedMemory = {
      ...settings,
      knowledgeStarts,
      knowledgeConfirmed:
        preserveKnowledgeConfirmation &&
        settings.knowledgeConfirmed &&
        Object.entries(settings.knowledgeStarts).every(
          ([id, anchor]) => !characterIds.includes(character(id)) || anchor === null || messageIds.has(anchor),
        ),
      narratorCharacterId:
        settings.narratorCharacterId && characterIds.includes(character(settings.narratorCharacterId))
          ? character(settings.narratorCharacterId)
          : null,
    };
  }
  if (Array.isArray(metadata.advancedMemoryRosterChanges)) {
    result.advancedMemoryRosterChanges = metadata.advancedMemoryRosterChanges.flatMap((event) => {
      if (!event || typeof event !== "object") return [];
      const value = event as Record<string, unknown>;
      if (typeof value.characterId !== "string" || (value.action !== "joined" && value.action !== "left")) return [];
      if (
        value.afterMessageId !== null &&
        (typeof value.afterMessageId !== "string" || !messageIds.has(value.afterMessageId))
      )
        return [];
      return [
        {
          characterId: character(value.characterId),
          action: value.action,
          afterMessageId: typeof value.afterMessageId === "string" ? messageIds.get(value.afterMessageId)! : null,
        },
      ];
    });
  }
  return result;
}

/**
 * Copy only source-supported artifacts; a branch inside a scene retains an empty, open scaffold. `sourceMessages`
 * keep the source's own ids, which each record's digest was made from; `sourceCharacterIds` maps the source chat's
 * character ids to this chat's.
 */
export async function copyAdvancedMemoryRecords(input: {
  db: DB;
  chatId: string;
  records: unknown;
  sourceMessages: readonly AdvancedMemoryMessage[];
  messageIds: ReadonlyMap<string, string>;
  characterIds: readonly string[];
  sourceCharacterIds?: ReadonlyMap<string, string>;
  metadata: Record<string, unknown>;
  reopenSceneAtMessageId?: string;
}): Promise<Map<string, string>> {
  const sourceCharacterIds = input.sourceCharacterIds ?? new Map<string, string>();
  if (!Array.isArray(input.records)) return new Map();
  const sources = new Map(input.sourceMessages.map((message) => [message.id, message]));
  const summaryIds = new Set(normalizeChatSummaryEntries(input.metadata.summaryEntries).map((entry) => entry.id));
  const seenRecordIds = new Set<string>();
  const reopenedSceneIds = new Set(
    input.records.flatMap((value) => {
      const parsed = transferRecordSchema.safeParse(value);
      if (!parsed.success) return [];
      const { record } = parsed.data;
      return record.kind === "scene" &&
        record.id === record.sceneId &&
        input.reopenSceneAtMessageId &&
        record.messageIds.includes(input.reopenSceneAtMessageId)
        ? [record.sceneId]
        : [];
    }),
  );
  const candidates = input.records.flatMap((value) => {
    const parsed = transferRecordSchema.safeParse(value);
    if (!parsed.success) return [];
    const { record, sourceDigest, valid } = parsed.data;
    if (seenRecordIds.has(record.id)) return [];
    seenRecordIds.add(record.id);
    const audienceCharacterIds = record.audienceCharacterIds.map((id) => sourceCharacterIds.get(id) ?? id);
    if (audienceCharacterIds.some((id) => !input.characterIds.includes(id))) return [];
    const covered = record.messageIds.map((id) => sources.get(id));
    const verified =
      valid &&
      covered.every(Boolean) &&
      advancedMemorySourceFingerprint(covered as AdvancedMemoryMessage[]) === sourceDigest;
    const scaffold = record.kind === "scene" && record.id === record.sceneId && !record.content;
    const reopened = reopenedSceneIds.has(record.sceneId);
    if (reopened && !scaffold) return [];
    const retained = record.messageIds.filter((id) => input.messageIds.has(id));
    const complete =
      retained.length === record.messageIds.length &&
      input.messageIds.has(record.startMessageId) &&
      input.messageIds.has(record.endMessageId);
    if (!retained.length || (!complete && !scaffold)) return [];
    if (!verified && !record.manualOverride && record.enabled) return [];
    const start = input.messageIds.get(record.startMessageId) ?? input.messageIds.get(retained[0]!)!;
    const end = input.messageIds.get(record.endMessageId) ?? input.messageIds.get(retained.at(-1)!)!;
    const scenePrefix = /^(scene|continuity|temporary)-(.+)$/u.exec(record.sceneId);
    const sceneAnchor = scenePrefix ? input.messageIds.get(scenePrefix[2]!) : undefined;
    if (!sceneAnchor) return [];
    const sceneId = `${scenePrefix![1]}-${sceneAnchor}`;
    return [
      {
        oldId: record.id,
        record: {
          ...record,
          audienceCharacterIds,
          id: scaffold ? sceneId : newId(),
          sceneId,
          chatId: input.chatId,
          status: !complete || reopened ? ("open" as const) : record.status,
          timeline: complete ? record.timeline : null,
          startMessageId: start,
          endMessageId: end,
          messageIds: retained.map((id) => input.messageIds.get(id)!),
          enabled: record.enabled && verified,
        },
      },
    ];
  });
  let retained = candidates;
  // Missing dependencies can cascade after a mid-scene branch; never retain a digest of omitted future facts.
  for (;;) {
    const ids = new Set(retained.map((item) => item.oldId));
    const next = retained.filter(({ record }) =>
      record.dependencies.every((dependency) =>
        dependency.id.startsWith("record:")
          ? ids.has(dependency.id.slice(7))
          : dependency.id.startsWith("summary:")
            ? summaryIds.has(dependency.id.slice(8))
            : dependency.id === "boundary" && dependency.revision
              ? input.messageIds.has(dependency.revision)
              : true,
      ),
    );
    if (next.length === retained.length) break;
    retained = next;
  }
  const recordIds = new Map(retained.map((item) => [item.oldId, item.record.id]));
  for (const { record } of retained) {
    const dependencies = record.dependencies.map((dependency) => ({
      id: dependency.id.startsWith("record:") ? `record:${recordIds.get(dependency.id.slice(7))!}` : dependency.id,
      revision:
        dependency.id === "boundary" && dependency.revision
          ? input.messageIds.get(dependency.revision)!
          : dependency.revision,
    }));
    await input.db.insert(advancedMemoryRecords).values({
      ...record,
      messageIds: JSON.stringify(record.messageIds),
      audienceCharacterIds: JSON.stringify(record.audienceCharacterIds),
      dependencies: JSON.stringify(dependencies),
      enabled: record.enabled ? 1 : 0,
      manualOverride: record.manualOverride ? 1 : 0,
      embedding: null,
      embeddingSpaceId: null,
    });
  }
  if (retained.length)
    await createAdvancedMemoryService(input.db).refreshTransferredRecords(input.chatId, undefined, sourceCharacterIds);
  return recordIds;
}
