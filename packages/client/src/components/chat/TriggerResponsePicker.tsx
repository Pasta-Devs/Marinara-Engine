// ──────────────────────────────────────────────
// Trigger Response: the group-chat button beside Send and its menu of characters, shared by the Roleplay and
// Conversation message bars. The parent keeps the open state and the button ref, and renders the menu outside its
// input bar so presses in the menu never reach the bar's own pointer handler.
// ──────────────────────────────────────────────
import { useMemo, type RefObject } from "react";
import { Users } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { AvatarCrop } from "@marinara-engine/shared";
import { useChatStore } from "../../stores/chat.store";
import { cn, getAvatarCropStyle } from "../../lib/utils";
import { Popover } from "../ui/Popover";
import { avatarInitial } from "../../lib/avatar-initial";

const EMPTY_RESPONSE_QUEUE: string[] = [];

export interface TriggerResponseCharacter {
  id: string;
  name: string;
  avatarUrl: string | null;
  avatarCrop?: AvatarCrop | null;
}

export function TriggerResponseButton({
  ref,
  open,
  guided,
  onToggle,
}: {
  ref: RefObject<HTMLButtonElement | null>;
  open: boolean;
  /** The draft will guide the reply. */
  guided: boolean;
  onToggle: () => void;
}) {
  const { t } = useTranslation();
  const label = guided
    ? t("ui.chat.chatinput.triggerCharacterResponseGuided")
    : t("ui.chat.chatinput.triggerCharacterResponse");
  return (
    <button
      ref={ref}
      type="button"
      onClick={onToggle}
      aria-expanded={open}
      className={cn(
        "flex h-9 w-9 items-center justify-center rounded-full transition-colors sm:h-8 sm:w-8",
        guided
          ? "bg-foreground/10 text-foreground/75 ring-1 ring-foreground/20 hover:bg-foreground/15"
          : open
            ? "bg-foreground/10 text-foreground/75 ring-1 ring-foreground/20"
            : "text-foreground/40 hover:bg-foreground/10 hover:text-foreground/70",
      )}
      title={label}
      aria-label={label}
    >
      <Users size="1rem" />
    </button>
  );
}

/** One row per character, with its place in the chat's response queue; `onTrigger()` with no id asks Smart. */
export function TriggerResponseMenu({
  chatId,
  open,
  onClose,
  anchorRef,
  characters,
  showSmart,
  onTrigger,
}: {
  chatId: string | null;
  open: boolean;
  onClose: () => void;
  anchorRef: RefObject<HTMLButtonElement | null>;
  characters: TriggerResponseCharacter[];
  showSmart: boolean;
  onTrigger: (characterId?: string) => void;
}) {
  const { t } = useTranslation();
  const responseQueue = useChatStore((s) =>
    chatId ? (s.responseQueues.get(chatId) ?? EMPTY_RESPONSE_QUEUE) : EMPTY_RESPONSE_QUEUE,
  );
  const queuedResponseOrder = useMemo(
    () => new Map(responseQueue.map((characterId, index) => [characterId, index + 1])),
    [responseQueue],
  );
  return (
    <Popover
      open={open}
      onClose={onClose}
      anchorRef={anchorRef}
      side="top"
      align="end"
      gap={4}
      className="mari-chat-style-surface mari-chat-input-popup flex min-w-[220px] max-w-[280px] max-h-[320px] flex-col overflow-hidden rounded-xl border-foreground/10 shadow-2xl"
    >
      <div className="flex items-center justify-center border-b border-foreground/10 px-3 py-2 text-[0.6875rem] font-semibold">
        {t("ui.chat.chatinput.triggerResponse")}
      </div>
      <div className="overflow-y-auto p-1">
        {showSmart && (
          <button
            type="button"
            onClick={() => onTrigger()}
            className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left transition-all hover:bg-foreground/10"
          >
            <span className="flex h-7 w-7 shrink-0 items-center justify-center text-[var(--primary)]">
              <Users size="1rem" aria-hidden="true" />
            </span>
            <span className="text-sm">{t("ui.chat.chatinput.smartResponse")}</span>
          </button>
        )}
        {characters.map((char) => {
          const queuedOrder = queuedResponseOrder.get(char.id);
          return (
            <button
              key={char.id}
              type="button"
              onClick={() => onTrigger(char.id)}
              className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left transition-all hover:bg-foreground/10"
            >
              {char.avatarUrl ? (
                <span className="relative h-7 w-7 shrink-0 overflow-hidden rounded-full">
                  <img
                    src={char.avatarUrl}
                    alt={char.name}
                    className="h-full w-full object-cover"
                    style={getAvatarCropStyle(char.avatarCrop)}
                  />
                </span>
              ) : (
                <div
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-foreground/10 text-[0.6875rem] font-semibold text-foreground/45"
                  data-mari-part="avatar-placeholder"
                  data-role="assistant"
                >
                  {avatarInitial(char.name)}
                </div>
              )}
              <span className="min-w-0 flex-1 truncate text-xs">{char.name}</span>
              {queuedOrder && (
                <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full border border-foreground/15 bg-foreground/10 px-1 text-[0.625rem] font-semibold text-foreground/70">
                  {queuedOrder}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </Popover>
  );
}
