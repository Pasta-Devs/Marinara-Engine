import { useMemo } from "react";
import { BookOpen, Check, Hash, MessageCircle, MoreHorizontal, Pencil, Star, User } from "lucide-react";
import { useTranslation as useUiTranslation } from "react-i18next";
import { toast } from "sonner";
import { useCharacter, usePersona } from "../../hooks/use-characters";
import { useSetLorebooksEnabled, type LorebookListItem } from "../../hooks/use-lorebooks";
import { formatEstimatedTokens } from "../../lib/character-token-count";
import { containsChatHtml } from "../../lib/chat-html";
import type { ChatResourceDragPayload } from "../../lib/chat-resource-drag";
import { applyInlineMarkdown, renderMarkdownBlocks } from "../../lib/markdown";
import { cn, getAvatarCropStyle } from "../../lib/utils";
import type { CardLibraryKind } from "../../stores/ui.store";
import { ChatResourceActionButton } from "../chat/ChatResourceActionButton";
import { Modal } from "../ui/Modal";
import { SHEET_BUTTON_PRIMARY, SHEET_BUTTON_SECONDARY } from "../ui/neutral-surface-styles";
import { AvatarImage } from "./AvatarImage";
import {
  toCharacterLibraryCard,
  toLorebookLibraryCard,
  toPersonaLibraryCard,
  type LibraryCard,
} from "./card-preview-data";
import { CreatorNotesHtml } from "./CreatorNotesHtml";

const creatorNotesClass = "px-4 py-3 text-sm leading-6 text-[var(--marinara-chat-chrome-panel-text)]";

const PREVIEW_KINDS = {
  characters: {
    singular: "character",
    resource: "character",
    placeholderClass: "mari-avatar-placeholder--character",
    PlaceholderIcon: User,
    editNounKey: "ui.characters.cardlibrarydetailcard.character",
  },
  personas: {
    singular: "persona",
    resource: "persona",
    placeholderClass: "mari-avatar-placeholder--persona",
    PlaceholderIcon: User,
    editNounKey: "ui.characters.cardlibrarydetailcard.persona",
  },
  lorebooks: {
    singular: "lorebook",
    resource: "lorebook",
    placeholderClass: "mari-avatar-placeholder--lorebook",
    PlaceholderIcon: BookOpen,
    editNounKey: "ui.characters.cardlibrarydetailcard.lorebook",
  },
} as const;

function truncateText(content: string, maxLength: number) {
  if (content.length <= maxLength) return content;
  return `${content.slice(0, maxLength - 3).trimEnd()}...`;
}

