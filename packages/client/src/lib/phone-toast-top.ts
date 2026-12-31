// ──────────────────────────────────────────────
// Toast placement: below the header rows at the top of the screen (phones, tablets and computers)
// ──────────────────────────────────────────────
// A top toast sits top-centre, where windows, editors, the right panel, the chat list and the chat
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
  // QC panel Dec 1 (#25): Library pages (Connections, Agents, lists and galleries) and editors start their head a page
  // margin below the top bar, too far for STACK_GAP_PX, so toasts landed over New connection, Import and Save.
  ".ov-gallery__head",
  ".ov-vw__top",
  ".ov-edhead",
  // The game pane: its head and its Party / Inventory / Map tabs (QC panel Dec 1, p8-10).
  ".ov-gpane__head",
  ".ov-gpane__tabs",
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
  "[data-phone-toast-below]",
].join(",");
// YouTube's player in the phone apps: a toast over it would pause it, however far down it starts. Where no toast fits
// under it, the toast has its usual place and the player pauses.
const ALWAYS_ABOVE_TOASTS = "[data-phone-toast-below]";
// A row starting this close below the rows above it belongs to the same stack (the chat's buttons sit
// 8px under the top bar); anything further down, such as a chat button moved lower, does not.
const STACK_GAP_PX = 16;
const PAGE_STACK_GAP_PX = 32;
const TOAST_GAP_PX = 8;
// A short toast with its gap.
const TOAST_ROOM_PX = 72;
const TOP_BAR = '[data-component="TopBar"]';
const HEADERS = `${TOP_BAR},${PHONE_HEADER_ROWS}`;

/**
 * The top for a top toast in px: under the top bar and every header row stacked below it. With `span` (a computer's
 * top-centre toast, narrower than the window), only rows under the toast's column count: a side panel's header beside
 * it does not push it down.
 */
export function phoneToastTop(span?: { left: number; right: number }): number {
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
        alwaysAbove: row.matches(ALWAYS_ABOVE_TOASTS),
        gap: row.matches(PAGE_HEAD_SELECTOR) ? PAGE_STACK_GAP_PX : STACK_GAP_PX,
      };
    })
    .filter(
      (rect) =>
        rect.width > 0 &&
        rect.height > 0 &&
        rect.right > (span?.left ?? 0) &&
        rect.left < (span?.right ?? window.innerWidth) &&
        rect.bottom > 0 &&
        rect.top < window.innerHeight,
    )
    .sort((a, b) => a.top - b.top);
  for (const rect of rows) {
    const over = rect.alwaysAbove ? rect.bottom + TOAST_ROOM_PX <= window.innerHeight : rect.top <= bottom + rect.gap;
    if (over) bottom = Math.max(bottom, rect.bottom);
  }
  return Math.round(bottom + TOAST_GAP_PX);
}

/** The toaster's column, or Sonner's default width centred in the window before it has a box. */
function toasterColumn(host: HTMLElement): { left: number; right: number } {
  const box = host.querySelector<HTMLElement>("[data-sonner-toaster]")?.getBoundingClientRect();
  if (box && box.width > 0) return { left: box.left, right: box.right };
  const half = Math.min(window.innerWidth, 380) / 2;
  return { left: window.innerWidth / 2 - half, right: window.innerWidth / 2 + half };
}

/**
 * Keeps PHONE_TOAST_TOP_VARIABLE on the toaster's host current while a toast shows: measured as a toast
 * mounts (before it paints) and when headers change, so a window or editor opened under it moves it down.
 * Returns the cleanup.
 */
