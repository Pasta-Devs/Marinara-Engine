import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Pencil, Trash2, VenetianMask, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  getRoleplayCommandActivity,
  placeRoleplayMasks,
  type RoleplayCommandActivity,
  type RoleplayMask,
} from "@marinara-engine/shared";
import { useUpdateMessageExtra } from "../../hooks/use-chats";
import { useRoleplayHtmlArtifactRunning } from "../../hooks/use-roleplay-commands";
import { showConfirmDialog } from "../../lib/app-dialogs";
import { applyInlineMarkdown } from "../../lib/markdown";
import { isMessageControl } from "../../lib/message-controls";
import { useChatStore } from "../../stores/chat.store";
import { SettingsSwitch } from "../panels/settings/SettingControls";
import { Modal } from "../ui/Modal";
import { Popover } from "../ui/Popover";
import { Textarea } from "../ui/Input";
import type { MessageNoteSharing } from "./MessageMarks";

const ACTION_CLASS =
  "inline-flex min-h-11 items-center gap-1.5 rounded-lg px-3 text-sm text-[var(--primary)] hover:bg-[var(--primary)]/10 focus-visible:outline focus-visible:outline-[var(--primary)] disabled:opacity-40";

/** A masked phrase in the prose, where the chat marks masks: it reads as the text around it and opens its truth. */
export function RoleplayMaskPhrase({
  mask,
  children,
  onEdit,
}: {
  mask: Pick<RoleplayMask, "command">;
  children: ReactNode;
  onEdit: () => void;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  const editRef = useRef<HTMLButtonElement>(null);
  return (
    <>
      <span
        ref={ref}
        role="button"
        tabIndex={0}
        aria-haspopup="dialog"
        aria-expanded={open}
        // Named by its own text, so it reads as part of the sentence.
        aria-description={t("roleplay.commands.mask.phrase")}
        data-roleplay-mask
        // The padding grows only what a finger can hit; an inline box's own padding doesn't move the lines.
        className="cursor-pointer rounded-sm underline decoration-current/45 decoration-dotted underline-offset-4 hover:decoration-current focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--primary)] pointer-coarse:py-3"
        onClick={(event) => {
          if (isMessageControl(event.target, event.currentTarget)) return;
          event.stopPropagation();
          setOpen(!open);
        }}
        onDoubleClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => {
          if (event.key !== "Enter" && event.key !== " ") return;
          if (isMessageControl(event.target, event.currentTarget)) return;
          event.preventDefault();
          event.stopPropagation();
          setOpen(!open);
        }}
      >
        {children}
      </span>
      {open && (
        <Popover
          open
          onClose={() => setOpen(false)}
          anchorRef={ref}
          initialFocusRef={editRef}
          role="dialog"
          aria-label={t("roleplay.commands.mask.truth")}
          className="w-[min(20rem,calc(100vw-1rem))] p-3 text-sm"
        >
          <p className="text-xs font-medium text-[var(--muted-foreground)]">{t("roleplay.commands.mask.truth")}</p>
          <p className="mt-1 whitespace-pre-wrap break-words">{mask.command.truth}</p>
          <div className="mt-1 flex justify-end">
            <button
              ref={editRef}
              type="button"
              className={ACTION_CLASS}
              onClick={() => {
                setOpen(false);
                onEdit();
              }}
            >
              <Pencil size="0.875rem" aria-hidden />
              {t("roleplay.commands.activity.edit")}
            </button>
          </div>
        </Popover>
      )}
    </>
  );
}

