// @ts-check
// Every string the connect screen shows, in one place so it can be localized later. The app's native text (the
// sign-in dialog, the launcher shortcut) is in android/app/src/main/res/values/strings.xml.

export const strings = {
  title: "Marinara Engine",
  heading: "Connect to your Engine",
  addressLabel: "Engine address",
  addressPlaceholder: "192.168.1.50:7860",
  hint: "The address of the computer that runs Marinara Engine, with its port, as you would open it in a browser on another device. The Engine has to let other devices in first.",
  hintLink: "How to let other devices in",
  connect: "Connect",
  retry: "Try again",
  connecting: "Connecting to {address}…",
  /** Keyed by the error codes of address.mjs and the app's check (HostPlugin.java). */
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
    webview:
      "This phone's Android System WebView is too old for the app. Update it in Google Play, then open the app again.",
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
  return text.replace(/\{(\w+)\}/g, (match, name) => String(values[name] ?? match));
}
