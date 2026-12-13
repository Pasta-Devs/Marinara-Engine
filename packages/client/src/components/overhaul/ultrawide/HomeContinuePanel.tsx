// ──────────────────────────────────────────────
// Ultrawide Home: the Continue panel
//
// At wide and up, Home's widgets take the left and this panel the right: your last Conversation or
// Roleplay chat's latest turns, a reply box that sends into that chat (as its own message box would),
// Open chat / Open beside, and the other chats waiting for you. Below wide it isn't there.
// ──────────────────────────────────────────────
import { useEffect, useMemo, useState, type KeyboardEvent } from "react";
import { useTranslation } from "react-i18next";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Columns2, MessageSquare, SendHorizontal } from "lucide-react";
import { homeFeedKeys, useHomeFeed } from "../../../hooks/use-home-feed";
import { useGenerate } from "../../../hooks/use-generate";
import { useChatStore } from "../../../stores/chat.store";
import { useUIStore } from "../../../stores/ui.store";
import { composerPlaceholder } from "../../../lib/composer-placeholder";
import { isApplePlatform } from "../../../lib/command-center";
import { getChatDisplayName, stripChatDateSuffix } from "../../../lib/chat-display";
import { useChats } from "../../../hooks/use-chats";
import { formatRelativeContact } from "../../../lib/relative-time";
import { openInSplit } from "../split-view";
import { UwPanel } from "./UwPanel";
import { ChatTurns, useChatTurns } from "./ChatTurnsPreview";
import { HOME_CONTINUE_PAGE_KEY, pickContinueChats } from "./settings-home-layout";
import { pendingTurnMessage, pendingTurnSaved, type PendingTurn } from "./pending-turn";

const CONTINUE_TURNS = 4;

const MODE_LABEL_KEYS = {
  conversation: "home.recentChats.mode.conversation",
  roleplay: "home.recentChats.mode.roleplay",
  game: "home.recentChats.mode.game",
} as const;

function openChat(chatId: string) {
  useChatStore.getState().setActiveChatId(chatId);
}

