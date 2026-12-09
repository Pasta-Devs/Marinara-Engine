import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// QC7 p11-07 / p4-06: the Quick replies Impersonate actions run from an empty box, as /impersonate does.
const source = readFileSync(new URL("../../../packages/client/src/components/chat/ChatInput.tsx", import.meta.url), "utf8");
const action = source.match(/const impersonateAction = [\s\S]*?onSelect: \(\) => handleImpersonateQuickButton\(result\)/)?.[0];
assert.ok(action, "Read the composer's Impersonate quick reply action");
assert.doesNotMatch(action, /hasInput/, "Impersonate must not wait for typed text");
assert.doesNotMatch(source, /getImpersonateDisabledReason/);
const handler = source.match(/const handleImpersonateQuickButton = useCallback\([\s\S]*?\n {2}\);/)?.[0];
assert.ok(handler, "Read the Impersonate quick reply handler");
assert.doesNotMatch(handler, /if \(!text\) return;/);
assert.match(handler, /"\/impersonate_post"/);
console.log("Quick reply Impersonate runs without a typed direction.");
