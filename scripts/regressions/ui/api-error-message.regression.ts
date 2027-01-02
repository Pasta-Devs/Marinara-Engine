// The message the client shows for a failed request: a field error from the server is shown as is, and an error with
// only a code and request ID falls back to the caller's message. A bare status line also gives way to the caller's
// message, whether it came as an ApiError (an empty 504's "Gateway Timeout") or as an Error a service built from the
// response (TTS preview, profile export).
import assert from "node:assert/strict";
import { api, ApiError, getApiErrorMessage } from "../../../packages/client/src/lib/api-client.js";
import { selectHomeBrowserPackages } from "../../../packages/client/src/hooks/use-capability-packages.js";
import { describeError } from "../../../packages/client/src/lib/error-text.js";

assert.equal(
  getApiErrorMessage(
    { formErrors: [], fieldErrors: { handle: ["Handle must contain at most 40 characters."] } },
    "Invalid profile",
  ),
  "Handle must contain at most 40 characters.",
);
assert.equal(getApiErrorMessage({ code: "USER_NOT_FOUND", requestId: "abc-123" }, "Request failed"), "Request failed");

assert.equal(describeError(new ApiError(504, "Gateway Timeout"), "Import failed.").message, "Import failed.");
assert.equal(describeError(new Error("Internal Server Error"), "Preview failed.").message, "Preview failed.");
assert.equal(describeError(new Error("Voice not found"), "Preview failed.").message, "Voice not found");

// A read of a starting package's route waits it out instead of failing; any other 503 still fails.
const answers = [
  Response.json({ code: "CAPABILITY_PACKAGE_STARTING" }, { status: 503, headers: { "Retry-After": "0.01" } }),
  Response.json({ ok: true }),
  Response.json({ error: "Restarting" }, { status: 503 }),
];
const realFetch = globalThis.fetch;
globalThis.fetch = async () => answers.shift()!;
assert.deepEqual(await api.get("/world-maps"), { ok: true });
await assert.rejects(api.get("/world-maps"), { status: 503 });
// Leaving the screen ends the wait for the next try.
const starting = { status: 503, headers: { "Retry-After": "30" } };
globalThis.fetch = async () => Response.json({ code: "CAPABILITY_PACKAGE_STARTING" }, starting);
const leaving = new AbortController();
const left = assert.rejects(api.get("/world-maps", { signal: leaving.signal }), { name: "AbortError" });
setTimeout(() => leaving.abort(), 20);
assert.equal(
  await Promise.race([left.then(() => "ended"), new Promise((r) => setTimeout(r, 5_000, "waited"))]),
  "ended",
);
globalThis.fetch = realFetch;

// A starting package keeps its Home tab; a failed one does not have it.
const homeTab = ([readiness, starting]: [string, true?]) =>
  selectHomeBrowserPackages([
    {
      id: "harbor",
      status: "active",
      readiness,
      starting,
      manifest: {
        entrypoints: { server: "server.js", client: "client.js" },
        contributions: { slots: ["home-browser-tab"], homeBrowserTab: {} },
      },
    } as never,
  ]).length;
assert.deepEqual(
  ([["pending", true], ["pending"], ["ready"], ["error"]] as [string, true?][]).map(homeTab),
  [1, 0, 1, 0],
);
