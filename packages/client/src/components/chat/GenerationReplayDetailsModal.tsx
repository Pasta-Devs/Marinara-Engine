import {
  stripGenerationGuideInstruction,
  type Message,
  type MessageExtra,
  type MessageSwipe,
} from "@marinara-engine/shared";
import { Copy, Eraser } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Modal } from "../ui/Modal";
import { useTranslation as useUiTranslation } from "react-i18next";
import { copyToClipboard } from "../../lib/utils";
import { api } from "../../lib/api-client";
import { useUpdateMessageExtra } from "../../hooks/use-chats";
import { parseChatMetadata } from "../../lib/chat-display";
import { useChatStore } from "../../stores/chat.store";
import { storedGuidanceCommandLine, type FormCharacter } from "./composer/composer-command-forms";

type GenerationReplay = NonNullable<MessageExtra["generationReplay"]>;
type GuideSource = NonNullable<GenerationReplay["generationGuideSource"]>;

const NO_CHARACTERS: readonly FormCharacter[] = [];

const GUIDE_SOURCE_LABELS: Record<GuideSource, string> = {
  narrator: "ui.chat.generationreplaydetailsmodal.guideSource.narrator",
  guide: "ui.chat.generationreplaydetailsmodal.guideSource.guide",
  game_start: "ui.chat.generationreplaydetailsmodal.guideSource.gameStart",
};

function storedText(value: unknown): string | null {
  return typeof value === "string" && value.trim().length > 0 ? value : null;
}

function visibleGenerationGuide(replay: GenerationReplay | null): string | null {
  const guide = storedText(replay?.generationGuide);
  if (!guide) return null;
  return replay?.generationGuideSource === "narrator" || replay?.generationGuideSource === "guide"
    ? stripGenerationGuideInstruction(guide)
    : guide;
}

export function hasGenerationReplayDetails(value: unknown): value is GenerationReplay {
  if (!value || typeof value !== "object") return false;
  const replay = value as GenerationReplay;
  return replay.impersonate === true || storedText(replay.generationGuide) !== null;
}

function guideLabel(source: GenerationReplay["generationGuideSource"], localizeUi: (key: string) => string): string {
  const key =
    source && source in GUIDE_SOURCE_LABELS
      ? GUIDE_SOURCE_LABELS[source as GuideSource]
      : "ui.chat.chatmessage.storedGuidance";
  return localizeUi(key);
}

/**
 * The stored replay with its direction taken out, so the next regenerate of this swipe runs
 * unguided. Everything else the swipe replays (Impersonate settings, narrative director mode)
 * is kept; null when nothing is left.
 */
export function generationReplayWithoutGuidance(replay: GenerationReplay): GenerationReplay | null {
  const { generationGuide: _guide, generationGuideSource: _source, userMessage: _userMessage, ...rest } = replay;
  return Object.keys(rest).length > 0 ? rest : null;
}

/** Game start direction comes from Game setup and shapes the opening scene; it is not the player's to remove here. */
export function canRemoveStoredGuidance(replay: GenerationReplay | null): boolean {
  if (!replay) return false;
  if (replay.impersonate === true) {
    return storedText(replay.generationGuide) !== null || storedText(replay.userMessage) !== null;
  }
  return storedText(replay.generationGuide) !== null && replay.generationGuideSource !== "game_start";
}

/** What a block's copy button puts on the clipboard, and how it reports itself. */
type CopyAction = {
  value: string;
  label: string;
  title: string;
  copiedMessage: string;
  failedMessage: string;
};

type RemoveAction = {
  label: string;
  title: string;
  pending: boolean;
  onRemove: () => void;
};

const BLOCK_BUTTON_CLASS =
  "mari-chat-style-control inline-flex min-h-8 items-center gap-1.5 rounded-lg bg-[var(--secondary)] px-2.5 py-1.5 text-[0.6875rem] font-medium text-[var(--muted-foreground)] ring-1 ring-[var(--border)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)] disabled:cursor-not-allowed disabled:opacity-50";

