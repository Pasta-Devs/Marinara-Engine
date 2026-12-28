// @ts-check
// The app's script in the Engine's page, for the notification that a reply is ready. ReplyNotifications.swift is the
// other half, and Android's app does the same in engine_page.js.
//
// The client of every Engine since the old Android app (android/) knows that app's object, asks it for the permission as
// the person turns a switch on, and hears the answer by two events (packages/client/src/lib/local-notifications.ts).
// This one has the notification functions alone: the client looks for each function it uses, so the old app's other
// settings stay off. The client reads the permission at once, so this keeps what the app said last.
//
// WebKit gives an app's message handler to every script of a content world, those of its frames too. So the page's world
// gets none. The app runs this file twice before the page's own scripts, both times in the main frame alone: in the
// page's world, where it makes the object, and in a world of the app's, which has the handler and none of the page's
// scripts. The two talk by events on the window, whose detail is a text.
(() => {
  const TO_APP = "marinara-app:to-app";
  const TO_PAGE = "marinara-app:to-page";
  /** @type {any} */
  const page = window;

  /** @type {{ postMessage(message: unknown): Promise<string> } | undefined} */
  const app = page.webkit?.messageHandlers?.marinaraNotifications;
  if (app) {
    /** The app answers each message with what the permission is then. @param {{ type: string }} message */
    const send = async (message) => {
      const permission = await app.postMessage(message);
      dispatchEvent(
        new CustomEvent(TO_PAGE, { detail: JSON.stringify({ permission, asked: message.type === "ask" }) }),
      );
    };
    addEventListener(TO_APP, (event) => void send(JSON.parse(/** @type {CustomEvent} */ (event).detail)));
    // The person may come from the phone's settings.
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) void send({ type: "permission" });
    });
    void send({ type: "permission" });
    return;
  }

  /** @param {{ type: string, title?: string, tag?: string }} message */
  const tell = (message) => void dispatchEvent(new CustomEvent(TO_APP, { detail: JSON.stringify(message) }));
  let permission = "default";
  page.MarinaraAndroid = {
    /** The app opens no Engine before the person has accepted these terms of use, so the client does not ask again. */
    termsVersion: 1,
    getNotificationPermission: () => permission,
    requestNotificationPermission: () => tell({ type: "ask" }),
    /** The app writes the line under the title itself. @param {unknown} title @param {unknown} _line @param {unknown} tag */
    showNotification: (title, _line, tag) => tell({ type: "notify", title: String(title), tag: String(tag) }),
  };
  addEventListener(TO_PAGE, (event) => {
    const { permission: now, asked } = JSON.parse(/** @type {CustomEvent} */ (event).detail);
    permission = now;
    dispatchEvent(new Event("marinara:android-bridge-ready"));
    if (asked) dispatchEvent(new CustomEvent("marinara:native-notification-permission", { detail: now }));
  });
})();
