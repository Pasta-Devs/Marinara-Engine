// The test bed's worker for timing the hop of the core's file calls (#11270). It holds the core's worker's own half of
// the files (filesOverChannel in core-hop.mjs) over a channel the page answers with the app's backend, as the core's
// worker does, and nothing else, so the bed can set the same calls through it against the page's own. It also counts
// the buffers it sends and whether each was left detached (transfers.mjs). Never ships.
import { filesOverChannel } from "./core-hop.mjs";
import { countTransfers } from "./transfers.mjs";

const scope = /** @type {any} */ (globalThis);
if (typeof scope.WorkerGlobalScope === "function" && scope instanceof scope.WorkerGlobalScope) {
  /** @type {any} */
  let files = null;
  /** @type {{ sent: number, detached: number }} */
  let transfers = { sent: 0, detached: 0 };
  // The page sends the files' channel, then one call at a time to time `n` times, then asks for the count.
  scope.onmessage = async (/** @type {MessageEvent} */ { data }) => {
    if (data.files) {
      transfers = countTransfers(data.files);
      files = filesOverChannel(data.files);
    } else if (data.call) {
      const { op, args, size, n } = data.call;
      const times = [];
      for (let index = 0; index < n; index += 1) {
        // Not the page's fill (embedder.mjs), so the bed sees the worker's write arrive.
        const bytes = size ? new Uint8Array(size).fill(0x80 + index) : null;
        const begun = performance.now();
        await files[op](...args, ...(bytes ? [bytes] : []));
        times.push(performance.now() - begun);
      }
      scope.postMessage({ times });
    } else scope.postMessage({ transfers: { sent: transfers.sent, detached: transfers.detached } });
  };
}
