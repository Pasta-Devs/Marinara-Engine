// @ts-check
// Every string the connect screen shows, in one place so it can be localized later. The app's native text (the
// sign-in dialog, the launcher shortcut) is in android/app/src/main/res/values/strings.xml, and on iOS in
// ios/App/App/Strings.swift and Info.plist.

export const strings = {
  title: "Marinara Engine",
  /** Home's own words (home.hero.title in the client's en.json). */
  tagline: "What shall we cook tonight?",
  /**
   * The app's very first screen (first-start.mjs). The Engine asks the same on a computer, with the same words
   * (onboarding.terms.* in the client's en.json); first-start-terms.regression.ts fails when they differ.
   */
  first: {
    birth: {
      title: "When were you born?",
      note: "Type your date of birth to go on. The app doesn't save it or send it anywhere.",
      day: "Day",
      month: "Month",
      year: "Year",
      notADate: "That is not a date of birth. Type the day and the month as numbers, and all four digits of the year.",
      continue: "Continue",
    },
    title: "Terms of use",
    points: {
      adults: "Marinara Engine is for adults only. You must be 18 or older.",
      ai: "It contains no AI model. You connect an AI service or a model of your choice, and its terms and prices apply to you.",
      yours: "You are responsible for what you write, import and generate, and for following the law where you live.",
      data: "We don't collect your chats, characters or pictures. The app keeps them on the device it runs on, and sends what a reply needs to the AI service you chose.",
      forbidden:
        "Sexual content about minors is forbidden, invented characters, stories, drawings and AI pictures included. So is sexual or deceiving content about real people who have not agreed to it, and anything else that is illegal.",
    },
    agree: "These are the main points. By accepting, you agree to the full terms of use.",
    link: "Terms of use",
    accept: "Accept",
    tooYoung: {
      title: "Sorry, not yet",
      body: "Marinara Engine is made for adults, so it can't open for you yet. Thank you for your honest answer. The date you typed was not saved.",
    },
  },
  /** The box that connects to an Engine on another device. */
  heading: "Connect to your Engine",
  addressLabel: "Engine address",
  addressPlaceholder: "192.168.1.50:7860",
  hint: "Type that device's address and port.",
  hintLink: "How to let other devices in",
  connect: "Connect",
  retry: "Try again",
  back: "Back to the start",
  /** Opens the app's page in the phone's settings, beside the error nearby_devices and a refused camera. */
  openSettings: "Open the app's settings",
  connecting: "Connecting to {address}…",
  /** The box's Scan button and the scanner (scan.mjs). The Engine's own names for the place: settings.* in en.json. */
  scan: {
    button: "Scan",
    /** The button's name for a screen reader. It starts with the word it shows, for whoever says that word to press it. */
    label: "Scan the Engine's QR code",
    hint: "In the Engine on the other device, open Settings > Advanced > Access. Then point this phone at the QR code there.",
    cancel: "Cancel",
    /** The code holds something else than an address. The scanner stays open. */
    other: "That code does not hold an Engine's address. Scan the one that the Engine shows.",
    /** Why there is no picture: in the box, once the scanner has closed. */
    errors: {
      refused:
        "Android keeps the app off the camera. In the app's settings, under Permissions, allow Camera. Or type the address.",
      refused_ios:
        "This phone keeps the app off the camera. In the app's settings, turn on Camera. Or type the address.",
      missing: "The app found no camera on this device. Type the address.",
      failed:
        "The scanner did not start. Close other apps that may use the camera, then scan again. Or type the address.",
    },
  },
  /** The Engine on this phone, in an app that can run it. */
  phone: {
    start: "Start Marinara Engine",
    elsewhere: "Already hosting Marinara Engine on a different device?",
    connect: "Click here to connect to it",
    /** On the button while it starts, and in the line above it. */
    startingButton: "Starting…",
    starting: "Starting Marinara Engine on this phone…",
    slow: "This is taking longer than usual. Keep waiting, or try again.",
    /** Under the box, when the phone's web view is too old: {app} is one of `apps`. */
    needsUpdate:
      "To run Marinara Engine on this phone itself, update {app} to version {needed} or newer in Google Play, then open this app again.",
    /** The same on an iPhone or iPad, whose web view comes with the system: {app} is iOS or iPadOS. */
    needsSystem:
      "To run Marinara Engine on this phone itself, update {app} to version {needed} or newer in Settings > General > Software Update.",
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
        "Marinara Engine stopped three times in a row, because the phone runs short of memory. Close other apps, then try again.",
    },
  },
  /** Keyed by the error codes of address.mjs and the app's check (HostPlugin.java, and HostPlugin.swift on iOS). */
  errors: {
    empty: "Type the address of your Engine.",
    invalid: "That is not a web address. It looks like 192.168.1.50:7860.",
    scheme: "Use an address that starts with http:// or https://, or leave the start out.",
    credentials: "Leave the username and password out. The app asks for them when the Engine needs them.",
    not_found: "This phone could not find that device. Check the address and that the phone is online.",
    unreachable:
      "Nothing answered there. Check that the Engine is running, that it lets other devices in, and that this phone is on the same network.",
    timeout: "The Engine did not answer in time. Check the address and that this phone is on the same network.",
    certificate:
      "This phone does not trust the Engine's certificate. Use one from a trusted authority, or http:// on your home network.",
    server: "The server answered with an error ({status}). Check that the Engine is running.",
    redirect: "That address keeps redirecting, or leads nowhere. Use the address the Engine itself answers at.",
    /** The Engine's address asks for a sign-in on another site first, such as a proxy's login page. */
    sign_in_failed:
      "The sign-in page did not load. It is on another address than the Engine: check that this phone can open it, then try again.",
    sign_in_insecure:
      "The sign-in left https://, so the app stopped it. Give the sign-in page an address with https://, as the Engine has.",
    load_failed: "The Engine stopped answering. Check that it is still running, then try again.",
    local_network:
      "This phone does not let the app reach your network. Turn on Marinara Engine in Settings > Privacy & Security > Local Network, then try again.",
    /** Android 17 and later, whose settings call the permission for the local network Nearby devices. */
    nearby_devices:
      "Android keeps the app off your network. In the app's settings, under Permissions, allow Nearby devices, then try again.",
    insecure:
      "This phone opens http:// only on your own network: an IP address, a name without dots, or one ending in .local. Use one of those, or https://.",
    crashed:
      "The Engine's page stopped three times in a row, because the phone runs short of memory. Close other apps, then try again.",
    webview:
      "This phone's Android System WebView is too old for the app. Update it in Google Play, then open the app again.",
  },
  /** The link at the foot that both stores ask for. The client's Settings has it too (settings.updates.privacyPolicy). */
  privacy: "Privacy policy",
  /** The licences of other people's code in the app (notices.mjs). The file itself stays as its authors wrote it. */
  notices: {
    title: "Third-party notices",
    back: "Back",
    failed: "The notices could not be read. Restart the app, then try again.",
  },
};

/** REMOTE_ACCESS.md explains the Engine's login and IP allowlist. */
export const helpUrl = "https://github.com/Pasta-Devs/Marinara-Engine/blob/main/docs/REMOTE_ACCESS.md";
export const termsUrl = "https://marinaraengine.net/terms/";
export const privacyUrl = "https://marinaraengine.net/privacy-policy/";

/**
 * Fills {name} placeholders.
 * @param {string} text
 * @param {Record<string, string | number | undefined>} values
 */
export function format(text, values) {
  return text.replace(/\{(\w+)\}/g, (match, name) => String(values[name] === undefined ? match : values[name]));
}
