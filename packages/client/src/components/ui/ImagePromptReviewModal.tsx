import { Send, X } from "lucide-react";
import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Modal } from "./Modal";
import { SHEET_BUTTON_PRIMARY, SHEET_BUTTON_QUIET } from "./neutral-surface-styles";
import { useTranslation as useUiTranslation } from "react-i18next";
import { Spinner } from "./Spinner";

export type ImagePromptReviewKind = "background" | "illustration" | "portrait" | "sprite" | "avatar" | "video";

export type ImagePromptReviewCharacterPrompt = {
  name: string;
  prompt: string;
  negativePrompt?: string;
  position?: { x: number; y: number };
};

export type ImagePromptReviewItem = {
  id: string;
  kind: ImagePromptReviewKind;
  title: string;
  prompt: string;
  negativePrompt?: string;
  width?: number;
  height?: number;
  details?: string;
  maxLength?: number;
  /** Native per-character captions (NovelAI). Shown read-only; they ride along with the review result. */
  characterPrompts?: ImagePromptReviewCharacterPrompt[];
  /** A selfie's caption from its prompt writer. Not shown; the caller sends it back with the reviewed prompt. */
  caption?: string;
};

export type ImagePromptOverride = {
  id: string;
  prompt: string;
  negativePrompt?: string;
};

type ImagePromptReviewModalProps = {
  open: boolean;
  items: ImagePromptReviewItem[];
  isSubmitting?: boolean;
  mediaType?: "image" | "video";
  /** Shown above the prompts, such as why the request failed before. */
  notice?: ReactNode;
  /** The confirm button's label; Generate when not given. */
  confirmLabel?: string;
  onCancel: () => void;
  onConfirm: (overrides: ImagePromptOverride[]) => void;
};

