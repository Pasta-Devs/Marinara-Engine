// #5719: Professor Mari must survive backgrounding the way regular chats do.
//
// The server always ran Mari's whole agent loop to completion and persisted it
// (the /prompt route deliberately ignores passive disconnects). What died was
// the CLIENT: its stream-death handling recovered from exactly one error class
// (StreamResumeDisconnectError, the visible-tab watchdog), while regular chat
// recovers from ANY plain transport error after the page was hidden. Android
// browsers tear down a hidden tab's connection with a bare TypeError, so Mari
// toasted "could not answer right now" and never reloaded the reply the server
// went on to persist. A cleanly closed socket (no error, no events) was worse:
// an immediate false "did not receive a reply" with no recovery at all.
//
// The fix: one shared passive-disconnect classifier in api-client used by both
// paths, hidden-page tracking inside Mari's send closure, a settle-and-confirm
// pass when the stream closes cleanly without a reply, and a status-poll
// recovery effect that reloads the persisted reply when a run this client is
// no longer attached to finishes.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { waitForWorkspaceRunToSettle } from "../../../packages/client/src/components/chat/mari/mari-chat-helpers.tsx";

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const readSource = (path: string) => readFileSync(join(repositoryRoot, path), "utf8");

// ── One classifier, shared ──────────────────────────────────────────────────
const apiClient = readSource("packages/client/src/lib/api-client.ts");
assert.match(apiClient, /export function isPassiveStreamDisconnect\(/u, "the classifier must live in api-client");
assert.match(apiClient, /if \(error instanceof StreamResumeDisconnectError\) return true;/u);

const useGenerate = readSource("packages/client/src/hooks/use-generate.ts");
assert.match(useGenerate, /import \{[^}]*\bisPassiveStreamDisconnect\b[^}]*\} from "\.\.\/lib\/api-client";/u);
assert.doesNotMatch(
  useGenerate,
  /function isPassiveStreamDisconnect/u,
  "use-generate must not keep a private copy of the classifier",
);

// ── Mari's send closure uses it, with hidden-page tracking ──────────────────
const mariChat = readSource("packages/client/src/components/chat/HomeProfessorMariChat.tsx");
// Her send closure and its helpers moved into components/chat/mari/.
const mariRun = readSource("packages/client/src/components/chat/mari/use-mari-workspace-run.ts");
const mariHelpers = readSource("packages/client/src/components/chat/mari/mari-chat-helpers.tsx");
const mariChatDir = "packages/client/src/components/chat/mari";
const mariChatAll = [
  mariChat,
  ...readdirSync(join(repositoryRoot, mariChatDir)).map((name) => readSource(`${mariChatDir}/${name}`)),
].join("\n");
assert.match(mariRun, /isPassiveStreamDisconnect\(error, pageWasHiddenDuringStream, controller\.signal\)/u);
assert.doesNotMatch(
  mariChatAll,
  /error instanceof StreamResumeDisconnectError/u,
  "Mari must not special-case only the watchdog error class",
);
assert.match(mariRun, /let pageWasHiddenDuringStream = /u);
assert.match(
  mariRun,
  /document\.addEventListener\("visibilitychange", recordBackgroundedStream\);\s*\n\s*window\.addEventListener\("pagehide", markPageHidden\);/u,
);
assert.match(
  mariRun,
  /document\.removeEventListener\("visibilitychange", recordBackgroundedStream\);\s*\n\s*window\.removeEventListener\("pagehide", markPageHidden\);/u,
);

