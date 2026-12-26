// What this server may ask of the packaged desktop app's shell (#11632), over the IPC channel that the shell's fork gave
// it (answerServer in desktop/main.mjs; desktop/README.md, "Requests from the server"). It only asks: the shell knows a
// few names, and what changes something waits for a press in the shell's own window. Anywhere else there is no shell, and
// the answer says so at once.
import { isPackagedDesktopApp } from "../config/runtime-config.js";

/** "not-available": no desktop app's shell is there. "no-answer": it has not answered in time. */
export type DesktopShellReply = { id: string; value: unknown } | "not-available" | "no-answer";

export function hasDesktopShell(): boolean {
  return isPackagedDesktopApp() && process.connected === true && typeof process.send === "function";
}

export function askDesktopShell(
  name: string,
  values: Record<string, unknown> | undefined,
  timeoutMs: number,
  id: string = crypto.randomUUID(),
): Promise<DesktopShellReply> {
  if (!hasDesktopShell()) return Promise.resolve("not-available");
  return new Promise((resolve) => {
    const end = (reply: DesktopShellReply) => {
      clearTimeout(timer);
      process.off("message", listener);
      resolve(reply);
    };
    const listener = (message: unknown) => {
      const answer = message as { type?: unknown; id?: unknown; value?: unknown } | null;
      if (answer?.type === "marinara:answer" && answer.id === id) end({ id, value: answer.value });
    };
    const timer = setTimeout(() => end("no-answer"), timeoutMs);
    process.on("message", listener);
    process.send!({ type: "marinara:request", id, name, values }, (error: Error | null) => {
      if (error) end("not-available");
    });
  });
}

/** Nobody here speaks about this request any more, answered or not, so the shell may restart the Engine for it. */
export function saidToDesktopShell(id: string): void {
  // A shell that is gone restarts nothing.
  if (hasDesktopShell()) process.send!({ type: "marinara:said", id }, () => {});
}