export function HomeContinuePanel() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const { data: feed } = useHomeFeed();
  const { current, waiting } = pickContinueChats(feed?.recentChats);
  // Home's feed has no branch names: read them from the chat list, so a chat and its branch don't both read "Harbor
  // crew" (QC panel 8, V-82, p7-21: "Harbor crew · branch 2").
  const { data: chatList } = useChats();
  const chatsById = useMemo(() => new Map((chatList ?? []).map((chat) => [chat.id, chat])), [chatList]);
  const chatLabel = (summary: { id: string; name: string }) => {
    const full = chatsById.get(summary.id);
    return stripChatDateSuffix(full ? getChatDisplayName(full) : summary.name) || summary.name;
  };
  const chatId = current?.chat.id ?? null;
  const turns = useChatTurns(chatId, CONTINUE_TURNS);
  const { generate } = useGenerate();
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const replying = useChatStore((state) => !!chatId && state.isStreaming && state.streamingChatId === chatId);
  const busy = sending || replying;
  const [pending, setPending] = useState<PendingTurn | null>(null);
  const refetchTurns = turns.refetch;

  // The reply is saved before the answer starts streaming: read the turns again then, so the saved copy replaces the
  // one shown while sending, instead of everything appearing only once the answer is done.
  useEffect(() => {
    if (replying) void refetchTurns();
  }, [replying, refetchTurns]);

  const shownPending =
    pending && pending.chatId === chatId && !pendingTurnSaved(turns.messages, pending) ? pending : null;
  const shownMessages = useMemo(() => {
    if (!shownPending) return turns.messages;
    return [...(turns.messages ?? []), pendingTurnMessage(shownPending)].slice(-CONTINUE_TURNS);
  }, [shownPending, turns.messages]);

  const send = async () => {
    const message = draft.trim();
    if (!chatId || !message || busy) return;
    setSending(true);
    setDraft("");
    setPending({ chatId, content: message, sentAt: Date.now() });
    let sent = true;
    try {
      const succeeded = await generate({ chatId, connectionId: null, userMessage: message });
      if (succeeded === false) {
        sent = false;
        setDraft(message);
      }
    } catch (error) {
      sent = false;
      setDraft(message);
      toast.error(error instanceof Error ? error.message : t("ultrawide.continue.sendFailed"));
    } finally {
      setSending(false);
      // A failed send goes back into the box; it no longer shows as sent.
      if (!sent) setPending(null);
      await refetchTurns().catch(() => undefined);
      if (sent) setPending(null);
      void qc.invalidateQueries({ queryKey: homeFeedKeys.all });
    }
  };

  // The same send key and wording as the chat's own message box (QC panel 5, X14).
  const isConversation = current?.chat.mode === "conversation";
  const enterToSend = useUIStore((state) => (isConversation ? state.enterToSendConvo : state.enterToSendRP));
  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
    if (enterToSend ? !event.shiftKey : event.ctrlKey || event.metaKey) {
      event.preventDefault();
      void send();
    }
  };

  const name = current ? chatLabel(current.chat) : "";
  const placeholder = composerPlaceholder(t, {
    mode: isConversation ? "conversation" : "roleplay",
    names: name,
    sendHint: !enterToSend,
    mod: isApplePlatform() ? "⌘" : "Ctrl",
    // This box sends plain text: no slash commands here.
    narrow: true,
  });

  return (
    <UwPanel
      pageKey={HOME_CONTINUE_PAGE_KEY}
      className="uw-home-continue"
      title={current ? t("ultrawide.continue.title", { name }) : t("ultrawide.continue.titleEmpty")}
    >
      {current ? (
        <section className="uw-home-continue__chat" aria-label={name}>
          <div className="uw-home-continue__turns" inert>
            {shownMessages && shownMessages.length > 0 ? (
              <ChatTurns
                mode={current.chat.mode === "conversation" ? "conversation" : "roleplay"}
                messages={shownMessages}
                characterMap={turns.characterMap}
                personaInfo={turns.personaInfo}
                chatCharacterIds={current.chat.characterIds}
              />
            ) : turns.loading ? null : (
              <p className="uw-note">{t("ultrawide.continue.noMessages")}</p>
            )}
          </div>
          <div className="uw-home-continue__reply">
            <textarea
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={onKeyDown}
              placeholder={placeholder}
              aria-label={t("ultrawide.continue.replyLabel", { name })}
              rows={3}
            />
            <div className="uw-actions">
              <button
                type="button"
                className="ov-btn ov-btn--primary"
                disabled={!draft.trim() || busy}
                onClick={() => void send()}
              >
                <SendHorizontal size={14} aria-hidden="true" />
                {t("ultrawide.continue.send")}
              </button>
              <button type="button" className="ov-btn" onClick={() => openChat(current.chat.id)}>
                <MessageSquare size={14} aria-hidden="true" />
                {t("ultrawide.continue.openChat")}
              </button>
              <button
                type="button"
                className="ov-btn"
                onClick={() => openInSplit({ kind: "chat", id: current.chat.id })}
              >
                <Columns2 size={14} aria-hidden="true" />
                {t("ultrawide.openBeside")}
              </button>
              {busy ? (
                <span className="uw-status" role="status">
                  {t("ultrawide.continue.replying")}
                </span>
              ) : null}
            </div>
          </div>
        </section>
      ) : (
        <p className="uw-note">{t("ultrawide.continue.empty")}</p>
      )}
      {waiting.length > 0 ? (
        <section aria-labelledby="uw-home-waiting">
          <h3 className="uw-eyebrow" id="uw-home-waiting">
            {t("ultrawide.continue.waiting")}
          </h3>
          <ul className="uw-waiting">
            {waiting.map((entry) => {
              const activityAt = entry.chat.activityAt ?? entry.latestMessage?.createdAt;
              const when = activityAt ? formatRelativeContact(activityAt) : null;
              const mode = t(MODE_LABEL_KEYS[entry.chat.mode] ?? MODE_LABEL_KEYS.roleplay);
              return (
                <li key={entry.chat.id}>
                  <button type="button" onClick={() => openChat(entry.chat.id)}>
                    <span className="uw-waiting__name">{chatLabel(entry.chat)}</span>
                    <span className="uw-waiting__meta">
                      {mode}
                      {when ? <> · {when}</> : null}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}
    </UwPanel>
  );
}
