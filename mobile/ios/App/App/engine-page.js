// @ts-check
// The app's script in the Engine's page, for the notification that a reply is ready and for the app's icon.
// ReplyNotifications.swift and AppIcon.swift are the other half, and Android's app does the same in engine_page.js.
//
// The client of every Engine since the old Android app (android/) knows that app's object, asks it for the permission as
// the person turns a switch on, and hears the answer by two events (packages/client/src/lib/local-notifications.ts).
// This one has the notification functions alone: the client looks for each function it uses, so the old app's other
// settings stay off. The client reads the permission at once, so this keeps what the app said last.
//
// The icon is the person's choice in Settings > Appearance (packages/client/src/lib/app-icon.ts). The app says which ones
// it has and which one shows, and checks the name. A page may name one only right after a tap, which this asks the engine
// in the app's own world, where no script of the page's can answer for it.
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

  /** @type {{ postMessage(message: unknown): Promise<any> } | undefined} */
  const app = page.webkit?.messageHandlers?.marinaraNotifications;
  if (app) {
    /** The app answers each message with what the permission is then. @param {{ type: string }} message */
    const send = async (message) => {
      const permission = await app.postMessage(message);
      dispatchEvent(
        new CustomEvent(TO_PAGE, { detail: JSON.stringify({ permission, asked: message.type === "ask" }) }),
      );
    };
    /** The app answers with the icons it has and the one that shows. @param {string} [name] */
    const askForIcon = async (name) => {
      const icon = await app.postMessage({ type: "icon", icon: name });
      dispatchEvent(new CustomEvent(TO_PAGE, { detail: JSON.stringify({ icon }) }));
    };
    addEventListener(TO_APP, (event) => {
      const message = JSON.parse(/** @type {CustomEvent} */ (event).detail);
      if (message.type !== "icon") void send(message);
      else if (navigator.userActivation?.isActive) void askForIcon(String(message.icon));
    });
    // The person may come from the phone's settings.
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) void send({ type: "permission" });
    });
    void send({ type: "permission" });
    // Before iOS 16.4 WebKit cannot say whether the person has just tapped.
    if (navigator.userActivation) void askForIcon();
    return;
  }

  /** @param {{ type: string, title?: string, tag?: string, icon?: string }} message */
  const tell = (message) => void dispatchEvent(new CustomEvent(TO_APP, { detail: JSON.stringify(message) }));
  let permission = "default";
  page.MarinaraAndroid = {
    /** The app opens no Engine before an adult has accepted these terms of use, so the client asks neither again. */
    termsVersion: 1,
    getNotificationPermission: () => permission,
    requestNotificationPermission: () => tell({ type: "ask" }),
    /** The app writes the line under the title itself. @param {unknown} title @param {unknown} _line @param {unknown} tag */
    showNotification: (title, _line, tag) => tell({ type: "notify", title: String(title), tag: String(tag) }),
  };
  /** @type {{ icons: string[], current: string }} */
  let shown = { icons: [], current: "" };
  page.marinaraAppIcon = {
    icons: () => shown.icons,
    current: () => shown.current,
    /** @param {unknown} name */
    choose: (name) => tell({ type: "icon", icon: String(name) }),
  };
  addEventListener(TO_PAGE, (event) => {
    const { permission: now, asked, icon } = JSON.parse(/** @type {CustomEvent} */ (event).detail);
    if (icon) {
      shown = icon;
      dispatchEvent(new Event("marinara:app-icon"));
      return;
    }
    permission = now;
    dispatchEvent(new Event("marinara:android-bridge-ready"));
    if (asked) dispatchEvent(new CustomEvent("marinara:native-notification-permission", { detail: now }));
  });
})();