function TextBlock({
  label,
  value,
  muted = false,
  copy,
  remove,
}: {
  label: string;
  value: string;
  muted?: boolean;
  copy?: CopyAction | null;
  remove?: RemoveAction | null;
}) {
  const handleCopy = async () => {
    if (!copy) return;
    try {
      const copied = await copyToClipboard(copy.value);
      if (copied) {
        toast.success(copy.copiedMessage);
      } else {
        toast.error(copy.failedMessage);
      }
    } catch {
      toast.error(copy.failedMessage);
    }
  };

  return (
    <section className="space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-[0.75rem] font-semibold uppercase tracking-normal text-[var(--muted-foreground)]">
          {label}
        </h3>
        {(copy || remove) && (
          <div className="flex flex-wrap items-center gap-2">
            {copy && (
              <button
                type="button"
                onClick={() => void handleCopy()}
                className={BLOCK_BUTTON_CLASS}
                title={copy.title}
                aria-label={copy.title}
              >
                <Copy size="0.75rem" className="shrink-0" />
                {copy.label}
              </button>
            )}
            {remove && (
              <button
                type="button"
                onClick={remove.onRemove}
                disabled={remove.pending}
                className={BLOCK_BUTTON_CLASS}
                title={remove.title}
                aria-label={remove.title}
              >
                <Eraser size="0.75rem" className="shrink-0" />
                {remove.label}
              </button>
            )}
          </div>
        )}
      </div>
      <pre
        className={`mari-chat-style-text max-h-48 overflow-y-auto whitespace-pre-wrap break-words rounded-lg border border-[var(--border)] bg-[var(--muted)]/30 px-3 py-2 text-[0.8125rem] leading-relaxed ${
          muted ? "text-[var(--muted-foreground)]" : "text-[var(--foreground)]"
        }`}
      >
        {value}
      </pre>
    </section>
  );
}

function MetadataRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid grid-cols-[7rem_minmax(0,1fr)] gap-3 text-[0.8125rem] max-sm:grid-cols-1 max-sm:gap-1">
      <dt className="font-medium text-[var(--muted-foreground)]">{label}</dt>
      <dd className="min-w-0 break-words font-mono text-[var(--foreground)]">{value}</dd>
    </div>
  );
}

