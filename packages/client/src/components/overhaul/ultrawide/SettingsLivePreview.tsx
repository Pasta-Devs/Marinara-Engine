// ──────────────────────────────────────────────
// Ultrawide Settings: the Live preview panel
//
// At wide and up, the tabs that change how chats look (Appearance, Chatting, Conversation, Roleplay) get a
// panel beside the columns: your last chat of that kind, drawn with the real message components, so a
// change on the left shows at once on the right. Nothing in it can be sent or edited.
// ──────────────────────────────────────────────
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useHomeFeed } from "../../../hooks/use-home-feed";
import { stripChatDateSuffix } from "../../../lib/chat-display";
import type { OverhaulSettingsTab } from "../../../stores/overhaul.store";
import { cn } from "../../../lib/utils";
import { UwPanel } from "./UwPanel";
import { ChatTurns, useChatTurns, useSampleTurns, type PreviewMode } from "./ChatTurnsPreview";
import { latestChatOfMode, SETTINGS_PREVIEW_PAGE_KEY, settingsPreviewMode } from "./settings-home-layout";

const PREVIEW_TURNS = 4;

export function SettingsLivePreview({ tab }: { tab: OverhaulSettingsTab }) {
  const { t } = useTranslation();
  const { data: feed } = useHomeFeed();
  const lastMode = feed?.recentChats[0]?.chat.mode;
  const [mode, setMode] = useState<PreviewMode>(() => settingsPreviewMode(tab, lastMode));
  // A new tab (or the feed arriving) picks that tab's own kind of chat again.
  useEffect(() => setMode(settingsPreviewMode(tab, lastMode)), [tab, lastMode]);

  const recent = latestChatOfMode(feed?.recentChats, mode);
  const turns = useChatTurns(recent?.chat.id ?? null, PREVIEW_TURNS);
  const sample = useSampleTurns(mode);
  const real = recent && turns.messages && turns.messages.length > 0;

  const modes: { id: PreviewMode; label: string }[] = [
    { id: "roleplay", label: t("home.recentChats.mode.roleplay") },
    { id: "conversation", label: t("home.recentChats.mode.conversation") },
  ];

  return (
    <UwPanel
      pageKey={SETTINGS_PREVIEW_PAGE_KEY}
      className="uw-settings-preview"
      title={t("ultrawide.preview.title")}
      actions={
        <div className="ov-seg uw-settings-preview__modes" role="group" aria-label={t("ultrawide.preview.modeLabel")}>
          {modes.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={mode === item.id}
              className={cn(mode === item.id && "is-on")}
              onClick={() => setMode(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
      }
    >
      <p className="uw-note">
        {real
          ? t("ultrawide.preview.lastChat", { name: stripChatDateSuffix(recent.chat.name) })
          : t("ultrawide.preview.sampleNote")}
      </p>
      <div className={cn("uw-settings-preview__stage", `uw-settings-preview__stage--${mode}`)} inert>
        {real ? (
          <ChatTurns
            mode={mode}
            messages={turns.messages!}
            characterMap={turns.characterMap}
            personaInfo={turns.personaInfo}
            chatCharacterIds={turns.chat?.characterIds}
          />
        ) : turns.loading ? null : (
          <ChatTurns
            mode={mode}
            messages={sample.messages}
            characterMap={sample.characterMap}
            personaInfo={sample.personaInfo}
          />
        )}
      </div>
    </UwPanel>
  );
}
