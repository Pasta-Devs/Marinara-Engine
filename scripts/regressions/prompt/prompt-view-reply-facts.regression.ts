// Peek prompt and the model page's test message say how long a reply was and why it ended, and the prompt views
// name a server of your own as the Connections page does (KoboldCpp), not "custom" (QC panel 3 p4-16, p4-20).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { i18n } from "../../../packages/client/src/localization/i18n.js";
import { connectionAccountName } from "../../../packages/shared/src/utils/connection-account-name.js";
import { describeReplyEnd, describeReplyOutput } from "../../../packages/client/src/lib/reply-end.js";
import { getConnectionIdentity } from "../../../packages/client/src/lib/connection-identity.js";

i18n.addResourceBundle(
  "en",
  "translation",
  JSON.parse(readFileSync(new URL("../../../packages/client/src/localization/locales/en.json", import.meta.url), "utf8")),
);

const local = { provider: "custom", baseUrl: "http://localhost:5001/v1" };
assert.equal(connectionAccountName({ ...local, name: "KoboldCpp" }), "KoboldCpp");
// A name Marinara made up reads as the address: the current one (the host) and the older "Custom · host".
assert.equal(connectionAccountName({ ...local, name: "localhost:5001" }), "localhost:5001", "a made-up name");
assert.equal(connectionAccountName({ ...local, name: "localhost:5001 · …ab12" }), "localhost:5001");
assert.equal(connectionAccountName({ ...local, name: "Custom · localhost:5001" }), "localhost:5001", "an older one");
assert.equal(connectionAccountName({ ...local, name: "Custom · localhost:5001 · …ab12" }), "localhost:5001");
assert.equal(connectionAccountName({ ...local, name: "" }), "localhost:5001");
assert.equal(connectionAccountName({ provider: "custom", name: "", baseUrl: "" }), "OpenAI-compatible");
assert.equal(connectionAccountName({ provider: "openrouter", name: "My key", baseUrl: "" }), "OpenRouter");
for (const name of [
  "KoboldCpp",
  "localhost:5001",
  "localhost:5001 · …ab12",
  "Custom · localhost:5001",
  "Custom · localhost:5001 · …ab12",
  "",
]) {
  assert.equal(
    connectionAccountName({ ...local, name }),
    getConnectionIdentity({ ...local, name }, []).name,
    `the Connections page heading and the prompt views agree for "${name}"`,
  );
}

assert.match(describeReplyEnd("length") ?? "", /output limit/u);
assert.match(describeReplyEnd("max_tokens") ?? "", /output limit/u, "Anthropic's name");
assert.match(describeReplyEnd("MAX_TOKENS") ?? "", /output limit/u, "Gemini's name");
assert.match(describeReplyEnd("stop") ?? "", /stop string/u, "a stop string ends a reply as stop");
assert.match(describeReplyEnd("stop_sequence") ?? "", /stop string/u);
assert.match(describeReplyEnd("weird") ?? "", /weird/u, "an unknown reason is shown as sent");
assert.equal(describeReplyEnd(null), null);
assert.match(describeReplyOutput({ tokensCompletion: 1200, finishReason: "length" }) ?? "", /tokens out · Cut off/u);
assert.equal(describeReplyOutput({}), null);
console.log("prompt-view-reply-facts: ok");
