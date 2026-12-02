// ──────────────────────────────────────────────
// Storage: Persona Gallery Images
//
// Persona gallery rows live in `character_images` since storage format 12 (#10015), owned by the
// persona's `characters` row. This is the persona library's view of them: rows carry `personaId`,
// as the persona API always answered, and queries not scoped to one persona skip character images.
// ──────────────────────────────────────────────
import { and, desc, eq, gte, isNull, lte } from "../../db/file-query.js";
import type { ChatImageGenerationRecord, GalleryTagKind } from "@marinara-engine/shared";
import type { DB } from "../../db/connection.js";
import { characterImages, characters } from "../../db/schema/index.js";
import { newId, now } from "../../utils/id-generator.js";
import { personaCardIds } from "./card-library-ids.js";

type StoredImage = typeof characterImages.$inferSelect;
export type PersonaImageRow = Omit<StoredImage, "characterId"> & { personaId: string };

function personaImageFromStored(row: StoredImage): PersonaImageRow {
  const { id, characterId, ...rest } = row;
  return { id, personaId: characterId, ...rest };
}

async function onlyPersonaImages(db: DB, rows: PromiseLike<StoredImage[]>): Promise<PersonaImageRow[]> {
  const [list, personaIds] = await Promise.all([rows, personaCardIds(db)]);
  return list.filter((row) => personaIds.has(row.characterId)).map(personaImageFromStored);
}

export interface CreatePersonaImageInput {
  personaId: string;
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

export interface LegacyPersonaImageCandidateInput {
  createdAfter: string;
  createdBefore: string;
  prompt: string;
  provider: string;
  model: string;
  width: number | null;
  height: number | null;
}

export function createPersonaGalleryStorage(db: DB) {
  return {
    /** A persona's gallery; empty for a character card's id, so persona routes never serve a character's images. */
    async listByPersonaId(personaId: string) {
      const [owner] = await db
        .select({ library: characters.library })
        .from(characters)
        .where(eq(characters.id, personaId));
      if (owner?.library !== "persona") return [];
      const rows = await db
        .select()
        .from(characterImages)
        .where(eq(characterImages.characterId, personaId))
        .orderBy(desc(characterImages.createdAt));
      return rows.map(personaImageFromStored);
    },

    async listLegacyCandidates(input: LegacyPersonaImageCandidateInput) {
      return onlyPersonaImages(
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
      return onlyPersonaImages(
        db,
        db
          .select()
          .from(characterImages)
          .where(eq(characterImages.sourceChatImageId, sourceChatImageId))
          .orderBy(desc(characterImages.createdAt)),
      );
    },

    /** A persona gallery image; null for a character's image, so persona routes can't reach it. */
    async getById(id: string): Promise<PersonaImageRow | null> {
      const [row] = await db.select().from(characterImages).where(eq(characterImages.id, id));
      if (!row) return null;
      const [owner] = await db
        .select({ library: characters.library })
        .from(characters)
        .where(eq(characters.id, row.characterId));
      return owner?.library === "persona" ? personaImageFromStored(row) : null;
    },

    async create(input: CreatePersonaImageInput) {
      const id = newId();
      await db.insert(characterImages).values({
        id,
        characterId: input.personaId,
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
