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
assert.match(
  mariRun,
  /received = \(await waitForWorkspaceRunToSettle\(effectiveConnectionId, controller\.signal, watched\)\) \|\| received;/u,
  "a cleanly closed no-reply stream must confirm against the status endpoint",
);
assert.match(mariHelpers, /sawActiveRun/u);
// One early inactive reading is not proof the run never started - the prompt
// route does storage work before flipping active. Two readings are required.
assert.match(mariHelpers, /inactiveReadings \+= 1;/u);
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

// ── A connection that breaks while you look at the page ─────────────────────
// She goes on without the page (#12184), so the server's answers decide whether the run failed.
const over = { active: false, latestRun: { chatId: "chat", startedAt: 2, outcome: "finished" } };
const working = { active: true, latestRun: { chatId: "chat", startedAt: 2, outcome: "running" } };
/** The run of this chat that the page knew before it sent. */
const before = { active: false, latestRun: { chatId: "chat", startedAt: 1, outcome: "finished" } };
const beforeWorking = { active: true, latestRun: { ...before.latestRun, outcome: "running" } };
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
const settle = async (chatId: string | undefined, ...answers: Array<object | "gone">) => {
  let asked = 0;
  globalThis.fetch = (async () => {
    const answer = answers[Math.min(asked++, answers.length - 1)]!;
    if (answer === "gone") throw new TypeError("Failed to fetch");
    return Response.json(answer);
  }) as typeof fetch;
  const startedAt = clock;
  const watched = chatId ? { chatId, after: before.latestRun.startedAt } : undefined;
  const settled = await waitForWorkspaceRunToSettle(null, new AbortController().signal, watched);
  return { settled, waited: clock - startedAt };
};
try {
  assert.equal((await settle("chat", working, working, over)).settled, true, "she finishes without the page");
  assert.equal((await settle("chat", over)).settled, true, "she was done before the page could ask");
  assert.equal(
    (await settle("chat", { active: false, latestRun: null })).settled,
    false,
    "a server that restarted no longer knows the run, so it failed",
  );
  assert.equal(
    (await settle("chat", working, { active: false, latestRun: null })).settled,
    false,
    "also when the page saw it working before the restart",
  );
  assert.equal((await settle("chat", { ...over, latestRun: { ...over.latestRun, chatId: "other" } })).settled, false);
  assert.equal(
    (await settle("chat", { ...over, latestRun: { ...over.latestRun, outcome: "failed" } })).settled,
    true,
    "a run that failed is over, and the thread says why",
  );
  assert.equal(
    (await settle("chat", before)).settled,
    false,
    "an older run of the same chat is not this one, so a message that never started a run failed",
  );
  assert.equal(
    (await settle("chat", beforeWorking, before)).settled,
    false,
    "nor is it when the page sees that older run end",
  );
  assert.equal(
    (await settle("chat", beforeWorking, before, working, over)).settled,
    true,
    "this one starts after the older one ended",
  );
  assert.equal(
    (await settle("chat", working, { ...over, latestRun: { chatId: "other", startedAt: 3, outcome: "running" } }))
      .settled,
    true,
    "a run she took on since then does not hide that this one is over",
  );
  assert.equal((await settle("chat", "gone", "gone", working, over)).settled, true, "a short gap is waited out");
  const silent = await settle("chat", "gone");
  assert.equal(silent.settled, false, "a server that stays away ends the wait");
  assert.ok(silent.waited < 60_000, `and soon: ${silent.waited} ms`);
  assert.equal((await settle(undefined, over)).settled, false, "a hidden page still asks for a run it saw working");
  assert.ok((await settle(undefined, "gone")).waited > 60_000, "and it keeps waiting for a phone to wake up");
} finally {
  globalThis.fetch = realFetch;
  Date.now = realNow;
}

console.log("Mari background-stream regression passed.");
