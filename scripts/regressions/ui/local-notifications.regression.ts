import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import {
  showLocalMessageNotification,
  showNativeMessageNotification,
} from "../../../packages/client/src/lib/local-notifications.js";

const originals = new Map(
  ["window", "document", "navigator"].map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)]),
);
let focused = true;
let visibility = "visible";
let permission = "granted";
let nativePermission = "granted";
let workerActive = true;
let workerFails = false;
let focusDuringLookup = false;
let focusDuringFailure = false;
const deliveries: string[] = [];
const token = "a".repeat(64);
const bridge = {
  getNotificationPermission: () => nativePermission,
  showNotification: (receivedToken: string) => {
    assert.equal(receivedToken, token);
    deliveries.push("android");
  },
};
class BrowserNotification {
  static get permission() {
    return permission;
  }
  constructor() {
    deliveries.push("browser");
  }
}
const browser = {
  isSecureContext: true,
  Notification: BrowserNotification as typeof BrowserNotification | undefined,
  MarinaraAndroid: bridge as typeof bridge | undefined,
  __MARINARA_ANDROID_BRIDGE_TOKEN__: token,
};
Object.defineProperty(globalThis, "window", { configurable: true, value: browser });
Object.defineProperty(globalThis, "document", {
  configurable: true,
  value: {
    get visibilityState() {
      return visibility;
    },
    hasFocus: () => focused,
  },
});
Object.defineProperty(globalThis, "navigator", {
  configurable: true,
  value: {
    serviceWorker: {
      getRegistration: async () => {
        if (focusDuringLookup) focused = true;
        return workerActive
          ? {
              active: {},
              showNotification: async () => {
                if (workerFails) {
                  if (focusDuringFailure) focused = true;
                  throw new Error("Synthetic worker failure");
                }
                deliveries.push("worker");
              },
            }
          : undefined;
      },
    },
  },
});

try {
  const options = { enabled: true, characterName: "Alice" };
  assert.equal(await showLocalMessageNotification(options), false, "old callers still suppress focused alerts");
  assert.equal(showNativeMessageNotification(options), false);
  for (const allowWhenFocused of [false, true]) {
    for (visibility of ["visible", "hidden"]) {
      for (focused of [false, true]) {
        const expected = allowWhenFocused || visibility !== "visible" || !focused;
        assert.equal(await showLocalMessageNotification({ ...options, allowWhenFocused }), expected);
        assert.equal(showNativeMessageNotification({ ...options, allowWhenFocused }), expected);
      }
    }
  }
  focused = true;
  visibility = "visible";
  const allowed = { ...options, allowWhenFocused: true };
  assert.equal(await showLocalMessageNotification({ ...allowed, enabled: false }), false);
  assert.equal(showNativeMessageNotification({ ...allowed, enabled: false }), false);
  permission = "denied";
  nativePermission = "denied";
  assert.equal(
    await showLocalMessageNotification(allowed),
    false,
    "foreground permission never bypasses OS permission",
  );
  assert.equal(showNativeMessageNotification(allowed), false);
  permission = nativePermission = "granted";
  browser.isSecureContext = false;
  assert.equal(await showLocalMessageNotification(allowed), false);
  browser.isSecureContext = true;
  Reflect.deleteProperty(browser, "Notification");
  browser.MarinaraAndroid = undefined;
  assert.equal(await showLocalMessageNotification(allowed), false);
  assert.equal(showNativeMessageNotification(allowed), false);
  browser.Notification = BrowserNotification;
  browser.MarinaraAndroid = bridge;
  workerActive = false;
  assert.equal(await showLocalMessageNotification(allowed), true, "foreground delivery also works without a worker");
  assert.equal(deliveries.at(-1), "browser");
  workerActive = true;
  focusDuringLookup = true;
  focused = false;
  assert.equal(
    await showLocalMessageNotification(options),
    false,
    "regaining focus during worker lookup still suppresses alerts",
  );
  focused = false;
  assert.equal(await showLocalMessageNotification(allowed), true);
  focusDuringLookup = false;
  workerFails = focusDuringFailure = true;
  focused = false;
  assert.equal(
    await showLocalMessageNotification(options),
    false,
    "fallback keeps the focus guard after a worker failure",
  );
  focused = false;
  assert.equal(await showLocalMessageNotification(allowed), true);
  assert.equal(deliveries.at(-1), "browser");
  assert.ok(deliveries.includes("android"));
} finally {
  for (const [key, descriptor] of originals) {
    if (descriptor) Object.defineProperty(globalThis, key, descriptor);
    else Reflect.deleteProperty(globalThis, key);
  }
}
console.info("Local notification focus and permission checks passed.");

