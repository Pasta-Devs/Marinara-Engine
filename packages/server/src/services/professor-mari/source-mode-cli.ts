// `mari source` (#11632): Professor Mari asks for source mode in the installed desktop app, has the app's copy of the
// source built again after a change of hers, and reads how that went. She only asks: the app's own question decides
// whether source mode is turned on. Her texts here are for a model, except the app's own sentences.
import { getHostCapabilities } from "../../platform/host.js";
import { readSourceMode, requestSourceMode } from "../source-mode.service.js";

/** What failed is shown up to this length, from its end: a build names its error last. */
const DETAIL_LENGTH = 4_000;

export const SOURCE_MODE_ELSEWHERE =
  "Source mode is for the installed desktop app, and only Professor Mari's own commands and Settings → Advanced → Source mode there can ask for it.";

const USAGE = [
  "Usage: mari source <command>",
  'request --reason "<the change, in one plain sentence>"  Ask the user to turn source mode on.',
  "rebuild                                               Build the copy after a change, and restart the Engine from it.",
  "status                                                How source mode is, and what failed.",
].join("\n");

const COMES_BACK =
  "You do not go on by yourself after that restart: ask the user to write to you once the Engine is back.";

/** #11632: what an update of the app could not take along, in the folder that desktop/source-copy.mjs calls LEFT_OUT. */
const LEFT_OUT_NOTE =
  "Changes from the copy of an earlier version that did not fit this one. In the folder of that version, `files.json` says for each file whether it was `changed`, `added`, `removed` or a `link`, and whether the app still had the original. The folder `changed` has the files with the changes, and `original` the same files before them. Make each change again in the source where it still makes sense, then rebuild. The user can delete the folder after that.";

type SourceCliResult = { ok: boolean; output?: unknown; error?: string };

/** The packaged desktop app runs the Engine from its copy of the source, or the built-in Engine stands in for it. */
export function isSourceMode(): boolean {
  const { engineSource, sourceCheckout } = getHostCapabilities();
  return engineSource && !sourceCheckout;
}

const isHelpFlag = (token: string | undefined) => token === "--help" || token === "-h";

/**
 * Whether a `mari` command builds the copy again. In source mode that is also what `mari code reload request` does. Only
 * the first words count: a flag further on that names a file is read by where the command runs (parseDirectMariArgv), and
 * the Permissions Mode has to get the answer that the run gets.
 */
export function isSourceRebuildArgv(argv: string[]): boolean {
  const [group, sub, request, after] = argv;
  if (group === "source") return sub === "rebuild" && !isHelpFlag(request);
  return group === "code" && sub === "reload" && request === "request" && !isHelpFlag(after) && isSourceMode();
}

export const SOURCE_MODE_BUILDING_REFUSAL =
  "The app is building the copy of the source now, so its files stay as they are until it is done. Nothing was changed. `mari source status` says when the app is done; make the change after that.";

export const SOURCE_MODE_APPROVAL_REFUSAL =
  "A change of yours still waits for the user's approval, and the restart would lose it. Nothing was built. Ask the user to decide on it first, and rebuild after that.";

/** The app builds outside her sandbox, so it reads only files that she has finished with. */
export async function refuseWhileAppBuilds(): Promise<void> {
  if (!isSourceMode()) return;
  const state = await readSourceMode();
  if (state.available && state.work) throw new Error(SOURCE_MODE_BUILDING_REFUSAL);
}

/** The words after --reason, quoted or not. */
function readReason(args: string[]): string {
  const at = args.findIndex((token) => token === "--reason" || token.startsWith("--reason="));
  if (at < 0) return "";
  const rest = args.slice(at + 1);
  const end = rest.findIndex((token) => token.startsWith("--"));
  return [args[at]!.slice("--reason=".length), ...(end < 0 ? rest : rest.slice(0, end))].join(" ").trim();
}

