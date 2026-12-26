import assert from "node:assert/strict";
import { videoPreview } from "../../../packages/client/src/lib/video-preview.js";
import { runNamedCases } from "../fixtures/named-cases.js";

const BROWSERS = {
  computer: ["Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/150.0.0.0 Safari/537.36", "Win32", 0],
  mac: [
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/26.0 Safari/605.1.15",
    "MacIntel",
    0,
  ],
  androidChrome: [
    "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 Chrome/150.0.0.0 Mobile Safari/537.36",
    "Linux armv81",
    5,
  ],
  androidApp: [
    "Mozilla/5.0 (Linux; Android 17; Pixel 9 Build/A; wv) AppleWebKit/537.36 Version/4.0 Chrome/150.0.0.0 Mobile Safari/537.36",
    "Linux armv81",
    5,
  ],
  iphone: [
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)",
    "iPhone",
    5,
  ],
  ipad: [
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/26.0 Safari/605.1.15",
    "MacIntel",
    5,
  ],
} as const;

function on(browser: keyof typeof BROWSERS) {
  const [userAgent, platform, maxTouchPoints] = BROWSERS[browser];
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: { userAgent, platform, maxTouchPoints },
  });
}

const FILE = "/api/gallery/file/chat/clip.mp4";
const ADDRESSES = [
  FILE,
  `${FILE}?v=2&size=large`,
  "http://127.0.0.1:27860/api/gallery/file/chat/clip.mp4",
  "https://media.example/clip.mp4?token=a%23b",
  "blob:http://127.0.0.1:7860/0f0f",
];

/** The page's video, as far as the preview looks at one. */
function pageVideo(src: string, more: { autoplay?: boolean; isConnected?: boolean; onScreen?: boolean } = {}) {
  const video = {
    src,
    poster: "old",
    onScreen: true,
    autoplay: false,
    isConnected: true,
    paused: true,
    currentTime: 0,
    ...more,
  };
  return Object.assign(video, {
    getAttribute: () => video.src,
    removeAttribute: () => void (video.poster = ""),
  });
}

/** Stands in for the page that loads a frame; returns the addresses that were loaded for one, "" when let go. */
function framePage(readFrame: () => string, loads = true, drawImage = () => {}) {
  const loaded: string[] = [];
  const frame = { getContext: () => ({ drawImage }), toDataURL: readFrame };
  class FrameVideo {
    style = {};
    private onFrame?: () => void;
    onerror?: () => void;
    set src(url: string) {
      loaded.push(url);
      queueMicrotask(() => (loads ? this.onFrame?.() : this.onerror?.()));
    }
    requestVideoFrameCallback(onFrame: () => void) {
      this.onFrame = onFrame;
    }
    removeAttribute() {
      loaded.push("");
    }
    load() {}
    remove() {}
  }
  Object.defineProperty(globalThis, "document", {
    configurable: true,
    value: { body: { append() {} }, createElement: (tag: string) => (tag === "canvas" ? frame : new FrameVideo()) },
  });
  class ScreenObserver {
    constructor(private seen: (entries: { isIntersecting: boolean }[]) => void) {}
    observe(video: ReturnType<typeof pageVideo>) {
      this.seen([{ isIntersecting: video.onScreen }]);
    }
    disconnect() {}
  }
  Object.defineProperty(globalThis, "IntersectionObserver", { configurable: true, value: ScreenObserver });
  return loaded;
}

async function startLoading(preview: ReturnType<typeof videoPreview>, ...videos: ReturnType<typeof pageVideo>[]) {
  assert.ok("onLoadStart" in preview && preview.onLoadStart);
  for (const video of videos) {
    preview.onLoadStart({ currentTarget: video } as unknown as Parameters<typeof preview.onLoadStart>[0]);
  }
  await new Promise((done) => setTimeout(done, 20));
}

// Regressions share a process in a batch, so the stand-ins go again.
const before = (["navigator", "document", "IntersectionObserver"] as const).map(
  (name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)] as const,
);
const restore = () => {
  for (const [name, descriptor] of before) {
    if (descriptor) Object.defineProperty(globalThis, name, descriptor);
    else Reflect.deleteProperty(globalThis, name);
  }
};

