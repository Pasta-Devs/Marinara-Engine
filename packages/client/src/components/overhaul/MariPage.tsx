// ──────────────────────────────────────────────
// UI overhaul: Professor Mari as a tab
//
// Her full chat in the main area, so you can keep a thread with her open
// beside your chats. ⌘J opens this page; her head in Search and ⌘↵ there open the popover.
// ──────────────────────────────────────────────
import { HomeProfessorMariChat } from "../chat/HomeProfessorMariChat";
import { useLocalizedUiText } from "../../localization/use-localized-ui-text";

export function OverhaulMariPage({ active = true }: { active?: boolean }) {
  const localize = useLocalizedUiText();
  return (
    <section className="ov-mari mari-workspace-canvas" data-component="OverhaulMariPage">
      {/* The page had no heading at all (QC panel 3 p7-13): a hidden one names it for screen readers. */}
      <h1 className="sr-only">{localize("Professor Mari")}</h1>
      <HomeProfessorMariChat pageActive={active} embeddedTab launchHidden chatWindowOpen />
    </section>
  );
}
