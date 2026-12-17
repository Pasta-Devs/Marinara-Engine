import { useRef, type ReactNode } from "react";
import { cn } from "../../lib/utils";
import { Tabs } from "../ui/Tabs";
import { EmojiPicker } from "../ui/EmojiPicker";
import { KaomojiPicker } from "../ui/KaomojiPicker";
import { GifPicker } from "../ui/GifPicker";
import { StickerPicker } from "./StickerPicker";
import { CustomEmojiTab } from "./CustomEmojiTab";
import { useTranslation } from "react-i18next";
import { rememberRecentMedia } from "../../hooks/use-recent-media";
import { useDismiss } from "../../hooks/use-dismiss";

export type ConversationMediaPickerTabId = "emoji" | "kaomoji" | "gifs" | "stickers" | "tools";
export type ConversationMediaPickerTab = { id: ConversationMediaPickerTabId; label: string };

interface ConversationMediaPickerPanelProps {
  tabs: ConversationMediaPickerTab[];
  activeTab: ConversationMediaPickerTabId;
  onActiveTabChange: (tab: ConversationMediaPickerTabId) => void;
  onClose: () => void;
  onEmojiSelect: (emoji: string) => void;
  onGifSelect: (gifUrl: string) => void;
  onStickerSelect: (name: string) => void;
  toolsContent?: ReactNode;
  className?: string;
}

export function ConversationMediaPickerPanel({
  tabs,
  activeTab,
  onActiveTabChange,
  onClose,
  onEmojiSelect,
  onGifSelect,
  onStickerSelect,
  toolsContent,
  className,
}: ConversationMediaPickerPanelProps) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDivElement>(null);
  // Escape closes it from any tab. A press elsewhere and Back never closed it (focusing the composer does), so they
  // still don't.
  useDismiss(ref, true, onClose, { outsideClick: false, back: false });
  return (
    <div
      ref={ref}
      data-conversation-media-picker
      data-chat-input-popup="media"
      onPointerDown={(event) => {
        // This panel lives inside the composer shell. Empty-space and native
        // scrollbar presses must not bubble to the shell's focus handler,
        // which focuses the textarea and closes the picker.
        event.stopPropagation();
      }}
      className={cn(
        "mari-chat-style-surface mari-chat-input-popup flex h-[22rem] max-h-[60vh] flex-col overflow-hidden rounded-xl border border-foreground/10 bg-[var(--card)] shadow-xl",
        className,
      )}
    >
      {/* The header bar pads a wrapper: the tab cells must touch the track's edge (ui/Tabs). */}
      <div className="shrink-0 border-b border-foreground/10 px-2 py-1.5">
        <Tabs
          items={tabs.map((tab) => ({
            id: tab.id,
            label: t(`ui.noodle.media.tabs.${tab.id}`, { defaultValue: tab.label }),
          }))}
          value={activeTab}
          onChange={onActiveTabChange}
          variant="pill"
          columns={tabs.length}
          label={t("ui.noodle.media.tabsLabel")}
        />
      </div>
      <div className="min-h-0 flex-1">
        {activeTab === "emoji" && (
          <EmojiPicker
            embedded
            open
            onClose={onClose}
            onSelect={onEmojiSelect}
            customTab={{
              icon: "⭐",
              label: t("ui.noodle.media.customEmojis"),
              render: (query) => (
                <CustomEmojiTab
                  onInsert={(token) => {
                    rememberRecentMedia("emoji", { value: token, label: token });
                    onEmojiSelect(token);
                  }}
                  query={query}
                />
              ),
              renderSearch: (query) => (
                <CustomEmojiTab
                  onInsert={(token) => {
                    rememberRecentMedia("emoji", { value: token, label: token });
                    onEmojiSelect(token);
                  }}
                  query={query}
                  searchResultsOnly
                />
              ),
            }}
          />
        )}
        {activeTab === "kaomoji" && <KaomojiPicker embedded open onClose={onClose} onSelect={onEmojiSelect} />}
        {activeTab === "gifs" && <GifPicker embedded open onClose={onClose} onSelect={onGifSelect} />}
        {activeTab === "stickers" && <StickerPicker embedded open onClose={onClose} onSelect={onStickerSelect} />}
        {activeTab === "tools" && toolsContent}
      </div>
    </div>
  );
}
