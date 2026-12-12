// ──────────────────────────────────────────────
// Chat: sending from the composer (shared by ChatInput and ConversationInput)
// ──────────────────────────────────────────────
import type { Attachment, GalleryLink } from "./composer-attachments";

/** An attachment as a saved message carries it in `extra.attachments`. */
export type PersistedAttachment = {
  type: string;
  data: string;
  filename: string;
  name: string;
} & Partial<GalleryLink>;

export function toPersistedAttachments(attachments: readonly Attachment[]): PersistedAttachment[] {
  return attachments.map((attachment) => ({
    type: attachment.type,
    data: attachment.data,
    filename: attachment.name,
    name: attachment.name,
    // A picture made in the chat's gallery keeps its link, so the message can regenerate it.
    ...(attachment.galleryId
      ? {
          galleryId: attachment.galleryId,
          url: attachment.url,
          prompt: attachment.prompt,
          ...(attachment.pictureUse
            ? {
                pictureUse: attachment.pictureUse,
                description: attachment.description,
                descriptionGalleryId: attachment.galleryId,
              }
            : {}),
        }
      : {}),
  }));
}

export type UserMessageRollbackResult =
  { ok: true; messageId: string } | { ok: false; error: unknown; rollbackFailed: boolean };

/**
 * Creates the user's message, then saves its attachments. If either step fails, the half-created message is
 * deleted (past the trash), so sending again leaves no text-only copy behind. `rollbackFailed` says that delete
 * failed too, and the partial message may still need removing by hand.
 */
export async function createUserMessageWithRollback({
  create,
  attachments,
  saveAttachments,
  remove,
}: {
  create: () => Promise<{ id: string }>;
  attachments: readonly PersistedAttachment[];
  saveAttachments: (messageId: string, attachments: PersistedAttachment[]) => Promise<unknown>;
  remove: (messageId: string) => Promise<unknown>;
}): Promise<UserMessageRollbackResult> {
  let createdMessageId: string | null = null;
  try {
    const created = await create();
    createdMessageId = created.id;
    if (attachments.length > 0) await saveAttachments(created.id, [...attachments]);
    return { ok: true, messageId: created.id };
  } catch (error) {
    let rollbackFailed = false;
    if (createdMessageId) {
      try {
        await remove(createdMessageId);
      } catch {
        rollbackFailed = true;
      }
    }
    return { ok: false, error, rollbackFailed };
  }
}