export function watchPhoneToastTop(host: HTMLElement, options: { column?: boolean } = {}): () => void {
  let watching = false;
  const observedHeaders = new Set<Element>();
  const place = () => {
    const top = `${phoneToastTop(options.column ? toasterColumn(host) : undefined)}px`;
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
  // or around a header, it would force a full restyle and layout in the middle of every render while a
  // toast shows. Those changes get one measure per frame, run before that frame paints.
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

// ──────────────────────────────────────────────
// Where toasts go: Notification position, on every layout
// ──────────────────────────────────────────────

export interface ToastPlacement {
  /** Sonner's position. */
  position: "top-center" | "bottom-center" | "bottom-right";
  /** Top-centre, kept below the top bar and the header rows stacked under it (watchPhoneToastTop). */
  atTop: boolean;
  /** Bottom-right, kept above the composer or the Chats list's status row (watchToastBottom). */
  corner: boolean;
  /** The edge a swipe dismisses toward, besides left and right. */
  swipe: "top" | "bottom";
}

/**
 * Notification position picks the edge on computers, tablets and phones alike. Bottom (the default, QC panel 5 L6:
 * top toasts still covered headers and the first lines of content) is the bottom-right corner on a computer or tablet
 * and the bottom edge on a phone, kept above the composer and a dialog's buttons (watchToastBottom). A top toast sits
 * top-centre below the top bar and the page head, toolbar or chat buttons under it, never over them (QC panel Dec 1,
 * #25). While the omnibar is open a phone keeps toasts at the top, under the omnibar's header, and a computer keeps
 * them in the corner, out of its search field.
 */
export function toastPlacement(args: {
  isMobileShell: boolean;
  omnibarOpen: boolean;
  toastPosition: "top" | "bottom" | string | null | undefined;
}): ToastPlacement {
  const atTop = args.omnibarOpen ? args.isMobileShell : args.toastPosition === "top";
  const corner = !args.isMobileShell && !atTop;
  return {
    position: atTop ? "top-center" : corner ? "bottom-right" : "bottom-center",
    atTop,
    corner,
    swipe: atTop ? "top" : "bottom",
  };
}

// ──────────────────────────────────────────────
// Toast placement at the bottom (Notification position Bottom): the corner on computers and tablets, the edge on phones
// ──────────────────────────────────────────────
// A bottom toast is kept above the chat's composer (and the Jump to the latest message button over it) when it is over
// the chat, above the Chats list's status row when it is over the side panel, and above a dialog's buttons.

export const TOAST_BOTTOM_VARIABLE = "--mari-toast-bottom";

// The chat's composer and Jump to latest, and the Chats list's status row at the side panel's foot.
// A failed reply's "Failed · Retry" line too, while it sits in the lower half, just above the composer: the error toast
// covered its Retry on a phone (QC panel 6, p4-16).
const FAILED_REPLY_LINE = ".mari-send-failed";
const BOTTOM_OBSTACLES = `[data-mari-part="composer"], .mari-jump-to-latest, .mari-status-footer, [data-toast-bottom-obstacle], ${FAILED_REPLY_LINE}`;

/** The clearance in px a bottom-right toast needs from the bottom of the window: above whatever sits under it. */
export function toastBottom(toastLeft: number, toastRight: number): number {
  let top = window.innerHeight;
  for (const element of document.querySelectorAll(BOTTOM_OBSTACLES)) {
    const rect = element.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0 || rect.right <= toastLeft || rect.left >= toastRight) continue;
    if (rect.bottom <= 0 || rect.top >= window.innerHeight) continue;
    if (element.matches(FAILED_REPLY_LINE) && rect.top < window.innerHeight / 2) continue;
    if (getComputedStyle(element).visibility !== "visible") continue;
    top = Math.min(top, rect.top);
  }
  return Math.round(window.innerHeight - top + TOAST_GAP_PX);
}

/**
 * Keeps TOAST_BOTTOM_VARIABLE on the toaster's host current while a toast shows: measured as a toast mounts (before
 * it paints), when the window resizes and when the composer under it grows. Returns the cleanup.
 */
export function watchToastBottom(host: HTMLElement): () => void {
  let watching = false;
  const observed = new Set<Element>();
  const place = () => {
    const toaster = host.querySelector<HTMLElement>("[data-sonner-toaster]");
    const box = toaster?.getBoundingClientRect();
    // Before the toaster has a box, assume Sonner's default width at the right edge.
    const right = box && box.width > 0 ? box.right : window.innerWidth;
    const left = box && box.width > 0 ? box.left : right - 380;
    const bottom = `${toastBottom(left, right)}px`;
    if (host.style.getPropertyValue(TOAST_BOTTOM_VARIABLE) !== bottom) {
      host.style.setProperty(TOAST_BOTTOM_VARIABLE, bottom);
    }
  };
  const resizeObserver = new ResizeObserver(place);
  const refresh = () => {
    const now = new Set(document.querySelectorAll(BOTTOM_OBSTACLES));
    for (const element of observed) {
      if (now.has(element)) continue;
      resizeObserver.unobserve(element);
      observed.delete(element);
    }
    for (const element of now) {
      if (observed.has(element)) continue;
      resizeObserver.observe(element);
      observed.add(element);
    }
    place();
  };
  // A composer or status row that comes or goes while a toast shows (a chat opening under a lasting toast): measured
  // once in the frame after, before it paints.
  let refreshFrame = 0;
  const holdsObstacle = (node: Node) =>
    node instanceof Element && (node.matches(BOTTOM_OBSTACLES) || node.querySelector(BOTTOM_OBSTACLES) !== null);
  const layoutObserver = new MutationObserver((records) => {
    if (refreshFrame) return;
    for (const record of records) {
      if (host.contains(record.target)) continue;
      if (![...record.addedNodes, ...record.removedNodes].some(holdsObstacle)) continue;
      refreshFrame = window.requestAnimationFrame(() => {
        refreshFrame = 0;
        if (watching) refresh();
      });
      return;
    }
  });
  const stopWatching = () => {
    watching = false;
    if (refreshFrame) window.cancelAnimationFrame(refreshFrame);
    refreshFrame = 0;
    layoutObserver.disconnect();
    resizeObserver.disconnect();
    observed.clear();
    window.removeEventListener("resize", refresh);
    host.style.removeProperty(TOAST_BOTTOM_VARIABLE);
  };
  const sync = () => {
    if (!host.querySelector("[data-sonner-toast]")) {
      if (watching) stopWatching();
      return;
    }
    if (!watching) {
      watching = true;
      layoutObserver.observe(document.body, { childList: true, subtree: true });
      window.addEventListener("resize", refresh);
    }
    refresh();
  };
  // Mutation callbacks run before the next paint, so a new toast never shows over the composer first.
  const observer = new MutationObserver(sync);
  observer.observe(host, { childList: true, subtree: true });
  sync();
  return () => {
    observer.disconnect();
    stopWatching();
  };
}
