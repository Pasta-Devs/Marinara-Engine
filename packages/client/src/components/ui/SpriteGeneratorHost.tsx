// ──────────────────────────────────────────────
// Sprite generator runs that outlive their page
// ──────────────────────────────────────────────
// The sprite generator is a page of the Sprites tab (and of the 2D avatar face maker). Generations cost money, so a
// run must not stop when that page goes away: leaving the tab, the editor or the character. Each open generator is
// a session kept by the host at the app root, rendered through a portal into its own container node. The page shows
// it by moving that node into a slot; when the page unmounts the node moves to a hidden parking spot and the run goes
// on. Coming back moves it into the new slot with its progress, review or result, its React state untouched.
import { scrollBehavior } from "../../lib/reduced-motion";
import {
  Component,
  Suspense,
  lazy,
  useEffect,
  useLayoutEffect,
  useRef,
  type ComponentProps,
  type ErrorInfo,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";
import { create } from "zustand";
import { translate } from "../../localization/i18n";
import type { SpriteGenerationModal as SpriteGenerator } from "./SpriteGenerationModal";

// Loaded with the first generator opened, so the app's first load doesn't carry it.
const SpriteGenerationModal = lazy(() =>
  import("./SpriteGenerationModal").then((m) => ({ default: m.SpriteGenerationModal })),
);

export type SpriteGeneratorProps = Omit<ComponentProps<typeof SpriteGenerator>, "open" | "onClose">;

type Session = { props: SpriteGeneratorProps; node: HTMLDivElement };

const useSpriteGeneratorStore = create<{ sessions: Record<string, Session> }>(() => ({ sessions: {} }));

let parking: HTMLDivElement | null = null;
/** Where the containers of generators whose page is not shown wait; hidden, so nothing of them is seen or read. */
function parkingNode(): HTMLDivElement {
  if (!parking) {
    parking = document.createElement("div");
    parking.hidden = true;
    parking.setAttribute("data-sprite-generator-parking", "");
    document.body.appendChild(parking);
  }
  return parking;
}

/** Opens the generator for `key` (such as "character:<id>"), or keeps the one already running there. */
export function openSpriteGenerator(key: string, props: SpriteGeneratorProps) {
  const { sessions } = useSpriteGeneratorStore.getState();
  if (sessions[key]) return;
  const node = document.createElement("div");
  parkingNode().appendChild(node);
  useSpriteGeneratorStore.setState({ sessions: { ...sessions, [key]: { props, node } } });
}

/** Ends the session: Back, Cancel or a save. The generator unmounts, which stops anything still running. */
export function closeSpriteGenerator(key: string) {
  const { sessions } = useSpriteGeneratorStore.getState();
  const session = sessions[key];
  if (!session) return;
  const next = { ...sessions };
  delete next[key];
  useSpriteGeneratorStore.setState({ sessions: next });
  // After React has unmounted the portal's contents.
  queueMicrotask(() => session.node.remove());
}

/**
 * Ends every session of a character or persona that was deleted: its Sprites tab generator and its face maker
 * (keys "character:<id>", "persona:<id>", "avatar-faces:<id>"). A parked run would otherwise go on, out of sight,
 * for an owner that is gone.
 */
export function closeSpriteGeneratorsFor(ownerId: string) {
  if (!ownerId) return;
  for (const key of Object.keys(useSpriteGeneratorStore.getState().sessions)) {
    if (key.endsWith(`:${ownerId}`)) closeSpriteGenerator(key);
  }
}

/** Whether a generator is open (running, reviewing or showing a result) for `key`. */
export function useSpriteGeneratorOpen(key: string) {
  return useSpriteGeneratorStore((state) => key in state.sessions);
}

/**
 * The library that takes the generator's place when it closes (after Save too): it is brought back into view, so the
 * editor stays on Sprites instead of landing at its top. Attach the ref to the library's wrapper.
 */
export function useSpriteLibraryReturn<T extends HTMLElement>(generatorOpen: boolean) {
  const ref = useRef<T>(null);
  const wasOpen = useRef(generatorOpen);
  useLayoutEffect(() => {
    if (wasOpen.current && !generatorOpen) ref.current?.scrollIntoView({ block: "start", behavior: "instant" });
    wasOpen.current = generatorOpen;
  }, [generatorOpen]);
  return ref;
}

/**
 * A generator that fails to load (its code chunk gone after an update) or to render ends its own session, instead of
 * taking the whole app down with it: it lives at the app root now, not inside the editor.
 */
class SpriteGeneratorBoundary extends Component<{ onClose: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    console.error("[SpriteGenerator] failed", error, info.componentStack);
    toast.error(translate("sprites.generator.loadFailed"));
    this.props.onClose();
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}

/** Mounted once at the app root: keeps every open generator alive whether or not its page is shown. */
export function SpriteGeneratorHost() {
  const sessions = useSpriteGeneratorStore((state) => state.sessions);
  return (
    <>
      {Object.entries(sessions).map(([key, session]) =>
        createPortal(
          <SpriteGeneratorBoundary onClose={() => closeSpriteGenerator(key)}>
            <Suspense fallback={null}>
              <SpriteGenerationModal {...session.props} open onClose={() => closeSpriteGenerator(key)} />
            </Suspense>
          </SpriteGeneratorBoundary>,
          session.node,
          key,
        ),
      )}
    </>
  );
}

/**
 * Where the Sprites tab shows its generator. Gives the session the page's latest props (sprites saved meanwhile,
 * a new callback) and holds its container while mounted; on unmount the container is parked and the run continues.
 */
export function SpriteGeneratorSlot({ sessionKey, ...props }: SpriteGeneratorProps & { sessionKey: string }) {
  const slotRef = useRef<HTMLDivElement>(null);
  const node = useSpriteGeneratorStore((state) => state.sessions[sessionKey]?.node);

  useEffect(() => {
    const { sessions } = useSpriteGeneratorStore.getState();
    const session = sessions[sessionKey];
    if (!session) return;
    // Merged, not replaced: what only the opening call gave (the faces to start with, such as only the missing ones)
    // stays for the generator, whose code may still be loading.
    useSpriteGeneratorStore.setState({
      sessions: { ...sessions, [sessionKey]: { ...session, props: { ...session.props, ...props } } },
    });
    // The props are a fresh object each render; their fields decide whether anything changed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionKey, ...Object.values(props)]);

  useLayoutEffect(() => {
    const slot = slotRef.current;
    if (!slot || !node) return;
    slot.appendChild(node);
    node.scrollIntoView?.({ block: "start", behavior: scrollBehavior() });
    return () => {
      // Still open: park it, so the run and its state survive this page.
      if (useSpriteGeneratorStore.getState().sessions[sessionKey]?.node === node) parkingNode().appendChild(node);
    };
  }, [node, sessionKey]);

  return <div ref={slotRef} data-sprite-generator-slot />;
}
