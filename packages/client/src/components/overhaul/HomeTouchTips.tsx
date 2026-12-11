// ──────────────────────────────────────────────
// New layout on phones and tablets: a one-time Touch gestures card on Home
//
// The swipes and holds were only listed in Settings, where nobody looked for
// them (QC panel 7, p6-02; owner call Dec 11). This small card names the main
// ones once per kind of device. "Got it" puts it away for good, and so does
// "All gestures", which opens Settings › Touch gestures. Settings > Replay
// brings it back with the other tips.
// ──────────────────────────────────────────────
import { useTranslation } from "react-i18next";
import { Hand } from "lucide-react";
import {
  hasSeenTouchTips,
  markTouchTipsSeen,
  useWalkthroughDevice,
  useWalkthroughRecord,
} from "../../lib/walkthroughs";
import { useDeviceWalkthroughDue } from "../../hooks/use-device-walkthrough-due";
import { useMatchMedia } from "../../hooks/use-match-media";
import { useMobileShellMediaQuery, useUIStore } from "../../stores/ui.store";
import { openShortcutsPage } from "./shortcuts-page";

/** The gestures it names: [gesture key, what it does key]. The title swipe only where the title is (touch layout). */
const TIPS: readonly { id: string; gesture: string; label: string; touchLayoutOnly?: boolean }[] = [
  { id: "edge-back", gesture: "gestures.edgeBack.gesture", label: "home.touchTips.edgeBack" },
  { id: "hold", gesture: "gestures.hold.gesture", label: "home.touchTips.hold" },
  { id: "row-swipe", gesture: "gestures.rowSwipe.gesture", label: "gestures.rowSwipe.label" },
  { id: "reply-swipe", gesture: "gestures.replySwipe.gesture", label: "home.touchTips.replySwipe" },
  {
    id: "title-swipe",
    gesture: "gestures.titleSwipe.gesture",
    label: "gestures.titleSwipe.label",
    touchLayoutOnly: true,
  },
];

export function HomeTouchTips() {
  const { t } = useTranslation();
  // Re-read when Settings > Replay clears the record.
  useWalkthroughRecord();
  const device = useWalkthroughDevice();
  const touchLayout = useMatchMedia(useMobileShellMediaQuery());
  const tipsEnabled = useUIStore((s) => s.featureTipsEnabled);
  const hasCompletedOnboarding = useUIStore((s) => s.hasCompletedOnboarding);
  // The device walkthrough shows the gestures itself: the card waits until it is done.
  const walkthroughDue = useDeviceWalkthroughDue();
  if (device === "desktop" || !tipsEnabled || !hasCompletedOnboarding || walkthroughDue || hasSeenTouchTips(device)) {
    return null;
  }
  const tips = TIPS.filter((tip) => touchLayout || !tip.touchLayoutOnly);
  return (
    <section className="ov-home-touch-tips" data-component="HomeTouchTips" aria-labelledby="ov-home-touch-tips-title">
      <h2 id="ov-home-touch-tips-title" className="ov-home-touch-tips__title">
        <Hand size={15} aria-hidden="true" />
        {t("gestures.page.title")}
      </h2>
      <table className="ov-home-touch-tips__table">
        <tbody>
          {tips.map((tip) => (
            <tr key={tip.id}>
              <th scope="row">{t(tip.gesture)}</th>
              <td>{t(tip.label)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="ov-home-touch-tips__foot">
        <button
          type="button"
          className="ov-btn"
          onClick={() => {
            markTouchTipsSeen(device);
            openShortcutsPage("touch-gestures");
          }}
        >
          {t("home.touchTips.all")}
        </button>
        <button type="button" className="ov-btn ov-btn--primary" onClick={() => markTouchTipsSeen(device)}>
          {t("chatWindowIntro.gotIt")}
        </button>
      </div>
    </section>
  );
}
