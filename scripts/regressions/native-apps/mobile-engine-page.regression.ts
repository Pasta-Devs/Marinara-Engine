// The phone app's script in the Engine's page (mobile/android/app/src/main/res/raw/engine_page.js), run in a stand-in
// window: it keeps the app's channel from the page, answers only for downloads that this page started, sends a file in
// 1 MiB pieces as the app asks for each, reports whether the page is light for the system bar icons, tells the app of a
// tap on the one link that shows the connect screen, and keeps the page hidden from its own scripts while the person is
// away.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { APP_CHANGE_ENGINE_URL } from "../../../packages/client/src/lib/phone-app.js";
import { runNamedCases } from "../fixtures/named-cases.js";

const script = readFileSync(
  fileURLToPath(new URL("../../../mobile/android/app/src/main/res/raw/engine_page.js", import.meta.url)),
  "utf8",
);
const PIECE = 1 << 20;

type Message = { type: string; id?: string; name?: string; data?: string; light?: boolean };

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
  const window: Record<string, unknown> = {
    marinaraAppChannel: channel,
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
    addEventListener: (type: string, listener: (event: unknown) => void) => listeners.set(`window:${type}`, listener),
    Document,
    Event,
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

  const fromApp = (message: Record<string, string>) => channel.onmessage?.({ data: JSON.stringify(message) });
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
  return { window, sent, fromApp, message, save, downloaded, page, listeners, HTMLAnchorElement, ready, sight, engine };
}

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
