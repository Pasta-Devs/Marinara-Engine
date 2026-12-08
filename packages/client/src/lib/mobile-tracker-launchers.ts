// ──────────────────────────────────────────────
// Phone tracker launchers in the tracker strip
//
// On phones and upright tablets in the new layout, the Roleplay HUD's World state and Trackers sheets open from
// the strip under the top bar (MobileTrackerStrip), not from buttons floating over the messages: a floating
// World state banner covered message text (QC panel 5). The HUD says which sheets the chat has; the strip reads it.
// ──────────────────────────────────────────────
import { create } from "zustand";

export const MOBILE_WORLD_WINDOW_ID = "control:tracker-world";
export const MOBILE_PLAYER_WINDOW_ID = "control:tracker-player";

export interface MobileTrackerLaunchers {
  /** The chat the HUD showing these sheets belongs to. */
  chatId: string | null;
  world: boolean;
  player: boolean;
}

export const useMobileTrackerLaunchers = create<
  MobileTrackerLaunchers & { set: (next: MobileTrackerLaunchers) => void }
>((set) => ({
  chatId: null,
  world: false,
  player: false,
  set: (next) => set(next),
}));
