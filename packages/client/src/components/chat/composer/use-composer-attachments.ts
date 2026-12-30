// Chat: Composer attachments (shared by ChatInput and ConversationInput)
import { useCallback, useEffect, useRef, useState } from "react";
import type { TFunction } from "i18next";
import { toast } from "sonner";
import { prepareImageAttachment } from "../../../lib/chat-attachment-images";
import { readBlobAsDataUrl } from "../../../lib/read-file";
import { isFileDrag } from "../../../lib/chat-resource-drag";
import { useChatStore } from "../../../stores/chat.store";
import {
  inferAttachmentType,
  isSupportedChatAttachment,
  type Attachment,
  type GalleryLink,
} from "./composer-attachments";

const MAX_ATTACHMENT_BYTES = 20 * 1024 * 1024;

/**
 * Each chat's unsent files while another chat is open. It lives outside the composer because both composers are
 * rebuilt on every chat switch, which wiped a per-composer stash. Memory only: pictures as data URLs would overflow
 * localStorage, so a reload clears them (the typed text survives, in the chat store).
 */
const attachmentDraftsByChat = new Map<string, Attachment[]>();

/** `current` plus the files of `added` it does not hold yet, so a file given back twice still shows once. */
function withFiles(current: Attachment[], added: readonly Attachment[]): Attachment[] {
  const missing = added.filter((file) => !current.includes(file));
  return missing.length > 0 ? [...current, ...missing] : current;
}

/**
 * Adds files to a chat's stash. Every writer merges: a send that fails late, a slow read and a composer leaving the
 * chat can each stash files for the same chat, and none of them may drop what another put there.
 */
function stashFilesForChat(chatId: string, files: readonly Attachment[]) {
  if (files.length === 0) return;
  attachmentDraftsByChat.set(chatId, withFiles(attachmentDraftsByChat.get(chatId) ?? [], files));
}

interface UseComposerAttachmentsOptions {
  activeChatId: string | null;
  localizeUi: TFunction;
  /** Each composer keeps its own "too large" copy; pass a stable (useCallback) function. */
  notifyTooLarge: (fileName: string) => void;
}

/**
 * Attachment state, per-chat stash and file intake (picker, paste, drop) shared by both composers.
 * It also keeps each chat's files across chat switches. The send paths stay in each composer: they clear the row
 * with `replaceAttachments` and give files back after a failed send with `restoreAttachmentsAfterFailedSend`.
 */
export function useComposerAttachments({ activeChatId, localizeUi, notifyTooLarge }: UseComposerAttachmentsOptions) {
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [pendingAttachmentReadsByChat, setPendingAttachmentReadsByChat] = useState<Record<string, number>>({});
  const [isDragging, setIsDragging] = useState(false);
  const attachmentsRef = useRef<Attachment[]>([]);
  const showingChatIdRef = useRef<string | null>(null);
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

  /** Whether this composer shows `chatId` right now; one the chat switch already replaced does not. */
  const isShowingChat = useCallback(
    (chatId: string) => showingChatIdRef.current === chatId && useChatStore.getState().activeChatId === chatId,
    [],
  );

  // ponytail: files that land after the chat was left and opened again (a slow read, a send that failed meanwhile)
  // wait in the stash until the chat opens the next time, as the typed text does. A refused command's come at once
  // (`takeStashedFiles`); doing that for the others would need the stash in a store the new composer subscribes to.
  const appendAttachmentForChat = useCallback(
    (chatId: string, attachment: Attachment) => {
      if (isShowingChat(chatId)) {
        updateAttachments((prev) => [...prev, attachment]);
        return;
      }
      stashFilesForChat(chatId, [attachment]);
    },
    [isShowingChat, updateAttachments],
  );

  // Opening a chat takes its stashed files; leaving it (the composer is rebuilt) stashes the row again.
  useEffect(() => {
    showingChatIdRef.current = activeChatId;
    const stashed = activeChatId ? attachmentDraftsByChat.get(activeChatId) : undefined;
    if (activeChatId) attachmentDraftsByChat.delete(activeChatId);
    replaceAttachments(stashed ?? []);
    return () => {
      showingChatIdRef.current = null;
      const row = attachmentsRef.current;
      if (activeChatId) stashFilesForChat(activeChatId, row);
    };
  }, [activeChatId, replaceAttachments]);

  const removeAttachment = useCallback(
    (idx: number) => {
      updateAttachments((prev) => prev.filter((_, i) => i !== idx));
    },
    [updateAttachments],
  );

  const addFiles = useCallback(
    /**
     * Resolves to how many files were attached; the ones it refuses or can't read get a toast. `gallery` marks an
     * image as a picture from the chat's gallery, which the sent message can then regenerate.
     */
    async (files: FileList | File[], gallery?: GalleryLink): Promise<number> => {
      const originChatId = useChatStore.getState().activeChatId;
      if (!originChatId) return 0;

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

      if (acceptedFiles.length === 0) return 0;
      adjustPendingAttachmentReads(originChatId, acceptedFiles.length);
      let attached = 0;

      for (const file of acceptedFiles) {
        const displayName = file.name || "pasted-file";
        if (file.type.startsWith("image/")) {
          try {
            appendAttachmentForChat(originChatId, { ...(await prepareImageAttachment(file, displayName)), ...gallery });
            attached += 1;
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
          attached += 1;
        } catch {
          toast.error(localizeUi("ui.chat.chatinput.failedToReadValue1", { value1: displayName }));
        } finally {
          adjustPendingAttachmentReads(originChatId, -1);
        }
      }
      return attached;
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
   * A failed send gives its files back, next to any the user attached since: into the row when that chat is still
   * open, else into the chat's stash for when it opens again. Text works differently (newer text keeps the box)
   * because two texts cannot share it; two sets of files can.
   */
  const restoreAttachmentsAfterFailedSend = useCallback(
    (chatId: string, submitted: Attachment[]) => {
      if (submitted.length === 0) return;
      if (isShowingChat(chatId)) {
        updateAttachments((current) => withFiles(current, submitted));
      } else {
        stashFilesForChat(chatId, submitted);
      }
    },
    [isShowingChat, updateAttachments],
  );

  /** Files stashed for the open chat since it was opened: a refused command hands its text over at the same time. */
  const takeStashedFiles = useCallback(() => {
    if (!activeChatId || !isShowingChat(activeChatId)) return;
    const stashed = attachmentDraftsByChat.get(activeChatId);
    if (!stashed) return;
    attachmentDraftsByChat.delete(activeChatId);
    updateAttachments((current) => withFiles(current, stashed));
  }, [activeChatId, isShowingChat, updateAttachments]);

  return {
    attachments,
    isReadingAttachments,
    replaceAttachments,
    updateAttachments,
    removeAttachment,
    restoreAttachmentsAfterFailedSend,
    takeStashedFiles,
    addFiles,
    fileInputRef,
    handlePaste,
    isDragging,
    handleDrop,
    handleDragOver,
    handleDragLeave,
  };
}
