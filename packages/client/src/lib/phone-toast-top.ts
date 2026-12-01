// ──────────────────────────────────────────────
// Toast placement: below the header rows at the top of the screen (phones, tablets and computers)
// ──────────────────────────────────────────────
// A phone toast sits top-centre, where windows, editors, the right panel, the chat list and the chat
// put their header controls (the Chat Settings star, Save, Close). Sonner pauses a hovered or pressed
// toast, so one over those controls stays there. The toaster reads its phone top from
// PHONE_TOAST_TOP_VARIABLE, which these helpers keep below the header rows stacked under the top bar.

export const PHONE_TOAST_TOP_VARIABLE = "--mari-phone-toast-top";

// Page headers: a page's own head can start a little lower under the top bar (padding, a setup page's inset), so it
// counts as stacked within PAGE_STACK_GAP_PX, not STACK_GAP_PX.
const PAGE_HEAD_ROWS = [
  "[data-page-head]",
  ".ovm-drill-page__head",
  ".ovm-lv-head",
  ".ov-libpage__head",
  ".ov-org-gallery__head",
  ".ov-org-detail__head",
  ".ov-cs-sub__head",
  ".ov-docs__back",
  ".ov-setup__head",
  ".ov-settings__head",
  // QC panel 3 p3-13: the Agents page head (toasts covered New agent / Import).
  ".ov-agentpage__head",
];
const PAGE_HEAD_SELECTOR = PAGE_HEAD_ROWS.join(",");

// The chat's buttons, a window or sheet, the right panel, the chat list, an editor and custom headers.
const PHONE_HEADER_ROWS = [
  ".mari-window-bubble",
  ".mari-window__header",
  ".mari-right-panel-header",
  ".mari-sidebar-header",
  ".mari-editor-header",
  "[data-chat-window-top-obstacle]",
  "[data-phone-toast-header]",
  // New layout page headers holding Close, Save and the like (QC panel 2: toasts covered them on iPad and desktop).
  ".ov-edhead",
  ".ov-setup__head",
  ".ov-vw__top",
  ".ov-gallery__head",
  ".ov-settings__head",
  "[data-mari-window-header]",
  // QC panel 3: page headers the list missed (phone drill pages, lore entry, Library landing pages, Agent Organizer,
  // Chat settings editor pages, a Docs guide's back). `data-page-head` marks any other.
  ...PAGE_HEAD_ROWS,
].join(",");
// A row starting this close below the rows above it belongs to the same stack (the chat's buttons sit
// 8px under the top bar); anything further down, such as a chat button moved lower, does not.
const STACK_GAP_PX = 16;
const PAGE_STACK_GAP_PX = 32;
const TOAST_GAP_PX = 8;
const TOP_BAR = '[data-component="TopBar"]';
const HEADERS = `${TOP_BAR},${PHONE_HEADER_ROWS}`;

/** The top for a phone toast in px: under the top bar and every header row stacked below it. */
export function phoneToastTop(): number {
  let bottom = document.querySelector(TOP_BAR)?.getBoundingClientRect().bottom ?? 0;
  const rows = Array.from(document.querySelectorAll(PHONE_HEADER_ROWS))
    .filter((row) => getComputedStyle(row).visibility === "visible")
    .map((row) => {
      const rect = row.getBoundingClientRect();
      return {
        top: rect.top,
        bottom: rect.bottom,
        left: rect.left,
        right: rect.right,
        width: rect.width,
        height: rect.height,
        gap: row.matches(PAGE_HEAD_SELECTOR) ? PAGE_STACK_GAP_PX : STACK_GAP_PX,
      };
    })
    .filter(
      (rect) =>
        rect.width > 0 &&
        rect.height > 0 &&
        rect.right > 0 &&
        rect.left < window.innerWidth &&
        rect.bottom > 0 &&
        rect.top < window.innerHeight,
    )
    .sort((a, b) => a.top - b.top);
  for (const rect of rows) {
    if (rect.top <= bottom + rect.gap) bottom = Math.max(bottom, rect.bottom);
  }
  return Math.round(bottom + TOAST_GAP_PX);
}

