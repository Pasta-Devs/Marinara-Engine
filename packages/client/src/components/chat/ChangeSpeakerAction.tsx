import { useContext } from "react";
import { isNarratorMessage, messageSpeakerId } from "@marinara-engine/shared";
import { UserPen } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useChangeMessageSpeaker } from "../../hooks/use-chats";
import { cn } from "../../lib/utils";
import { Popover } from "../ui/Popover";
import {
  AIVisibilityAvatar,
  AIVisibilityGroupAvatar,
  useMessageActionPopover,
  type AIVisibilityCharacter,
} from "./AIVisibilityAvatars";
import { MESSAGE_ACTION_ICON_SIZE, MessageActionButton, MessageActionRowContext } from "./MessageActionButton";

const CHOICE_CLASS =
  "shrink-0 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--marinara-chat-chrome-focus-ring)]";
const CHOICE_SELECTED_CLASS =
  "bg-[var(--marinara-chat-chrome-highlight-bg)] opacity-100 ring-2 ring-[var(--marinara-chat-chrome-button-border-active)]";
const CHOICE_IDLE_CLASS =
  "opacity-55 hover:bg-[var(--marinara-chat-chrome-highlight-bg-hover)] hover:opacity-100 focus-visible:opacity-100";

/** Moves a saved group reply to another character of the chat, or in Roleplay to the Narrator (#11891). */
export function ChangeSpeakerAction({
  message,
  characters,
  narrator,
  align = "left",
  stopPropagation,
}: {
  message: { id: string; chatId: string; role: string; characterId?: string | null; extra?: unknown };
  /** The chat's characters. */
  characters: AIVisibilityCharacter[];
  /** Offers the Narrator, and says whether the chat shows this message as theirs. Conversation has none. */
  narrator?: { shown: boolean };
  align?: "left" | "right";
  stopPropagation?: boolean;
}) {
  const { t } = useTranslation();
  const { open, setOpen, buttonRef, close } = useMessageActionPopover();
  const row = useContext(MessageActionRowContext);
  const changeSpeaker = useChangeMessageSpeaker(message.chatId);

  const choose = (characterId: string | null) => {
    // A Merged chat also shows unmarked older replies as the Narrator's, so choosing the Narrator there still saves it.
    const unchanged = characterId === null ? isNarratorMessage(message) : messageSpeakerId(message) === characterId;
    if (!unchanged || (characterId !== null && narrator?.shown))
      changeSpeaker.mutate({ messageId: message.id, characterId });
    close();
    row?.onActivate();
  };

  return (
    <>
      <MessageActionButton
        buttonRef={buttonRef}
        icon={<UserPen size={MESSAGE_ACTION_ICON_SIZE} />}
        onClick={() => setOpen((value) => !value)}
        title={t("chat.message.changeSpeaker.title")}
        disabled={changeSpeaker.isPending}
        stopPropagation={stopPropagation}
        hasPopup
      />
      <Popover
        open={open}
        onClose={close}
        anchorRef={buttonRef}
        side="top"
        align={align === "right" ? "end" : "start"}
        gap={7}
        role="menu"
        aria-label={t("chat.message.changeSpeaker.menu")}
        className="marinara-chat-popover mari-chat-style-surface mari-chat-action-panel max-h-36 w-max"
        scrollClassName="overflow-x-hidden"
      >
        <div
          className="flex max-w-[min(22rem,calc(100vw-1rem))] flex-wrap items-center gap-1.5 p-2"
          onClick={(event) => stopPropagation && event.stopPropagation()}
        >
          {narrator && (
            <>
              <button
                type="button"
                role="menuitemradio"
                aria-checked={narrator.shown}
                onClick={() => choose(null)}
                className={cn(
                  CHOICE_CLASS,
                  "flex min-h-8 items-center gap-1.5 rounded-full px-2 text-xs text-[var(--marinara-chat-chrome-panel-text)]",
                  narrator.shown ? CHOICE_SELECTED_CLASS : CHOICE_IDLE_CLASS,
                )}
              >
                <AIVisibilityGroupAvatar characters={characters} className="h-6 w-6" />
                {t("ui.chat.chatmessage.narrator")}
              </button>
              <span aria-hidden="true" className="h-7 w-px bg-[var(--marinara-chat-chrome-panel-divider)]" />
            </>
          )}
          {characters.map((character) => {
            const selected = !narrator?.shown && message.characterId === character.id;
            return (
              <button
                key={character.id}
                type="button"
                role="menuitemradio"
                aria-checked={selected}
                aria-label={character.name}
                title={character.name}
                onClick={() => choose(character.id)}
                className={cn(
                  CHOICE_CLASS,
                  "flex aspect-square w-[clamp(1.5rem,8vw,2.25rem)] items-center justify-center rounded-full",
                  selected ? CHOICE_SELECTED_CLASS : CHOICE_IDLE_CLASS,
                )}
              >
                <AIVisibilityAvatar character={character} className="h-[72%] w-[72%] text-[0.625rem]" />
              </button>
            );
          })}
        </div>
      </Popover>
    </>
  );
}
