// ──────────────────────────────────────────────
// A modal sheet: everything outside it is inert
// ──────────────────────────────────────────────
// QC panel 3 AX12: the phone Chat settings sheet covers the chat, but VoiceOver swipes and Tab still
// reached the messages and the composer behind it. While the sheet is open, every element beside it
// (and beside each of its ancestors) gets `inert`; painting is untouched. Live regions and the toast
// area stay live, so announcements still reach a screen reader.

// A layer above every sheet (the welcome tour) carries data-top-layer: a sheet it opens must not make it inert, or
// its Next and Skip stop taking taps and the taps fall through to the sheet (QC panel 7, p6-01 / p10-01).
export const TOP_LAYER_ATTRIBUTE = "data-top-layer";
const KEEP_LIVE = `[aria-live], [role='status'], [role='alert'], [data-sonner-toaster], .mari-skip-links, [${TOP_LAYER_ATTRIBUTE}]`;

function inertBranch(element: Element, changed: HTMLElement[], keep: readonly Element[]) {
  if (!(element instanceof HTMLElement) || element.inert) return;
  if (element instanceof HTMLScriptElement || element instanceof HTMLStyleElement) return;
  if (element.matches(KEEP_LIVE) || keep.includes(element)) return;
  // A live region (or a kept element) deeper inside: leave the path to it alone and inert the rest of this branch.
  if (element.querySelector(KEEP_LIVE) || keep.some((kept) => element.contains(kept))) {
    for (const child of Array.from(element.children)) inertBranch(child, changed, keep);
    return;
  }
  element.inert = true;
  changed.push(element);
}

/**
 * Makes everything outside `root` inert; returns the undo. Only elements it made inert are restored. `keep` names
 * elements outside it that stay live (the phone top bar above the Chats / Library page, which closes it).
 */
export function inertOutside(root: HTMLElement, keep: readonly Element[] = []): () => void {
  const changed: HTMLElement[] = [];
  let node: HTMLElement = root;
  while (node.parentElement && node !== document.body) {
    for (const sibling of Array.from(node.parentElement.children)) {
      if (sibling !== node) inertBranch(sibling, changed, keep);
    }
    node = node.parentElement;
  }
  return () => {
    for (const element of changed) element.inert = false;
  };
}

/**
 * inertOutside that also covers what opens later: a layer that stays above everything (the welcome tour) keeps the
 * page and any sheet it opens on the way inert, including one mounted after it or one whose own inert was undone
 * while the layer shows. Elements matching `keepSelector` (a popover the layer opens, portaled to body) stay live.
 */
export function inertOutsideLive(root: HTMLElement, keepSelector?: string): () => void {
  const undos: Array<() => void> = [];
  const apply = () => {
    const keep = keepSelector ? Array.from(document.querySelectorAll(keepSelector)) : [];
    undos.push(inertOutside(root, keep));
  };
  apply();
  // New sheets and popovers are portaled to body; a sheet that closes hands back the inert it set anywhere below.
  const added = new MutationObserver(apply);
  added.observe(document.body, { childList: true });
  const released = new MutationObserver(apply);
  released.observe(document.body, { subtree: true, attributeFilter: ["inert"] });
  return () => {
    added.disconnect();
    released.disconnect();
    for (const undo of undos.reverse()) undo();
  };
}
