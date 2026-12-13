// How the utility model and the built-in embedding model stop their own llama-server. Each slot keeps its own start,
// health wait and messages; this part was the same code in both.

/** What stopping needs from a child process. Node's ChildProcess has it. */
interface SlotChildProcess {
  kill(signal?: "SIGKILL"): boolean;
  once(event: "exit" | "error", listener: () => void): unknown;
}

/**
 * Stop a slot's process and wait until it is gone: SIGTERM, then SIGKILL when it is still running after `graceMs`, then
 * at most `graceMs` more. `child.killed` only records that a signal was sent, so this waits for the exit itself.
 */
export async function stopSlotProcess(child: SlotChildProcess, graceMs: number): Promise<void> {
  const exited = new Promise<void>((done) => {
    child.once("exit", () => done());
    child.once("error", () => done());
  });
  // The timer is cleared when the process wins the race; an orphaned one keeps
  // the Node process alive for no reason.
  const waitFor = (ms: number) => {
    let timer: ReturnType<typeof setTimeout>;
    const timeout = new Promise<"timeout">((done) => {
      timer = setTimeout(() => done("timeout"), ms);
    });
    return Promise.race([exited.then(() => "exited" as const), timeout]).finally(() => clearTimeout(timer));
  };

  child.kill();
  if ((await waitFor(graceMs)) === "timeout") {
    child.kill("SIGKILL");
    await waitFor(graceMs);
  }
}
