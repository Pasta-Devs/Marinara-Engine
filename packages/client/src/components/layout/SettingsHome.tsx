import {
  Activity,
  Suspense,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { createPortal } from "react-dom";
import { selectSettingsShown, useUIStore } from "../../stores/ui.store";
import { SettingsLayoutContext, type SettingsLayout } from "../panels/settings/settings-layout";
import { RIGHT_PANELS } from "./right-panel-panels";

/**
 * Settings renders once (#10004). `SettingsHome` keeps the one instance in a DOM node of its own, and that node moves
 * into whichever `SettingsSlot` holds Settings now: the sidebar or the floating window. Float, Dock back and crossing
 * 1024px only move the node, so unsaved drafts (a theme's CSS, an extension being edited), the open sections and the
 * scroll position survive.
 *
 * React events bubble through the React tree, not the DOM: a key pressed in Settings reaches `SettingsHome`'s
 * ancestors, never the slot's. So each slot hands over its own key handler (Escape closes the panel it sits in), and
 * the wrapper inside the portal calls the current one.
 */

type KeyHandler = (event: ReactKeyboardEvent<HTMLElement>) => void;
type SettingsHomeSlot = { element: HTMLElement; layout: SettingsLayout; onKeyDown?: KeyHandler };

const SettingsPanel = RIGHT_PANELS.settings;
let content: HTMLDivElement | null = null;
/** The slots on screen, newest last; Settings sits in the newest. A second slot only overlaps for one commit. */
let slots: SettingsHomeSlot[] = [];
let current: SettingsHomeSlot | null = null;
const listeners = new Set<() => void>();
/** A detached node forgets its scroll positions, so they are kept here while it is out of the document. */
let savedScroll: Array<[Element, number]> = [];

function settingsContent(): HTMLDivElement {
  if (!content) {
    content = document.createElement("div");
    content.className = "h-full min-h-0";
    content.dataset.component = "SettingsHome";
  }
  return content;
}

function saveScroll(node: HTMLElement) {
  savedScroll = [];
  for (const element of node.querySelectorAll("*")) {
    if (element.scrollTop > 0) savedScroll.push([element, element.scrollTop]);
  }
}

function restoreScroll(node: HTMLElement) {
  for (const [element, top] of savedScroll) if (node.contains(element)) element.scrollTop = top;
  savedScroll = [];
}

function settle() {
  const node = settingsContent();
  const next = slots.at(-1) ?? null;
  if (next && node.parentElement !== next.element) {
    next.element.appendChild(node);
    restoreScroll(node);
  } else if (!next && node.parentElement) {
    saveScroll(node);
    node.remove();
  }
  current = next;
  for (const listener of listeners) listener();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
const readCurrent = () => current;

/** Where Settings shows: the sidebar's panel or the floating window's body. */
export function SettingsSlot({ layout, onKeyDown }: { layout: SettingsLayout; onKeyDown?: KeyHandler }) {
  const ref = useRef<HTMLDivElement>(null);
  const slotRef = useRef<SettingsHomeSlot | null>(null);
  // The hosts pass a new handler every render (a drag renders every frame); a stable forwarder keeps Settings still.
  const keyHandlerRef = useRef(onKeyDown);
  useLayoutEffect(() => {
    keyHandlerRef.current = onKeyDown;
  });

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const slot: SettingsHomeSlot = { element, layout, onKeyDown: (event) => keyHandlerRef.current?.(event) };
    slotRef.current = slot;
    // Leaving the document first keeps the scroll positions of the place it leaves.
    const node = settingsContent();
    if (node.parentElement) saveScroll(node);
    slots = [...slots, slot];
    settle();
    return () => {
      // By element: a layout change replaced the entry object.
      slots = slots.filter((entry) => entry.element !== element);
      slotRef.current = null;
      if (settingsContent().parentElement === element) saveScroll(settingsContent());
      settle();
    };
    // The slot registers once; its layout is updated in place below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useLayoutEffect(() => {
    const slot = slotRef.current;
    if (!slot || slot.layout === layout) return;
    const next = { ...slot, layout };
    slots = slots.map((entry) => (entry === slot ? next : entry));
    slotRef.current = next;
    settle();
  }, [layout]);

  return <div ref={ref} className="h-full min-h-0" />;
}

/** The one Settings instance, mounted at AppShell level once Settings first shows, then kept. */
export function SettingsHome() {
  const shown = useUIStore(selectSettingsShown);
  const slot = useSyncExternalStore(subscribe, readCurrent, () => null);
  const [mounted, setMounted] = useState(false);
  if (shown && !mounted) setMounted(true);
  if (!mounted) return null;
  return createPortal(
    // Hidden, it pauses its effects like the sidebar's other panels do.
    <Activity mode={shown && slot ? "visible" : "hidden"}>
      <div className="h-full min-h-0" onKeyDown={(event) => slot?.onKeyDown?.(event)}>
        <SettingsLayoutContext.Provider value={slot?.layout ?? "narrow"}>
          <Suspense fallback={null}>
            <SettingsPanel />
          </Suspense>
        </SettingsLayoutContext.Provider>
      </div>
    </Activity>,
    settingsContent(),
  );
}
