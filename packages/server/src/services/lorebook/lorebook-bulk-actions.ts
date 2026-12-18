import type { DB } from "../../db/connection.js";
import { eq } from "../../db/file-query.js";
import { lorebookEntries } from "../../db/schema/index.js";
import { type CreateLorebookEntryInput, type LorebookEntry } from "@marinara-engine/shared";
import { type SetLorebooksEnabledResult } from "@marinara-engine/shared";
import { createLorebooksStorage } from "../storage/lorebooks.storage.js";
import { createChatsStorage } from "../storage/chats.storage.js";
import { syncCharacterBookFromLorebook } from "./character-book-sync.js";

export type EntryTransferOperation = "copy" | "move";

function buildTransferredEntryInput(
  entry: LorebookEntry,
  targetLorebookId: string,
  order: number,
): CreateLorebookEntryInput {
  return {
    lorebookId: targetLorebookId,
    name: entry.name,
    content: entry.content,
    images: entry.images ?? [],
    description: entry.description,
    keys: entry.keys,
    secondaryKeys: entry.secondaryKeys,
    enabled: entry.enabled,
    constant: entry.constant,
    selective: entry.selective,
    selectiveLogic: entry.selectiveLogic,
    probability: entry.probability,
    scanDepth: entry.scanDepth,
    matchWholeWords: entry.matchWholeWords,
    caseSensitive: entry.caseSensitive,
    useRegex: entry.useRegex,
    characterFilterMode: entry.characterFilterMode,
    characterFilterIds: entry.characterFilterIds,
    characterTagFilterMode: entry.characterTagFilterMode,
    characterTagFilters: entry.characterTagFilters,
    generationTriggerFilterMode: entry.generationTriggerFilterMode,
    generationTriggerFilters: entry.generationTriggerFilters,
    additionalMatchingSources: entry.additionalMatchingSources,
    position: entry.position,
    outletName: entry.outletName,
    depth: entry.depth,
    order,
    role: entry.role,
    sticky: entry.sticky,
    cooldown: entry.cooldown,
    delay: entry.delay,
    ephemeral: entry.ephemeral,
    group: entry.group,
    groupWeight: entry.groupWeight,
    folderId: null,
    preventRecursion: entry.preventRecursion,
    excludeRecursion: entry.excludeRecursion,
    delayUntilRecursion: entry.delayUntilRecursion,
    excludeFromVectorization: entry.excludeFromVectorization,
    locked: entry.locked,
    tag: entry.tag,
    relationships: entry.relationships,
    dynamicState: entry.dynamicState,
    activationConditions: entry.activationConditions,
    schedule: entry.schedule,
    decisionStatement: entry.decisionStatement,
    decisionMode: entry.decisionMode,
  };
}

/** Turns many lorebooks on or off in one transaction, reporting which changed, were already so or are missing. */
export async function setLorebooksEnabled(db: DB, ids: string[], enabled: boolean) {
  return db.transaction(async (tx) => {
    const storage = createLorebooksStorage(tx);
    const result: SetLorebooksEnabledResult = { changedIds: [], unchangedIds: [], missingIds: [] };
    for (const id of ids) {
      const lorebook = await storage.getById(id);
      if (!lorebook) {
        result.missingIds.push(id);
        continue;
      }
      if (lorebook.enabled === enabled) {
        result.unchangedIds.push(id);
        continue;
      }
      const updated = await storage.update(id, { enabled });
      if (!updated) {
        result.missingIds.push(id);
        continue;
      }
      await syncCharacterBookFromLorebook(tx, id, { throwOnError: true });
      result.changedIds.push(id);
    }
    return result;
  });
}

export type LorebookEntryTransferOutcome =
  | {
      ok: true;
      result: {
        operation: EntryTransferOperation;
        sourceLorebookId: string;
        targetLorebookId: string;
        requested: number;
        transferred: number;
        created: LorebookEntry[];
      };
    }
  | { ok: false; status: 404; error: string };

/** Copies or moves entries into another lorebook, after the entries already in it, and syncs both books' cards. */
export async function transferLorebookEntries(
  db: DB,
  sourceLorebookId: string,
  entryIds: string[],
  targetLorebookId: string,
  operation: EntryTransferOperation,
): Promise<LorebookEntryTransferOutcome> {
  const storage = createLorebooksStorage(db);
  const sourceLorebook = await storage.getById(sourceLorebookId);
  if (!sourceLorebook) return { ok: false, status: 404, error: "Source lorebook not found" };
  const targetLorebook = await storage.getById(targetLorebookId);
  if (!targetLorebook) return { ok: false, status: 404, error: "Target lorebook not found" };

  const sourceEntries: LorebookEntry[] = [];
  for (const entryId of entryIds) {
    const entry = (await storage.getEntry(entryId)) as LorebookEntry | null;
    if (entry?.lorebookId === sourceLorebookId) sourceEntries.push(entry);
  }
  if (sourceEntries.length === 0) {
    return { ok: false, status: 404, error: "No matching entries found in the source lorebook" };
  }

  const created: LorebookEntry[] = [];
  const transfer = async (tx: DB) => {
    const transactionalStorage = createLorebooksStorage(tx);
    // Read again after admission: queued edits must not be replaced by stale copies.
    sourceEntries.length = 0;
    for (const entryId of entryIds) {
      const entry = (await transactionalStorage.getEntry(entryId)) as LorebookEntry | null;
      if (entry?.lorebookId === sourceLorebookId) sourceEntries.push(entry);
    }
    if (!sourceEntries.length || !(await transactionalStorage.getById(targetLorebookId))) {
      throw Object.assign(new Error("Source entries or target lorebook no longer exist"), { statusCode: 409 });
    }
    const targetEntries = (await transactionalStorage.listEntries(targetLorebookId)) as LorebookEntry[];
    const maxTargetOrder = targetEntries.reduce((max, entry) => Math.max(max, entry.order ?? 0), 0);
    for (const [index, entry] of sourceEntries.entries()) {
      const transferred = (await transactionalStorage.createEntry(
        buildTransferredEntryInput(entry, targetLorebookId, maxTargetOrder + (index + 1) * 10),
      )) as LorebookEntry | null;
      if (!transferred) throw new Error("Failed to create transferred lorebook entry");
      created.push(transferred);
    }
    if (operation === "move") {
      for (const entry of sourceEntries) {
        await tx.delete(lorebookEntries).where(eq(lorebookEntries.id, entry.id));
      }
      await syncCharacterBookFromLorebook(tx, sourceLorebookId, { throwOnError: true });
    }
    await syncCharacterBookFromLorebook(tx, targetLorebookId, { throwOnError: true });
    return operation === "move" ? sourceEntries.map((entry) => entry.id) : [];
  };
  if (operation === "move") {
    // Acquire chat metadata queues BEFORE the transaction, matching ordinary deletion.
    // Copies, removals and reference cleanup roll back together on any failure.
    await createChatsStorage(db).pruneLorebookChatMetadata(transfer);
  } else {
    await db.transaction(transfer);
  }

  return {
    ok: true,
    result: {
      operation,
      sourceLorebookId,
      targetLorebookId,
      requested: entryIds.length,
      transferred: sourceEntries.length,
      created,
    },
  };
}
