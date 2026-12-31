// @ts-check
// The Engine page's half of the app's one channel to it; EngineChannel.java is the other half. The web view runs this
// at document start in pages of the saved Engine origin only, the only pages that also get the channel's object. It
// takes that object away from the page's own scripts, does nothing in frames, and tells the app five things: which file
// a download that this page started holds, whether the page is light or dark (for the system bar icons), that the person
// tapped the page's link for another Engine (Settings > Advanced), that the client has a reply to notify them of, and
// which icon they chose for the app (Settings > Appearance). It
// cannot start a save: the app asks only after the web view reports a download. And it keeps from the page's scripts that
// the app counts the page as in sight now and then while the person is away.
(() => {
  const CHANNEL = "marinaraAppChannel";
  /** The address of the client's link that shows the connect screen (APP_CHANGE_ENGINE_URL in lib/phone-app.ts). */
  const CHANGE = "marinara-engine-app:change";
  /** Bytes per message. A backup can be hundreds of megabytes, and a message is a string. */
  const PIECE = 1 << 20;
  /** How long a download this page started waits for the app's question, and how long a revoked blob stays. */
  const KEEP_MS = 60_000;

  /** @type {any} */
  const page = window;
  /** @type {{ postMessage(message: string): void, onmessage: ((event: { data: string }) => void) | null } | undefined} */
  const channel = page[CHANNEL];
  // Scripts of the page run after this one, so they never see the object and cannot post to the app.
  delete page[CHANNEL];
  if (!channel || window !== window.top) return;
  // A newer web view (145 has it, 124 does not) offers pages a save dialog, and the Engine's client uses it for exports.
  // In an app the dialog comes up without the file's name. Without it the client starts a download, which goes to Downloads.
  delete page.showSaveFilePicker;

  // While the app finishes a reply with the person away, it tells the web view for a moment every 45 seconds that this
  // page is in sight, or the engine would stop it (BackgroundWork.java). Nobody is there, so until the app says that the
  // person is back, the page's scripts find the page hidden and hear no event of the engine's. The app's word may come
  // before the engine's own event about the same leaving or return, or after it. The scripts hear one event for each.
  let away = false;
  for (const [name, hidden] of Object.entries({ hidden: true, visibilityState: "hidden" })) {
    Object.defineProperty(document, name, {
      configurable: true,
      get: () => (away ? hidden : Reflect.get(Document.prototype, name, document)),
    });
  }
  // On the window and before any listener of the page's, so it hears the engine's event first.
  addEventListener(
    "visibilitychange",
    (event) => {
      if (away && event.isTrusted) event.stopImmediatePropagation();
    },
    true,
  );
  /** @param {boolean} now */
  const setAway = (now) => {
    const before = document.visibilityState;
    away = now;
    if (document.visibilityState !== before) document.dispatchEvent(new Event("visibilitychange", { bubbles: true }));
  };

  // Before any script of the page's, and with nothing that such a script can add to every object (toJSON): the page would
  // write the app's messages by itself otherwise.
  const { stringify } = JSON;
  /** @param {Record<string, unknown>} message */
  const tell = (message) => channel.postMessage(stringify({ __proto__: null, ...message }));

  // The notification that a reply is ready. The client of every Engine since the old Android app (android/) knows that
  // app's object, asks it for the permission as the person turns a switch on, and hears the answer by these two events
  // (packages/client/src/lib/local-notifications.ts). This one has the notification functions alone: the client looks for
  // each function it uses, so the old app's other settings stay off. The client reads the permission at once, so this
  // keeps what the app said last. The app writes the line under the title itself (ReplyNotifications.java), so what the
  // page has for it stays here.
  let permission = "default";
  page.MarinaraAndroid = {
    /** The app opens no Engine before an adult has accepted these terms of use, so the client asks neither again. */
    termsVersion: 1,
    getNotificationPermission: () => permission,
    requestNotificationPermission: () => tell({ type: "ask" }),
    /** @param {unknown} title @param {unknown} _line @param {unknown} tag */
    showNotification: (title, _line, tag) => tell({ type: "notify", title: String(title), tag: String(tag) }),
  };
  /** The app's word on the permission; `asked` when it answers the client's question. @param {string} now @param {boolean} asked */
  const setPermission = (now, asked) => {
    permission = now;
    dispatchEvent(new Event("marinara:android-bridge-ready"));
    if (asked) dispatchEvent(new CustomEvent("marinara:native-notification-permission", { detail: now }));
  };

  // The app's icon (packages/client/src/lib/app-icon.ts). The app says which ones it has and which is the person's, and
  // checks the name (AppIcon.java). A page may name one only right after a tap: the engine's own word on that, as it is
  // before any script of the page's could put another in its place.
  /** @type {{ icons: string[], current: string }} */
  let icon = { icons: [], current: "" };
  const activation = page.UserActivation && Object.getOwnPropertyDescriptor(page.UserActivation.prototype, "isActive");
  const tapped = activation?.get?.bind(navigator.userActivation);
  page.marinaraAppIcon = tapped && {
    icons: () => icon.icons,
    current: () => icon.current,
    /** @param {unknown} name */
    choose: (name) => {
      if (tapped()) tell({ type: "icon", icon: String(name) });
    },
  };

  // Blobs this page made, by their blob: address. A download of one is read from here: the Engine's
  // Content-Security-Policy refuses fetch() of blob: and data: addresses.
  /** @type {Map<string, Blob>} */
  const blobs = new Map();
  const createObjectURL = URL.createObjectURL;
  const revokeObjectURL = URL.revokeObjectURL;
  URL.createObjectURL = (object) => {
    const url = createObjectURL(object);
    if (object instanceof Blob) blobs.set(url, object);
    return url;
  };
  URL.revokeObjectURL = (url) => {
    revokeObjectURL(url);
    // A page may revoke the address right after its click; the app asks for the bytes a moment later.
    setTimeout(() => blobs.delete(url), KEEP_MS);
  };

  /** Downloads and page loads this page started, by address, with the name the page gave. */
  /** @type {Map<string, { name: string, at: number }>} */
  const started = new Map();
  /** @param {string} url @param {string | null} name */
  const remember = (url, name) => {
    started.delete(url);
    started.set(url, { name: name ?? "", at: Date.now() });
    if (started.size > 50) started.delete(/** @type {string} */ (started.keys().next().value));
  };
  // Page loads and downloads, where the web view has the Navigation API (Chromium 102 and later).
  page.navigation?.addEventListener("navigate", (/** @type {any} */ event) => {
    if (event.downloadRequest !== null || !event.destination.sameDocument) {
      remember(event.destination.url, event.downloadRequest);
    }
  });
  // Links in the page that are tapped or clicked, for web views without it and for a link that downloads into a new
  // tab (target=_blank, as the Engine's own save does), which may not count as a navigation of this page.
  addEventListener(
    "click",
    (event) => {
      const link = event.composedPath().find((node) => node instanceof HTMLAnchorElement && node.href !== "");
      if (!(link instanceof HTMLAnchorElement)) return;
      remember(link.href, link.getAttribute("download"));
      if (link.href !== CHANGE) return;
      // The web view opens no such link (HostPlugin.java), but would first ask about unsaved edits, as the app does.
      event.preventDefault();
      // A click that a script made is not trusted.
      if (event.isTrusted) tell({ type: "change" });
    },
    true,
  );

  /** The app's go-ahead before each piece, by download id: true for the next piece, false to stop. */
  /** @type {Map<string, (go: boolean) => void>} */
  const waiting = new Map();
  /** @param {string} id @returns {Promise<boolean>} */
  const goAhead = (id) => new Promise((resolve) => waiting.set(id, resolve));

  channel.onmessage = (event) => {
    const message = JSON.parse(event.data);
    if (message.type === "save") void answer(message.id, message.url);
    else if (message.type === "away" || message.type === "back") setAway(message.type === "away");
    else if (message.type === "notifications") setPermission(message.permission, message.asked);
    else if (message.type === "icon") {
      icon = message;
      dispatchEvent(new Event("marinara:app-icon"));
    } else waiting.get(message.id)?.(message.type === "next");
  };

  /**
   * The app's question after the web view reported a download: did this page start it, and what does it hold? An
   * http(s) address gets only its name; the app requests it with the web view's cookies.
   * @param {string} id
   * @param {string} url
   */
  async function answer(id, url) {
    const record = started.get(url);
    let blob = blobs.get(url);
    if (!record || Date.now() - record.at > KEEP_MS || (url.startsWith("blob:") && !blob)) {
      return tell({ type: "refuse", id });
    }
    started.delete(url);
    const name = record.name || (blob instanceof File ? blob.name : "");
    try {
      if (url.startsWith("data:")) blob = dataUrlBlob(url);
      if (!blob) return tell({ type: "file", id, name });
      tell({ type: "file", id, name });
      for (let offset = 0; await goAhead(id); offset += PIECE) {
        if (offset >= blob.size) return tell({ type: "end", id });
        tell({ type: "piece", id, data: await base64(blob.slice(offset, offset + PIECE)) });
      }
    } catch {
      tell({ type: "fail", id });
    } finally {
      waiting.delete(id);
    }
  }

  /** @param {Blob} piece @returns {Promise<string>} */
  const base64 = (piece) =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result).replace(/^[^,]*,/, ""));
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(piece);
    });

  /** @param {string} url */
  const dataUrlBlob = (url) => {
    const comma = url.indexOf(",");
    const body = decodeURIComponent(url.slice(comma + 1));
    const bytes = /;base64$/i.test(url.slice(0, comma))
      ? Uint8Array.from(atob(body), (char) => char.charCodeAt(0))
      : new TextEncoder().encode(body);
    return new Blob([bytes]);
  };

  /**
   * Whether a CSS color is light, or null when it says nothing (transparent, or a syntax this does not read).
   * @param {string | null | undefined} color
   */
  const isLight = (color) => {
    const text = (color ?? "").trim();
    const hex = /^#([\da-f]{3}|[\da-f]{6})$/i.exec(text)?.[1];
    const channels = hex
      ? (hex.length === 3 ? [...hex].map((digit) => digit + digit) : (hex.match(/../g) ?? [])).map((pair) =>
          parseInt(pair, 16),
        )
      : (/^rgba?\(([^)]*)\)$/i
          .exec(text)?.[1]
          .split(/[\s,/]+/)
          .filter(Boolean)
          .map(Number) ?? []);
    const [red = NaN, green = NaN, blue = NaN, alpha = 1] = channels;
    if ([red, green, blue, alpha].some(Number.isNaN) || alpha === 0) return null;
    return 0.299 * red + 0.587 * green + 0.114 * blue > 127.5;
  };

  /** @type {boolean | null} */
  let light = null;
  const reportBars = () => {
    // The Engine sets theme-color to its background whenever the theme or the background changes.
    const themeColor = document.querySelector('meta[name="theme-color"]')?.getAttribute("content");
    const now =
      isLight(themeColor) ?? (document.body ? isLight(getComputedStyle(document.body).backgroundColor) : null);
    if (now === null || now === light) return;
    light = now;
    tell({ type: "bars", light });
  };
  document.addEventListener("DOMContentLoaded", () => {
    reportBars();
    const watch = new MutationObserver(reportBars);
    if (document.head) {
      watch.observe(document.head, { subtree: true, childList: true, attributes: true, attributeFilter: ["content"] });
    }
    watch.observe(document.documentElement, { attributes: true });
  });

  tell({ type: "page" });
})();
