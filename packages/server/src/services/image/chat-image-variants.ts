import { basename, extname } from "../../utils/posix-path.js";
import { groupChatImageVariants, bytesToBase64 } from "@marinara-engine/shared";
import { and, eq, inArray } from "../../db/file-query.js";
import type { DB } from "../../db/connection.js";
import { chatImages, chats, messages, messageSwipes } from "../../db/schema/index.js";
import { createChatsStorage, withChatMessagePatchTransaction } from "../storage/chats.storage.js";
import { createGalleryStorage } from "../storage/gallery.storage.js";
import { createGameStoryboardsStorage } from "../storage/game-storyboards.storage.js";
import { prepareChatGalleryImageDeletion } from "./chat-gallery-cascade-deletion.js";
import { newId } from "../../utils/id-generator.js";
import { IMAGE_ATTACHMENT_PROVIDER_BYTE_LIMIT, isSentSelfieAttachment } from "../generation/prompt-attachments.js";
import { getSharp } from "../../utils/sharp.js";
import { findGalleryImageFile } from "./gallery-image-path.js";
import { openMediaStore } from "../../platform/media-store.js";

const PICTURE_MIME_TYPES: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  avif: "image/avif",
  gif: "image/gif",
};

const queues = new Map<string, Promise<unknown>>();

/** Selection, deletion and generation commits share this queue; provider calls never hold it. */
export async function withChatImageVariantLock<T>(chatId: string, operation: () => Promise<T>): Promise<T> {
  const next = (queues.get(chatId) ?? Promise.resolve()).catch(() => undefined).then(operation);
  queues.set(chatId, next);
  try {
    return await next;
  } finally {
    if (queues.get(chatId) === next) queues.delete(chatId);
  }
}

type ImageRow = typeof chatImages.$inferSelect;

export function chatImageVariantUrl(image: Pick<ImageRow, "chatId" | "filePath">) {
  return `/api/gallery/file/${encodeURIComponent(image.chatId)}/${encodeURIComponent(basename(image.filePath.replace(/\\/g, "/")))}`;
}

