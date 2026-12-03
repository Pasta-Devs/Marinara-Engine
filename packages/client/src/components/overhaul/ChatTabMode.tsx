import type { CSSProperties } from "react";
import { useTranslation } from "react-i18next";
import { ChatModeIcon } from "../chat/ChatModeIcon";

const MODE_DOT: Record<string, string> = {
  conversation: "var(--ov-mode-conversation)",
  roleplay: "var(--ov-mode-roleplay)",
  game: "var(--ov-mode-game)",
};

export const CHAT_MODE_KIND_KEYS: Partial<Record<string, string>> = {
  roleplay: "ui.overhaul.tab.kindRoleplay",
  conversation: "ui.overhaul.tab.kindConversation",
  game: "ui.overhaul.tab.kindGame",
};

/**
 * A chat tab's mode: the mode's own symbol (the one the Chats list uses) in the mode's colour, then CO / RP / GM.
 * Screen readers hear the mode's name instead of the code. `code={false}` leaves the symbol alone (phone tab cards,
 * whose card already names the mode); `code="spoken"` shows the symbol only and still names the mode to screen readers
 * (the phone title, where the code would take the chat's name's room).
 */
export function ChatTabMode({ mode, code }: { mode: string | undefined; code: boolean | "spoken" }) {
  const { t } = useTranslation();
  const known = mode === "conversation" || mode === "game" ? mode : "roleplay";
  return (
    <span className="ov-tab__mode" data-tab-mode={known} style={{ "--ov-tab-mode": MODE_DOT[known] } as CSSProperties}>
      <ChatModeIcon mode={known} aria-hidden="true" size={code ? 14 : 24} className="ov-tab__mode-icon" />
      {code ? (
        <>
          {code === true ? (
            <span className="ov-tab__mode-code" aria-hidden="true">
              {t(CHAT_MODE_CODE_KEYS[known]!)}
            </span>
          ) : null}
          <span className="sr-only">{t(CHAT_MODE_SPOKEN_KEYS[known]!)}</span>
        </>
      ) : null}
    </span>
  );
}
// Spoken first in a title ("Conversation, Wren"), so capitalised; the kind keys above stay lower case for "Wren · roleplay".
const CHAT_MODE_SPOKEN_KEYS: Partial<Record<string, string>> = {
  conversation: "ui.overhaul.tab.modeConversation",
  roleplay: "ui.overhaul.tab.modeRoleplay",
  game: "ui.overhaul.tab.modeGame",
};
const CHAT_MODE_CODE_KEYS: Partial<Record<string, string>> = {
  conversation: "ui.overhaul.tab.codeConversation",
  roleplay: "ui.overhaul.tab.codeRoleplay",
  game: "ui.overhaul.tab.codeGame",
};
