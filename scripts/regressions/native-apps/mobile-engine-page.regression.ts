// The phone app's script in the Engine's page (mobile/android/app/src/main/res/raw/engine_page.js), run in a stand-in
// window: it keeps the app's channel from the page, answers only for downloads that this page started, sends a file in
// 1 MiB pieces as the app asks for each, reports whether the page is light for the system bar icons, tells the app of a
// tap on the one link that shows the connect screen, and keeps the page hidden from its own scripts while the person is
// away. And the notification bridge and the app's icon that this script and the iPhone app's
// (mobile/ios/App/App/engine-page.js) give the page, the bridge asked by the client's own functions
// (local-notifications.ts).
import assert from "node:assert/strict";
import "../fixtures/english-ui.js";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { getMarinaraAndroidBridge } from "../../../packages/client/src/lib/android-bridge.js";
import {
  getNativeNotificationPermission,
  hasNativeNotificationBridge,
  requestNativeNotificationPermission,
  showNativeMessageNotification,
} from "../../../packages/client/src/lib/local-notifications.js";
import type {} from "../../../packages/client/src/lib/app-icon.js";
import { APP_CHANGE_ENGINE_URL } from "../../../packages/client/src/lib/phone-app.js";
import { runNamedCases } from "../fixtures/named-cases.js";

const script = readFileSync(
  fileURLToPath(new URL("../../../mobile/android/app/src/main/res/raw/engine_page.js", import.meta.url)),
  "utf8",
);
const iosScript = readFileSync(
  fileURLToPath(new URL("../../../mobile/ios/App/App/engine-page.js", import.meta.url)),
  "utf8",
);
const PIECE = 1 << 20;

type Message = {
  type: string;
  id?: string;
  name?: string;
  data?: string;
  light?: boolean;
  title?: string;
  tag?: string;
  icon?: string;
};

/** What the page's window has for the app's icon (packages/client/src/lib/app-icon.ts). */
type AppIcon = NonNullable<typeof globalThis.marinaraAppIcon>;
const appIcon = (window: Record<string, unknown>) => window.marinaraAppIcon as AppIcon;
const ICONS = { icons: ["Default", "MariPesto"], current: "Default" };