export function ImagePromptReviewModal({
  open,
  items,
  isSubmitting = false,
  mediaType = "image",
  notice,
  confirmLabel,
  onCancel,
  onConfirm,
}: ImagePromptReviewModalProps) {
  const { t: localizeUi } = useUiTranslation();
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [negativeDrafts, setNegativeDrafts] = useState<Record<string, string>>({});
  const initializedSourceKeyRef = useRef<string | null>(null);
  const draftSource = useMemo(() => {
    const entries = items.map((item) => [item.id, item.prompt, item.negativePrompt ?? ""]);
    return {
      key: JSON.stringify(entries),
      drafts: Object.fromEntries(items.map((item) => [item.id, item.prompt])),
      negativeDrafts: Object.fromEntries(items.map((item) => [item.id, item.negativePrompt ?? ""])),
    };
  }, [items]);

  // Before paint: set after it, the prompts overwrote what was typed into the dialog's first frame (#9968).
  useLayoutEffect(() => {
    if (!open) {
      initializedSourceKeyRef.current = null;
      return;
    }
    if (initializedSourceKeyRef.current === draftSource.key) return;
    initializedSourceKeyRef.current = draftSource.key;
    setDrafts(draftSource.drafts);
    setNegativeDrafts(draftSource.negativeDrafts);
  }, [draftSource, open]);

  const hasEmptyPrompt = useMemo(() => items.some((item) => !(drafts[item.id] ?? item.prompt).trim()), [drafts, items]);
  const mediaLabel = mediaType === "video" ? "video" : "image";
  const mediaTitle = mediaType === "video" ? "Video" : "Image";

  const handleConfirm = () => {
    if (hasEmptyPrompt || isSubmitting) return;
    onConfirm(
      items.map((item) => {
        const negativePrompt = (negativeDrafts[item.id] ?? item.negativePrompt ?? "").trim();
        return {
          id: item.id,
          prompt: (drafts[item.id] ?? item.prompt).trim(),
          ...(item.negativePrompt !== undefined || negativePrompt ? { negativePrompt } : {}),
        };
      }),
    );
  };

  return (
    <Modal
      open={open}
      onClose={onCancel}
      closeDisabled={isSubmitting}
      title={
        items.length === 1
          ? localizeUi("ui.ui.imagepromptreviewmodal.reviewValue1Prompt", { value1: mediaTitle })
          : localizeUi("ui.ui.imagepromptreviewmodal.reviewValue1Prompts", { value1: mediaTitle })
      }
      width="max-w-4xl"
      pullToClose={false}
      closeButtonClassName="max-sm:hidden"
      footer={
        <>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={isSubmitting || hasEmptyPrompt}
            className={SHEET_BUTTON_PRIMARY}
          >
            {isSubmitting ? <Spinner size="sm" /> : <Send size="0.875rem" />}
            {confirmLabel ?? localizeUi("ui.characters.characterclipcard.generate")}
          </button>
          <button type="button" onClick={onCancel} disabled={isSubmitting} className={SHEET_BUTTON_QUIET}>
            <X size="0.875rem" />
            {localizeUi("chat.delete.dialog.cancel")}
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {notice}
        <div className="text-xs leading-relaxed text-[var(--muted-foreground)]">
          {localizeUi("ui.ui.imagepromptreviewmodal.editThePrompt")}
          {items.length === 1 ? "" : localizeUi("ui.noodle.stageprofileview.s")}{" "}
          {localizeUi("ui.ui.imagepromptreviewmodal.belowBeforeMarinaraSendsThe")} {mediaLabel}{" "}
          {localizeUi("ui.ui.imagepromptreviewmodal.request")}
          {items.length === 1 ? "" : localizeUi("ui.noodle.stageprofileview.s")}{" "}
          {localizeUi("ui.ui.imagepromptreviewmodal.toYourProvider")}
        </div>

        <div className="min-h-0 flex-1 space-y-3">
          {items.map((item) => {
            const value = drafts[item.id] ?? item.prompt;
            const negativeValue = negativeDrafts[item.id] ?? item.negativePrompt ?? "";
            const itemDetails =
              item.details ??
              (typeof item.width === "number" && typeof item.height === "number" ? `${item.width}x${item.height}` : "");
            return (
              <label
                key={item.id}
                className="flex flex-col gap-2 rounded-xl bg-[var(--secondary)]/55 p-3 ring-1 ring-[var(--border)]"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold text-[var(--foreground)]">{item.title}</div>
                    <div className="mt-0.5 text-[0.625rem] text-[var(--muted-foreground)]">
                      {/* Only the kind is capitalized: the details carry account names and model IDs as written. */}
                      <span className="capitalize">{item.kind}</span>
                      {itemDetails ? localizeUi("ui.ui.imagepromptreviewmodal.value1", { value1: itemDetails }) : ""}
                    </div>
                  </div>
                  <span className="rounded-md bg-[var(--background)] px-2 py-1 text-[0.625rem] text-[var(--muted-foreground)] ring-1 ring-[var(--border)]">
                    {value.trim().length}
                    {item.maxLength
                      ? localizeUi("ui.ui.imagepromptreviewmodal.value1_1d0dfc9", { value1: item.maxLength })
                      : ""}{" "}
                    {localizeUi("ui.panels.promptoverrideseditorbody.chars")}
                  </span>
                </div>
                <textarea
                  value={value}
                  onChange={(event) => setDrafts((current) => ({ ...current, [item.id]: event.target.value }))}
                  maxLength={item.maxLength}
                  rows={8}
                  spellCheck={false}
                  className="min-h-40 resize-y rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2 font-mono text-xs leading-relaxed text-[var(--foreground)] outline-none placeholder:text-[var(--muted-foreground)]/70 focus:border-[var(--primary)]"
                />
                {(item.negativePrompt !== undefined || negativeValue) && (
                  <div className="flex flex-col gap-1">
                    <span className="text-[0.625rem] font-medium text-[var(--muted-foreground)]">
                      {localizeUi("ui.agents.agenteditor.negativePrompt")}
                    </span>
                    <textarea
                      value={negativeValue}
                      onChange={(event) =>
                        setNegativeDrafts((current) => ({ ...current, [item.id]: event.target.value }))
                      }
                      rows={4}
                      spellCheck={false}
                      className="min-h-24 resize-y rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2 font-mono text-xs leading-relaxed text-[var(--foreground)] outline-none placeholder:text-[var(--muted-foreground)]/70 focus:border-[var(--primary)]"
                    />
                  </div>
                )}
                {item.characterPrompts && item.characterPrompts.length > 0 && (
                  <div className="flex flex-col gap-1">
                    <span className="text-[0.625rem] font-medium text-[var(--muted-foreground)]">
                      {localizeUi("ui.ui.imagepromptreviewmodal.characterPrompts", {
                        value1: item.characterPrompts.length,
                      })}
                    </span>
                    <ul className="flex flex-col gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2 font-mono text-xs leading-relaxed text-[var(--foreground)]">
                      {item.characterPrompts.map((character, index) => (
                        <li key={`${item.id}-character-${index}`} className="flex flex-col gap-0.5">
                          <span className="font-semibold">
                            {character.name}
                            {character.position ? (
                              <span className="ml-2 font-normal text-[var(--muted-foreground)]">
                                {localizeUi("ui.ui.imagepromptreviewmodal.characterPosition", {
                                  value1: character.position.x.toFixed(2),
                                  value2: character.position.y.toFixed(2),
                                })}
                              </span>
                            ) : null}
                          </span>
                          <span className="whitespace-pre-wrap break-words">{character.prompt}</span>
                          {character.negativePrompt ? (
                            <span className="whitespace-pre-wrap break-words text-[var(--muted-foreground)]">
                              {localizeUi("ui.ui.imagepromptreviewmodal.characterNegative", {
                                value1: character.negativePrompt,
                              })}
                            </span>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </label>
            );
          })}
        </div>

        <div>
          {hasEmptyPrompt ? (
            <span className="text-[0.625rem] text-[var(--destructive)]">
              {localizeUi("ui.chat.summarypopover.every")} {mediaLabel}{" "}
              {localizeUi("ui.ui.imagepromptreviewmodal.requestNeedsAPrompt")}
            </span>
          ) : (
            <span className="text-[0.625rem] text-[var(--muted-foreground)]">
              {items.length} {localizeUi("ui.ui.imagepromptreviewmodal.request")}
              {items.length === 1 ? "" : localizeUi("ui.noodle.stageprofileview.s")}{" "}
              {localizeUi("ui.ui.imagepromptreviewmodal.ready")}
            </span>
          )}
        </div>
      </div>
    </Modal>
  );
}
