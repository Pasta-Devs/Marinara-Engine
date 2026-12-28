// @ts-check
// Runs in the window before the client's own scripts. The client works here as it does in a browser, except for two
// things a browser does and Electron does not, and one fact about the app and one way to quit it that it takes from here.
const { contextBridge, ipcRenderer } = require("electron");

// Whether the app runs with Hardware acceleration (createWindow in main.mjs), for the client's Reduce motion and effects
// (packages/client/src/lib/hardware-acceleration.ts). A plain value: the page can read it and change nothing through it.
contextBridge.exposeInMainWorld(
  "marinaraHardwareAcceleration",
  !process.argv.includes("--marinara-hardware-acceleration=off"),
);

// The client quits the app for a No to its first question, "Are you 18 or older?" (FirstStartTermsScreen.tsx). Only what
// follows a click counts.
contextBridge.exposeInMainWorld("marinaraQuit", () => {
  if (navigator.userActivation.isActive) ipcRenderer.send("quit");
});

contextBridge.executeInMainWorld({
  func: (/** @type {() => void} */ bringForward) => {
    // The client's service worker is there to show message notifications, and Electron shows none that come from a
    // service worker. Without one the client shows them itself, as it does in a browser that has no service workers,
    // and no worker keeps a process after the window closes.
    delete (/** @type {any} */ (Navigator.prototype).serviceWorker);
    // Electron leaves its window where it is when a page asks for the focus, as the client does when its notification
    // is clicked. As in a browser, only what follows a click counts.
    const focus = window.focus.bind(window);
    window.focus = () => {
      focus();
      if (navigator.userActivation.isActive) bringForward();
    };
  },
  args: [() => ipcRenderer.send("bring-forward")],
});