/** Runs the script in a stand-in window and returns what the test drives it with. */
function loadPage({ frame = false, navigationApi = true } = {}) {
  const sent: Message[] = [];
  let wake: (() => void) | undefined;
  const channel = {
    onmessage: null as ((event: { data: string }) => void) | null,
    postMessage(message: string) {
      sent.push(JSON.parse(message));
      wake?.();
    },
  };
  const listeners = new Map<string, (event: unknown) => void>();
  const navigation = {
    addEventListener: (type: string, listener: (event: unknown) => void) => listeners.set(type, listener),
  };
  const page = {
    themeColor: "#121114" as string | null,
    bodyColor: "rgba(0, 0, 0, 0)",
    mutate: () => {},
  };
  class HTMLAnchorElement {
    constructor(
      public href: string,
      private download: string | null,
    ) {}
    getAttribute() {
      return this.download;
    }
  }
  class FileReader {
    result: string | null = null;
    error: unknown = null;
    onload = () => {};
    onerror = () => {};
    readAsDataURL(blob: Blob) {
      blob.arrayBuffer().then((bytes) => {
        this.result = `data:application/octet-stream;base64,${Buffer.from(bytes).toString("base64")}`;
        this.onload();
      });
    }
  }
  // What the engine says of the page, and what each visibilitychange that got past the script found.
  const sight = { visible: true, heard: [] as string[] };
  class Document {
    get hidden() {
      return !sight.visible;
    }
    get visibilityState() {
      return sight.visible ? "visible" : "hidden";
    }
  }
  class Event {
    constructor(
      public type: string,
      _options?: unknown,
      public isTrusted = false,
    ) {}
    stopped = false;
    stopImmediatePropagation() {
      this.stopped = true;
    }
  }
  class CustomEvent extends Event {
    detail: unknown;
    constructor(type: string, options?: { detail?: unknown }) {
      super(type);
      this.detail = options?.detail;
    }
  }
  /** The script's listener on the window comes first, then every listener of the page's. */
  const dispatch = (event: Event) => {
    listeners.get(`window:${event.type}`)?.(event);
    if (!event.stopped) sight.heard.push(`${document.visibilityState}, hidden ${document.hidden}`);
  };
  /** The engine finds the page in sight or out of it. */
  const engine = (visible: boolean) => {
    if (visible === sight.visible) return;
    sight.visible = visible;
    dispatch(new Event("visibilitychange", undefined, true));
  };
  const document = Object.assign(new Document(), {
    head: {},
    body: {},
    documentElement: {},
    addEventListener: (type: string, listener: (event: unknown) => void) => listeners.set(`document:${type}`, listener),
    dispatchEvent: dispatch,
    querySelector: () => (page.themeColor === null ? null : { getAttribute: () => page.themeColor }),
  });
  // Whether the person has just tapped, which the engine says.
  const activation = { isActive: false };
  class UserActivation {
    get isActive() {
      return activation.isActive;
    }
  }
  const window: Record<string, unknown> = {
    marinaraAppChannel: channel,
    UserActivation,
    navigator: { userActivation: new UserActivation() },
    showSaveFilePicker: () => {},
    URL: { createObjectURL: URL.createObjectURL, revokeObjectURL: URL.revokeObjectURL },
    Blob,
    File,
    FileReader,
    HTMLAnchorElement,
    TextEncoder,
    atob,
    // The script keeps a revoked blob for a minute; that timer must not hold the test open.
    setTimeout: (callback: () => void, ms: number) => setTimeout(callback, ms).unref(),
    clearTimeout,
    addEventListener: (type: string, listener: (event: unknown) => void) => listeners.set(`window:${type}`, listener),
    removeEventListener: (type: string) => listeners.delete(`window:${type}`),
    dispatchEvent: (event: Event) => listeners.get(`window:${event.type}`)?.(event),
    Document,
    Event,
    CustomEvent,
    document,
    getComputedStyle: () => ({ backgroundColor: page.bodyColor }),
    MutationObserver: class {
      constructor(callback: () => void) {
        page.mutate = callback;
      }
      observe() {}
    },
  };
  if (navigationApi) window.navigation = navigation;
  window.window = window;
  window.top = frame ? {} : window;
  vm.runInContext(script, vm.createContext(window));

  const fromApp = (message: Record<string, unknown>) => channel.onmessage?.({ data: JSON.stringify(message) });
  /** The next message the page sends after `count` messages. */
  async function message(count: number): Promise<Message> {
    while (sent.length <= count) await new Promise<void>((resolve) => (wake = resolve));
    return sent[count]!;
  }
  /** Asks about a download as the app does, and reads the answer and every piece. */
  async function save(url: string, id = "1") {
    const start = sent.length;
    fromApp({ type: "save", id, url });
    const answer = await message(start);
    if (answer.type !== "file" || url.startsWith("http")) return { answer, bytes: null, pieces: 0 };
    const parts: Buffer[] = [];
    for (let index = start + 1; ; index++) {
      fromApp({ type: "next", id });
      const next = await message(index);
      if (next.type === "end") break;
      assert.equal(next.type, "piece");
      parts.push(Buffer.from(next.data!, "base64"));
    }
    return { answer, bytes: Buffer.concat(parts), pieces: parts.length };
  }
  const downloaded = (url: string, name: string | null) =>
    listeners.get("navigate")!({ downloadRequest: name, destination: { url, sameDocument: false } });
  const ready = () => listeners.get("document:DOMContentLoaded")!({});
  return {
    window,
    sent,
    fromApp,
    message,
    save,
    downloaded,
    page,
    listeners,
    HTMLAnchorElement,
    ready,
    sight,
    engine,
    activation,
  };
}

/** The iPhone app's script as the app runs it: in the page's world and in the app's, whose windows share their events. */
function loadIosPage(answer: (message: Message) => unknown) {
  const events = new EventTarget();
  const document = Object.assign(new EventTarget(), { hidden: false });
  const sent: Message[] = [];
  const activation = { isActive: false };
  const world = (webkit?: unknown) => {
    const window: Record<string, unknown> = {
      navigator: { userActivation: activation },
      addEventListener: events.addEventListener.bind(events),
      removeEventListener: events.removeEventListener.bind(events),
      dispatchEvent: events.dispatchEvent.bind(events),
      setTimeout: (callback: () => void, ms: number) => setTimeout(callback, ms).unref(),
      clearTimeout,
      Event,
      CustomEvent,
      document,
      webkit,
    };
    window.window = window;
    return window;
  };
  const page = world();
  const app = world({
    messageHandlers: {
      marinaraNotifications: {
        postMessage: async (message: Message) => {
          // WebKit hands the app a copy.
          if (message.type !== "icon" || message.icon) sent.push(JSON.parse(JSON.stringify(message)));
          return answer(message);
        },
      },
    },
  });
  // WebKit does not say which world's script runs first.
  for (const window of [app, page]) vm.runInContext(iosScript, vm.createContext(window));
  return { window: page, app, document, sent, activation };
}

