// Stopping a ComfyUI render the Engine queued: aborting only our polling would leave the GPU busy with it.
import { logger } from "../../lib/logger.js";
import { fetchComfyUi } from "./comfyui-routes.js";

type Send = (url: string, init: RequestInit) => Promise<Response>;

/** ComfyUI 0.3.57 is the first whose /interrupt honours `prompt_id`; an older one stops whatever is rendering. */
const TARGETED_INTERRUPT_SINCE = [0, 3, 57];

function listsPrompt(rows: unknown, promptId: string): boolean {
  return Array.isArray(rows) && rows.some((row) => Array.isArray(row) && row[1] === promptId);
}

export function comfyUiHasTargetedInterrupt(version: unknown): boolean {
  if (typeof version !== "string") return false;
  const parts = version.replace(/^v/i, "").split(".").map(Number);
  for (const [index, minimum] of TARGETED_INTERRUPT_SINCE.entries()) {
    const part = parts[index] ?? 0;
    if (!Number.isFinite(part)) return false;
    if (part !== minimum) return part > minimum;
  }
  return true;
}

/** How often a prompt still being submitted is looked for on the queue. */
const ARRIVAL_POLL_MS = 500;

/**
 * Take `promptId` off ComfyUI's queue, or interrupt it when it is the one rendering. A prompt that starts between
 * reading the queue and deleting it is caught by reading the queue again. Only a ComfyUI that interrupts by
 * `prompt_id` is asked to interrupt: an older one could stop someone else's render that started in between.
 * `waitForQueueMs`: the prompt may not be queued yet (ComfyUI checks a workflow before queueing it), so keep looking
 * for it that long.
 */
export async function cancelComfyUiPrompt(
  base: string,
  promptId: string,
  send: Send,
  options: { waitForQueueMs?: number } = {},
): Promise<void> {
  try {
    const waitForQueueMs = options.waitForQueueMs ?? 0;
    const giveUpAt = Date.now() + waitForQueueMs;
    const signal = AbortSignal.timeout(10_000 + waitForQueueMs);
    const post = async (path: string, body: unknown) => {
      const response = await fetchComfyUi(base, path, (url) =>
        send(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
          signal,
        }),
      );
      // A refused cancel is said in the log below, not taken for done.
      if (!response.ok) throw new Error(`ComfyUI ${path} answered ${response.status}`);
    };
    let deleted = 0;
    while (true) {
      const queueResponse = await fetchComfyUi(base, "/queue", (url) => send(url, { signal }));
      if (!queueResponse.ok) return;
      const queue = (await queueResponse.json()) as { queue_running?: unknown; queue_pending?: unknown };
      if (listsPrompt(queue.queue_pending, promptId)) {
        if (++deleted > 2) return;
        await post("/queue", { delete: [promptId] });
        continue;
      }
      if (listsPrompt(queue.queue_running, promptId)) {
        const statsResponse = await fetchComfyUi(base, "/system_stats", (url) => send(url, { signal }));
        const stats = statsResponse.ok
          ? ((await statsResponse.json()) as { system?: { comfyui_version?: unknown } })
          : {};
        if (comfyUiHasTargetedInterrupt(stats.system?.comfyui_version)) {
          await post("/interrupt", { prompt_id: promptId });
        } else {
          logger.warn(
            "[comfyui] Stopped prompt %s keeps rendering: this ComfyUI cannot interrupt one prompt",
            promptId,
          );
        }
        return;
      }
      // Gone after a delete, or never seen and no longer worth waiting for.
      if (deleted > 0 || Date.now() >= giveUpAt) return;
      await new Promise((resolve) => setTimeout(resolve, ARRIVAL_POLL_MS));
    }
  } catch (error) {
    logger.warn(error, "[comfyui] Could not cancel stopped prompt %s", promptId);
  }
}

/**
 * Cancel `promptId` if `signal` aborts before `wait` settles (Stop from the Working list, or the caller cancelling).
 * Around a submission, pass `waitForQueueMs`: Stop can come before ComfyUI has queued the prompt.
 */
export async function cancelComfyUiPromptOnAbort<T>(
  signal: AbortSignal | undefined,
  base: string,
  promptId: string,
  send: Send,
  wait: () => Promise<T>,
  options: { waitForQueueMs?: number } = {},
): Promise<T> {
  if (!signal) return wait();
  const cancel = () => void cancelComfyUiPrompt(base, promptId, send, options);
  if (signal.aborted) cancel();
  else signal.addEventListener("abort", cancel, { once: true });
  try {
    return await wait();
  } finally {
    signal.removeEventListener("abort", cancel);
  }
}

/** How long a Stop during submission keeps looking for the prompt to arrive on ComfyUI's queue. */
export const COMFYUI_SUBMIT_CANCEL_WAIT_MS = 30_000;
