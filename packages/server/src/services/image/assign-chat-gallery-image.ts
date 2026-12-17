// Assign a chat picture to a character's or persona's gallery.
//
// The gallery row points at the chat picture's own file: no second copy. It is
// not linked to the chat picture (no sourceChatImageId), so deleting the chat
// picture or the chat keeps it; the file stays while any gallery uses it.
// The chat picture's label (emoji, sticker, background + places) comes along.
import { parseChatImageGenerationRecord, type GalleryTagKind } from "@marinara-engine/shared";
import { DATA_DIR } from "../../utils/data-dir.js";
import { dataPath } from "../../platform/data-layout.js";
import { openMediaStore } from "../../platform/media-store.js";
import type { createCharacterGalleryStorage } from "../storage/character-gallery.storage.js";
import type { createPersonaGalleryStorage } from "../storage/persona-gallery.storage.js";
import { resolveStoredGalleryFile, withGalleryFileLifecycleLock } from "./gallery-file-lifecycle.js";
import { readGalleryTagPayload } from "./gallery-tag-payload.js";

export type ChatPictureToAssign = {
  filePath: string;
  prompt: string;
  generation?: unknown;
  provider: string;
  model: string;
  width: number | null;
  height: number | null;
  customKind?: string | null;
  customName?: string | null;
  description?: string | null;
};

export type AssignChatPictureResult =
  | {
      ok: true;
      image: unknown;
      alreadyThere: boolean;
      /** False when the picture was already there and kept its gallery label (the chat picture has none). */
      labelUpdated: boolean;
    }
  | { ok: false; reason: "missing-file" | "not-created" };

export async function assignChatPictureToGallery(input: {
  image: ChatPictureToAssign;
  target: { type: "character" | "persona"; id: string };
  characterGallery: ReturnType<typeof createCharacterGalleryStorage>;
  personaGallery: ReturnType<typeof createPersonaGalleryStorage>;
  /** Test-only filesystem override. */
  galleryRoot?: string;
}): Promise<AssignChatPictureResult> {
  const { image, target } = input;
  const galleryRoot = input.galleryRoot ?? dataPath(DATA_DIR, "gallery");
  const tag = readGalleryTagPayload(
    { customKind: image.customKind ?? null, customName: image.customName },
    { allowBackground: true },
  );
  const label: { customKind: GalleryTagKind | null; customName: string | null } =
    "error" in tag ? { customKind: null, customName: null } : tag.patch;

  return withGalleryFileLifecycleLock(
    image.filePath,
    async () => {
      const storedFile = resolveStoredGalleryFile(image.filePath, galleryRoot);
      if (!storedFile || !openMediaStore("gallery", galleryRoot).existsSync(storedFile.path)) {
        return { ok: false, reason: "missing-file" } as const;
      }
      const fields = {
        filePath: image.filePath,
        prompt: image.prompt,
        generation: parseChatImageGenerationRecord(image.generation),
        provider: image.provider,
        model: image.model,
        width: image.width ?? undefined,
        height: image.height ?? undefined,
        customKind: label.customKind,
        customName: label.customName,
        description: image.description ?? null,
      };
      // Assigning the same picture again only refreshes its label. An unlabeled chat picture leaves
      // the gallery's own label (for example an emoji set in the character's gallery) as it is.
      const finish = async (
        existing:
          { id: string; customKind?: string | null; customName?: string | null; generation?: unknown } | undefined,
        setTag: (id: string, patch: typeof label) => Promise<unknown>,
        create: () => Promise<unknown>,
        setGeneration: (id: string, generation: NonNullable<typeof fields.generation>) => Promise<unknown>,
      ) => {
        // Only a label that differs from the stored one is written (and reported as updated).
        const labelUpdated =
          !existing ||
          (!!label.customKind &&
            ((existing.customKind ?? null) !== label.customKind || (existing.customName ?? null) !== label.customName));
        const generationChanged =
          fields.generation &&
          JSON.stringify(fields.generation) !== JSON.stringify(parseChatImageGenerationRecord(existing?.generation));
        const refreshed =
          existing && generationChanged ? await setGeneration(existing.id, fields.generation!) : existing;
        const row = existing ? (labelUpdated ? await setTag(existing.id, label) : refreshed) : await create();
        return row
          ? ({ ok: true, image: row, alreadyThere: !!existing, labelUpdated } as const)
          : ({ ok: false, reason: "not-created" } as const);
      };
      if (target.type === "character") {
        const gallery = input.characterGallery;
        const existing = (await gallery.listByCharacterId(target.id)).find((row) => row.filePath === image.filePath);
        return finish(
          existing,
          (id, patch) => gallery.setTag(id, patch),
          () => gallery.create({ characterId: target.id, ...fields }),
          (id, generation) => gallery.setGeneration(id, generation),
        );
      }
      const gallery = input.personaGallery;
      const existing = (await gallery.listByPersonaId(target.id)).find((row) => row.filePath === image.filePath);
      return finish(
        existing,
        (id, patch) => gallery.setTag(id, patch),
        () => gallery.create({ personaId: target.id, ...fields }),
        (id, generation) => gallery.setGeneration(id, generation),
      );
    },
    galleryRoot,
  );
}