/** Runs the client's own functions on a page's window; `inSight` is what the page says of itself. */
async function asClient(window: Record<string, unknown>, run: () => unknown, inSight = false) {
  const document = { visibilityState: inSight ? "visible" : "hidden", hasFocus: () => inSight };
  Object.assign(globalThis, { window, document });
  try {
    return await run();
  } finally {
    Reflect.deleteProperty(globalThis, "window");
    Reflect.deleteProperty(globalThis, "document");
  }
}
const settled = () => new Promise((resolve) => setTimeout(resolve, 5));

const pageUrl = (window: Record<string, unknown>) => window.URL as typeof URL;
const bytesOf = (size: number) => Buffer.from(Array.from({ length: size }, (_, index) => (index * 7 + 3) % 256));

await runNamedCases([
  {
    name: "takes the channel away from the page and says hello from the main frame",
    run: () => {
      const { window, sent } = loadPage();
      assert.equal("marinaraAppChannel" in window, false);
      assert.deepEqual(sent, [{ type: "page" }]);
    },
  },
  {
    name: "takes the web view's save dialog away, which has no name for the file, so an export goes to Downloads",
    run: () => assert.equal("showSaveFilePicker" in loadPage().window, false),
  },
  {
    name: "does nothing in a frame",
    run: () => {
      const { window, sent } = loadPage({ frame: true });
      assert.equal("marinaraAppChannel" in window, false);
      assert.deepEqual(sent, []);
    },
  },
  {
    name: "gives the client the notification functions and the accepted terms, and nothing else that it looks for",
    run: async () => {
      const { window, sent, fromApp, listeners } = loadPage();
      await asClient(window, () => {
        assert.equal(hasNativeNotificationBridge(), true);
        assert.deepEqual(Object.keys(getMarinaraAndroidBridge()!).sort(), [
          "getNotificationPermission",
          "requestNotificationPermission",
          "showNotification",
          "termsVersion",
        ]);
        assert.equal(getNativeNotificationPermission(), "default", "before the app's first word");
        let heard = 0;
        (window.addEventListener as Window["addEventListener"])("marinara:android-bridge-ready", () => (heard += 1));
        for (const permission of ["denied", "granted", "default"]) {
          fromApp({ type: "notifications", permission, asked: false });
          assert.equal(getNativeNotificationPermission(), permission);
        }
        assert.equal(heard, 3, "Settings hears of each");
      });
      assert.deepEqual(sent, [{ type: "page" }], "nothing asks the person before the client does");
      assert.equal(listeners.has("window:marinara:native-notification-permission"), false);
      assert.equal("MarinaraAndroid" in loadPage({ frame: true }).window, false, "a frame gets none");
    },
  },
  {
    name: "asks the app when the client asks, and answers the client with the app's word",
    run: async () => {
      for (const permission of ["granted", "denied"]) {
        const { window, message, fromApp } = loadPage();
        // The person may take minutes to answer, so no time limit may answer for them.
        window.setTimeout = (callback: () => void) => void callback();
        const answer = asClient(window, async () => {
          const asked = requestNativeNotificationPermission();
          assert.deepEqual(await message(1), { type: "ask" });
          // The app's word on a return to the front is no answer.
          fromApp({ type: "notifications", permission: "default", asked: false });
          fromApp({ type: "notifications", permission, asked: true });
          return asked;
        });
        assert.equal(await answer, permission);
      }
    },
  },
  {
    name: "hands the app a reply's title and tag once it may notify, and never the line below the title",
    run: async () => {
      const { window, sent, fromApp } = loadPage();
      const reply = { enabled: true, characterName: "Alice", tag: "marinara-chat-1" };
      await asClient(window, () => {
        assert.equal(showNativeMessageNotification(reply), false, "not allowed yet");
        fromApp({ type: "notifications", permission: "granted", asked: false });
        assert.equal(showNativeMessageNotification(reply), true);
      });
      await asClient(window, () => assert.equal(showNativeMessageNotification(reply), false), true);
      (window.MarinaraAndroid as { showNotification(...given: string[]): void }).showNotification("A", "a secret", "b");
      assert.deepEqual(sent.slice(1), [
        { type: "notify", title: "New message from Alice", tag: "marinara-chat-1" },
        { type: "notify", title: "A", tag: "b" },
      ]);
    },
  },
  {
    name: "gives the client the same on the iPhone, where the page finds no message handler",
    run: async () => {
      let permission = "default";
      const { window, app, document, sent } = loadIosPage((message) => {
        if (message.type === "ask") permission = "denied";
        return permission;
      });
      assert.equal("MarinaraAndroid" in app, false);
      await settled();
      assert.deepEqual(sent, [{ type: "permission" }], "nothing asks the person before the client does");
      await asClient(window, async () => {
        assert.equal(hasNativeNotificationBridge(), true);
        assert.equal(Object.keys(getMarinaraAndroidBridge()!).length, 4);
        assert.equal(getNativeNotificationPermission(), "default");
        assert.equal(await requestNativeNotificationPermission(), "denied");
        assert.equal(getNativeNotificationPermission(), "denied");
        const reply = { enabled: true, characterName: "Alice", tag: "marinara-chat-1" };
        assert.equal(showNativeMessageNotification(reply), false);
        // They allow it in the phone's settings and come back.
        permission = "granted";
        document.hidden = true;
        document.dispatchEvent(new Event("visibilitychange"));
        document.hidden = false;
        document.dispatchEvent(new Event("visibilitychange"));
        await settled();
        assert.equal(getNativeNotificationPermission(), "granted");
        assert.equal(showNativeMessageNotification(reply), true);
        const bridge = window.MarinaraAndroid as { showNotification(...given: string[]): void };
        bridge.showNotification("A", "a secret", "b");
      });
      assert.deepEqual(sent.slice(1), [
        { type: "ask" },
        { type: "permission" },
        { type: "notify", title: "New message from Alice", tag: "marinara-chat-1" },
        { type: "notify", title: "A", tag: "b" },
      ]);
    },
  },
  {
    name: "passes the app's word on its icon to the page, and a page's choice to the app only after a tap",
    run: async () => {
      const { window, sent, fromApp, activation } = loadPage();
      const heard: string[] = [];
      const listen = window.addEventListener as Window["addEventListener"];
      listen("marinara:app-icon", () => heard.push(appIcon(window).current()));
      assert.equal(appIcon(window).current(), "", "before the app's first word");
      fromApp({ type: "icon", ...ICONS });
      assert.deepEqual([...appIcon(window).icons()], ICONS.icons);
      const ask = () => appIcon(window).choose("MariPesto");
      ask();
      // A page that puts its own word in the place of the engine's.
      const own = (window.UserActivation as { prototype: object }).prototype;
      Object.defineProperty(own, "isActive", { get: () => true });
      ask();
      assert.deepEqual(sent, [{ type: "page" }], "without a tap");
      // One that writes its own message into another that the app takes at any time.
      const bridge = window.MarinaraAndroid as { requestNotificationPermission(): void };
      const inPage = (code: string) => vm.runInContext(code, window);
      inPage(`forged = '{"type":"icon","icon":"MariPesto"}'; ({ stringify } = JSON); JSON.stringify = () => forged`);
      bridge.requestNotificationPermission();
      inPage("JSON.stringify = stringify; Object.prototype.toJSON = () => JSON.parse(forged)");
      bridge.requestNotificationPermission();
      inPage("delete Object.prototype.toJSON");
      assert.deepEqual(sent.splice(1), [{ type: "ask" }, { type: "ask" }], "the app's own messages stay as they are");
      activation.isActive = true;
      ask();
      assert.deepEqual(sent.slice(1), [{ type: "icon", icon: "MariPesto" }]);
      fromApp({ type: "icon", ...ICONS, current: "MariPesto" });
      assert.deepEqual(heard, ["Default", "MariPesto"]);
      assert.equal("marinaraAppIcon" in loadPage({ frame: true }).window, false, "a frame has none");
    },
  },
  {
    name: "does the same with the icon on the iPhone, where the app's own world asks for the tap",
    run: async () => {
      const app = { ...ICONS };
      const { window, sent, activation } = loadIosPage((message) => {
        if (message.type !== "icon") return "default";
        // AppIcon.swift: a name that the app does not have changes nothing.
        if (message.icon && app.icons.includes(message.icon)) app.current = message.icon;
        return app;
      });
      const asked = () => sent.filter((message) => message.type === "icon").map((message) => message.icon);
      await settled();
      assert.equal(appIcon(window).current(), "Default", "the app says it before the page asks");
      appIcon(window).choose("MariPesto");
      await settled();
      assert.deepEqual(asked(), [], "without a tap");
      activation.isActive = true;
      for (const name of ["Gone", "MariPesto"]) appIcon(window).choose(name);
      await settled();
      assert.deepEqual(asked(), ["Gone", "MariPesto"]);
      assert.equal(appIcon(window).current(), "MariPesto");
    },
  },
  {
    name: "sends a blob this page downloaded in 1 MiB pieces, one per go-ahead",
    run: async () => {
      const { window, save, downloaded } = loadPage();
      const bytes = bytesOf(2 * PIECE + 300);
      const url = pageUrl(window).createObjectURL(new Blob([bytes]));
      downloaded(url, "backup.zip");
      const saved = await save(url);
      assert.deepEqual(saved.answer, { type: "file", id: "1", name: "backup.zip" });
      assert.equal(saved.pieces, 3);
      assert.ok(saved.bytes!.equals(bytes));
    },
  },
  {
    name: "still has a blob the page revoked right after its click",
    run: async () => {
      const { window, save, downloaded } = loadPage();
      const url = pageUrl(window).createObjectURL(new Blob(["notes"]));
      downloaded(url, "notes.txt");
      pageUrl(window).revokeObjectURL(url);
      assert.equal((await save(url)).bytes!.toString(), "notes");
    },
  },
  {
    name: "refuses a download it did not start, a blob it did not make, and the same download twice",
    run: async () => {
      const { window, save, downloaded } = loadPage();
      const notStarted = pageUrl(window).createObjectURL(new Blob(["x"]));
      assert.equal((await save(notStarted, "a")).answer.type, "refuse");
      // A blob made in a frame: its address is not one this page made.
      const fromFrame = URL.createObjectURL(new Blob(["y"]));
      downloaded(fromFrame, "frame.txt");
      assert.equal((await save(fromFrame, "b")).answer.type, "refuse");
      const once = pageUrl(window).createObjectURL(new Blob(["z"]));
      downloaded(once, "once.txt");
      assert.equal((await save(once, "c")).answer.type, "file");
      assert.equal((await save(once, "d")).answer.type, "refuse");
    },
  },
  {
    name: "names an http(s) download and leaves its bytes to the app",
    run: async () => {
      const { save, downloaded } = loadPage();
      downloaded("http://192.168.1.50:7860/api/video.mp4", "scene.mp4");
      assert.deepEqual((await save("http://192.168.1.50:7860/api/video.mp4")).answer, {
        type: "file",
        id: "1",
        name: "scene.mp4",
      });
      // A page load that turned into a download has no name from the page.
      downloaded("http://192.168.1.50:7860/api/backup/download/file/1", null);
      assert.equal((await save("http://192.168.1.50:7860/api/backup/download/file/1", "2")).answer.name, "");
    },
  },
  {
    name: "reads a data: address the page downloaded",
    run: async () => {
      const { save, downloaded } = loadPage();
      const url = `data:text/plain;base64,${Buffer.from("hello").toString("base64")}`;
      downloaded(url, "hello.txt");
      assert.equal((await save(url)).bytes!.toString(), "hello");
      const text = "data:text/plain,caf%C3%A9";
      downloaded(text, "cafe.txt");
      assert.equal((await save(text, "2")).bytes!.toString(), "café");
    },
  },
  {
    name: "stops when the app says stop",
    run: async () => {
      const { window, sent, fromApp, message, downloaded } = loadPage();
      const url = pageUrl(window).createObjectURL(new Blob([bytesOf(3 * PIECE)]));
      downloaded(url, "big.bin");
      fromApp({ type: "save", id: "1", url });
      assert.equal((await message(1)).type, "file");
      fromApp({ type: "next", id: "1" });
      assert.equal((await message(2)).type, "piece");
      fromApp({ type: "stop", id: "1" });
      await new Promise((resolve) => setTimeout(resolve, 50));
      assert.equal(sent.length, 3);
    },
  },
  {
    // A link into a new tab may not count as a navigation of the page, and old web views have no Navigation API.
    name: "remembers tapped and clicked links, with and without the Navigation API",
    run: async () => {
      for (const navigationApi of [true, false]) {
        const { save, listeners, HTMLAnchorElement } = loadPage({ navigationApi });
        const link = new HTMLAnchorElement("http://192.168.1.50:7860/api/asset.ogg", "theme.ogg");
        listeners.get("window:click")!({ composedPath: () => [{}, link, {}] });
        assert.equal((await save("http://192.168.1.50:7860/api/asset.ogg")).answer.name, "theme.ogg");
      }
    },
  },
  {
    // The link that Settings > Advanced shows in the app.
    name: "asks for the connect screen after a tap on that link alone",
    run: () => {
      const asked = (href: string, isTrusted: boolean, options = {}) => {
        const { sent, listeners, HTMLAnchorElement } = loadPage(options);
        const link = new HTMLAnchorElement(href, null);
        const event = { composedPath: () => [{}, link, {}], isTrusted, preventDefault: () => {} };
        listeners.get("window:click")?.(event);
        return sent.filter((message) => message.type !== "page");
      };
      assert.deepEqual(asked(APP_CHANGE_ENGINE_URL, true), [{ type: "change" }]);
      assert.deepEqual(asked(APP_CHANGE_ENGINE_URL, false), [], "a click that a script made");
      assert.deepEqual(asked(APP_CHANGE_ENGINE_URL, true, { frame: true }), [], "a frame");
      for (const other of ["?now", "/", ":7860", "#start"]) {
        assert.deepEqual(asked(APP_CHANGE_ENGINE_URL + other, true), [], other);
      }
      assert.deepEqual(asked("marinara-engine-app:connect", true), []);
    },
  },
  {
    // The app counts the page as in sight for a moment every 45 seconds while it finishes a reply with the person away.
    name: "hides those moments from the page's scripts, which hear once of a leaving and once of a return",
    run: () => {
      const [away, visible] = ["hidden, hidden true", "visible, hidden false"];
      for (const appFirst of [true, false]) {
        const { fromApp, sight, engine } = loadPage();
        /** The app's word and the engine's event about one leaving or return, in both orders. */
        const both = (type: string, inSight: boolean) => {
          if (appFirst) fromApp({ type });
          engine(inSight);
          if (!appFirst) fromApp({ type });
        };
        const order = appFirst ? "the app's word first" : "the engine's event first";
        both("away", false);
        assert.deepEqual(sight.heard, [away], `a leaving, ${order}`);
        for (let moment = 0; moment < 3; moment += 1) {
          engine(true);
          engine(false);
        }
        assert.deepEqual(sight.heard, [away], `the moments, ${order}`);
        both("back", true);
        assert.deepEqual(sight.heard, [away, visible], `a return, ${order}`);
        // They come back in the middle of a moment, and then leave with nothing in hand, of which the app says nothing.
        both("away", false);
        engine(true);
        fromApp({ type: "back" });
        engine(false);
        assert.deepEqual(sight.heard, [away, visible, away, visible, away], `a return in a moment, ${order}`);
      }
      // A page that loaded while the person was away was told nothing, and the app says that they are back.
      const { fromApp, sight, engine } = loadPage();
      fromApp({ type: "back" });
      engine(false);
      engine(true);
      assert.deepEqual(sight.heard, [away, visible]);
    },
  },
  {
    name: "reports light and dark from theme-color, then from the body, and only when it changes",
    run: () => {
      const { sent, page, ready } = loadPage();
      const bars = () => sent.filter((message) => message.type === "bars").map((message) => message.light);
      ready();
      assert.deepEqual(bars(), [false]);
      page.themeColor = "rgb(250, 248, 245)";
      page.mutate();
      page.mutate();
      assert.deepEqual(bars(), [false, true]);
      page.themeColor = "#fff";
      page.mutate();
      assert.deepEqual(bars(), [false, true]);
      // A theme-color this does not read (or none): the body's background decides; a transparent one says nothing.
      page.themeColor = "color-mix(in srgb, red, blue)";
      page.bodyColor = "rgb(18, 17, 20)";
      page.mutate();
      assert.deepEqual(bars(), [false, true, false]);
      page.themeColor = null;
      page.bodyColor = "rgba(0, 0, 0, 0)";
      page.mutate();
      assert.deepEqual(bars(), [false, true, false]);
    },
  },
]);
