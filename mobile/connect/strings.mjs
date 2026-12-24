// @ts-check
// Every string the connect screen shows, in one place so it can be localized later. The app's native text (the
// sign-in dialog, the launcher shortcut) is in android/app/src/main/res/values/strings.xml, and on iOS in
// ios/App/App/Strings.swift and Info.plist.

export const strings = {
  title: "Marinara Engine",
  heading: "Connect to your Engine",
  addressLabel: "Engine address",
  addressPlaceholder: "192.168.1.50:7860",
  hint: "The address of the computer that runs Marinara Engine, with its port, as you would open it in a browser on another device. The Engine has to let other devices in first.",
  hintLink: "How to let other devices in",
  connect: "Connect",
  retry: "Try again",
  /** Opens the app's page in Android's settings, beside the error nearby_devices. */
  openSettings: "Open the app's settings",
  connecting: "Connecting to {address}…",
  /** The choice of the Engine on this phone, in an app that can run it. */
  phone: {
    heading: "Choose your Engine",
    title: "On this phone",
    text: "Marinara Engine runs on this phone, without a computer.",
    start: "Use Marinara Engine on this phone",
    hint: "This phone starts with a library of its own. To bring in a profile from a computer, use Import Profile in Settings.",
    otherTitle: "On another device",
    starting: "Starting Marinara Engine on this phone…",
    slow: "This is taking longer than usual. Keep waiting, or try again.",
    /** In place of the text, when the phone's web view is too old: {app} is one of `apps`. */
    needsUpdate:
      "Marinara Engine can run on this phone once {app} is version {needed} or newer. Update {app} in Google Play, then open this app again.",
    /** The same on an iPhone or iPad, whose web view comes with the system: {app} is iOS or iPadOS. */
    needsSystem:
      "Marinara Engine can run on this phone once {app} is version {needed} or newer. Update {app} in Settings > General > Software Update, then open this app again.",
    installed: "This phone has version {installed}.",
    /** The app that provides Android's web view, by its package. "" is for every other one. */
    apps: { "": "Android System WebView", "com.android.chrome": "Chrome" },
    /** What the Engine said when it did not start, for a bug report. */
    detail: "Details: {detail}",
    /** Keyed by the error codes of HostPlugin.java, and HostPlugin.swift on iOS. */
    errors: {
      start_failed: "Marinara Engine could not start on this phone. Try again. If it happens again, restart the phone.",
      storage_full: "This phone's storage is full. Free up some space, then try again.",
      stopped: "Marinara Engine stopped on this phone. Try again to start it.",
      crashed:
        "Marinara Engine stopped three times in a row, which happens when the phone runs short of memory. Close other apps, then try again.",
    },
  },
  /** Keyed by the error codes of address.mjs and the app's check (HostPlugin.java, and HostPlugin.swift on iOS). */
  errors: {
    empty: "Type the address of your Engine.",
    invalid: "That is not a web address. It looks like 192.168.1.50:7860.",
    scheme: "Use an address that starts with http:// or https://, or leave the start out.",
    credentials:
      "Leave the username and password out of the address. The app asks for them when the Engine needs them.",
    not_found: "This phone could not find that computer. Check the address and that the phone is online.",
    unreachable:
      "Nothing answered at that address. Check that the Engine is running, that it lets other devices in, and that this phone is on the same network.",
    timeout: "The Engine did not answer in time. Check the address and that this phone is on the same network.",
    certificate:
      "This phone does not trust the Engine's certificate. Use a certificate from a trusted authority, or http:// on your home network.",
    server: "The server answered with an error ({status}). Check that the Engine is running.",
    redirect:
      "That address redirects to another site, or keeps redirecting, and the app cannot follow it. Use the address the Engine itself answers at.",
    load_failed: "The Engine stopped answering. Check that it is still running, then try again.",
    local_network:
      "This phone does not let the app reach your network. Turn on Local Network for Marinara Engine in Settings > Privacy & Security > Local Network, then try again.",
    /** Android 17 and later, whose settings call the permission for the local network Nearby devices. */
    nearby_devices:
      "Android does not let the app reach devices on this network. Allow it in the app's settings under Permissions, Nearby devices, then try again.",
    insecure:
      "This phone opens http:// only on your own network: an IP address like 192.168.1.50, a name without dots, or a name ending in .local. Use one of those, or https://.",
    crashed:
      "The Engine's page stopped three times in a row, which happens when the phone runs short of memory. Close other apps, then try again.",
    webview:
      "This phone's Android System WebView is too old for the app. Update it in Google Play, then open the app again.",
  },
  /** The licences of other people's code in the app (notices.mjs). The file itself stays as its authors wrote it. */
  notices: {
    title: "Third-party notices",
    back: "Back",
    failed: "The notices could not be read. Restart the app, then try again.",
  },
};

/** REMOTE_ACCESS.md explains the Engine's login and IP allowlist. */
export const helpUrl = "https://github.com/Pasta-Devs/Marinara-Engine/blob/main/docs/REMOTE_ACCESS.md";

/**
 * Fills {name} placeholders.
 * @param {string} text
 * @param {Record<string, string | number | undefined>} values
 */
export function format(text, values) {
  return text.replace(/\{(\w+)\}/g, (match, name) => String(values[name] === undefined ? match : values[name]));
}
