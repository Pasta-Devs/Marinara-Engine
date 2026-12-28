// The app's own icon, which a person can choose in the phone and desktop apps (Settings > Appearance). The app keeps the
// choice on its device and says here what it is, and it changes it only right after a tap or a key of the person's.
// The iPhone app has its half in engine-page.js, Android's in engine_page.js and the desktop app's in preload.cjs.
import { useSyncExternalStore } from "react";

declare global {
  /** Not there in a browser, in the old Android app, or in an app from before it could change its icon. */
  var marinaraAppIcon:
    | {
        /** The icons this app has, by name. */
        icons: () => readonly string[];
        /** The name of the one it shows, or an empty text until the app has said it. */
        current: () => string;
        choose: (icon: string) => void;
      }
    | undefined;
}

/** On the window, whenever the app has said which icon it shows. */
export const APP_ICON_EVENT = "marinara:app-icon";

const subscribe = (onChange: () => void) => {
  window.addEventListener(APP_ICON_EVENT, onChange);
  return () => window.removeEventListener(APP_ICON_EVENT, onChange);
};

/** The name of the icon the app shows, or an empty text where a page has none to choose. */
export const useAppIcon = () => useSyncExternalStore(subscribe, () => globalThis.marinaraAppIcon?.current() ?? "");
