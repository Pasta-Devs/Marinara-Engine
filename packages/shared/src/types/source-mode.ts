// Source mode of the installed desktop app (#11632): the Engine runs from a copy of its own source, which the app
// downloads and builds. The app's shell says how it is; the server passes that on to Settings and to Professor Mari.

export type SourceModeState =
  /** No desktop app's shell is there, or this app carries no list of its source. */
  | { available: false }
  | {
      available: true;
      on: boolean;
      /** The Engine that runs is the copy's. False while source mode is on: the built-in Engine runs instead. */
      running: boolean;
      /** "updating": an update of the app came, and the copy of its version gets the changes of the earlier one. */
      work: "turning-on" | "updating" | "rebuilding" | null;
      /** The copy's folder, once there is one. */
      folder: string | null;
      /** The folder in the copy with the changes of an earlier one that did not fit, while it is there. */
      leftOut?: string;
      /** Why the copy does not run, or what stopped the last run. The message is in the app's language. */
      problem: { reason: string; message: string; detail: string } | null;
      /** What turning it on downloads, in bytes: the source, and about how much its libraries take. */
      download: { source: number; libraries: number };
    };

/**
 * What came of a request. "accepted": the person agreed, or a build begins, and the Engine restarts for it. "on" and
 * "off": it is so already, or not on, so nothing was asked. "refused": the copy may not be built. "no-answer": the
 * question is still open.
 */
export interface SourceModeReply {
  answer: "accepted" | "declined" | "busy" | "on" | "off" | "refused" | "not-available" | "no-answer";
  message?: string;
}
