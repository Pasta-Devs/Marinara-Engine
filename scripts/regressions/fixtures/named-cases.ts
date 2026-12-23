// Runs a regression file's named cases one after another, printing "ok - <name>" or "not ok - <name>" for each, so
// one failure doesn't hide the cases after it. It throws at the end rather than setting process.exitCode, so a failed
// case also fails its file inside a batched shared process (scripts/run-regression-batch.mjs). A case that can never
// settle fails as "not ok" too, and the cases after it still run.
export type RegressionCase = {
  name: string;
  run: () => void | Promise<void>;
};

/** The waits in progress, the innermost last. */
const waits: { fail: () => void }[] = [];

// When nothing is left that could settle a top-level await, Node ends the process (exit code 13) and does not say what
// was awaited. The event loop runs empty first, so the innermost wait fails there and names it. This is not a time
// limit: while a slow disk still has a write to finish, the loop is not empty.
const failInnermostWait = () => {
  const wait = waits.at(-1);
  if (wait) setImmediate(wait.fail);
};

/** Awaits `work`, and fails with `label` (what should happen) when nothing is left that could settle it. */
export async function waitFor<T>(work: T, label: string): Promise<Awaited<T>> {
  let reject!: (error: Error) => void;
  const stuck = new Promise<never>((_, onStuck) => (reject = onStuck));
  const wait = { fail: () => reject(new Error(`Nothing is left that could make this happen: ${label}`)) };
  // Listens only during a wait, so nothing stays behind for the next file of a batch.
  if (waits.push(wait) === 1) process.on("beforeExit", failInnermostWait);
  try {
    return await Promise.race([work, stuck]);
  } finally {
    waits.splice(waits.indexOf(wait), 1);
    if (waits.length === 0) process.off("beforeExit", failInnermostWait);
  }
}

export async function runNamedCases(cases: RegressionCase[]) {
  const failed: string[] = [];
  for (const regression of cases) {
    try {
      // The case starts a step later, so its own waits come after this one and the innermost is the one that fails.
      await waitFor(
        Promise.resolve().then(() => regression.run()),
        "the case ends",
      );
      console.log(`ok - ${regression.name}`);
    } catch (error) {
      failed.push(regression.name);
      console.error(`not ok - ${regression.name}`);
      console.error(error);
    }
  }
  if (failed.length > 0) throw new Error(`${failed.length} of ${cases.length} cases failed: ${failed.join("; ")}`);
}
