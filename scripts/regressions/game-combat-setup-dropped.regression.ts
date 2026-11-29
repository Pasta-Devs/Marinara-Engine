/**
 * A fight setup the browser dropped (the page reloaded mid-setup) is not remembered as that turn's
 * failure: the server may finish it, and opening the chat again must not show "Combat generation failed."
 */
import assert from "node:assert/strict";
import { combatSetupFailureKind, isDroppedRequest } from "../../packages/client/src/lib/combat-setup-failures.js";

assert.ok(isDroppedRequest(new TypeError("Failed to fetch")), "Chrome's dropped fetch");
assert.ok(isDroppedRequest(new TypeError("NetworkError when attempting to fetch resource.")), "Firefox's");
assert.ok(isDroppedRequest(new TypeError("Load failed")), "Safari's");
assert.ok(isDroppedRequest(new DOMException("The user aborted a request.", "AbortError")), "an abort");
assert.ok(!isDroppedRequest(new Error("The model's answer was cut off.")), "a server refusal");
assert.ok(!isDroppedRequest(new Error("Combat generator returned an empty party or enemy list.")), "a bad answer");
assert.ok(!isDroppedRequest(new TypeError("Cannot read properties of undefined (reading 'enemies')")), "a client bug");
console.info("Dropped combat setups: a dropped request is told apart from a real failure.");

// A failed setup is told in plain words, with the provider's own text kept for Details (game panel 6, M7).
assert.equal(
  combatSetupFailureKind(
    "Encounter init failed: Custom OpenAI-compatible endpoint error 403: Insufficient user quota, remaining quota: ¥-0.003046 (request id: 2026)",
  ),
  "quota",
  "an out-of-quota 403 reads as no credit, not a refused key",
);
assert.equal(combatSetupFailureKind("OpenAI error 401: Invalid API key provided"), "auth");
assert.equal(combatSetupFailureKind("429 Too Many Requests"), "rateLimit");
assert.equal(combatSetupFailureKind("The request timed out after 120s"), "timeout");
assert.equal(combatSetupFailureKind("Combat generator returned an empty party or enemy list."), null);
console.info("Combat setup failures: provider errors are named plainly.");

// A failed reply in any mode (the toast after a fight's Continue, for one) uses the same plain sentences, and
// both of use-generate's reply error paths go through them.
{
  const { readFileSync } = await import("node:fs");
  const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
  const en = JSON.parse(read("packages/client/src/localization/locales/en.json")) as Record<string, string>;
  for (const kind of ["quota", "auth", "rateLimit", "timeout", "network"]) {
    assert.ok(en[`generation.errors.plain.${kind}`], `a plain reply error for ${kind}`);
  }
  const useGenerate = read("packages/client/src/hooks/use-generate.ts");
  assert.equal(
    (useGenerate.match(/showReplyError\(/g) ?? []).length - 1,
    2,
    "the stream's error event and a thrown request both show the plain reply error",
  );
  console.info("Reply failures: provider errors are named plainly in the toast.");
}
