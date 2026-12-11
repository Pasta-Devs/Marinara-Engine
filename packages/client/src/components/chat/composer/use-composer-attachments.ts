// ──────────────────────────────────────────────
// Chat: Composer attachments (shared by ChatInput and ConversationInput)
// ──────────────────────────────────────────────
import { useCallback, useEffect, useRef, useState } from "react";
import type { TFunction } from "i18next";
import { toast } from "sonner";
import { prepareImageAttachment, readBlobAsDataUrl } from "../../../lib/chat-attachment-images";
import { isFileDrag } from "../../../lib/chat-resource-drag";
import { useChatStore } from "../../../stores/chat.store";
import { inferAttachmentType, isSupportedChatAttachment, type Attachment } from "./composer-attachments";

const MAX_ATTACHMENT_BYTES = 20 * 1024 * 1024;

interface UseComposerAttachmentsOptions {
  activeChatId: string | null;
  localizeUi: TFunction;
  /** Each composer keeps its own "too large" copy; pass a stable (useCallback) function. */
  notifyTooLarge: (fileName: string) => void;
}

/**
 * Attachment state, per-chat stash and file intake (picker, paste, drop) shared by both composers.
 * The chat-switch effect and the send / restore paths stay in each composer and use the returned
 * `replaceAttachments`, `updateAttachments` and `pendingAttachmentDraftsRef`.
 */
export function useComposerAttachments({ activeChatId, localizeUi, notifyTooLarge }: UseComposerAttachmentsOptions) {
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [pendingAttachmentReadsByChat, setPendingAttachmentReadsByChat] = useState<Record<string, number>>({});
  const [isDragging, setIsDragging] = useState(false);
  const attachmentsRef = useRef<Attachment[]>([]);
  const pendingAttachmentDraftsRef = useRef<Map<string, Attachment[]>>(new Map());
  const fileInputRef = useRef<HTMLInputElement>(null);

  const pendingAttachmentReads = activeChatId ? (pendingAttachmentReadsByChat[activeChatId] ?? 0) : 0;
  const isReadingAttachments = pendingAttachmentReads > 0;

  const replaceAttachments = useCallback((next: Attachment[]) => {
    attachmentsRef.current = next;
    setAttachments(next);
  }, []);

  const updateAttachments = useCallback((updater: (current: Attachment[]) => Attachment[]) => {
    setAttachments((current) => {
      const next = updater(current);
      attachmentsRef.current = next;
      return next;
    });
  }, []);

  const adjustPendingAttachmentReads = useCallback((chatId: string, delta: number) => {
    setPendingAttachmentReadsByChat((current) => {
      const nextCount = Math.max(0, (current[chatId] ?? 0) + delta);
      const next = { ...current };
      if (nextCount === 0) {
        delete next[chatId];
      } else {
        next[chatId] = nextCount;
      }
      return next;
    });
  }, []);

  const appendAttachmentForChat = useCallback(
    (chatId: string, attachment: Attachment) => {
      if (useChatStore.getState().activeChatId === chatId) {
        updateAttachments((prev) => [...prev, attachment]);
        return;
      }
      const pendingAttachments = pendingAttachmentDraftsRef.current.get(chatId) ?? [];
      pendingAttachmentDraftsRef.current.set(chatId, [...pendingAttachments, attachment]);
    },
    [updateAttachments],
  );

  useEffect(() => {
    attachmentsRef.current = attachments;
  }, [attachments]);

  const removeAttachment = useCallback(
    (idx: number) => {
      updateAttachments((prev) => prev.filter((_, i) => i !== idx));
    },
    [updateAttachments],
  );

  const addFiles = useCallback(
    async (files: FileList | File[]) => {
      const originChatId = useChatStore.getState().activeChatId;
      if (!originChatId) return;

      const acceptedFiles = Array.from(files).filter((file) => {
        if (file.size > MAX_ATTACHMENT_BYTES) {
          notifyTooLarge(file.name);
          return false;
        }
        if (!isSupportedChatAttachment(file)) {
          toast.error(
            localizeUi("ui.chat.chatinput.value1IsNotSupportedInChatAttachImagesPdfs", {
              value1: file.name || localizeUi("ui.chat.chatinput.thatFile"),
            }),
          );
          return false;
        }
        return true;
      });

      if (acceptedFiles.length === 0) return;
      adjustPendingAttachmentReads(originChatId, acceptedFiles.length);

      for (const file of acceptedFiles) {
        const displayName = file.name || "pasted-file";
        if (file.type.startsWith("image/")) {
          try {
            appendAttachmentForChat(originChatId, await prepareImageAttachment(file, displayName));
          } catch {
            toast.error(localizeUi("ui.chat.chatinput.failedToPrepareValue1", { value1: displayName }));
          } finally {
            adjustPendingAttachmentReads(originChatId, -1);
          }
          continue;
        }

        try {
          const data = await readBlobAsDataUrl(file);
          appendAttachmentForChat(originChatId, { type: inferAttachmentType(file), data, name: displayName });
        } catch {
          toast.error(localizeUi("ui.chat.chatinput.failedToReadValue1", { value1: displayName }));
        } finally {
          adjustPendingAttachmentReads(originChatId, -1);
        }
      }
    },
    [adjustPendingAttachmentReads, appendAttachmentForChat, localizeUi, notifyTooLarge],
  );

  const handlePaste = useCallback(
    (e: React.ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items || !activeChatId) return;
      const files: File[] = [];
      for (const item of Array.from(items)) {
        if (item.kind === "file") {
          const file = item.getAsFile();
          if (file) files.push(file);
        }
      }
      if (files.length > 0) {
        e.preventDefault();
        void addFiles(files);
      }
    },
    [activeChatId, addFiles],
  );

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      if (!isFileDrag(e.dataTransfer)) return;
      e.preventDefault();
      setIsDragging(false);
      if (!activeChatId) return;
      const files = Array.from(e.dataTransfer.files);
      if (files.length > 0) void addFiles(files);
    },
    [activeChatId, addFiles],
  );

  const handleDragOver = useCallback((e: React.DragEvent) => {
    if (!isFileDrag(e.dataTransfer)) return;
    e.preventDefault();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    // Only leave if we exit the container (not just enter a child)
    if (e.currentTarget.contains(e.relatedTarget as Node)) return;
    setIsDragging(false);
  }, []);

  /**
   * A failed send gives its files back: into the row when that chat is still open (unless new files took the row),
   * else into the chat's stash for when it opens again.
   */
  const restoreAttachmentsAfterFailedSend = useCallback(
    (chatId: string, submitted: Attachment[]) => {
      if (submitted.length === 0) return;
      if (useChatStore.getState().activeChatId === chatId) {
        updateAttachments((current) => (current.length === 0 ? submitted : current));
      } else {
        pendingAttachmentDraftsRef.current.set(chatId, submitted);
      }
    },
    [updateAttachments],
  );

  return {
    attachments,
    attachmentsRef,
    pendingAttachmentDraftsRef,
    isReadingAttachments,
    replaceAttachments,
    updateAttachments,
    removeAttachment,
    restoreAttachmentsAfterFailedSend,
    addFiles,
    fileInputRef,
    handlePaste,
    isDragging,
    handleDrop,
    handleDragOver,
    handleDragLeave,
  };
}
