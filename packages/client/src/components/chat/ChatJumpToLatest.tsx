import { ArrowDown } from "lucide-react";
import { useTranslation } from "react-i18next";

/**
 * The round "Jump to the latest message" button over a chat's composer, shown while the reader is away from the
 * newest message (hooks/use-chat-stick-to-bottom.ts). The same button Professor Mari's chat uses. Its parent is the
 * composer's positioned column; the button sits just above it, centred.
 */
export function ChatJumpToLatest({ shown, onJump }: { shown: boolean; onJump: () => void }) {
  const { t } = useTranslation();
  if (!shown) return null;
  const label = t("ui.chat.homeprofessormarichat.jumpToLatest");
  return (
    <button
      type="button"
      className="mari-jump-to-latest mari-chat-jump-to-latest"
      onClick={onJump}
      aria-label={label}
      title={label}
    >
      <ArrowDown size="1rem" aria-hidden="true" />
    </button>
  );
}
