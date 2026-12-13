// An add-on writing with a model shows in the top bar's Working list under its own name: Noodle's scheduled
// refreshes run with the Noodle page closed, and the Engine should say what is using the model (owner, Dec 13).
import { runAsBackgroundWork, withBackgroundWorkContext, beginBackgroundWork } from "../background-work.js";

type ModelOptions = { model?: string | null } | undefined;

/** A one-shot model call, listed while it runs. Pictures it starts are listed under the add-on too. */
export function reportAddOnCall<Args extends [unknown, ModelOptions, ...unknown[]], Result>(
  workLabel: string,
  call: (...args: Args) => Promise<Result>,
): (...args: Args) => Promise<Result> {
  return (...args) =>
    runAsBackgroundWork({ kind: "addon", label: workLabel, using: args[1]?.model?.trim() || undefined }, () =>
      withBackgroundWorkContext({ label: workLabel }, () => call(...args)),
    );
}

/** A streamed model call, listed from its first read until it ends or the add-on stops reading. */
export function reportAddOnStream<Args extends [unknown, ModelOptions, ...unknown[]], Yield, Return>(
  workLabel: string,
  call: (...args: Args) => AsyncGenerator<Yield, Return, unknown>,
): (...args: Args) => AsyncGenerator<Yield, Return, unknown> {
  return async function* listed(...args: Args) {
    const job = beginBackgroundWork({ kind: "addon", label: workLabel, using: args[1]?.model?.trim() || undefined });
    try {
      // Each chunk counts as a report, so a stream longer than 15 minutes stays listed; one the add-on abandons
      // without closing stops reporting and is forgotten.
      const stream = call(...args);
      const next = stream.next.bind(stream);
      stream.next = async (...sent) => {
        const result = await next(...sent);
        job.update({});
        return result;
      };
      return yield* stream;
    } finally {
      job.end();
    }
  };
}
