// The release channel of the installed desktop app: the Engine runs from a branch of the repository that
// release-channels.json lists, such as Staging, or from the app's own built-in Engine (Latest Stable). The app's shell
// holds it (desktop/channel-mode.mjs); the server passes it on to Settings.

export type DesktopChannelState =
  /** No desktop app's shell is there, or this app cannot run channels (a checkout). */
  | { available: false }
  | {
      available: true;
      /** The chosen channel, or null for Latest Stable. Chosen, it may not run yet: the app switches at its next start. */
      channel: { id: string; label: string; branch: string; commit: string | null } | null;
      /** The Engine that runs is the channel's. */
      running: boolean;
      work: "switching" | "updating" | null;
      /** The question of a switch is open. An older app does not say. */
      asking?: boolean;
      /** Why the channel's Engine does not run, in the app's language. */
      problem: string | null;
      /** The channels to choose from. */
      channels: { id: string; label: string; warning: string | null }[];
    };

/**
 * What came of a switch. "accepted": the person agreed, and the app switches at its next start. "same": that channel is
 * chosen already. "refused": the app does not take it, and `message` says why. "no-answer": the question is still open.
 */
export interface DesktopChannelReply {
  answer: "accepted" | "declined" | "busy" | "same" | "refused" | "not-available" | "no-answer";
  message?: string;
}