async function replaceReferences(tx: DB, chatId: string, ids: string[], selected: ImageRow | null) {
  const oldIds = new Set(ids);
  const patch = selected
    ? {
        galleryId: selected.id,
        url: chatImageVariantUrl(selected),
        prompt: selected.prompt,
      }
    : null;
  // A picture the user sent from the composer keeps its bytes in `data` (the model sees them), so a newly shown
  // version replaces them too. Read once, and only if such an attachment turns up.
  let selectedPicture: Promise<{ type: string; data: string } | null> | null = null;
  const readSelectedPicture = () => {
    selectedPicture ??= (async () => {
      const file = selected ? findGalleryImageFile(selected) : null;
      const type = file ? PICTURE_MIME_TYPES[extname(file).slice(1).toLowerCase()] : undefined;
      if (!file || !type) return null;
      const bytes = await openMediaStore("gallery").read(file);
      if (!bytes) return null;
      // Chat providers read PNG, JPEG, WebP and GIF (Claude rejects AVIF), so an AVIF version is converted below.
      if (type !== "image/avif" && bytes.byteLength <= IMAGE_ATTACHMENT_PROVIDER_BYTE_LIMIT) {
        return { type, data: `data:${type};base64,${bytesToBase64(bytes)}` };
      }
      // Past the size the model reads, or in a format it doesn't take, the picture goes out as a WebP that fits;
      // without sharp it drops its bytes.
      const sharp = await getSharp();
      if (!sharp) return null;
      const scaled = await sharp(bytes, { animated: false })
        .rotate()
        .resize(2048, 2048, { fit: "inside", withoutEnlargement: true })
        .webp({ quality: 85 })
        .toBuffer();
      if (scaled.byteLength > IMAGE_ATTACHMENT_PROVIDER_BYTE_LIMIT) return null;
      return { type: "image/webp", data: `data:image/webp;base64,${bytesToBase64(scaled)}` };
    })().catch(() => null);
    return selectedPicture;
  };
  const swap = async (raw: unknown) => {
    let parsed: unknown;
    try {
      parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
    } catch {
      return null;
    }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    const extra = parsed as Record<string, unknown>;
    if (!Array.isArray(extra.attachments)) return null;
    let changed = false;
    const attachments: unknown[] = [];
    for (const attachment of extra.attachments as unknown[]) {
      if (
        !attachment ||
        typeof attachment !== "object" ||
        !oldIds.has(String((attachment as Record<string, unknown>).galleryId))
      ) {
        attachments.push(attachment);
        continue;
      }
      changed = true;
      if (!patch) continue;
      const next: Record<string, unknown> = { ...attachment, ...patch };
      // A composer picture is told by its image MIME type, so a version that can't be read now leaves it ready for the
      // next readable one (Illustrator and selfie attachments have the type "image" and no bytes).
      if (typeof next.type === "string" && /^image\//.test(next.type)) {
        const picture = await readSelectedPicture();
        if (picture) Object.assign(next, picture);
        else delete next.data;
      }
      // A vision caption described the picture shown before; the next reply captions the new one again.
      for (const key of Object.keys(next)) if (key.startsWith("imageCaption")) delete next[key];
      // A composer picture's typed description stays with the version it was typed for (`descriptionGalleryId`); the
      // note reads it only while that version is shown, else the shown version's prompt.
      // A selfie's history note reads its caption from the attachment, so it follows the shown version.
      if (isSentSelfieAttachment(next)) next.selfieCaption = selected?.description ?? undefined;
      attachments.push(next);
    }
    return changed ? JSON.stringify({ ...extra, attachments }) : null;
  };
  const replacedMessageIds: string[] = [];
  const chatMessages = await tx.select().from(messages).where(eq(messages.chatId, chatId));
  const swipes = await createChatsStorage(tx).getSwipesByMessageId(chatMessages.map((message) => message.id));
  for (const message of chatMessages) {
    let changed = false;
    const extra = await swap(message.extra);
    if (extra) {
      await tx.update(messages).set({ extra }).where(eq(messages.id, message.id));
      changed = true;
    }
    for (const swipe of swipes.get(message.id) ?? []) {
      const swipeExtra = await swap(swipe.extra);
      if (!swipeExtra) continue;
      await tx.update(messageSwipes).set({ extra: swipeExtra }).where(eq(messageSwipes.id, swipe.id));
      changed = true;
    }
    if (changed) replacedMessageIds.push(message.id);
  }
  const storyboards = createGameStoryboardsStorage(tx);
  const replacedKeyframeIds: string[] = [];
  for (const id of ids)
    for (const frame of await storyboards.listKeyframesByChatImageId(chatId, id)) {
      await storyboards.updateKeyframe(frame.id, { chatImageId: selected?.id ?? null });
      replacedKeyframeIds.push(frame.id);
    }
  return { replacedMessageIds, replacedKeyframeIds };
}

async function selectVersionInTransaction(tx: DB, chatId: string, imageId: string, sourceId?: string) {
  if (!(await tx.select({ id: chats.id }).from(chats).where(eq(chats.id, chatId))).length)
    throw new Error("Chat not found");
  const storage = createGalleryStorage(tx);
  const image = await storage.getById(imageId, chatId);
  const source = sourceId ? await storage.getById(sourceId, chatId) : image;
  if (!image || !source) throw new Error("Image not found");
  if (sourceId) {
    const groupId = source.variantGroupId || source.id;
    await tx
      .update(chatImages)
      .set({ variantGroupId: groupId })
      .where(and(eq(chatImages.chatId, chatId), inArray(chatImages.id, [source.id, image.id])));
  }
  const rows = await storage.listByChatId(chatId);
  const stack = groupChatImageVariants(rows).find((group) => group.versions.some((row) => row.id === image.id))!;
  const ids = stack.versions.map((row) => row.id);
  await tx
    .update(chatImages)
    .set({ variantSelected: 0 })
    .where(and(eq(chatImages.chatId, chatId), inArray(chatImages.id, ids)));
  await tx
    .update(chatImages)
    .set({ variantSelected: 1 })
    .where(and(eq(chatImages.chatId, chatId), eq(chatImages.id, image.id)));
  const selected = (await storage.getById(image.id, chatId))!;
  const replaced = await replaceReferences(tx, chatId, ids, selected);
  return { image: { ...selected, url: chatImageVariantUrl(selected) }, ...replaced };
}

export function selectChatImageVersion(db: DB, chatId: string, imageId: string, sourceId?: string) {
  return withChatImageVariantLock(chatId, () =>
    withChatMessagePatchTransaction(db, chatId, (tx) => selectVersionInTransaction(tx, chatId, imageId, sourceId)),
  );
}

