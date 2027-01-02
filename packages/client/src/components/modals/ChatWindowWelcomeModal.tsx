import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { matchesMediaQuery, NARROW_PHONE_QUERY } from "../../hooks/use-match-media";
import { videoPreview } from "../../lib/video-preview";
import { useUIStore } from "../../stores/ui.store";
import { Modal } from "../ui/Modal";
import { SHEET_BUTTON_PRIMARY } from "../ui/neutral-surface-styles";

/** Recorded on a computer and on a phone, where the same parts work differently. */
function IntroVideo() {
  const { t } = useTranslation();
  // Chosen once: turning the phone, also with the video full screen, must not swap it for the other one.
  const [src] = useState(() =>
    matchesMediaQuery(NARROW_PHONE_QUERY) ? "/tutorials/chat-layout-phone.mp4" : "/tutorials/chat-layout.mp4",
  );
  return (
    <video
      data-chat-window-intro-video
      {...videoPreview(src)}
      aria-label={t("chatWindowIntro.videoLabel")}
      controls
      playsInline
      preload="metadata"
      className="mx-auto max-h-[50dvh] w-full rounded-xl border border-[var(--marinara-chat-chrome-panel-divider)] bg-[var(--marinara-chat-chrome-highlight-bg)] object-contain"
    />
  );
}

/** A single introduction for new and returning users, after they actually enter a private chat. */
export function ChatWindowWelcomeModal({
  presentationAllowed,
  onOpenChange,
}: {
  presentationAllowed: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  const settingsSyncReady = useUIStore((state) => state.settingsSyncReady);
  const hasCompletedOnboarding = useUIStore((state) => state.hasCompletedOnboarding);
  const dismissed = useUIStore((state) => state.chatWindowIntroDismissed);
  const dismiss = useUIStore((state) => state.dismissChatWindowIntro);
  const open = presentationAllowed && settingsSyncReady && hasCompletedOnboarding && !dismissed;

  useEffect(() => {
    onOpenChange?.(open);
    return () => onOpenChange?.(false);
  }, [onOpenChange, open]);

  return (
    <Modal
      open={open}
      onClose={dismiss}
      title={t("chatWindowIntro.title")}
      width="max-w-3xl"
      footer={
        <button data-chat-window-intro-dismiss type="button" onClick={dismiss} className={SHEET_BUTTON_PRIMARY}>
          {t("chatWindowIntro.gotIt")}
        </button>
      }
    >
      <div data-chat-window-intro className="space-y-4">
        <IntroVideo />
        <p className="text-sm leading-6 text-[var(--marinara-chat-chrome-panel-text)]">
          {t("chatWindowIntro.description")}
        </p>
      </div>
    </Modal>
  );
}
