// The built-in model busy with work beside the reply (trackers, summaries, memory, agents after a reply), for the
// top bar's Working list: a reply waiting behind that work otherwise looks like the Engine hanging (owner, Dec 13).
// The reply itself and the agents it waits for are not listed: the chat already shows them as typing.
import { beginBackgroundWork, type BackgroundWorkHandle } from "../background-work.js";
import type { LocalModelQueueSnapshot } from "./local-model-priority.js";

/** Side work that stops and starts again this soon stays one entry instead of blinking in and out. */
const LINGER_MS = 3_000;

let job: BackgroundWorkHandle | null = null;
let endTimer: ReturnType<typeof setTimeout> | null = null;

export function reportBuiltInModelTurns(snapshot: LocalModelQueueSnapshot): void {
  const running = snapshot.running.turn + snapshot.running.background;
  const queued = snapshot.waiting.turn + snapshot.waiting.background;
  if (running + queued === 0) {
    // Nothing beside the reply any more: no reply waits behind it either.
    job?.update({ running: 0, queued: 0, state: undefined });
    if (job && !endTimer) {
      endTimer = setTimeout(() => {
        endTimer = null;
        job?.end();
        job = null;
      }, LINGER_MS);
      endTimer.unref?.();
    }
    return;
  }
  if (endTimer) {
    clearTimeout(endTimer);
    endTimer = null;
  }
  const state = snapshot.waiting.reply + snapshot.waiting.prepare > 0 ? ("reply-waiting" as const) : undefined;
  if (job) job.update({ running, queued, state });
  else job = beginBackgroundWork({ kind: "local-model", key: "local-model", running, queued, state });
}
