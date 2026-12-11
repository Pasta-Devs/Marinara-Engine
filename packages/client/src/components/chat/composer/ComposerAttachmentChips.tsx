// ──────────────────────────────────────────────
// Chat: the attachment chips above the composer (shared by ChatInput and ConversationInput)
// ──────────────────────────────────────────────
import { useMemo, useState } from "react";
import { FileText, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { ChatImage } from "../../../hooks/use-gallery";
import { cn } from "../../../lib/utils";
import { Spinner } from "../../ui/Spinner";
import { ChatImageLightbox } from "../ChatImageLightbox";
import { PDF_ATTACHMENT_MIME_TYPE, type Attachment } from "./composer-attachments";

interface ComposerAttachmentChipsProps {
  attachments: readonly Attachment[];
  isReadingAttachments: boolean;
  onRemove: (index: number) => void;
}

/** Which chip's picture is open in the viewer, and when it opened (the picture's date there). */
export type ComposerAttachmentViewing = { index: number; openedAt: string };

/** A picked picture shown in the shared viewer. It has no gallery row yet, so it carries no chat id. */
function attachmentChatImage(attachment: Attachment, index: number, openedAt: string): ChatImage {
  return {
    id: `composer:${index}:${attachment.name}`,
    chatId: "",
    filePath: attachment.name,
    prompt: "",
    provider: "",
    model: "",
    width: null,
    height: null,
    createdAt: openedAt,
    url: attachment.data,
  };
}

/**
 * The picture viewer a composer chip opens: every picture attached in the filmstrip, no pin and no download (a file
 * on your device, not in a gallery). Shared by these chips and Professor Mari's, which keep their own look.
 */
export function ComposerAttachmentViewer({
  attachments,
  viewing,
  onClose,
  overMari = false,
}: {
  attachments: readonly Attachment[];
  viewing: ComposerAttachmentViewing | null;
  onClose: () => void;
  /** Opened from Professor Mari's window: the viewer sits on her layer, so Escape closes it and not her. */
  overMari?: boolean;
}) {
  const viewer = useMemo(() => {
    if (!viewing) return null;
    const pictures = attachments.flatMap((attachment, index) =>
      attachment.type.startsWith("image/") ? [attachmentChatImage(attachment, index, viewing.openedAt)] : [],
    );
    const current = attachments[viewing.index];
    if (!current?.type.startsWith("image/")) return null;
    return { image: attachmentChatImage(current, viewing.index, viewing.openedAt), pictures, alt: current.name };
  }, [attachments, viewing]);

  if (!viewer) return null;
  return (
    <ChatImageLightbox
      image={viewer.image}
      images={viewer.pictures.length > 1 ? viewer.pictures : undefined}
      alt={viewer.alt}
      pinEnabled={false}
      downloadEnabled={false}
      overMari={overMari}
      onClose={onClose}
    />
  );
}

/** Roleplay's chip for both composers: an image thumbnail (it opens the viewer) or a file icon, the name, and remove. */
export function ComposerAttachmentChips({ attachments, isReadingAttachments, onRemove }: ComposerAttachmentChipsProps) {
  const { t } = useTranslation();
  const [viewing, setViewing] = useState<ComposerAttachmentViewing | null>(null);

  if (attachments.length === 0 && !isReadingAttachments) return null;

  return (
    <>
      <div className="mb-2 flex flex-wrap gap-2" data-composer-attachments="">
        {attachments.map((att, i) => (
          <div
            key={i}
            data-composer-attachment={att.name}
            className="group relative flex items-center gap-1.5 rounded-lg bg-foreground/10 px-2 py-1 text-xs text-foreground/70 ring-1 ring-foreground/10"
          >
            {att.type.startsWith("image/") ? (
              <button
                type="button"
                onClick={() => setViewing({ index: i, openedAt: new Date().toISOString() })}
                className="flex min-w-0 items-center gap-1.5 rounded text-left"
                aria-label={t("chat.input.viewAttachment", { name: att.name })}
                title={t("chat.input.viewAttachment", { name: att.name })}
              >
                <img src={att.data} alt="" className="h-8 w-8 rounded object-cover" />
                <span className="max-w-[7.5rem] truncate">{att.name}</span>
              </button>
            ) : (
              <>
                <FileText
                  size="1rem"
                  className={cn(
                    "shrink-0",
                    att.type === PDF_ATTACHMENT_MIME_TYPE ? "text-[var(--primary)]" : "text-foreground/50",
                  )}
                />
                <span className="max-w-[7.5rem] truncate">{att.name}</span>
              </>
            )}
            <button
              type="button"
              onClick={() => onRemove(i)}
              className="ml-0.5 rounded-full p-0.5 opacity-60 transition-opacity hover:opacity-100"
              aria-label={t("chat.input.removeAttachment", { name: att.name })}
              title={t("chat.input.removeAttachment", { name: att.name })}
            >
              <X size="0.75rem" />
            </button>
          </div>
        ))}
        {isReadingAttachments && (
          <div className="flex items-center gap-1.5 rounded-lg bg-foreground/10 px-2 py-1 text-xs text-foreground/60 ring-1 ring-foreground/10">
            <Spinner size="sm" />
            {t("ui.chat.chatinput.readingFile")}
          </div>
        )}
      </div>
      <ComposerAttachmentViewer attachments={attachments} viewing={viewing} onClose={() => setViewing(null)} />
    </>
  );
}
