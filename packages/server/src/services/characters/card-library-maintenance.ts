// Library maintenance (#10605, moved out of routes/characters.routes.ts): the duplicate finder's suggestions and bulk
// tag edits. Nothing here deletes a card; the duplicate finder only reads.
import {
  PROFESSOR_MARI_ID,
  applyCharacterTagEdit,
  findDuplicateCharacters,
  isEmptyCharacterTagEdit,
  normalizeCharacterTagEdit,
  type CharacterData,
} from "@marinara-engine/shared";
import type { DB } from "../../db/connection.js";
import type { logger } from "../../lib/logger.js";
import { parseJsonRecord } from "../../utils/large-json.js";
import { createCharactersStorage, withCharacterUpdateQueue } from "../storage/characters.storage.js";
import { refuse } from "./card-refusal.js";

/** Read-only similarity suggestions; cards are never modified or deleted here. */
export async function findDuplicateCards(db: DB) {
  const storage = createCharactersStorage(db);
  const rows = (await storage.list()).filter((row) => row.id !== PROFESSOR_MARI_ID);
  const cards = rows.map((row) => ({ row, data: parseJsonRecord(row.data) as Partial<CharacterData> }));
  const groups = findDuplicateCharacters(
    cards.map(({ row, data }) => ({
      id: row.id,
      name: typeof data.name === "string" ? data.name : "",
      description: typeof data.description === "string" ? data.description : "",
      personality: typeof data.personality === "string" ? data.personality : "",
    })),
  );
  const cardById = new Map(cards.map((card) => [card.row.id, card]));
  const preview = (value: unknown, length: number) =>
    typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, length) : "";
  return {
    scanned: cards.length,
    groups: groups.map((group) => ({
      ...group,
      characters: group.ids.flatMap((id) => {
        const card = cardById.get(id);
        if (!card) return [];
        const { row, data } = card;
        return [
          {
            id,
            name: typeof data.name === "string" ? data.name : "",
            comment: row.comment ?? "",
            avatarPath: row.avatarPath ?? null,
            creator: typeof data.creator === "string" ? data.creator : "",
            version: typeof data.character_version === "string" ? data.character_version : "",
            tags: Array.isArray(data.tags) ? data.tags.filter((tag): tag is string => typeof tag === "string") : [],
            description: preview(data.description, 280),
            personality: preview(data.personality, 160),
            descriptionLength: typeof data.description === "string" ? data.description.length : 0,
            createdAt: row.createdAt ?? null,
            updatedAt: row.updatedAt ?? null,
          },
        ];
      }),
    })),
  };
}

/** Add, remove and rename tags on up to 5,000 characters, each on its own queue; `log` records a card that failed. */
export async function bulkEditCardTags(db: DB, rawBody: unknown, log: Pick<typeof logger, "error">) {
  const storage = createCharactersStorage(db);
  const body = rawBody as Record<string, unknown> | null;
  const rawIds = body && Array.isArray(body.ids) ? body.ids : [];
  const ids = [
    ...new Set(
      rawIds.filter((id): id is string => typeof id === "string" && id.trim().length > 0).map((id) => id.trim()),
    ),
  ];
  if (ids.length === 0 || ids.length > 5000) return refuse(400, "Select between 1 and 5,000 characters");
  if (ids.some((id) => id.length > 256)) return refuse(400, "Character ID is too long");
  const edit = normalizeCharacterTagEdit({
    add: Array.isArray(body?.add) ? body.add.filter((tag): tag is string => typeof tag === "string") : [],
    remove: Array.isArray(body?.remove) ? body.remove.filter((tag): tag is string => typeof tag === "string") : [],
    rename: Array.isArray(body?.rename)
      ? body.rename.filter(
          (item): item is { from: string; to: string } =>
            !!item &&
            typeof item === "object" &&
            typeof (item as Record<string, unknown>).from === "string" &&
            typeof (item as Record<string, unknown>).to === "string",
        )
      : [],
  });
  if (isEmptyCharacterTagEdit(edit)) return refuse(400, "Provide at least one tag change");
  const result = { updatedIds: [] as string[], unchangedIds: [] as string[], failedIds: [] as string[] };
  for (const id of ids) {
    if (id === PROFESSOR_MARI_ID) {
      result.failedIds.push(id);
      continue;
    }
    try {
      const outcome = await withCharacterUpdateQueue(id, () =>
        db.transaction(async () => {
          const current = await storage.getById(id);
          if (!current) return "missing" as const;
          const data = parseJsonRecord(current.data) as Partial<CharacterData>;
          const tags = Array.isArray(data.tags)
            ? data.tags.filter((tag): tag is string => typeof tag === "string")
            : [];
          const nextTags = applyCharacterTagEdit(tags, edit);
          if (tags.length === nextTags.length && tags.every((tag, index) => tag === nextTags[index]))
            return "unchanged" as const;
          return (await storage.update(id, { tags: nextTags })) ? ("updated" as const) : ("missing" as const);
        }),
      );
      if (outcome === "updated") result.updatedIds.push(id);
      else if (outcome === "unchanged") result.unchangedIds.push(id);
      else result.failedIds.push(id);
    } catch (error) {
      log.error(error, "Failed to edit tags for character %s", id);
      result.failedIds.push(id);
    }
  }
  return result;
}