/**
 * Keeps PHONE_TOAST_TOP_VARIABLE on the toaster's host current while a toast shows: measured as a toast
 * mounts (before it paints) and when headers change, so a window or editor opened under it moves it down.
 * Returns the cleanup.
 */
export function watchPhoneToastTop(host: HTMLElement): () => void {
  let watching = false;
  const observedHeaders = new Set<Element>();
  const place = () => {
    const top = `${phoneToastTop()}px`;
    if (host.style.getPropertyValue(PHONE_TOAST_TOP_VARIABLE) !== top) {
      host.style.setProperty(PHONE_TOAST_TOP_VARIABLE, top);
    }
  };
  const resizeObserver = new ResizeObserver(place);
  const refreshHeaders = () => {
    const headers = new Set<Element>();
    for (const header of document.querySelectorAll(HEADERS)) {
      headers.add(header);
      // A centered custom dialog's growing body moves its header without resizing the header itself.
      if (header.matches("[data-phone-toast-header]") && header.parentElement) headers.add(header.parentElement);
    }
    for (const header of observedHeaders) {
      if (headers.has(header)) continue;
      resizeObserver.unobserve(header);
      observedHeaders.delete(header);
    }
    for (const header of headers) {
      if (observedHeaders.has(header)) continue;
      resizeObserver.observe(header);
      observedHeaders.add(header);
    }
    place();
  };
  const containsHeader = (node: Node) =>
    node instanceof Element &&
    (node.matches(HEADERS) ||
      node.querySelector(HEADERS) !== null ||
      // A class change can remove a header's selector before this delivery.
      [...observedHeaders].some((header) => node.contains(header)));
  const insideCustomPanel = (node: Node) =>
    [...observedHeaders].some(
      (header) => header.matches("[data-phone-toast-header]") && header.parentElement?.contains(node),
    );
  // Measuring reads styles and layout. Done in the mutation delivery for every class or style change on
  // or around a header, it forced a full restyle and layout in the middle of every render while a toast
  // showed (a lasting "update ready" toast made opening Chat settings measure the page twice). Those
  // changes get one measure per frame, run before that frame paints.
  let refreshFrame = 0;
  const refreshHeadersBeforePaint = () => {
    if (refreshFrame) return;
    refreshFrame = window.requestAnimationFrame(() => {
      refreshFrame = 0;
      if (watching) refreshHeaders();
    });
  };
  const layoutObserver = new MutationObserver((records) => {
    let aroundHeader = false;
    for (const record of records) {
      // Streaming messages and toast animations cannot move these headers.
      if (host.contains(record.target)) continue;
      // A header that comes or goes, or a change inside a custom panel (its body moves its header), is
      // measured in this delivery. Until a frame callback measures it, the toast sits over the new
      // controls: a tap or hit test before then lands on the toast, and a change made in another frame
      // callback paints it there for a frame.
      if (
        insideCustomPanel(record.target) ||
        (record.type === "childList" && [...record.addedNodes, ...record.removedNodes].some(containsHeader))
      ) {
        refreshHeaders();
        return;
      }
      if (record.type === "attributes" && containsHeader(record.target)) aroundHeader = true;
    }
    if (aroundHeader) refreshHeadersBeforePaint();
  });
  const stopWatching = () => {
    watching = false;
    if (refreshFrame) window.cancelAnimationFrame(refreshFrame);
    refreshFrame = 0;
    layoutObserver.disconnect();
    resizeObserver.disconnect();
    observedHeaders.clear();
    window.removeEventListener("resize", refreshHeaders);
    host.style.removeProperty(PHONE_TOAST_TOP_VARIABLE);
  };
  const sync = () => {
    if (!host.querySelector("[data-sonner-toast]")) {
      if (watching) stopWatching();
      return;
    }
    if (!watching) {
      watching = true;
      layoutObserver.observe(document.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ["class", "style", "hidden", "data-chat-covered"],
      });
      window.addEventListener("resize", refreshHeaders);
    }
    refreshHeaders();
  };
  // Mutation callbacks run before the next paint, so a new toast never shows at the old place first.
  const observer = new MutationObserver(sync);
  observer.observe(host, { childList: true, subtree: true });
  sync();
  return () => {
    observer.disconnect();
    stopWatching();
  };
}