function CardPreviewBody({ card, kind }: { card: LibraryCard; kind: CardLibraryKind }) {
  const { t: localizeUi } = useUiTranslation();
  const config = PREVIEW_KINDS[kind];
  const { PlaceholderIcon } = config;
  const notesHoldHtml = useMemo(() => containsChatHtml(card.creatorNotes), [card.creatorNotes]);

  return (
    <div className="space-y-4">
      <div className="overflow-hidden rounded-2xl border border-[var(--marinara-chat-chrome-panel-border)] bg-[var(--background)]/70">
        <div
          className={cn(
            "mari-avatar-placeholder relative mx-auto mt-4 aspect-square w-48 max-w-[70%] overflow-hidden rounded-2xl",
            config.placeholderClass,
          )}
        >
          {card.avatarPath ? (
            <AvatarImage
              src={card.avatarPath}
              alt={card.name}
              iconSize="2.5rem"
              className="h-full w-full object-cover"
              style={getAvatarCropStyle(card.avatarCrop)}
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-[var(--marinara-chat-chrome-panel-title)]">
              <PlaceholderIcon size="2.5rem" />
            </div>
          )}
        </div>

        <div className="space-y-4 p-5">
          <div>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="truncate text-xl font-semibold text-[var(--marinara-chat-chrome-panel-title)] sm:text-2xl">
                  {card.name}
                </h2>
                {card.title && (
                  <p className="mt-1 truncate text-sm italic text-[var(--marinara-chat-chrome-panel-muted)]">
                    {card.title}
                  </p>
                )}
                {card.meta && (
                  <p className="mt-1 text-xs font-semibold uppercase tracking-[0.22em] text-[var(--marinara-chat-chrome-panel-muted)]">
                    {card.meta}
                  </p>
                )}
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1.5">
                {card.tokenEstimate !== undefined && (
                  <span
                    className="mari-chrome-muted-badge gap-1 px-2.5 py-1 text-[0.6875rem]"
                    title={localizeUi(
                      "ui.characters.cardlibrarydetailcard.estimatedFromValue1CardTextFieldsActualTokenizerCounts",
                      { value1: config.singular },
                    )}
                  >
                    <Hash size="0.75rem" />
                    {formatEstimatedTokens(card.tokenEstimate, localizeUi)}
                  </span>
                )}
                {card.entryCount !== undefined && (
                  <span className="mari-chrome-muted-badge gap-1 px-2.5 py-1 text-[0.6875rem]">
                    <BookOpen size="0.75rem" />
                    {localizeUi("chat.settings.inlineLorebook.entryCount", { count: card.entryCount })}
                  </span>
                )}
                {card.favorite && (
                  <span
                    data-character-favorite-indicator="detail"
                    className="mari-chrome-accent-surface mari-accent-animated mari-chrome-tag inline-flex items-center gap-1 px-2.5 py-1 text-[0.6875rem] font-medium"
                  >
                    <Star size="0.75rem" className="fill-current" />{" "}
                    {localizeUi("ui.characters.cardlibrarydetailcard.favorite")}
                  </span>
                )}
              </div>
            </div>

            {card.hasExplicitSummary && (
              <section className="mt-4 rounded-2xl border border-[var(--marinara-chat-chrome-panel-border)] bg-[var(--marinara-chat-chrome-highlight-bg)] px-4 py-3">
                <h3 className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--marinara-chat-chrome-panel-muted)]">
                  {localizeUi("ui.characters.summary.label")}
                </h3>
                <div className="mari-message-content mt-3 whitespace-pre-wrap text-sm leading-6 text-[var(--marinara-chat-chrome-panel-text)]">
                  {renderMarkdownBlocks(card.summary, applyInlineMarkdown, `summary-${card.id}`)}
                </div>
              </section>
            )}

            {card.creatorNotes && (
              // The height limit sits on this box, not on the notes in it: a card's CSS can restyle its own box, but it
              // reaches nothing around it. globals.css stops a scroll at the end of every .overflow-y-auto box, and
              // here it has to go on to the page. The key starts the next card's notes at the top.
              <div
                key={card.id}
                data-library-creator-notes
                role="region"
                aria-label={localizeUi("ui.characters.metadatatab.creatorNotes")}
                tabIndex={0}
                className="mt-4 max-h-64 overflow-x-hidden overflow-y-auto !overscroll-y-auto rounded-2xl border border-[var(--marinara-chat-chrome-panel-border)] bg-[var(--marinara-chat-chrome-highlight-bg)] contain-paint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
              >
                {notesHoldHtml ? (
                  <CreatorNotesHtml content={card.creatorNotes} className={cn(creatorNotesClass, "wrap-anywhere")} />
                ) : (
                  <div
                    className={cn(creatorNotesClass, "mari-message-content whitespace-pre-wrap [&_img]:!max-w-full")}
                  >
                    {renderMarkdownBlocks(card.creatorNotes, applyInlineMarkdown, `creator-notes-${card.id}`)}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {card.sections.length > 0 && (
        <div className="space-y-3">
          {card.sections.map((section) => (
            <section
              key={section.title}
              className="rounded-2xl border border-[var(--marinara-chat-chrome-panel-border)] bg-[var(--background)]/65 p-4"
            >
              <h3 className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--marinara-chat-chrome-panel-muted)]">
                {localizeUi(section.title)}
              </h3>
              <div className="mari-message-content mt-3 whitespace-pre-wrap text-sm leading-6 text-[var(--marinara-chat-chrome-panel-text)]">
                {renderMarkdownBlocks(
                  truncateText(section.content, section.title === "ui.cardLibrary.sections.openingMessage" ? 420 : 620),
                  applyInlineMarkdown,
                  `card-${card.id}-${section.title}`,
                )}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

export type CardPreviewTarget =
  { kind: "characters" | "personas"; id: string } | { kind: "lorebooks"; id: string; lorebook: LorebookListItem };

/** The card a preview shows. Characters and personas are read by id, so cards in folders work too. */
function usePreviewCard(target: CardPreviewTarget): { card: LibraryCard | null; failed: boolean; retry: () => void } {
  const character = useCharacter(target.kind === "characters" ? target.id : null);
  const persona = usePersona(target.kind === "personas" ? target.id : null);
  const query = target.kind === "personas" ? persona : character;
  const retry = () => void query.refetch();
  if (target.kind === "lorebooks") return { card: toLorebookLibraryCard(target.lorebook), failed: false, retry };
  if (target.kind === "personas") {
    return { card: persona.data ? toPersonaLibraryCard(persona.data) : null, failed: persona.isError, retry };
  }
  const row = character.data as
    (Omit<Parameters<typeof toCharacterLibraryCard>[0], "parsed"> & { data: string }) | undefined;
  if (!row) return { card: null, failed: character.isError, retry };
  try {
    return { card: toCharacterLibraryCard({ ...row, parsed: JSON.parse(row.data) }), failed: false, retry };
  } catch {
    return { card: null, failed: true, retry };
  }
}

/** What a tap on a grid tile opens: the card's contents and what you can do with it. */
export function CardPreviewModal({
  target,
  name,
  onClose,
  onEdit,
  onStartChat,
  onMore,
}: {
  target: CardPreviewTarget;
  name: string;
  onClose: () => void;
  onEdit: () => void;
  onStartChat?: () => void;
  /** Opens the row's own menu (move, export, duplicate, delete) where the button is. */
  onMore: (x: number, y: number) => void;
}) {
  const { t: localizeUi } = useUiTranslation();
  const { card, failed, retry } = usePreviewCard(target);
  const setLorebooksEnabled = useSetLorebooksEnabled();
  const config = PREVIEW_KINDS[target.kind];
  const payload: ChatResourceDragPayload = { version: 1, kind: config.resource, ids: [target.id], label: name };
  const active = target.kind === "lorebooks" && target.lorebook.enabled;

  return (
    <Modal
      open
      onClose={onClose}
      title={name}
      width="max-w-lg"
      dataComponent="CardPreviewModal"
      footer={
        <div className="flex flex-wrap justify-end gap-2 max-sm:flex-col-reverse">
          <button
            type="button"
            className={SHEET_BUTTON_SECONDARY}
            aria-haspopup="menu"
            onClick={(event) => {
              const rect = event.currentTarget.getBoundingClientRect();
              onClose();
              // The menu returns focus to whatever held it when it opened. Wait for the dialog to hand focus back to
              // the card's tile (it does so a frame after unmounting), or Escape in the menu drops it on the page.
              // Escape during that wait cancels the menu.
              const cancel = (key: KeyboardEvent) => {
                if (key.key !== "Escape") return;
                cancelAnimationFrame(frame);
                window.removeEventListener("keydown", cancel, true);
              };
              let frame = requestAnimationFrame(() => {
                frame = requestAnimationFrame(() => {
                  window.removeEventListener("keydown", cancel, true);
                  onMore(rect.left, rect.top);
                });
              });
              window.addEventListener("keydown", cancel, true);
            }}
          >
            <MoreHorizontal size="0.875rem" />
            {localizeUi("ui.librarytoolbar.moreActions")}
          </button>
          <ChatResourceActionButton payload={payload} className={SHEET_BUTTON_SECONDARY} size="row" />
          {target.kind === "lorebooks" && (
            <button
              type="button"
              aria-pressed={active}
              disabled={setLorebooksEnabled.isPending}
              title={localizeUi("ui.characters.characterlibraryview.lorebookActiveHint")}
              onClick={() =>
                setLorebooksEnabled.mutate(
                  { ids: [target.id], enabled: !active },
                  { onError: () => toast.error(localizeUi("ui.panels.lorebookspanel.couldNotSwitchLorebooks")) },
                )
              }
              className={SHEET_BUTTON_SECONDARY}
            >
              <Check size="0.875rem" className={cn(!active && "opacity-0")} />
              {localizeUi("ui.characters.lorebooktab.active")}
            </button>
          )}
          {onStartChat && (
            <button
              type="button"
              className={SHEET_BUTTON_SECONDARY}
              onClick={() => {
                onClose();
                onStartChat();
              }}
            >
              <MessageCircle size="0.875rem" />
              {localizeUi("ui.characters.characterlibraryview.chatNow")}
            </button>
          )}
          <button
            type="button"
            className={SHEET_BUTTON_PRIMARY}
            onClick={() => {
              onClose();
              onEdit();
            }}
          >
            <Pencil size="0.875rem" />
            {localizeUi("ui.noodle.noodlepostcard.edit")} {localizeUi(config.editNounKey)}
          </button>
        </div>
      }
    >
      {card ? (
        <CardPreviewBody card={card} kind={target.kind} />
      ) : failed ? (
        <div role="alert" className="flex flex-col items-center gap-3 py-8 text-center text-sm">
          {localizeUi(target.kind === "personas" ? "personas.details.loadFailed" : "characters.details.loadFailed")}
          <button type="button" className={SHEET_BUTTON_SECONDARY} onClick={retry}>
            {localizeUi("capabilities.actions.tryAgain")}
          </button>
        </div>
      ) : (
        <div className="shimmer aspect-square w-full rounded-2xl" />
      )}
    </Modal>
  );
}
