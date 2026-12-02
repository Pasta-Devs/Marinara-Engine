// ──────────────────────────────────────────────
// Ultrawide side panel (stand-in)
//
// A minimal copy of the shared panel's API so the editor Inspector builds on its own branch. The Library branch
// owns the real component; when the two meet, that one replaces this file.
// ──────────────────────────────────────────────
import { useEffect, useState, type JSX, type ReactNode } from "react";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { useLocalizedUiText } from "../../../localization/use-localized-ui-text";

/** The main area width (in rem) from which a page gets its side panel. */
const WIDE_REM = 120;

const useHiddenPanels = create<{ hidden: Record<string, boolean>; set: (key: string, hidden: boolean) => void }>()(
  persist(
    (set) => ({
      hidden: {},
      set: (key, hidden) => set((state) => ({ hidden: { ...state.hidden, [key]: hidden } })),
    }),
    { name: "marinara-uw-panels" },
  ),
);

export function useUwPanelHidden(pageKey: string): [boolean, (hidden: boolean) => void] {
  const hidden = useHiddenPanels((state) => state.hidden[pageKey] === true);
  const set = useHiddenPanels((state) => state.set);
  return [hidden, (next: boolean) => set(pageKey, next)];
}

function isWide(): boolean {
  if (typeof document === "undefined") return false;
  const main = document.getElementById("mari-main");
  if (!main) return false;
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  return main.clientWidth >= WIDE_REM * rem;
}

/** True while the main area is wide enough for a side panel. */
export function useMainAreaWide(): boolean {
  const [wide, setWide] = useState(isWide);
  useEffect(() => {
    const main = document.getElementById("mari-main");
    if (!main || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => setWide(isWide()));
    observer.observe(main);
    return () => observer.disconnect();
  }, []);
  return wide;
}

export function UwPanel(props: {
  pageKey: string;
  title: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}): JSX.Element | null {
  const localize = useLocalizedUiText();
  const wide = useMainAreaWide();
  const [hidden, setHidden] = useUwPanelHidden(props.pageKey);
  if (!wide || hidden) return null;
  return (
    <aside className={["uw-panel", props.className].filter(Boolean).join(" ")} data-uw-panel={props.pageKey}>
      <header className="uw-panel__head">
        <b className="uw-panel__title">{props.title}</b>
        {props.actions}
        <button type="button" className="uw-panel__hide" onClick={() => setHidden(true)}>
          {localize("Hide panel")}
        </button>
      </header>
      <div className="uw-panel__body">{props.children}</div>
    </aside>
  );
}

export function UwShowPanel({ pageKey }: { pageKey: string }): JSX.Element | null {
  const localize = useLocalizedUiText();
  const wide = useMainAreaWide();
  const [hidden, setHidden] = useUwPanelHidden(pageKey);
  if (!wide || !hidden) return null;
  return (
    <button type="button" className="uw-show-panel" onClick={() => setHidden(false)}>
      {localize("Show panel")}
    </button>
  );
}
