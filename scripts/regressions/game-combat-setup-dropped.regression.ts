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

// A failed reply in any mode (the toast after a fight's Continue, for one) uses the same plain sentences.
{
  const { default: en } = (await import("../../packages/client/src/localization/locales/en.json", {
    with: { type: "json" },
  })) as { default: Record<string, string> };
  for (const kind of ["quota", "auth", "rateLimit", "timeout", "network"]) {
    assert.ok(en[`generation.errors.plain.${kind}`], `a plain reply error for ${kind}`);
  }
  console.info("Reply failures: every kind has a plain sentence.");
}

// Panel 4, #13: "AI returned invalid JSON Use the Combat button to retry." became a plain sentence.
{
  const { combatSetupFailureKey, asSentence } = await import("../../packages/client/src/lib/combat-setup-failures.js");
  const { default: en } = (await import("../../packages/client/src/localization/locales/en.json", {
    with: { type: "json" },
  })) as { default: Record<string, string> };
  assert.equal(combatSetupFailureKey("AI returned invalid JSON"), "game.combat.setupFailed.badReply");
  assert.equal(combatSetupFailureKey("Invalid combat data returned by AI"), "game.combat.setupFailed.badReply");
  assert.ok(en["game.combat.setupFailed.badReply"]);
  // The reply toast still reads only connection trouble as such.
  assert.equal(combatSetupFailureKind("AI returned invalid JSON"), null);
  // A quota answer that mentions JSON is still a quota answer.
  assert.equal(combatSetupFailureKey("402 insufficient credits (invalid json body)"), "game.combat.setupFailed.quota");
  assert.equal(asSentence("Combat generator returned an empty party"), "Combat generator returned an empty party.");
  assert.equal(asSentence("Out of time."), "Out of time.");
  assert.match(
    en["ui.game.gamesurfacecomponent.value1UseTheCombatButtonToRetry"] ?? "",
    /^\{\{value1\}\} Press Combat/u,
  );
  console.info("Combat setup failures: an unusable reply is told plainly, as sentences.");
}
