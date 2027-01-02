// platform/desktop-shell.ts for the phone build (#11632). A phone's app has no desktop shell to ask, so every request is
// answered like one on a computer without the desktop app.
import type * as Platform from "../platform/desktop-shell.js";
import type { WebVersionOf } from "./shape.js";
import type * as Web from "./desktop-shell.js";

export type Shape = WebVersionOf<typeof Web, typeof Platform>;

export const hasDesktopShell: typeof Platform.hasDesktopShell = () => false;
export const askDesktopShell: typeof Platform.askDesktopShell = () => Promise.resolve("not-available");
export const saidToDesktopShell: typeof Platform.saidToDesktopShell = () => {};