/**
 * @param run.onSaid Keeps what tells the app that her run is over: it restarts the Engine for an accepted request then.
 * @param run.waitsForApproval A change of hers waits for the user's approval, and a restart of the Engine would lose it.
 */
export async function executeSourceCli(
  argv: string[],
  run: { signal: AbortSignal; onSaid: (said: () => void) => void; waitsForApproval: boolean },
): Promise<SourceCliResult> {
  const { signal } = run;
  const ask = async (...request: Parameters<typeof requestSourceMode>) => {
    signal.throwIfAborted();
    const { answered, said } = requestSourceMode(...request);
    // Before the answer: a run that is stopped meanwhile ends without one.
    run.onSaid(said);
    const stopped = new Promise<never>((_resolve, reject) =>
      signal.addEventListener("abort", () => reject(signal.reason), { once: true }),
    );
    return Promise.race([answered, stopped]);
  };

  if (isSourceRebuildArgv(argv)) {
    if (run.waitsForApproval) return { ok: false, error: SOURCE_MODE_APPROVAL_REFUSAL };
    const { answer, message } = await ask("rebuild");
    switch (answer) {
      case "accepted":
        return {
          ok: true,
          output: `accepted: the app builds the copy once you have finished this reply, and then restarts the Engine. Finish the reply now, without another command. ${COMES_BACK} After the restart, \`mari source status\` says whether the copy runs, or what failed.`,
        };
      case "refused":
        return { ok: false, error: `refused: nothing was built, and the Engine runs on. ${message ?? ""}`.trim() };
      case "busy":
        return { ok: false, error: "busy: the app is building already, or shows a question. Nothing new was started." };
      case "off":
        return { ok: false, error: "Source mode is off, so there is no copy to build." };
      case "no-answer":
        return {
          ok: false,
          error: `The desktop app has not answered yet. It may still build the copy once this reply is over, and then restart the Engine. ${COMES_BACK} \`mari source status\` says whether it is building.`,
        };
      default:
        return { ok: false, error: SOURCE_MODE_ELSEWHERE };
    }
  }

  if (argv.some(isHelpFlag) || argv[1] === "help") return { ok: true, output: USAGE };
  switch (argv[1]) {
    case "request": {
      const reason = readReason(argv.slice(2));
      if (!reason) return { ok: false, error: `mari source request needs --reason.\n${USAGE}` };
      const { answer } = await ask("ask", reason);
      switch (answer) {
        case "accepted":
          return {
            ok: true,
            output: `accepted: the app downloads the source and builds it, which can take ten minutes or more, and then restarts the Engine. ${COMES_BACK}`,
          };
        case "declined":
          return { ok: true, output: "declined: nothing was downloaded, and nothing changed." };
        case "busy":
          return {
            ok: true,
            output:
              "busy: the app shows another question, or is working on source mode already. The user was not asked.",
          };
        case "no-answer":
          return {
            ok: true,
            output: "no answer yet: the app's question is still open on the user's computer. Do not ask again.",
          };
        case "on":
          return { ok: true, output: "Source mode is on already. `mari source status` says which Engine runs." };
        default:
          return { ok: false, error: `not available: ${SOURCE_MODE_ELSEWHERE}` };
      }
    }
    case "status": {
      const state = await readSourceMode();
      if (!state.available) return { ok: false, error: SOURCE_MODE_ELSEWHERE };
      const { on, running, work, folder, leftOut, problem } = state;
      return {
        ok: true,
        output: {
          sourceMode: on ? "on" : "off",
          engine: running ? "the copy of the source" : "the built-in Engine",
          working: work,
          folder,
          ...(leftOut ? { leftOut: { folder: leftOut, note: LEFT_OUT_NOTE } } : {}),
          problem: problem && { what: problem.message, detail: problem.detail.slice(-DETAIL_LENGTH) },
        },
      };
    }
    default:
      return { ok: false, error: USAGE };
  }
}
