// ──────────────────────────────────────────────
// Ultrawide Home: the Continue panel
//
// At wide and up, Home's widgets take the left and this panel the right: your last Conversation or
// Roleplay chat's latest turns, a reply box that sends into that chat (as its own message box would),
// Open chat / Open beside, and the other chats waiting for you. Below wide it isn't there.
// ──────────────────────────────────────────────
import { useEffect, useMemo, useState, type KeyboardEvent } from "react";
import type { Message } from "@marinara-engine/shared";
import { useTranslation } from "react-i18next";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Columns2, MessageSquare, SendHorizontal } from "lucide-react";
import { homeFeedKeys, useHomeFeed } from "../../../hooks/use-home-feed";
import { useGenerate } from "../../../hooks/use-generate";
import { useChatStore } from "../../../stores/chat.store";
import { stripChatDateSuffix } from "../../../lib/chat-display";
import { formatRelativeContact } from "../../../lib/relative-time";
import { openInSplit } from "../split-view";
import { UwPanel } from "./UwPanel";
import { ChatTurns, useChatTurns } from "./ChatTurnsPreview";
import { HOME_CONTINUE_PAGE_KEY, pickContinueChats } from "./settings-home-layout";

const CONTINUE_TURNS = 4;

const MODE_LABEL_KEYS = {
  conversation: "home.recentChats.mode.conversation",
  roleplay: "home.recentChats.mode.roleplay",
  game: "home.recentChats.mode.game",
} as const;

function openChat(chatId: string) {
  useChatStore.getState().setActiveChatId(chatId);
}

/** A reply just sent, shown at once while the chat saves it and answers (QC panel 4 #50). */
type PendingTurn = { chatId: string; content: string; sentAt: number };

/** Server and browser clocks can differ a little; a saved copy of the reply is matched within this window. */
const PENDING_MATCH_SLACK_MS = 5 * 60_000;

function pendingTurnMessage(pending: PendingTurn): Message {
  return {
    id: `uw-pending-${pending.sentAt}`,
    chatId: pending.chatId,
    role: "user",
    characterId: null,
    content: pending.content,
    activeSwipeIndex: 0,
    swipeCount: 1,
    createdAt: new Date(pending.sentAt).toISOString(),
    extra: { displayText: null, isGenerated: false, tokenCount: null, generationInfo: null },
  };
}

/** Whether the loaded turns already hold the reply that was sent. */
function pendingTurnSaved(messages: readonly Message[] | null, pending: PendingTurn): boolean {
  return (messages ?? []).some((message) => {
    if (message.role !== "user" || message.content.trim() !== pending.content) return false;
    const at = Date.parse(message.createdAt);
    return Number.isNaN(at) || at >= pending.sentAt - PENDING_MATCH_SLACK_MS;
  });
}

export function HomeContinuePanel() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const { data: feed } = useHomeFeed();
  const { current, waiting } = pickContinueChats(feed?.recentChats);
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

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && (event.ctrlKey || event.metaKey) && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void send();
    }
  };

  const name = current ? stripChatDateSuffix(current.chat.name) : "";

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
              placeholder={t("ultrawide.continue.replyPlaceholder")}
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
              const when = entry.latestMessage ? formatRelativeContact(entry.latestMessage.createdAt) : null;
              const mode = t(MODE_LABEL_KEYS[entry.chat.mode] ?? MODE_LABEL_KEYS.roleplay);
              return (
                <li key={entry.chat.id}>
                  <button type="button" onClick={() => openChat(entry.chat.id)}>
                    <span className="uw-waiting__name">{stripChatDateSuffix(entry.chat.name)}</span>
                    <span className="uw-waiting__meta">{when ? `${mode} · ${when}` : mode}</span>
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
