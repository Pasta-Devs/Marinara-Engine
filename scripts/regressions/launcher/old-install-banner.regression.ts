// The banner that asks the owner of an old install to switch to an app (#11682): it shows only when the server names
// the start script that runs it, says what takes that install's place, links to it and opens the guides, and stays away
// for this version of the Engine once it is put away. e2e/core-flows.e2e.ts clicks the guides' buttons.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import english from "../../../packages/client/src/localization/locales/en.json" with { type: "json" };
import { launcherReplacement } from "../../../packages/server/src/platform/launcher.js";
import { APP_VERSION } from "../../../packages/shared/src/constants/defaults.js";
import { runNamedCases } from "../fixtures/named-cases";

const requireClient = createRequire(new URL("../../../packages/client/package.json", import.meta.url));
const React = requireClient("react");
const { renderToStaticMarkup } = requireClient("react-dom/server");
// tsx compiles the client's JSX to React.createElement here.
(globalThis as { React?: unknown }).React = React;
const stored = new Map<string, string>();
const storage = {
  getItem: (key: string) => stored.get(key) ?? null,
  setItem: (key: string, value: string) => void stored.set(key, value),
  removeItem: (key: string) => void stored.delete(key),
};
const originalGlobals = ["localStorage", "sessionStorage", "window"].map(
  (name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)] as const,
);
for (const name of ["localStorage", "sessionStorage"])
  Object.defineProperty(globalThis, name, { configurable: true, value: storage });

const { QueryClient, QueryClientProvider } =
  await import("../../../packages/client/node_modules/@tanstack/react-query/build/modern/index.js");
const { i18n } = await import("../../../packages/client/src/localization/i18n.js");
i18n.addResourceBundle("en", "translation", english);
const { appUpdateKeys } = await import("../../../packages/client/src/lib/query-keys.js");
const { AppBannerHost } = await import("../../../packages/client/src/components/layout/AppBannerHost.js");

const HEADLESS = "Running Marinara headless, for example on a server? That stays supported with Docker.";
/** What the banner's buttons say; the one that puts it away has no text. */
const guideButtons = (html: string) =>
  [...html.matchAll(/<button type="button"[^>]*>([^<]+)</gu)].map(([, label]) => label);
const channel = { channel: "stable", currentBranch: "main", channels: [] };

/** What the app's banners look like when the server gives this answer to GET /api/updates/channel. */
function banners(answer: object | undefined): string {
  const client = new QueryClient();
  if (answer) client.setQueryData(appUpdateKeys.channel, answer);
  // Rendering to text runs without a window, so the client's stores and hooks take their no-browser paths; the host
  // reads what was put away from window.localStorage.
  Object.defineProperty(globalThis, "window", { configurable: true, value: { localStorage: storage } });
  try {
    return renderToStaticMarkup(
      React.createElement(QueryClientProvider, { client }, React.createElement(AppBannerHost)),
    );
  } finally {
    Reflect.deleteProperty(globalThis, "window");
    client.clear();
  }
}
const started = (name: "start.bat" | "start.sh" | "start-termux.sh", platform: string, arch: string) =>
  banners({ ...channel, launcher: { name, ...launcherReplacement(name, platform, arch) } });

try {
  await runNamedCases([
    {
      name: "no banner without a start script",
      run: () => {
        assert.equal(banners(undefined), "", "nothing is known yet");
        assert.equal(banners(channel), "", "pnpm start, or a guest on a server a start script runs");
        assert.equal(banners({ ...channel, installType: "desktop-app" }), "");
        assert.equal(banners({ ...channel, installType: "docker" }), "", "Docker stays supported");
      },
    },
    {
      name: "a computer is asked to switch to the desktop app",
      run: () => {
        const html = started("start.bat", "win32", "x64");
        assert.match(html, /Marinara Engine is an app now/u);
        assert.match(html, /after version 3\.0, so please switch to the desktop app/u);
        assert.match(html, /pick the file ending in windows-x64\.exe/u);
        assert.ok(html.includes('href="https://github.com/Pasta-Devs/Marinara-Engine/releases/latest"'));
        assert.ok(html.includes(HEADLESS));
        assert.deepEqual(
          guideButtons(html),
          ["Set up Docker", "How to move your data"],
          "a headless server has another way than the app",
        );
        assert.match(
          started("start.sh", "linux", "x64"),
          /linux-x64\.deb on Ubuntu and Debian, or linux-x64\.AppImage/u,
        );
      },
    },
    {
      name: "Termux is asked to switch to the Android app",
      run: () => {
        const html = started("start-termux.sh", "android", "arm64");
        assert.match(html, /please switch to the Android app/u);
        assert.doesNotMatch(html, /desktop app|pick the file/u);
        assert.match(html, /href="[^"]+\/releases\/latest\/download\/marinara-engine-android-app\.apk"/u);
        assert.ok(html.includes(HEADLESS));
        assert.deepEqual(guideButtons(html), ["How to move your data"], "Termux cannot run Docker");
      },
    },
    {
      name: "a computer without a desktop app is pointed to Docker",
      run: () => {
        const html = started("start.sh", "linux", "arm64");
        assert.match(html, /please switch to Docker/u);
        assert.ok(html.includes(HEADLESS));
        assert.deepEqual(guideButtons(html), ["Set up Docker", "How to move your data"]);
      },
    },
    {
      name: "put away, it stays away for this version only",
      run: () => {
        stored.set("marinara:app-banner-dismissed:old-install:0.0.1", "1");
        assert.notEqual(started("start.sh", "darwin", "arm64"), "", "another version's banner was put away");
        stored.set(`marinara:app-banner-dismissed:old-install:${APP_VERSION}`, "1");
        assert.equal(started("start.sh", "darwin", "arm64"), "");
      },
    },
  ]);
} finally {
  for (const [name, descriptor] of originalGlobals) {
    if (descriptor) Object.defineProperty(globalThis, name, descriptor);
    else Reflect.deleteProperty(globalThis, name);
  }
}

console.log("Old-install banner regressions passed.");
