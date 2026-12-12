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
assert.equal(
  rp(false, false),
  "Write your response · / for commands",
  "one separator in every mode (QC panel 6, p1-12)",
);
assert.equal(rp(false, true), "Write your response", 'a phone says the same words, not "Write…"');

const convo = (names: string, narrow: boolean, sendHint = false) =>
  composerPlaceholder(t, { mode: "conversation", names, sendHint, mod: "⌘", narrow });
assert.equal(convo("@Wren", false), "Message @Wren · / for commands");
assert.equal(convo("@Wren", true), "Message @Wren", "a phone names who the message goes to too");
assert.equal(convo("@Wren", false, true), "Message @Wren · ⌘+Enter to send · / for commands");
assert.equal(convo("", true), "Write a message");

// A box too narrow even for the send keys keeps the first words whole: "Ctrl+Enter to ser" in a 1440 px window with
// two side panels (QC panel 6, p11-17).
assert.equal(
  composerPlaceholder(t, { mode: "roleplay", sendHint: true, mod: "Ctrl", narrow: true, tight: true }),
  "Write your response",
);
const { composerPlaceholderFit, composerTextRoom } =
  await import("../../../packages/client/src/hooks/use-composer-stack.js");
assert.equal(composerPlaceholderFit(240, 16), "tight");
assert.equal(composerPlaceholderFit(360, 16), "narrow");
assert.equal(composerPlaceholderFit(600, 16), "wide");

// The message box gets its own row when its buttons leave it under 10rem: the game box beside an open pane on a
// tablet was 17 px wide (p8-01), the phone Roleplay box 132 px (p8-02) and 12 px at Extra large text (p7-12).
const gameBesidePane = composerTextRoom({
  innerWidth: 282,
  itemWidths: [43, 43, 43, 43, 43],
  gap: 6,
  rootFontSize: 16,
});
assert.equal(gameBesidePane.stacked, true);
const phoneRoleplay = composerTextRoom({ innerWidth: 327, itemWidths: [80, 36, 36, 36], gap: 4, rootFontSize: 17 });
assert.equal(phoneRoleplay.stacked, true, `phone room ${phoneRoleplay.room}`);
const desktop = composerTextRoom({ innerWidth: 700, itemWidths: [100, 32, 32, 32], gap: 8, rootFontSize: 16 });
assert.equal(desktop.stacked, false, "a desktop composer stays one row");
const largeText = composerTextRoom({ innerWidth: 500, itemWidths: [60, 60, 60, 60], gap: 4, rootFontSize: 26 });
assert.equal(largeText.stacked, true, "large text needs more room before the box stays beside its buttons");

console.log("The message box says the same thing per mode on every device and gets a row of its own when narrow.");