export function deleteChatImageVersions(
  db: DB,
  chatId: string,
  imageId: string,
  scope: "version" | "others" | "stack" = "version",
  expectedVersionIds?: readonly string[],
) {
  return withChatImageVariantLock(chatId, async () => {
    const rows = await createGalleryStorage(db).listByChatId(chatId);
    const stack = groupChatImageVariants(rows).find((group) => group.versions.some((row) => row.id === imageId));
    if (!stack) throw Object.assign(new Error("Image not found"), { statusCode: 404 });
    if (
      expectedVersionIds &&
      (stack.versions.length !== expectedVersionIds.length ||
        stack.versions.some((row) => !expectedVersionIds.includes(row.id)))
    )
      throw Object.assign(new Error("Image versions changed. Reopen the delete dialog and try again."), {
        statusCode: 409,
      });
    const removed = stack.versions.filter(
      (row) => scope === "stack" || (scope === "others" ? row.id !== imageId : row.id === imageId),
    );
    const removedIds = new Set(removed.map((row) => row.id));
    const survivors = stack.versions.filter((row) => !removedIds.has(row.id));
    const selected =
      survivors.find((row) => row.id === (scope === "others" ? imageId : stack.selected.id)) ??
      survivors[survivors.length - 1];
    const plans: Awaited<ReturnType<typeof prepareChatGalleryImageDeletion>>[] = [];
    for (const image of removed) plans.push(await prepareChatGalleryImageDeletion({ db, image }));
    await withChatMessagePatchTransaction(db, chatId, async (tx) => {
      if (selected) await selectVersionInTransaction(tx, chatId, selected.id);
      else await replaceReferences(tx, chatId, [...removedIds], null);
      for (const plan of plans) await plan.removeMetadata(tx);
    });
    const totals = { characterCopiesRemoved: 0, personaCopiesRemoved: 0, filesRemoved: 0 };
    for (const plan of plans) {
      const deleted = await plan.cleanupFiles();
      totals.characterCopiesRemoved += deleted.characterCopiesRemoved;
      totals.personaCopiesRemoved += deleted.personaCopiesRemoved;
      totals.filesRemoved += deleted.filesRemoved;
    }
    return { deletedImageIds: [...removedIds], selectedImageId: selected?.id ?? null, ...totals };
  });
}

/** A branch owns its selection; shared files stay referenced without copying their bytes. */
export async function copyChatImageVersionsForBranch(
  db: DB,
  sourceChatId: string,
  targetChatId: string,
  extras: Record<string, unknown>[],
) {
  return withChatImageVariantLock(sourceChatId, () =>
    db.transaction(async (tx) => {
      const attachments = extras
        .flatMap((extra) => (Array.isArray(extra.attachments) ? extra.attachments : []))
        .filter((value): value is Record<string, unknown> => !!value && typeof value === "object");
      const mentioned = new Set(attachments.map((attachment) => attachment.galleryId));
      const rows = await createGalleryStorage(tx).listByChatId(sourceChatId);
      const copied = new Map<string, ImageRow>();
      // Each source version's own copy, so a description typed for a version that isn't shown still finds it.
      const versionCopies = new Map<string, string>();
      for (const stack of groupChatImageVariants(rows)) {
        if (!stack.versions.some((row) => mentioned.has(row.id))) continue;
        const groupId = stack.versions.length > 1 || stack.selected.variantGroupId ? newId() : null;
        const capturedId = attachments.find((attachment) =>
          stack.versions.some((row) => row.id === attachment.galleryId),
        )!.galleryId;
        let selectedCopy: ImageRow | undefined;
        for (const source of stack.versions) {
          const image = {
            ...source,
            id: newId(),
            chatId: targetChatId,
            variantGroupId: groupId,
            variantSelected: source.id === capturedId ? 1 : 0,
          };
          await tx.insert(chatImages).values(image);
          versionCopies.set(source.id, image.id);
          if (source.id === capturedId) selectedCopy = image;
        }
        for (const source of stack.versions) copied.set(source.id, selectedCopy!);
      }
      for (const attachment of attachments) {
        const image = copied.get(String(attachment.galleryId));
        if (image) {
          // A typed description follows the version it was written for into the branch's copy.
          const describedCopy = versionCopies.get(String(attachment.descriptionGalleryId));
          Object.assign(attachment, { galleryId: image.id, url: chatImageVariantUrl(image), prompt: image.prompt });
          if (describedCopy) attachment.descriptionGalleryId = describedCopy;
        }
      }
    }),
  );
}