export function GenerationReplayDetailsModal({
  open,
  replay,
  message,
  guideTargets = NO_CHARACTERS,
  onClose,
}: {
  open: boolean;
  replay: GenerationReplay | null;
  /** The message whose active swipe holds this replay; without it the window is read-only. */
  message?: (Pick<Message, "id" | "chatId" | "activeSwipeIndex" | "role" | "characterId"> & { extra?: unknown }) | null;
  /** The chat's characters: in a group, the copied /guided names the one whose reply this is. */
  guideTargets?: readonly FormCharacter[];
  onClose: () => void;
}) {
  const { t: localizeUi } = useUiTranslation();
  const updateExtra = useUpdateMessageExtra(message?.chatId ?? null);
  const chatMetadata = useChatStore((s) => s.activeChat?.metadata);
  const [removing, setRemoving] = useState(false);
  // Streaming and optimistic rows carry made-up "__" ids that the server does not know.
  const target = message && !message.id.startsWith("__") ? message : null;
  const removeStoredGuidance = async (row: NonNullable<typeof message>, shown: GenerationReplay) => {
    setRemoving(true);
    try {
      const swipeIndex = row.activeSwipeIndex ?? 0;
      // While a swipe switch is loading, the row shows the new swipe's index with the old swipe's
      // replay, so read the target swipe's own replay before writing it back.
      const swipes = await api.get<MessageSwipe[]>(`/chats/${row.chatId}/messages/${row.id}/swipes`);
      const swipe = swipes.find((candidate) => candidate.index === swipeIndex);
      const rawExtra = swipe?.extra as unknown;
      const swipeExtra = (typeof rawExtra === "string" ? JSON.parse(rawExtra) : rawExtra) as MessageExtra | undefined;
      const stored = swipe ? (swipeExtra?.generationReplay ?? null) : shown;
      // mutateAsync settles after this window unmounts (removal can leave no replay to show), so the toasts still appear.
      await updateExtra.mutateAsync({
        messageId: row.id,
        swipeIndex,
        extra: { generationReplay: stored ? generationReplayWithoutGuidance(stored) : null },
      });
      toast.success(localizeUi("ui.chat.generationreplaydetailsmodal.guidanceRemoved"));
      onClose();
    } catch {
      toast.error(localizeUi("ui.chat.generationreplaydetailsmodal.couldNotRemoveGuidance"));
    } finally {
      setRemoving(false);
    }
  };
  // Without this, a regenerate with an empty message box replays the stored direction on every new swipe.
  const removeGuidance: RemoveAction | null =
    target && replay && canRemoveStoredGuidance(replay)
      ? {
          label: localizeUi("ui.chat.generationreplaydetailsmodal.removeGuidance"),
          title: localizeUi("ui.chat.generationreplaydetailsmodal.removeGuidanceTitle"),
          pending: removing,
          onRemove: () => void removeStoredGuidance(target, replay),
        }
      : null;
  const generationGuide = visibleGenerationGuide(replay);
  const impersonateDirection = storedText(replay?.userMessage);
  const impersonateGuidance =
    hasGenerationReplayDetails(replay) && replay?.impersonate === true
      ? (generationGuide ?? impersonateDirection)
      : null;
  const impersonatePromptTemplate = storedText(replay?.impersonatePromptTemplate);
  const hasImpersonate = replay?.impersonate === true;
  const guidedCopyCommand =
    generationGuide && !hasImpersonate && replay?.generationGuideSource !== "game_start"
      ? storedGuidanceCommandLine(generationGuide, message, guideTargets, parseChatMetadata(chatMetadata))
      : null;
  const guidedCopy: CopyAction | null = guidedCopyCommand
    ? {
        value: guidedCopyCommand,
        label: localizeUi("ui.chat.textblock.copyGuided"),
        title: localizeUi("ui.chat.textblock.copyAsGuidedCommand"),
        copiedMessage: localizeUi("ui.chat.textblock.guidedCommandCopied"),
        failedMessage: localizeUi("ui.chat.textblock.couldNotCopyGuidance"),
      }
    : null;
  // The stored guidance is what /impersonate took as its direction, so the
  // command below replays the same generation.
  const impersonateCopy: CopyAction | null = impersonateGuidance
    ? {
        value: `/impersonate ${impersonateGuidance.trim()}`,
        label: localizeUi("ui.chat.textblock.copyImpersonate"),
        title: localizeUi("ui.chat.textblock.copyAsImpersonateCommand"),
        copiedMessage: localizeUi("ui.chat.textblock.impersonateCommandCopied"),
        failedMessage: localizeUi("ui.chat.textblock.couldNotCopyGuidance"),
      }
    : null;
  // The template is a stored setting rather than a command, so it copies as-is.
  const promptTemplateCopy: CopyAction | null = impersonatePromptTemplate
    ? {
        value: impersonatePromptTemplate,
        label: localizeUi("ui.chat.textblock.copy"),
        title: localizeUi("ui.chat.textblock.copyPromptTemplate"),
        copiedMessage: localizeUi("ui.chat.textblock.promptTemplateCopied"),
        failedMessage: localizeUi("ui.chat.textblock.couldNotCopyPromptTemplate"),
      }
    : null;
  const hasMetadata =
    hasImpersonate &&
    (storedText(replay?.impersonatePresetId) ||
      storedText(replay?.impersonateConnectionId) ||
      replay?.impersonateBlockAgents === true ||
      replay?.impersonatePublicFaces === true);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={localizeUi("ui.chat.chatmessage.storedGuidance")}
      width="max-w-xl"
      panelClassName="mari-chat-style-surface mari-chat-action-panel"
    >
      <div className="space-y-5">
        {generationGuide && !hasImpersonate && (
          <TextBlock
            label={guideLabel(replay?.generationGuideSource, localizeUi)}
            value={generationGuide}
            copy={guidedCopy}
            remove={removeGuidance}
          />
        )}

        {hasImpersonate && (
          <section className="space-y-3">
            <h3 className="text-[0.75rem] font-semibold uppercase tracking-normal text-[var(--muted-foreground)]">
              {localizeUi("ui.chat.generationreplaydetailsmodal.impersonate")}
            </h3>
            <TextBlock
              label={localizeUi("ui.chat.generationreplaydetailsmodal.currentGuidance")}
              value={impersonateGuidance ?? localizeUi("ui.chat.generationreplaydetailsmodal.noGuidanceStored")}
              muted={!impersonateGuidance}
              copy={impersonateCopy}
              remove={impersonateGuidance ? removeGuidance : null}
            />
            {impersonatePromptTemplate && (
              <TextBlock
                label={localizeUi("ui.chat.generationreplaydetailsmodal.promptTemplate")}
                value={impersonatePromptTemplate}
                copy={promptTemplateCopy}
              />
            )}
            {hasMetadata && (
              <dl className="space-y-2 rounded-lg border border-[var(--border)] bg-[var(--muted)]/20 px-3 py-2">
                {storedText(replay?.impersonatePresetId) && (
                  <MetadataRow
                    label={localizeUi("chat.toolbar.preset")}
                    value={storedText(replay?.impersonatePresetId)!}
                  />
                )}
                {storedText(replay?.impersonateConnectionId) && (
                  <MetadataRow
                    label={localizeUi("ui.chat.conversationquicksetup.connection")}
                    value={storedText(replay?.impersonateConnectionId)!}
                  />
                )}
                {replay?.impersonateBlockAgents === true && (
                  <MetadataRow
                    label={localizeUi("navigation.topbar.agents")}
                    value={localizeUi("ui.chat.generationreplaydetailsmodal.blocked")}
                  />
                )}
                {replay?.impersonatePublicFaces === true && (
                  <MetadataRow
                    label={localizeUi("ui.chat.generationreplaydetailsmodal.characterCards")}
                    value={localizeUi("ui.chat.generationreplaydetailsmodal.publicFacesOnly")}
                  />
                )}
              </dl>
            )}
          </section>
        )}

        {!generationGuide && !hasImpersonate && (
          <p className="text-sm text-[var(--muted-foreground)]">
            {localizeUi("ui.chat.generationreplaydetailsmodal.noStoredGuidanceOnThisSwipe")}
          </p>
        )}
      </div>
    </Modal>
  );
}
