import assert from "node:assert/strict";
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
