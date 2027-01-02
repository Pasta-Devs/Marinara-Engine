// @ts-check
// What the Engine's server may ask of the app's shell (README, "Requests from the server"): how source mode is, and to
// ask the person whether to turn it on or off, or to build the copy again. The server only asks. What turns source mode
// on or off is a press in the shell's own question, at the computer. main.mjs loads this at the first request.
import { once } from "node:events";
import { setTimeout as sleep } from "node:timers/promises";
import { isChannelId, isSafeBranchName } from "./channel-names.mjs";

/** Professor Mari's reason is cut to this many characters. */
const REASON_LENGTH = 200;
/** After a Decline of a question that Professor Mari asked, her next ones are declined without a window for this long. */
const DECLINED_MS = 10 * 60_000;
/**
 * How long the shell waits for the server to finish what it is saying, before it turns source mode on or off. A rebuild
 * waits without an end, because it reads the files that Professor Mari may still be changing, and its window can cancel it.
 */
const SAID_MS = 3 * 60_000;

/**
 * Her reason as plain text on one line, cut to a fixed length. It comes from a model, and the question puts it between
 * quotation marks: it cannot close them, begin a line of its own, or change the order in which text is shown.
 * @param {string} reason
 */
export function plainReason(reason) {
  const line = reason
    .slice(0, 10_000)
    .replace(/\p{Cf}/gu, "")
    .replace(/[\p{C}\p{Z}]+/gu, " ")
    .replace(/["\p{Pi}\p{Pf}„‚「」『』〝〞〟＂]/gu, "'")
    .trim();
  const letters = [...line];
  if (letters.length <= REASON_LENGTH) return line || "…";
  return `${letters
    .slice(0, REASON_LENGTH - 1)
    .join("")
    .trimEnd()}…`;
}

/**
 * @typedef {{ answer: "accepted" | "declined" | "busy" | "on" | "off" | "refused" | "not-available" | "same",
 *   message?: string }} Answered
 */

/**
 * @param {object} shell What main.mjs lends.
 * @param {() => Promise<import("./source-mode.mjs").SourceMode>} shell.sourceMode
 * @param {() => Promise<import("./channel-mode.mjs").ChannelMode>} shell.channelMode
 * @param {(question: { message: string, detail: string, byItself: boolean }) => Promise<boolean>} shell.ask Shows a
 *   question with Accept and Decline. byItself: nobody pressed anything for it.
 * @param {() => boolean} shell.busy The app installs an update or moves the data folder.
 * @param {(child: import("node:child_process").ChildProcess) => boolean} shell.isServer The app started this server, and
 *   it is the one that runs.
 * @param {() => number} [now]
 * @param {typeof sleep} [wait]
 */
export function createServerRequests(shell, now = () => performance.now(), wait = sleep) {
  /** A question is open, or what the person accepted is going on. */
  let busy = false;
  /** The question of a channel switch is open: Settings follows it until it closes. */
  let askingSwitch = false;
  let declinedAt = Number.NEGATIVE_INFINITY;
  /** @type {Promise<unknown>} */
  let said = Promise.resolve();
  /**
   * What to call when the server has finished with a request, by its id. That can be before the shell answers it.
   * @type {Map<string, () => void>}
   */
  const waiting = new Map();

  /**
   * One thing at a time. What the person accepted begins once the server has its answer.
   * @param {{ working: () => boolean }} mode
   * @param {() => Promise<{ answered: Answered, act?: () => Promise<unknown> }>} action
   * @returns {Promise<{ value: Answered, act?: () => void }>}
   */
  async function alone(mode, action) {
    if (busy || mode.working() || shell.busy()) return { value: { answer: "busy" } };
    busy = true;
    const { answered, act } = await action().catch((error) => {
      busy = false;
      throw error;
    });
    if (!act) busy = false;
    return { value: answered, act: act && (() => void act().finally(() => (busy = false))) };
  }

  /**
   * The names the shell knows. "act" runs after the answer has gone out.
   * @type {Record<string, (values: Record<string, unknown>) => Promise<{ value: unknown, act?: () => void }>>}
   */
  const names = {
    async "source-mode:state"() {
      const { copy, ...state } = (await shell.sourceMode()).state();
      return { value: { ...state, folder: copy?.folder ?? null } };
    },

    async "source-mode:ask"({ reason }) {
      const mode = await shell.sourceMode();
      const { available, on } = mode.state();
      if (!available) return { value: { answer: "not-available" } };
      if (on) return { value: { answer: "on" } };
      // A release channel runs its own copy, and the two are never on together.
      const onChannel = (await shell.channelMode()).sourceModeRefused();
      if (onChannel) return { value: { answer: "refused", message: onChannel } };
      const byMari = typeof reason === "string";
      return alone(mode, async () => {
        if (byMari && now() - declinedAt < DECLINED_MS) return { answered: { answer: "declined" } };
        const question = mode.question("on", byMari ? plainReason(reason) : undefined);
        if (await shell.ask({ ...question, byItself: byMari }))
          return { answered: { answer: "accepted" }, act: () => mode.turnOn() };
        if (byMari) declinedAt = now();
        return { answered: { answer: "declined" } };
      });
    },

    async "source-mode:off"() {
      const mode = await shell.sourceMode();
      if (!mode.state().on) return { value: { answer: "off" } };
      return alone(mode, async () => {
        if (await shell.ask({ ...mode.question("off"), byItself: false }))
          return { answered: { answer: "accepted" }, act: () => mode.leave() };
        return { answered: { answer: "declined" } };
      });
    },

    async "channel:state"() {
      return { value: { ...(await shell.channelMode()).state(), asking: askingSwitch } };
    },

    /** A switch the person picked in Settings. The app reads the list itself, and only takes a channel that it has. */
    async "channel:switch"({ id, branch, label, warning }) {
      const mode = await shell.channelMode();
      if (!mode.available) return { value: { answer: "not-available" } };
      if (!isChannelId(id) || !isSafeBranchName(branch) || typeof label !== "string" || !label.trim())
        return { value: { answer: "refused" } };
      const to = {
        id,
        branch,
        label: plainReason(label).slice(0, 60),
        warning: typeof warning === "string" ? plainReason(warning) : null,
      };
      if ((mode.state().channel?.id ?? "stable") === id) return { value: { answer: "same" } };
      return alone(mode, async () => {
        const listed = await mode.isListed(to);
        if (listed !== true)
          return { answered: { answer: "refused", message: listed ? listed.unread : mode.notListed(to) } };
        const question = mode.question(to);
        if ("refused" in question) return { answered: { answer: "refused", message: question.refused } };
        // A source build saves source mode as on when it ends: no switch while one runs, so the two never run together.
        const source = await shell.sourceMode();
        if (source.working()) return { answered: { answer: "busy" } };
        const sourceOn = source.state().on;
        const detail = sourceOn ? `${question.detail}\n\n${mode.sourceModeGoesOff()}` : question.detail;
        // Until the switch is saved: a state read in between would show the old channel as settled.
        askingSwitch = true;
        const accepted = await shell.ask({ message: question.message, detail, byItself: false }).catch((error) => {
          askingSwitch = false;
          throw error;
        });
        if (!accepted) {
          askingSwitch = false;
          return { answered: { answer: "declined" } };
        }
        return {
          answered: { answer: "accepted" },
          act: async () => {
            try {
              // Source mode can have started or ended while the question was open.
              const now = await shell.sourceMode();
              if (now.working()) return mode.notSaved(mode.sourceModeBusy());
              if (now.state().on) {
                const notSaved = now.turnOff();
                // Source mode stays on: the channel is not saved, since the two never run together.
                if (notSaved) return mode.notSaved(notSaved);
              }
              await mode.switchTo(to);
            } finally {
              askingSwitch = false;
            }
          },
        };
      });
    },

    async "source-mode:rebuild"() {
      const mode = await shell.sourceMode();
      if (!mode.state().on) return { value: { answer: "off" } };
      return alone(mode, async () => {
        const refused = mode.storageProblem();
        // Told only: the server hears that nothing is built, so nothing is, whatever the copy has by then.
        if (refused)
          return { answered: { answer: "refused", message: refused.message }, act: async () => mode.refuse(refused) };
        return { answered: { answer: "accepted" }, act: () => mode.rebuild() };
      });
    },
  };

  return {
    /** Resolves once the server has said what the last answer was about, or is gone. */
    said: () => said,

    /**
     * A message of a server. Only the server that runs gets an answer, and only to a name from the list.
     * @param {import("node:child_process").ChildProcess} child
     * @param {{ type?: unknown, id?: unknown, name?: unknown, values?: any }} message
     */
    async receive(child, { type, id, name, values }) {
      if (typeof id !== "string" || !shell.isServer(child)) return;
      if (type === "marinara:said") return waiting.get(id)?.();
      if (type !== "marinara:request" || typeof name !== "string" || !Object.hasOwn(names, name)) return;
      const heard = new Promise((done) => waiting.set(id, () => done(null)));
      /** @type {Promise<unknown>} */
      let over = Promise.resolve();
      try {
        const { value, act } = await names[name](values ?? {});
        if (shell.isServer(child) && child.connected) {
          child.send({ type: "marinara:answer", id, value }, () => {});
          if (act) {
            const gone = new AbortController();
            const ends = [heard, once(child, "exit", gone)];
            if (name !== "source-mode:rebuild") ends.push(wait(SAID_MS, null, { ...gone, ref: false }));
            said = over = Promise.race(ends)
              .catch(() => {})
              .finally(() => gone.abort());
          }
        }
        act?.();
      } finally {
        void over.then(() => waiting.delete(id));
      }
    },
  };
}
