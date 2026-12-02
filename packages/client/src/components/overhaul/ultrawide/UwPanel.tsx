// ──────────────────────────────────────────────
// Ultrawide: the docked panel beside a page (stand-in)
//
// Minimal stand-in with the shared API from the ultrawide brief, so Settings and Home build before the
// Library team's version lands; theirs replaces this file. It renders nothing below wide or while the
// person has hidden it, and otherwise a header (title, actions, "Hide panel") over a scrolling body.
// ──────────────────────────────────────────────
import type React from "react";
import { create } from "zustand";
import { PanelRightClose, PanelRightOpen } from "lucide-react";
import { cn } from "../../../lib/utils";
import { useLocalizedUiText } from "../../../localization/use-localized-ui-text";
import { useMainAreaLevel } from "./main-area-level";
import "../../../styles/ultrawide.css";

const STORAGE_KEY = "marinara:uw-panel-hidden";

function readHidden(): Record<string, boolean> {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}");
    return parsed && typeof parsed === "object" ? (parsed as Record<string, boolean>) : {};
  } catch {
    return {};
  }
}

const useHiddenStore = create<{ hidden: Record<string, boolean> }>(() => ({ hidden: readHidden() }));

export function useUwPanelHidden(pageKey: string): [boolean, (hidden: boolean) => void] {
  const hidden = useHiddenStore((state) => state.hidden[pageKey] === true);
  const setHidden = (next: boolean) => {
    const all = { ...useHiddenStore.getState().hidden, [pageKey]: next };
    useHiddenStore.setState({ hidden: all });
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
    } catch {
      /* private window: remembered for this visit only */
    }
  };
  return [hidden, setHidden];
}

export function UwPanel(props: {
  pageKey: string;
  title: React.ReactNode;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}): React.JSX.Element | null {
  const level = useMainAreaLevel();
  const [hidden, setHidden] = useUwPanelHidden(props.pageKey);
  const localize = useLocalizedUiText();
  if (level === "base" || hidden) return null;
  return (
    <aside className={cn("uw-panel", props.className)} data-uw-level={level}>
      <div className="uw-panel__head">
        <h2 className="uw-panel__title">{props.title}</h2>
        {props.actions ? <div className="uw-panel__actions">{props.actions}</div> : null}
        <button type="button" className="uw-panel__hide" onClick={() => setHidden(true)}>
          <PanelRightClose size={14} aria-hidden="true" />
          {localize("Hide panel")}
        </button>
      </div>
      <div className="uw-panel__body">{props.children}</div>
    </aside>
  );
}

/** Brings a hidden panel back; shows only at wide and up, while that page's panel is hidden. */
export function UwShowPanel({ pageKey }: { pageKey: string }): React.JSX.Element | null {
  const level = useMainAreaLevel();
  const [hidden, setHidden] = useUwPanelHidden(pageKey);
  const localize = useLocalizedUiText();
  if (level === "base" || !hidden) return null;
  return (
    <button type="button" className="ov-btn uw-show-panel" onClick={() => setHidden(false)}>
      <PanelRightOpen size={14} aria-hidden="true" />
      {localize("Show panel")}
    </button>
  );
}
