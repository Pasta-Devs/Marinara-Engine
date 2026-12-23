// @ts-check
// Runs in the window before the client's own scripts. The client works here as it does in a browser, except for two
// things a browser does and Electron does not.
const { contextBridge, ipcRenderer } = require("electron");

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