/** The masks of one message: the phrase each shows, the truth behind it and, in an Individual group, who knows it. */
export function RoleplayMasksDialog({
  message,
  extra,
  isStreaming,
  cast,
  focusIndex,
  inline = false,
  onClose,
}: {
  message: { id: string; chatId: string; activeSwipeIndex: number; content: string; characterId?: string | null };
  extra: Record<string, unknown>;
  isStreaming: boolean;
  cast: MessageNoteSharing | undefined;
  /** The mask whose truth takes the focus, when Edit on its phrase opened this. */
  focusIndex: number | null;
  /** Under its message instead of in a window: the new layout edits in place. */
  inline?: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const mutation = useUpdateMessageExtra(message.chatId);
  const chatGenerating = useChatStore(
    (state) =>
      state.abortControllers.has(message.chatId) || (state.isStreaming && state.streamingChatId === message.chatId),
  );
  const artifactRunning = useRoleplayHtmlArtifactRunning(message.chatId);
  const [error, setError] = useState("");
  const activity = getRoleplayCommandActivity(extra);
  const masks = placeRoleplayMasks(message.content, activity);
  const save = async (index: number, change: Partial<RoleplayCommandActivity>) => {
    setError("");
    try {
      await mutation.mutateAsync({
        messageId: message.id,
        swipeIndex: message.activeSwipeIndex,
        extra: {
          roleplayCommandActivity: activity.map((item, at) => (at === index ? { ...item, ...change } : item)),
        },
      });
    } catch {
      setError(t("roleplay.commands.activity.saveFailed"));
    }
  };
  // The narrator and the character who wrote the message always know the truth.
  const others =
    cast?.available && cast.characters.length > 1
      ? cast.characters.filter(({ id }) => id !== cast.narratorId && id !== message.characterId)
      : [];
  const content = (
    <div className="space-y-3 text-sm" data-roleplay-masks>
      <p className="text-xs text-[var(--muted-foreground)]">
        {t(masks.length ? "roleplay.commands.mask.dialogHint" : "roleplay.commands.mask.none")}
      </p>
      {masks.map((mask) => (
        <MaskCard
          key={`${mask.index}-${mask.activity.raw}`}
          mask={mask}
          others={others}
          focused={mask.index === focusIndex}
          pending={isStreaming || chatGenerating || artifactRunning || mutation.isPending}
          save={(change) => save(mask.index, change)}
        />
      ))}
      {error && <p role="alert">{error}</p>}
    </div>
  );
  if (inline) return <MasksInline onClose={onClose}>{content}</MasksInline>;
  return (
    <Modal open onClose={onClose} title={t("roleplay.commands.mask.label")} width="max-w-lg">
      {content}
    </Modal>
  );
}

/** The masks in a box of their own under the message they belong to. */
function MasksInline({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  const { t } = useTranslation();
  const id = useId();
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const box = ref.current;
    if (!box) return;
    // The truth that Edit asked for, else the box itself, so a keyboard or screen reader lands in it.
    (box.querySelector<HTMLElement>("[data-autofocus]") ?? box).focus({ preventScroll: true });
    box.scrollIntoView({ block: "nearest" });
  }, []);
  return (
    <section
      ref={ref}
      tabIndex={-1}
      aria-labelledby={id}
      data-mari-part="masks"
      className="mt-1 rounded-xl border border-[var(--border)] bg-[var(--background)] p-3 text-[var(--foreground)] outline-none"
      onClick={(event) => event.stopPropagation()}
      onDoubleClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === "Escape") onClose();
      }}
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 id={id} className="text-sm font-semibold">
          {t("roleplay.commands.mask.label")}
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label={t("common.close")}
          title={t("common.close")}
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[var(--muted-foreground)] hover:bg-[var(--accent)] hover:text-[var(--foreground)] focus-visible:outline focus-visible:outline-[var(--primary)]"
        >
          <X size="1rem" aria-hidden />
        </button>
      </div>
      {children}
    </section>
  );
}

function MaskCard({
  mask,
  others,
  focused,
  pending,
  save,
}: {
  mask: RoleplayMask;
  others: Array<{ id: string; name: string }>;
  focused: boolean;
  pending: boolean;
  save: (change: Partial<RoleplayCommandActivity>) => Promise<void>;
}) {
  const { t } = useTranslation();
  const id = useId();
  const { command, activity } = mask;
  const [truth, setTruth] = useState(command.truth);
  const knownBy = activity.maskKnownBy ?? [];
  return (
    <section
      aria-labelledby={`${id}-phrase`}
      className="space-y-2 rounded-lg border border-[var(--border)] bg-[var(--card)] p-3"
    >
      <h3 id={`${id}-phrase`} className="flex items-start gap-2 whitespace-pre-wrap break-words font-medium">
        <VenetianMask size="1rem" className="mt-0.5 shrink-0 text-[var(--muted-foreground)]" aria-hidden />
        <span className="min-w-0">{applyInlineMarkdown(command.show, id)}</span>
      </h3>
      <label htmlFor={`${id}-truth`} className="block text-xs text-[var(--muted-foreground)]">
        {t("roleplay.commands.mask.truth")}
      </label>
      <Textarea
        id={`${id}-truth`}
        data-autofocus={focused || undefined}
        value={truth}
        rows={2}
        maxLength={4_000}
        onChange={(event) => setTruth(event.target.value)}
        className="w-full resize-y"
      />
      {others.length > 0 && (
        <fieldset className="min-w-0 space-y-1">
          <legend className="text-xs text-[var(--muted-foreground)]">{t("roleplay.commands.mask.knownBy")}</legend>
          <p className="text-[0.6875rem] text-[var(--muted-foreground)]">{t("roleplay.commands.mask.knownByHint")}</p>
          {others.map((character) => (
            <SettingsSwitch
              key={character.id}
              label={character.name}
              checked={knownBy.includes(character.id)}
              disabled={pending}
              labelPosition="start"
              onChange={(knows) =>
                void save({
                  maskKnownBy: knows
                    ? [...knownBy, character.id]
                    : knownBy.filter((characterId) => characterId !== character.id),
                })
              }
              className="min-h-11 justify-between"
              labelClassName="wrap-anywhere"
              switchClassName="relative before:absolute before:-inset-3"
            />
          ))}
        </fieldset>
      )}
      <div className="flex flex-wrap justify-end gap-1">
        <button
          type="button"
          className={ACTION_CLASS}
          disabled={pending}
          onClick={async () => {
            if (
              await showConfirmDialog({
                title: t("roleplay.commands.mask.removeTitle"),
                message: t("roleplay.commands.mask.removeDescription"),
                confirmLabel: t("roleplay.commands.mask.remove"),
                cancelLabel: t("roleplay.commands.activity.cancel"),
                tone: "destructive",
              })
            )
              await save({ deleted: true });
          }}
        >
          <Trash2 size="0.875rem" aria-hidden />
          {t("roleplay.commands.mask.remove")}
        </button>
        <button
          type="button"
          className={ACTION_CLASS}
          disabled={pending || !truth.trim() || truth.trim() === command.truth}
          onClick={() => void save({ command: { ...command, truth: truth.trim() } })}
        >
          {t("roleplay.commands.activity.save")}
        </button>
      </div>
    </section>
  );
}
