// ──────────────────────────────────────────────
// Ultrawide: the docked side panel
//
// On a wide main area (120rem and up, about 2560px windows) a page can show a second column beside its list or
// editor: the picked card or row, an inspector, a preview. The panel is part of the page (never a popover), has a
// "Hide panel" button that is remembered per page type in the synced settings, and is simply not there below wide:
// then the page works exactly as it did before. ultrawide.css has its look and sizes.
//
//   <UwPanel pageKey="library-characters" title="Wren" actions={…}>…</UwPanel>
//   const [hidden, setHidden] = useUwPanelHidden("library-characters");
//   <UwShowPanel pageKey="library-characters" />   (brings a hidden panel back; renders nothing otherwise)
//   <UwLayout pageKey=… panel={<UwPanel …/>}>{the page}</UwLayout>   (a list page with the panel at its right)
// ──────────────────────────────────────────────
import { useId, type JSX, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Columns2, PanelRightClose, PanelRightOpen } from "lucide-react";
import { cn } from "../../../lib/utils";
import { isUltrawideHiddenMap, useUIStore } from "../../../stores/ui.store";
import { useOverhaulMobile } from "../../../stores/overhaul.store";
import type { SplitPage } from "../../../lib/split-view-env";
import { openInSplit } from "../split-view";
import { useMainAreaTier, type UwTier } from "./main-area";

export { useMainAreaTier, useMainAreaWidth, uwTierFor, type UwTier } from "./main-area";

/** Whether the person hid this page type's panel, and a setter (saved with the synced settings). */
export function useUwPanelHidden(pageKey: string): [boolean, (hidden: boolean) => void] {
  const hidden = useUIStore((state) =>
    isUltrawideHiddenMap(state.ultrawideHiddenPanels) ? state.ultrawideHiddenPanels[pageKey] === true : false,
  );
  const setHidden = (next: boolean) => useUIStore.getState().setUltrawidePanelHidden(pageKey, next);
  return [hidden, setHidden];
}

/** The tier the panels follow: phones and tablets are always base. */
export function useUwTier(): UwTier {
  const tier = useMainAreaTier();
  const mobile = useOverhaulMobile();
  return mobile ? "base" : tier;
}

/** True while this page's panel is showing (wide or ultra, and not hidden). */
export function useUwPanelOn(pageKey: string): boolean {
  const tier = useUwTier();
  const [hidden] = useUwPanelHidden(pageKey);
  return tier !== "base" && !hidden;
}

export function UwPanel(props: {
  pageKey: string;
  title: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}): JSX.Element | null {
  const { pageKey, title, actions, children, className } = props;
  const { t } = useTranslation();
  const on = useUwPanelOn(pageKey);
  const [, setHidden] = useUwPanelHidden(pageKey);
  const titleId = useId();
  if (!on) return null;
  return (
    <aside
      className={cn("uw-panel", className)}
      data-uw-panel={pageKey}
      data-mari-part="side-panel"
      aria-labelledby={titleId}
    >
      <div className="uw-panel__head">
        <div className="uw-panel__title" id={titleId}>
          {title}
        </div>
        {actions ? <div className="uw-panel__actions">{actions}</div> : null}
        <button
          type="button"
          className="uw-panel__hide"
          onClick={() => setHidden(true)}
          title={t("ui.overhaul.ultrawide.hidePanelHint")}
        >
          {t("ui.overhaul.ultrawide.hidePanel")}
          <PanelRightClose size={13} aria-hidden="true" />
        </button>
      </div>
      <div className="uw-panel__body">{children}</div>
    </aside>
  );
}

/** "Show panel": only on a wide main area while the person has hidden this page type's panel. */
export function UwShowPanel({ pageKey, className }: { pageKey: string; className?: string }): JSX.Element | null {
  const { t } = useTranslation();
  const tier = useUwTier();
  const [hidden, setHidden] = useUwPanelHidden(pageKey);
  if (tier === "base" || !hidden) return null;
  return (
    <button
      type="button"
      className={cn("ov-btn uw-show-panel", className)}
      onClick={() => setHidden(false)}
      title={t("ui.overhaul.ultrawide.showPanelHint")}
    >
      <PanelRightOpen size={14} aria-hidden="true" />
      {t("ui.overhaul.ultrawide.showPanel")}
    </button>
  );
}

/**
 * A list page with its panel at the right. Below wide (or with the panel hidden) the wrapper takes no part in the
 * layout (display: contents), so the page is laid out exactly as before; it stays in the tree either way, so
 * crossing the breakpoint keeps the page's search, scroll and selection.
 */
export function UwLayout({ pageKey, panel, children }: { pageKey: string; panel: ReactNode; children: ReactNode }) {
  const on = useUwPanelOn(pageKey);
  return (
    <div className="uw-layout" data-uw-on={on ? "" : undefined} data-uw-page={pageKey}>
      {children}
      {on ? panel : null}
    </div>
  );
}

/** "Open beside": the item in the split view's second side (the list stays; each side is then below wide). */
export function UwOpenBeside({ page, className }: { page: SplitPage; className?: string }) {
  const { t } = useTranslation();
  return (
    <button type="button" className={cn("ov-btn", className)} onClick={() => openInSplit(page)}>
      <Columns2 size={14} aria-hidden="true" />
      {t("ui.overhaul.ultrawide.openBeside")}
    </button>
  );
}

/** A titled block in a panel (Description, First message, Chats…). */
export function UwSection({ title, children, aside }: { title: ReactNode; children: ReactNode; aside?: ReactNode }) {
  return (
    <section className="uw-section">
      <h3 className="uw-section__title">
        <span>{title}</span>
        {aside ? <small>{aside}</small> : null}
      </h3>
      {children}
    </section>
  );
}

/** The panel's "pick something" note, while nothing on the page is picked. */
export function UwPanelHint({ children }: { children: ReactNode }) {
  return <p className="uw-panel__hint">{children}</p>;
}