await runNamedCases([
  {
    name: "a computer's browser and Chrome on Android keep the plain address",
    run() {
      for (const browser of ["computer", "mac", "androidChrome"] as const) {
        on(browser);
        for (const url of [...ADDRESSES, "data:video/mp4;base64,AAAA"]) {
          assert.deepEqual(videoPreview(url, 2), { src: url }, `${browser} ${url}`);
        }
      }
    },
  },
  {
    name: "Android's web view goes to the first frame, or to a trimmed clip's",
    run() {
      on("androidApp");
      for (const url of ADDRESSES) {
        assert.deepEqual(videoPreview(url), { src: `${url}#t=0.001` });
        assert.deepEqual(videoPreview(url, 2.5), { src: `${url}#t=2.5` });
      }
    },
  },
  {
    name: "an iPhone and an iPad keep the plain address, except for a trimmed clip and a file that is already here",
    run() {
      for (const browser of ["iphone", "ipad"] as const) {
        on(browser);
        for (const url of ADDRESSES) {
          assert.equal(videoPreview(url).src, url.startsWith("blob:") ? `${url}#t=0.001` : url, browser);
          assert.deepEqual(videoPreview(url, 2.5), { src: `${url}#t=2.5` }, browser);
        }
      }
    },
  },
  {
    name: "a data: address is never given a start time, which an iPhone does not load",
    run() {
      for (const browser of ["androidApp", "iphone"] as const) {
        on(browser);
        const preview = videoPreview("data:video/mp4;base64,AAAA");
        assert.equal(preview.src, "data:video/mp4;base64,AAAA");
        assert.ok("onLoadedMetadata" in preview && preview.onLoadedMetadata);
        const video = { currentTime: 5 };
        preview.onLoadedMetadata({ currentTarget: video } as unknown as Parameters<typeof preview.onLoadedMetadata>[0]);
        assert.equal(video.currentTime, 0);
      }
    },
  },
  {
    name: "an address that has a start time keeps it, and no address stays none",
    run() {
      on("iphone");
      assert.deepEqual(videoPreview("/clip.mp4#t=7"), { src: "/clip.mp4#t=7" });
      for (const none of [null, undefined, ""]) assert.ok(!videoPreview(none).src);
    },
  },
  {
    name: "an iPhone gets the first frame as the poster, one video at a time",
    async run() {
      on("iphone");
      const loaded = framePage(() => "data:image/jpeg;base64,frame");
      const videos = [pageVideo(FILE), pageVideo(FILE)];
      await startLoading(videoPreview(FILE), ...videos);
      for (const video of videos) {
        assert.deepEqual([video.src, video.poster], [FILE, "data:image/jpeg;base64,frame"]);
      }
      // Each download stops ("") before the next one starts.
      assert.deepEqual(loaded, [`${FILE}#t=0.001`, "", `${FILE}#t=0.001`, ""]);
    },
  },
  {
    name: "a video that is off the screen, plays by itself, has gone, or now shows another address loads no frame",
    async run() {
      on("iphone");
      const loaded = framePage(() => "data:image/jpeg;base64,frame");
      const videos = [
        pageVideo(FILE, { onScreen: false }),
        pageVideo(FILE, { autoplay: true }),
        pageVideo(FILE, { isConnected: false }),
        pageVideo("/api/other.mp4"),
      ];
      await startLoading(videoPreview(FILE), ...videos);
      assert.deepEqual(loaded, []);
      for (const video of videos) assert.equal(video.poster, "", "no picture of an earlier video stays");
    },
  },
  {
    name: "a video whose frame the page may not read, or that did not load, goes to the frame itself",
    async run() {
      on("iphone");
      const unreadable = () => {
        throw new Error("SecurityError");
      };
      for (const loads of [true, false]) {
        const loaded = framePage(unreadable, loads);
        const video = pageVideo(FILE);
        const preview = videoPreview(FILE);
        await startLoading(preview, video);
        assert.deepEqual([video.src, video.poster], [`${FILE}#t=0.001`, ""]);
        await startLoading(preview, video);
        assert.equal(loaded.length, 2, "it is not tried again for that address");
      }
    },
  },
  {
    name: "a frame that cannot be drawn lets its download go and does not stop the next video's poster",
    async run() {
      on("iphone");
      let draws = 0;
      const loaded = framePage(
        () => "data:image/jpeg;base64,frame",
        true,
        () => {
          if (++draws === 1) throw new Error("InvalidStateError");
        },
      );
      const videos = [pageVideo(FILE), pageVideo(FILE)];
      await startLoading(videoPreview(FILE), ...videos);
      assert.deepEqual(
        videos.map((video) => [video.src, video.poster]),
        [
          [`${FILE}#t=0.001`, ""],
          [FILE, "data:image/jpeg;base64,frame"],
        ],
      );
      assert.deepEqual(loaded, [`${FILE}#t=0.001`, "", `${FILE}#t=0.001`, ""]);
    },
  },
]).finally(restore);