// ── Clean close without a reply settles before it toasts ────────────────────
// Keyed on the missing "done", not on "no reply yet" - a socket can also close
// after her first round spoke, and the settle then reloads what the server saved.
assert.match(mariRun, /if \(!sawDone && !controller\.signal\.aborted\) \{/u);
// A server-reported SSE error is a REAL failure, never a passive disconnect.
assert.match(mariHelpers, /class MariWorkspaceRunError extends Error/u);
assert.match(mariRun, /if \(error instanceof MariWorkspaceRunError\) throw error;/u);
// Callers suppress the "no reply" toast when visibility history makes a
// false negative likely; the reload is the authoritative surface.
assert.match(mariRun, /hiddenDuringStream: pageWasHiddenDuringStream/u);
assert.match(mariChat, /!received && !hiddenDuringStream/u);

// ── Detached-run recovery on status transition ──────────────────────────────
// Arming requires two observations of a remote-active run with no local
// closure (one is routinely the stale value a local run leaves behind), and
// both fire and reload are pinned to the armed run id.
assert.match(mariChat, /detachedRunArmingRef/u);
assert.match(mariChat, /armed\.observations >= 2/u);
assert.match(mariChat, /workspaceRunIdRef\.current === armedRunId/u);
assert.match(
  mariChat,
  /Failed to reload messages after a detached workspace run/u,
  "the status-poll effect must reload the persisted reply for runs this client is not attached to",
);

// ── The server side of the contract this relies on ──────────────────────────
const mariRoutes = readSource("packages/server/src/routes/professor-mari-workspace.routes.ts");
assert.match(
  mariRoutes,
  /clientDisconnected = true/u,
  "the prompt route must keep finishing runs after a passive disconnect",
);

// ── What the server says about the request whose stream broke ────────────────
// She goes on without the page (#5719, #12184). The page gave its request a name, and asks for that one only.
const status = (over?: boolean, others: object = {}) => ({
  active: false,
  latestRun: null,
  requests: over === undefined ? [] : [{ id: "mine", over }],
  ...others,
});
const open = status(false);
const over = status(true);
const unknown = status();
const realFetch = globalThis.fetch;
const realNow = Date.now;
let clock = realNow();
Date.now = () => clock;
Object.assign(globalThis, {
  window: {
    // The wait between two questions passes at once; a question's own time limit never runs out here.
    setTimeout: (run: () => void, ms: number) => {
      if (ms < 10_000) {
        clock += ms;
        setImmediate(run);
      }
      return ms;
    },
    clearTimeout: () => {},
  },
});
/** What the page concludes from these answers of the status endpoint ("gone" is no answer); the last one repeats. */
const settle = async (pageWasHidden: boolean, ...answers: Array<object | "gone">) => {
  let asked = 0;
  globalThis.fetch = (async () => {
    const answer = answers[Math.min(asked++, answers.length - 1)]!;
    if (answer === "gone") throw new TypeError("Failed to fetch");
    return Response.json(answer);
  }) as typeof fetch;
  const startedAt = clock;
  const settled = await waitForWorkspaceRunToSettle(null, new AbortController().signal, "mine", pageWasHidden);
  return { settled, asked, waited: clock - startedAt };
};
try {
  for (const hidden of [false, true]) {
    const says = async (...answers: Array<object | "gone">) => {
      const { settled, asked } = await settle(hidden, ...answers);
      return `${settled ? "over" : "lost"} after ${asked}`;
    };
    const page = hidden ? "hidden page" : "open page";
    assert.equal(await says(open, open, over), "over after 3", `${page}: she finishes without the page`);
    assert.equal(await says(over), "over after 1", `${page}: she was done before the page could ask`);
    assert.equal(await says(unknown), "lost after 2", `${page}: the server never took the message`);
    assert.equal(await says(open, unknown), "lost after 3", `${page}: the server restarted`);
    assert.equal(
      await says(unknown, open, unknown, over),
      "over after 4",
      `${page}: one answer without it is no proof`,
    );
    assert.equal(await says("gone", "gone", open, over), "over after 4", `${page}: a short gap is waited out`);
    assert.equal(await says({ active: false, latestRun: null }), "lost after 2", `${page}: a server without names`);
    // Neither an older run of this chat that ended nor a newer one of another chat says anything about this request.
    const older = { latestRun: { chatId: "chat", startedAt: 1, outcome: "finished" } };
    const newer = { active: true, latestRun: { chatId: "other", startedAt: 3, outcome: "running" } };
    assert.equal(await says(status(false, older), open, over), "over after 3", `${page}: it waited for an older run`);
    assert.equal(await says(open, status(false, newer), over), "over after 3", `${page}: it still saves`);
    const others = [{ id: "another", over: true }];
    assert.equal(await says({ ...unknown, requests: others }), "lost after 2", `${page}: another request is over`);
  }
  const silent = await settle(false, "gone");
  assert.equal(silent.settled, false, "a server that stays away ends the wait");
  assert.ok(silent.waited < 60_000, `and soon: ${silent.waited} ms`);
  assert.ok((await settle(true, "gone")).waited > 60_000, "a hidden page keeps waiting for a phone to wake up");
} finally {
  globalThis.fetch = realFetch;
  Date.now = realNow;
}

console.log("Mari background-stream regression passed.");
