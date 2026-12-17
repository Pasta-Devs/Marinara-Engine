// Gallery pictures a character sends (#10889). An opt-in command lists each character's own Gallery pictures by
// their descriptions; a reply that names one gets that picture attached, the way a selfie is.
import { groupChatImageVariants, normalizeGalleryDescription, shortGalleryDescription } from "@marinara-engine/shared";

import { logger } from "../../lib/logger.js";
import type { CharacterCommand } from "../conversation/character-commands.js";

/** The newest pictures each character offers, so a large Gallery stays a short list. */
export const GALLERY_PICTURE_OFFER_MAX = 20;
/** The start of a picture's id the list names it by: short to copy, stable while the Gallery changes. */
const GALLERY_PICTURE_HANDLE_LENGTH = 6;
const GALLERY_PICTURE_DESCRIPTION_MAX = 160;

type GalleryPictureRow = {
  id: string;
  characterId: string;
  filePath: string;
  createdAt: string;
  description?: string | null;
  customKind?: string | null;
  variantGroupId?: string | null;
  variantSelected?: number | null;
};

type GalleryPictureStore = {
  listByCharacterId(characterId: string): Promise<GalleryPictureRow[]>;
};

export type GalleryPictureOwner = { id: string; name: string };

export type GalleryPictureOffer = {
  owner: GalleryPictureOwner;
  pictures: Array<{ handle: string; description: string; row: GalleryPictureRow }>;
};

/**
 * The pictures a character can send: the shown version of each stack, not an emoji or sticker (those have their own
 * tokens), with a description to choose by. Newest first, capped.
 */
function sendableGalleryPictures(rows: readonly GalleryPictureRow[]): GalleryPictureOffer["pictures"] {
  return groupChatImageVariants(rows.map((row) => ({ ...row, chatId: row.characterId })))
    .map(({ selected }) => selected)
    .filter((row) => row.customKind !== "emoji" && row.customKind !== "sticker")
    .map((row) => ({
      handle: row.id.slice(0, GALLERY_PICTURE_HANDLE_LENGTH),
      description: shortGalleryDescription(row.description, GALLERY_PICTURE_DESCRIPTION_MAX),
      row,
    }))
    .filter((picture) => picture.description)
    .sort((a, b) => b.row.createdAt.localeCompare(a.row.createdAt))
    .slice(0, GALLERY_PICTURE_OFFER_MAX);
}

/** Each owner's sendable pictures; owners with none are left out. */
export async function loadGalleryPictureOffers(
  gallery: GalleryPictureStore,
  owners: readonly GalleryPictureOwner[],
): Promise<GalleryPictureOffer[]> {
  const offers: GalleryPictureOffer[] = [];
  for (const owner of owners) {
    const pictures = sendableGalleryPictures(await gallery.listByCharacterId(owner.id));
    if (pictures.length > 0) offers.push({ owner, pictures });
  }
  return offers;
}

/** The prompt's list: a heading per Gallery, then one `id: description` line per picture. */
export function galleryPictureListLines(
  offers: readonly GalleryPictureOffer[],
  indent: string,
  ownGallery = false,
): string[] {
  return offers.flatMap(({ owner, pictures }) => [
    `${indent}${ownGallery ? "Your" : `${owner.name}'s`} Gallery:`,
    ...pictures.map((picture) => `${indent}- ${picture.handle}: ${picture.description}`),
  ]);
}

/**
 * Attach the Gallery picture a [gallery] command names to its reply. Only an id listed for one of the command's owners
 * counts (the character it is credited to, unless the command names others), and a reply gets one picture at most:
 * `sent` holds the replies that got theirs this turn, and a swipe that already shows one (a Continue) gets no other.
 * A reply that was only the command stops being hidden for it. Returns whether a picture was attached.
 */
export async function handleGalleryPictureCommand(args: {
  command: CharacterCommand;
  characterId: string | null;
  messageId: string;
  swipeIndex: number;
  sent: Set<string>;
  nameOf: (characterId: string) => string | undefined;
  gallery: GalleryPictureStore;
  chats: {
    updateMessageExtraForSwipe(
      messageId: string,
      swipeIndex: number,
      update: (existing: Record<string, unknown>) => Record<string, unknown> | null,
    ): Promise<unknown>;
  };
}): Promise<boolean> {
  const { command } = args;
  if (command.type !== "gallery" || !args.messageId || args.sent.has(args.messageId)) return false;
  const owners = (command.ownerIds ?? (args.characterId ? [args.characterId] : [])).flatMap((id) => {
    const name = args.nameOf(id);
    return name ? [{ id, name }] : [];
  });
  const matches = (await loadGalleryPictureOffers(args.gallery, owners)).flatMap(({ owner, pictures }) =>
    pictures
      .filter((picture) => picture.handle === command.id || picture.row.id === command.id)
      .map((picture) => ({ owner, row: picture.row })),
  );
  if (matches.length !== 1) {
    logger.info("[commands] Ignored a [gallery] command: %s", matches.length ? "ambiguous id" : "no such picture");
    return false;
  }
  const { owner, row } = matches[0]!;
  // Stored gallery paths always use "/".
  const filename = row.filePath.split("/").pop()!;
  const extension = filename.includes(".") ? filename.slice(filename.lastIndexOf(".")) : "";
  const attachment = {
    type: "image",
    url: `/api/characters/${encodeURIComponent(owner.id)}/gallery/file/${encodeURIComponent(filename)}`,
    filename: `gallery_${owner.name.toLowerCase().replace(/\s+/g, "_")}${extension}`,
    // Names the sender and what the picture shows in later prompt history (see formatSentGalleryPictureNotes).
    characterName: owner.name,
    description: normalizeGalleryDescription(row.description) ?? "",
    characterGalleryImageId: row.id,
  };
  args.sent.add(args.messageId);
  let attached = false;
  // One write for the swipe and, while it is shown, its message, so switching swipes cannot drop the picture.
  await args.chats.updateMessageExtraForSwipe(args.messageId, args.swipeIndex, (existing) => {
    const saved = Array.isArray(existing.attachments) ? existing.attachments : [];
    if (saved.some((item) => typeof item?.characterGalleryImageId === "string")) return null;
    attached = true;
    return {
      attachments: [...saved, attachment],
      ...(existing.commandOnly === true && existing.hiddenFromUser === true ? { hiddenFromUser: false } : {}),
    };
  });
  if (!attached) {
    logger.info("[commands] Ignored a [gallery] command: the reply already has a Gallery picture or is gone");
    return false;
  }
  logger.info("[commands] %s sent a Gallery picture", owner.name);
  return true;
}
