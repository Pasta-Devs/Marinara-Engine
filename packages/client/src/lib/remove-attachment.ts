import type { InfiniteData, QueryClient } from "@tanstack/react-query";
import type { Message, MessageAttachment } from "@marinara-engine/shared";
import { toast } from "sonner";
import { chatKeys } from "../hooks/use-chats";
import { translate } from "../localization/i18n";
import { api } from "./api-client";
import { showConfirmDialog } from "./app-dialogs";
import { invalidateChatMessages } from "./chat-keys";
import { parseMessageExtraRecord } from "./chat-message-extra";
import { toastError } from "./error-text";

const attachmentsOf = (message: Message) =>
  (parseMessageExtraRecord(message.extra).attachments ?? []) as MessageAttachment[];

const attachmentKind = ({ type }: MessageAttachment) =>
  /^image(\/|$)/.test(type) ? "picture" : /^video(\/|$)/.test(type) ? "video" : "file";

/** The dialog's text. Generated media is a file in a Gallery; what the user attached is saved inside the message only. */
export function removeAttachmentMessageKey(attachment: MessageAttachment) {
  const kind = attachmentKind(attachment);
  if (kind === "file") return "chat.attachment.remove.file.lost" as const;
  const inGallery = attachment.galleryId || attachment.videoId || attachment.url?.startsWith("/api/");
  return `chat.attachment.remove.${kind}.${inGallery ? "kept" : "lost"}` as const;
}

/** Where the attachment is now: one that arrived or went while the dialog was open may have moved it. */
export function findAttachment(attachments: readonly MessageAttachment[], wanted: MessageAttachment, index: number) {
  const matches = (item: MessageAttachment | undefined) =>
    item?.url === wanted.url && item?.data === wanted.data && item?.filename === wanted.filename;
  return matches(attachments[index]) ? index : attachments.findIndex(matches);
}

/** Asks first, then takes one attachment out of a message. */
export async function removeAttachment(qc: QueryClient, chatId: string, messageId: string, index: number) {
  const queryKey = chatKeys.messages(chatId);
  const asked = qc
    .getQueryData<InfiniteData<Message[]>>(queryKey)
    ?.pages.flat()
    .find((message) => message.id === messageId);
  const attachment = asked && attachmentsOf(asked)[index];
  if (!attachment) return;

  const kind = attachmentKind(attachment);
  const confirmed = await showConfirmDialog({
    title: translate(`chat.attachment.remove.${kind}.title`),
    message: translate(removeAttachmentMessageKey(attachment)),
    confirmLabel: translate(`chat.attachment.remove.${kind}.confirm`),
    tone: "destructive",
  });
  if (!confirmed) return;

  let previous: unknown;
  try {
    // The save replaces the whole list, and a picture may have been added since this page last read it.
    const message = await api.get<Message>(`/chats/${chatId}/messages/${messageId}`);
    if (message.activeSwipeIndex !== asked.activeSwipeIndex) {
      toast.error(translate("ui.chat.conversationmessage.failedToRemoveAttachment"));
      return;
    }
    const current = attachmentsOf(message);
    const at = findAttachment(current, attachment, index);
    if (at < 0) return;
    const attachments = current.filter((_, i) => i !== at);

    await qc.cancelQueries({ queryKey });
    previous = qc.getQueryData(queryKey);
    qc.setQueryData<InfiniteData<Message[]>>(
      queryKey,
      (old) =>
        old && {
          ...old,
          pages: old.pages.map((page) =>
            page.map((item) =>
              item.id === messageId
                ? ({ ...item, extra: { ...parseMessageExtraRecord(item.extra), attachments } } as unknown as Message)
                : item,
            ),
          ),
        },
    );
    await api.patch(`/chats/${chatId}/messages/${messageId}/extra?swipeIndex=${message.activeSwipeIndex}`, {
      attachments,
    });
  } catch (error) {
    if (previous) qc.setQueryData(queryKey, previous);
    toastError(error, translate("ui.chat.conversationmessage.failedToRemoveAttachment"));
  } finally {
    void invalidateChatMessages(qc, chatId);
    void qc.invalidateQueries({ queryKey: chatKeys.swipes(messageId) });
  }
}
