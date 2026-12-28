// The browsers of shared character cards and lorebooks, where this app has none
//
// A phone's own core serves no card sites (platform-web/card-sites.ts in the server), so everything that would open one
// of the browsers says why it can't instead.
import { toast } from "sonner";
import { translate } from "../localization/i18n";
import { RUNS_ON_PHONE } from "./build-flags";

const REASONS = {
  cards: "library.browserOnPhone.cards",
  lorebooks: "library.browserOnPhone.lorebooks",
} as const;

/** Why this browser can't open here, or undefined where it can. */
export function browserUnavailable(kind: keyof typeof REASONS): string | undefined {
  return RUNS_ON_PHONE ? translate(REASONS[kind]) : undefined;
}

/** Tells the person so. One message, however often they tap. */
export function explainBrowserUnavailable(kind: keyof typeof REASONS) {
  toast.info(translate(REASONS[kind]), { id: "browser-unavailable" });
}
