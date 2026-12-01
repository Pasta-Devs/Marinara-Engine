import { useState } from "react";
import { Check, LetterText } from "lucide-react";
import { toast } from "sonner";
import { ChatSettingsSection } from "../ChatSettingsSection";
import { copyToClipboard } from "../../../lib/utils";
import { useTranslation as useUiTranslation } from "react-i18next";
import type { Chat } from "@marinara-engine/shared";
import { ChatTagsEditor } from "./ChatTagsEditor";

interface ChatNameSectionProps {
  chatId: string;
  chatName: string;
  onRename: (name: string) => void;
  /** Shows the chat's tags under the name ("+ Add tag"). */
  chat?: Chat;
}

/** The drawer keys this section by chat, so a name being typed belongs to the chat it was typed in (#9967). */
export function ChatNameSection({ chatId, chatName, onRename, chat }: ChatNameSectionProps) {
  const { t: localizeUi } = useUiTranslation();
  const [editingName, setEditingName] = useState(false);
  const [nameValue, setNameValue] = useState(chatName);
  const saveName = () => {
    if (nameValue.trim() && nameValue !== chatName) onRename(nameValue.trim());
    setEditingName(false);
  };
  return (
    <ChatSettingsSection
      id="chat-name"
      label={localizeUi("ui.chatSettings.chatnamesection.chatName")}
      icon={<LetterText size="0.875rem" />}
      help={localizeUi("ui.chatSettings.chatnamesection.thisNameIsOnlyVisibleToYouItWon")}
    >
      <div className="space-y-2">
        {editingName ? (
          <div className="flex gap-2">
            <input
              value={nameValue}
              onChange={(e) => setNameValue(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && saveName()}
              autoFocus
              className="mari-chrome-field min-w-0 flex-1 !rounded-md px-3 py-2 text-xs"
            />
            <button
              type="button"
              aria-label={localizeUi("ui.chatSettings.chatnamesection.saveChatName")}
              onClick={saveName}
              className="mari-agent-settings-action mari-agent-settings-action--primary shrink-0 !rounded-md px-3 py-2 text-xs"
            >
              <Check size="0.75rem" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => {
              setNameValue(chatName);
              setEditingName(true);
            }}
            className="mari-chrome-field w-full !rounded-md px-3 py-2 text-left text-xs transition-colors hover:bg-[var(--marinara-chat-chrome-button-bg-hover)]"
          >
            {chatName}
          </button>
        )}
        {chat ? <ChatTagsEditor chat={chat} /> : null}
        <button
          type="button"
          onClick={async () => {
            const copied = await copyToClipboard(chatId);
            if (copied) toast.success(localizeUi("ui.chatSettings.chatnamesection.chatIdCopied"));
            else toast.error(localizeUi("ui.chatSettings.chatnamesection.couldNotCopyChatId"));
          }}
          className="ov-hit-y group flex w-full min-w-0 items-center gap-2 rounded-md border border-[var(--border)] bg-[var(--secondary)]/50 px-3 py-2 text-left transition-colors hover:bg-[var(--accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
          title={localizeUi("ui.chatSettings.chatnamesection.copyChatId")}
          aria-label={localizeUi("ui.chatSettings.chatnamesection.copyChatId")}
        >
          <span className="shrink-0 text-[0.625rem] font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">
            {localizeUi("ui.chatSettings.chatnamesection.chatId")}
          </span>
          <code className="min-w-0 flex-1 truncate text-[0.6875rem] text-[var(--foreground)]" title={chatId}>
            {chatId}
          </code>
          <span className="shrink-0 text-[0.625rem] text-[var(--muted-foreground)] transition-colors group-hover:text-[var(--foreground)]">
            {localizeUi("ui.chatSettings.chatnamesection.clickToCopy")}
          </span>
        </button>
      </div>
    </ChatSettingsSection>
  );
}