// The notification switches: a browser and the Termux APK see what they always did, and the phone apps (#11677) only the
// app's own switches, without what only a browser's notifications need.
const requireClient = createRequire(new URL("../../../packages/client/package.json", import.meta.url));
const React = requireClient("react");
const { renderToStaticMarkup } = requireClient("react-dom/server");
// The client's own copy: the ES module, as its hooks import it.
const { QueryClient, QueryClientProvider } =
  await import("../../../packages/client/node_modules/@tanstack/react-query/build/modern/index.js");
const page: { Notification?: unknown; MarinaraAndroid?: unknown } = {};
const define = (name: string, value: unknown) =>
  Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
// The list that Search uses is made as the client starts: in the app, here.
define("window", page);
define("navigator", { userAgent: "Mozilla/5.0 (Linux; Android 17) MarinaraEngineApp" });
// Its own copy: the notifications above already loaded one, before there was an app.
const { SETTINGS_SEARCHABLE_CONTROLS } =
  (await import("../../../packages/client/src/lib/settings-registry.js?in-the-app")) as typeof import("../../../packages/client/src/lib/settings-registry.js");
Reflect.deleteProperty(globalThis, "window");
// tsx compiles the client's JSX to React.createElement here.
define("React", React);
// The Engine loads en.json by URL; under Node that is a file URL, read here.
const networkFetch = globalThis.fetch;
define("fetch", async (url: string | URL) => new Response(readFileSync(new URL(String(url)))));
const { initializeLocalization } = await import("../../../packages/client/src/localization/i18n.js");
await initializeLocalization("en");
define("fetch", networkFetch);
const { ConversationSoundSetting } =
  await import("../../../packages/client/src/components/panels/settings/SettingControls.js");

/** Every notification switch by its place and label, with those that cannot be turned on marked. */
function switches(where: { userAgent: string; browser: boolean; bridge: string | null }) {
  define("navigator", { userAgent: where.userAgent });
  if (where.browser) page.Notification = { permission: "granted" };
  else delete page.Notification;
  page.MarinaraAndroid =
    where.bridge === null ? undefined : { ...appBridge, getNotificationPermission: () => where.bridge };
  define("window", page);
  const html: string = renderToStaticMarkup(
    React.createElement(
      QueryClientProvider,
      { client: new QueryClient() },
      React.createElement(ConversationSoundSetting),
    ),
  );
  Reflect.deleteProperty(globalThis, "window");
  return html
    .split(/(?=<[^>]+ id="settings-control-)/gu)
    .slice(1)
    .flatMap((row) => {
      const id = /id="settings-control-([^"]+)"/u.exec(row)![1]!;
      if (!/^(?:browser|mobile)-|^notifications-when-focused$/u.test(id)) return [];
      // The last word sits beside the help button, in a label of its own.
      const label = [...row.matchAll(/<label[^>]*>([^<>]*)<\/label>/gu)].map(([, words]) => words).join("");
      const off = /<(?:button|input)[^>]*(?:role="switch"|type="checkbox")[^>]* disabled=""/u.test(row) ? ", off" : "";
      return [`${id}: ${label}${off}`];
    });
}
const appBridge = { requestNotificationPermission: () => {}, showNotification: () => {} };
const FOCUSED = "notifications-when-focused: Show notifications when Marinara is focused";
const browserSwitches = [
  "browser-background-notifications: Browser",
  "mobile-background-notifications: Mobile app",
  "browser-generation-notifications: Browser",
  "mobile-generation-notifications: Mobile app",
  FOCUSED,
];
assert.deepEqual(
  switches({ userAgent: "Mozilla/5.0 Chrome/150", browser: true, bridge: null }),
  browserSwitches.map((name) => (name.startsWith("mobile") ? `${name}, off` : name)),
  "a browser",
);
assert.deepEqual(
  switches({ userAgent: "Mozilla/5.0 MarinaraEngine/Android", browser: false, bridge: "default" }),
  browserSwitches,
  "the Termux APK",
);
const appSwitches = ["mobile-background-notifications: This app", "mobile-generation-notifications: This app"];
for (const phone of ["(iPhone; CPU iPhone OS 27_3 like Mac OS X)", "(Linux; Android 17)"]) {
  const app = `Mozilla/5.0 ${phone} MarinaraEngineApp`;
  assert.deepEqual(switches({ userAgent: app, browser: false, bridge: "default" }), appSwitches, phone);
  assert.deepEqual(
    switches({ userAgent: app, browser: false, bridge: null }),
    appSwitches.map((name) => `${name}, off`),
    "an app from before it had notifications",
  );
}
const found = SETTINGS_SEARCHABLE_CONTROLS.filter(
  ({ id }) => id.endsWith("-notifications") || id.endsWith("-when-focused"),
);
assert.deepEqual(
  found.map(({ label }) => label),
  ["Automatic reply notifications", "Push notifications"],
  "Search in the app",
);
console.info("System notifications settings passed in a browser, the Termux APK and the phone apps.");
