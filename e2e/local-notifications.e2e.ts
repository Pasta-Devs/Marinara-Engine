import { chromium, expect, test } from "@playwright/test";
import { isolateSyncedUISettings } from "./ui-state-fixture.js";

test.beforeEach(({ page }) => isolateSyncedUISettings(page));

test("the worker shows a notification where the page may not, and a click brings Marinara back @desktop-only", async ({
  baseURL,
}) => {
  // Chromium's headless shell, which the projects run, refuses every notification; the full browser has them.
  const browser = await chromium.launch({ channel: "chromium" });
  const context = await browser.newContext({ baseURL, permissions: ["notifications"] });
  const page = await context.newPage();
  await isolateSyncedUISettings(page);
  await page.goto("/");
  // The app renders once its texts are loaded; a notification sent before that would show the text's key.
  await expect(page.locator("#root > *").first()).toBeAttached();
  const shown = await page.evaluate(async () => {
    // As in Android Chrome and an installed app on iPhone, where only a service worker may show one.
    window.Notification = class {
      static readonly permission = "granted";
      constructor() {
        throw new TypeError("Illegal constructor. Use ServiceWorkerRegistration.showNotification() instead.");
      }
    } as unknown as typeof Notification;
    // The dev server registers no worker; main.tsx registers this file in a build.
    await navigator.serviceWorker.register("/sw.js");
    await navigator.serviceWorker.ready;
    const { showLocalMessageNotification } = await import("/src/lib/local-notifications.ts" as string);
    return showLocalMessageNotification({
      enabled: true,
      allowWhenFocused: true,
      characterName: "Alice",
      tag: "chat-1",
    });
  });
  expect(shown).toBe(true);

  const [worker] = context.serviceWorkers();
  const click = () =>
    worker!.evaluate(async () => {
      /* eslint-disable @typescript-eslint/no-explicit-any -- the worker's globals are not in the page's types */
      const scope = globalThis as any;
      const actions: string[] = [];
      // The browser allows these two only after a person's click, so they are recorded.
      scope.WindowClient.prototype.focus = async function (this: { url: string }) {
        actions.push(`focus ${new URL(this.url).pathname}`);
      };
      scope.Clients.prototype.openWindow = async (path: string) => void actions.push(`open ${path}`);
      const [notification] = await scope.registration.getNotifications();
      const event = new scope.NotificationEvent("notificationclick", { notification });
      let handled: Promise<unknown> | undefined;
      event.waitUntil = (promise: Promise<unknown>) => (handled = promise);
      scope.dispatchEvent(event);
      await handled;
      return { title: notification.title, tag: notification.tag, actions };
      /* eslint-enable @typescript-eslint/no-explicit-any */
    });
  const stillShown = () =>
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- as above
    worker!.evaluate(async () => (await (globalThis as any).registration.getNotifications()).length);
  const alice = { title: "New message from Alice", tag: "chat-1" };
  expect(await click()).toEqual({ ...alice, actions: ["focus /"] });
  await expect.poll(stillShown, "a clicked notification goes away").toBe(0);

  // The next reply arrives, and the person closes Marinara before clicking.
  await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.ready;
    await registration.showNotification("New message from Alice", { tag: "chat-1" });
  });
  await page.close();
  expect(await click()).toEqual({ ...alice, actions: ["open /"] });
  await expect.poll(stillShown, "a clicked notification goes away").toBe(0);
  await browser.close();
});

test("browser alerts use the active worker, alert again for each reply and fall back safely", async ({ page }) => {
  await page.goto("/");
  // The app renders once its texts are loaded; a notification sent before that would show the text's key.
  await expect(page.locator("#root > *").first()).toBeAttached();
  const result = await page.evaluate(async () => {
    const { showLocalMessageNotification } = await import("/src/lib/local-notifications.ts" as string);
    let focused = false;
    let permission = "granted";
    let throwConstructor = true;
    let throwWorker = false;
    let workerActive = true;
    let focusDuringLookup = false;
    let focusDuringFailure = false;
    const deliveries: Array<{ channel: string; title: string; options: { tag?: string; renotify?: boolean } }> = [];
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" });
    Object.defineProperty(document, "hasFocus", { configurable: true, value: () => focused });
    Object.defineProperty(window, "Notification", {
      configurable: true,
      value: class {
        static get permission() {
          return permission;
        }
        constructor(title: string, options: { tag?: string; renotify?: boolean }) {
          if (throwConstructor) throw new TypeError("Use ServiceWorkerRegistration.showNotification instead");
          deliveries.push({ channel: "desktop", title, options });
        }
      },
    });
    Object.defineProperty(navigator, "serviceWorker", {
      configurable: true,
      value: {
        // No .ready promise: no worker must fall back without waiting indefinitely.
        getRegistration: async () => {
          if (focusDuringLookup) focused = true;
          return workerActive
            ? {
                active: {},
                showNotification: async (title: string, options: { tag?: string; renotify?: boolean }) => {
                  if (throwWorker) {
                    if (focusDuringFailure) focused = true;
                    throw new Error("Worker delivery unavailable");
                  }
                  deliveries.push({ channel: "worker", title, options });
                },
              }
            : undefined;
        },
      },
    });
    const notify = (enabled = true) => showLocalMessageNotification({ enabled, characterName: "Alice", tag: "chat-1" });
    const outcomes = [await notify(), await notify()];
    focused = true;
    outcomes.push(await notify());
    focused = false;
    outcomes.push(await notify(false));
    permission = "denied";
    outcomes.push(await notify());
    permission = "granted";
    workerActive = false;
    throwConstructor = false;
    outcomes.push(await notify());
    workerActive = true;
    throwWorker = true;
    outcomes.push(await notify());
    throwConstructor = true;
    outcomes.push(await notify());
    throwConstructor = false;
    throwWorker = false;
    focusDuringLookup = true;
    outcomes.push(await notify());
    focused = false;
    workerActive = false;
    outcomes.push(await notify());
    focused = false;
    workerActive = true;
    focusDuringLookup = false;
    throwWorker = true;
    focusDuringFailure = true;
    outcomes.push(await notify());
    return { outcomes, deliveries };
  });
  expect(result.outcomes).toEqual([true, true, false, false, false, true, true, false, false, false, false]);
  expect(result.deliveries.map((delivery) => delivery.channel)).toEqual(["worker", "worker", "desktop", "desktop"]);
  for (const delivery of result.deliveries) {
    expect(delivery.title).toBe("New message from Alice");
    expect(delivery.options).toMatchObject({ tag: "chat-1", renotify: true });
  }
});
