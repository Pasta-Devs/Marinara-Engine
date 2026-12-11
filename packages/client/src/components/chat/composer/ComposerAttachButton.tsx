// ──────────────────────────────────────────────
// Chat: the paperclip button and its hidden file input (shared by ChatInput and ConversationInput)
// ──────────────────────────────────────────────
import type { ChangeEvent, RefObject } from "react";
import { Paperclip } from "lucide-react";
import { cn } from "../../../lib/utils";
import { useTranslation } from "react-i18next";

interface ComposerAttachButtonProps {
  fileInputRef: RefObject<HTMLInputElement | null>;
  /** Lights the button while files are attached. */
  hasAttachments: boolean;
  onFileChange: (e: ChangeEvent<HTMLInputElement>) => void;
  disabled?: boolean;
  /** Extra classes: roleplay adds its disabled look, Conversation adds `shrink-0`. */
  className?: string;
}

export function ComposerAttachButton({
  fileInputRef,
  hasAttachments,
  onFileChange,
  disabled,
  className,
}: ComposerAttachButtonProps) {
  const { t } = useTranslation();
  return (
    <>
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*,application/pdf,.pdf,.txt,.md,.markdown,.json,.jsonl,.csv,.log,.xml,.yaml,.yml"
        multiple
        className="hidden"
        onChange={onFileChange}
      />
      <button
        type="button"
        onClick={() => fileInputRef.current?.click()}
        disabled={disabled}
        className={cn(
          "flex h-9 w-9 items-center justify-center rounded-xl transition-all active:scale-90 sm:h-8 sm:w-8",
          className,
          hasAttachments
            ? "bg-foreground/10 text-foreground/75 ring-1 ring-foreground/20"
            : "text-foreground/40 hover:bg-foreground/10 hover:text-foreground/70",
        )}
        title={t("chat.input.attachFiles")}
        aria-label={t("chat.input.attachFiles")}
      >
        <Paperclip size="1rem" />
      </button>
    </>
  );
}
