// ──────────────────────────────────────────────
// Sprites tab: which Roleplay chats show this character's sprites, and a button per chat that sets them up there.
// Sprites need Expression Engine added to the chat with this character as a sprite owner. The button opens that
// chat and its usual Add Expression Engine dialog (owners with sprites already ticked), so nothing is saved until
// the user confirms there.
// ──────────────────────────────────────────────
import { useMemo } from "react";
import { Check, Download, MessageSquare } from "lucide-react";
import { useChats } from "../../hooks/use-chats";
import { isCapabilityPackageAvailable, useInstalledCapabilityPackages } from "../../hooks/use-capability-packages";
import { useTranslation as useUiTranslation } from "react-i18next";
import { parseChatMetadata } from "../../lib/chat-display";
import { getChatCharacterIds } from "../../lib/chat-macros";
import { openChatAtMessage } from "../../lib/chat-insights";
import { requestChatAgentSetup } from "../../lib/chat-resource-drag";
import { useChatStore } from "../../stores/chat.store";
import { useUIStore } from "../../stores/ui.store";

const EXPRESSION_AGENT_ID = "expression";
const SHOWN_CHATS = 4;

/** True when this chat shows the character's sprites: Engine added and on, character ticked as a sprite owner. */
export function chatShowsCharacterSprites(metadata: Record<string, unknown>, characterId: string): boolean {
  const activeAgentIds = Array.isArray(metadata.activeAgentIds) ? metadata.activeAgentIds : [];
  const owners = Array.isArray(metadata.spriteCharacterIds) ? metadata.spriteCharacterIds : [];
  return metadata.enableAgents === true && activeAgentIds.includes(EXPRESSION_AGENT_ID) && owners.includes(characterId);
}

/** Runs once the chat is on screen: leaving an editor with unsaved edits asks first, and may be cancelled. */
function whenChatOnScreen(chatId: string, run: () => void) {
  const ready = () => useChatStore.getState().activeChatId === chatId && !useUIStore.getState().hasAnyDetailOpen();
  if (ready()) {
    run();
    return;
  }
  const check = () => {
    if (!ready()) return;
    stop();
    run();
  };
  const unsubscribeChat = useChatStore.subscribe(check);
  const unsubscribeUi = useUIStore.subscribe(check);
  const timer = window.setTimeout(() => stop(), 60_000);
  function stop() {
    window.clearTimeout(timer);
    unsubscribeChat();
    unsubscribeUi();
  }
}

export function SpritesInChats({ characterId, characterName }: { characterId: string; characterName?: string }) {
  const { t: localizeUi } = useUiTranslation();
  const { data: installed = [] } = useInstalledCapabilityPackages(true);
  const { data: chats } = useChats();
  const engineInstalled = isCapabilityPackageAvailable(installed, EXPRESSION_AGENT_ID);
  const name = characterName?.trim() || localizeUi("sprites.inChats.thisCharacter");

  const roleplayChats = useMemo(
    () =>
      (chats ?? [])
        .filter((chat) => chat.mode === "roleplay" && getChatCharacterIds(chat).includes(characterId))
        .sort((a, b) => (b.lastMessageAt ?? b.updatedAt).localeCompare(a.lastMessageAt ?? a.updatedAt))
        .slice(0, SHOWN_CHATS)
        .map((chat) => ({
          id: chat.id,
          name: chat.name,
          showing: chatShowsCharacterSprites(parseChatMetadata(chat.metadata), characterId),
        })),
    [characterId, chats],
  );

  const showInChat = (chatId: string) => {
    openChatAtMessage(chatId);
    whenChatOnScreen(chatId, () => requestChatAgentSetup(chatId, [EXPRESSION_AGENT_ID]));
  };

  return (
    <section className="mari-editor-panel space-y-2 p-3 text-xs" aria-labelledby={`sprites-in-chats-${characterId}`}>
      <p id={`sprites-in-chats-${characterId}`} className="text-sm font-semibold">
        {localizeUi("sprites.inChats.title")}
      </p>
      <p className="text-[var(--muted-foreground)]">{localizeUi("sprites.inChats.intro", { name })}</p>
      {!engineInstalled ? (
        <button
          type="button"
          className="mari-editor-action mari-editor-action--primary min-h-[44px]! px-3 md:min-h-9!"
          onClick={() => useUIStore.getState().openAgentDetail(EXPRESSION_AGENT_ID)}
        >
          <Download size={14} />
          {localizeUi("sprites.inChats.getEngine")}
        </button>
      ) : roleplayChats.length === 0 ? (
        <p className="text-[var(--muted-foreground)]">{localizeUi("sprites.inChats.noChats", { name })}</p>
      ) : (
        <ul className="space-y-1.5">
          {roleplayChats.map((chat) => (
            <li key={chat.id} className="flex min-w-0 flex-wrap items-center justify-between gap-2">
              <span className="flex min-w-0 items-center gap-1.5">
                <MessageSquare size={14} className="shrink-0 text-[var(--muted-foreground)]" aria-hidden />
                <span className="truncate">{chat.name}</span>
              </span>
              {chat.showing ? (
                <span className="flex items-center gap-1 text-[var(--muted-foreground)]">
                  <Check size={14} aria-hidden />
                  {localizeUi("sprites.inChats.showing")}
                </span>
              ) : (
                <button
                  type="button"
                  className="mari-editor-action min-h-[44px]! px-3 md:min-h-8!"
                  aria-label={localizeUi("sprites.inChats.showInChatNamed", { chat: chat.name })}
                  onClick={() => showInChat(chat.id)}
                >
                  {localizeUi("sprites.inChats.showInChat")}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
