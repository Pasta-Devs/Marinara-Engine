// ──────────────────────────────────────────────
// Storage: Character Gallery Images
// ──────────────────────────────────────────────
import { and, desc, eq, gte, isNull, lte } from "../../db/file-query.js";
import type { ChatImageGenerationRecord, GalleryTagKind } from "@marinara-engine/shared";
import type { DB } from "../../db/connection.js";
import { characterImages } from "../../db/schema/index.js";
import { newId, now } from "../../utils/id-generator.js";
import { personaCardIds } from "./card-library-ids.js";

/** Gallery rows of persona cards share the table (#10015); the character gallery never lists them. */
async function withoutPersonaImages<T extends { characterId: string }>(db: DB, rows: PromiseLike<T[]>): Promise<T[]> {
  const [list, personaIds] = await Promise.all([rows, personaCardIds(db)]);
  return personaIds.size === 0 ? list : list.filter((row) => !personaIds.has(row.characterId));
}

export interface CreateCharacterImageInput {
  characterId: string;
  sourceChatImageId?: string | null;
  variantGroupId?: string | null;
  variantSelected?: number;
  variantHistoryRecovered?: number;
  createdAt?: string;
  filePath: string;
  prompt?: string;
  generation?: ChatImageGenerationRecord | null;
  provider?: string;
  model?: string;
  width?: number;
  height?: number;
  customKind?: GalleryTagKind | null;
  customName?: string | null;
  description?: string | null;
}

export interface LegacyCharacterImageCandidateInput {
  createdAfter: string;
  createdBefore: string;
  prompt: string;
  provider: string;
  model: string;
  width: number | null;
  height: number | null;
}

export function createCharacterGalleryStorage(db: DB) {
  return {
    async listByCharacterId(characterId: string) {
      return db
        .select()
        .from(characterImages)
        .where(eq(characterImages.characterId, characterId))
        .orderBy(desc(characterImages.createdAt));
    },

    async listByCustomKind(customKind: GalleryTagKind) {
      return withoutPersonaImages(
        db,
        db
          .select()
          .from(characterImages)
          .where(eq(characterImages.customKind, customKind))
          .orderBy(desc(characterImages.createdAt)),
      );
    },

    async listLegacyCandidates(input: LegacyCharacterImageCandidateInput) {
      return withoutPersonaImages(
        db,
        db
          .select()
          .from(characterImages)
          .where(
            and(
              isNull(characterImages.sourceChatImageId),
              gte(characterImages.createdAt, input.createdAfter),
              lte(characterImages.createdAt, input.createdBefore),
              eq(characterImages.prompt, input.prompt),
              eq(characterImages.provider, input.provider),
              eq(characterImages.model, input.model),
              input.width === null ? isNull(characterImages.width) : eq(characterImages.width, input.width),
              input.height === null ? isNull(characterImages.height) : eq(characterImages.height, input.height),
            ),
          )
          .orderBy(desc(characterImages.createdAt)),
      );
    },

    async listBySourceChatImageId(sourceChatImageId: string) {
      return withoutPersonaImages(
        db,
        db
          .select()
          .from(characterImages)
          .where(eq(characterImages.sourceChatImageId, sourceChatImageId))
          .orderBy(desc(characterImages.createdAt)),
      );
    },

    async getById(id: string) {
      const rows = await db.select().from(characterImages).where(eq(characterImages.id, id));
      return rows[0] ?? null;
    },

    async create(input: CreateCharacterImageInput) {
      const id = newId();
      await db.insert(characterImages).values({
        id,
        characterId: input.characterId,
        sourceChatImageId: input.sourceChatImageId ?? null,
        variantGroupId: input.variantGroupId ?? null,
        variantSelected: input.variantSelected ?? 0,
        variantHistoryRecovered: input.variantHistoryRecovered ?? 0,
        filePath: input.filePath,
        prompt: input.prompt ?? "",
        generation: input.generation ? JSON.stringify(input.generation) : null,
        provider: input.provider ?? "",
        model: input.model ?? "",
        width: input.width ?? null,
        height: input.height ?? null,
        customKind: input.customKind ?? null,
        customName: input.customKind ? (input.customName ?? null) : null,
        description: input.description ?? null,
        createdAt: input.createdAt ?? now(),
      });
      return this.getById(id);
    },

    async remove(id: string) {
      await db.delete(characterImages).where(eq(characterImages.id, id));
    },

    /** Point an image at a new file (a cleaned-up copy), keeping its id, tag, prompt and place in the gallery. */
    async replaceFile(id: string, patch: { filePath: string; width: number | null; height: number | null }) {
      await db
        .update(characterImages)
        .set({ filePath: patch.filePath, width: patch.width, height: patch.height })
        .where(eq(characterImages.id, id));
      return this.getById(id);
    },

    async setGeneration(id: string, generation: ChatImageGenerationRecord) {
      await db
        .update(characterImages)
        .set({ generation: JSON.stringify(generation) })
        .where(eq(characterImages.id, id));
      return this.getById(id);
    },

    async setTag(
      id: string,
      patch: { customKind: GalleryTagKind | null; customName: string | null; width?: number; height?: number },
    ) {
      await db
        .update(characterImages)
        .set({
          customKind: patch.customKind,
          customName: patch.customName,
          ...(patch.width !== undefined ? { width: patch.width } : {}),
          ...(patch.height !== undefined ? { height: patch.height } : {}),
        })
        .where(eq(characterImages.id, id));
      return this.getById(id);
    },
  };
}
