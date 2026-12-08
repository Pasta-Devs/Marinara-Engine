// The message box said five different things per device: "Message @Wren, / for commands", "Write your response ·
// Ctrl+Enter to send · / for commands", "Write your response, / for commands", "Write…" and "Message…", and the
// Ctrl+Enter hint went away at 200% zoom because it followed the width (QC panel 5, X14). Each mode now starts with
// the same words everywhere, the send keys show whenever a keyboard is there and Enter does not send, and only
// "/ for commands" drops out where the box is narrow. Driven through the real English catalog.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const en = JSON.parse(
  readFileSync(new URL("../../../packages/client/src/localization/locales/en.json", import.meta.url), "utf8"),
) as Record<string, string>;
const t = (key: string, options?: Record<string, unknown>) => {
  const text = en[key];
  assert.ok(text, `missing string ${key}`);
  return text.replace(/\{\{(\w+)\}\}/gu, (_, name: string) => String(options?.[name] ?? ""));
};
const { composerPlaceholder } = await import("../../../packages/client/src/lib/composer-placeholder.js");

const rp = (sendHint: boolean, narrow: boolean) =>
  composerPlaceholder(t, { mode: "roleplay", sendHint, mod: "Ctrl", narrow });
assert.equal(rp(true, false), "Write your response · Ctrl+Enter to send · / for commands");
assert.equal(rp(true, true), "Write your response · Ctrl+Enter to send", "a keyboard at 200% zoom keeps the send keys");
assert.equal(rp(false, false), "Write your response, / for commands");
assert.equal(rp(false, true), "Write your response", 'a phone says the same words, not "Write…"');

const convo = (names: string, narrow: boolean, sendHint = false) =>
  composerPlaceholder(t, { mode: "conversation", names, sendHint, mod: "⌘", narrow });
assert.equal(convo("@Wren", false), "Message @Wren, / for commands");
assert.equal(convo("@Wren", true), "Message @Wren", "a phone names who the message goes to too");
assert.equal(convo("@Wren", false, true), "Message @Wren · ⌘+Enter to send · / for commands");
assert.equal(convo("", true), "Write a message");

console.log("The message box says the same thing per mode on every device.");
