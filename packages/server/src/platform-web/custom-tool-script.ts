// platform/custom-tool-script.ts for the phone build (#11602): the same interpreter with the same wrapper, limits and
// deadline, in a worker of the web view (custom-tool-script.worker.ts), so a script holds neither the core nor the page.
import type * as Platform from "../platform/custom-tool-script.js";
import { runScriptWorker } from "../services/tools/custom-tool-script-deadline.js";
import type * as Web from "./custom-tool-script.js";
import { startScriptWorker } from "./script-worker.js";
import type { WebVersionOf } from "./shape.js";

export type Shape = WebVersionOf<typeof Web, typeof Platform>;

export const executeCustomToolScript: typeof Platform.executeCustomToolScript = (
  scriptBody,
  args,
  hiddenContext,
  timeoutMs,
  onConsole,
) =>
  runScriptWorker(scriptBody, args, hiddenContext, timeoutMs, onConsole, (input, { answered, failed }) => {
    const worker = startScriptWorker();
    worker.onmessage = ({ data }) => answered(data);
    worker.onerror = (event) => {
      // An error nobody takes goes on to the worker that started this one, which is the core's, and stops it.
      event.preventDefault();
      failed(new Error(event.message || "The script's worker did not load"));
    };
    worker.postMessage(input);
    return worker;
  });
