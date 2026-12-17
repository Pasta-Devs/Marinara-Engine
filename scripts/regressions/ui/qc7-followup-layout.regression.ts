// QC panel 7, follow-up team: the Roleplay reply bar beside pictures
// (p11-08), the character pill's remove button (p6-07) and the story choices' dropdown (p9-06).
// regression-layout: source-path these are stylesheet rules, class names and markup hooks, so their text is checked.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path: string) => readFileSync(new URL(`../../../packages/client/src/${path}`, import.meta.url), "utf8");
const css = read("styles/overhaul.css");

// p11-08: pictures after a reply's text come after its Regenerate and swipe bar, which stays under the text.
const message = read("components/chat/ChatMessage.tsx");
assert.match(message, /data-mari-part="media-after-text"/u);
assert.match(message, /\{touchReplyBar\}\s*<div\s+data-mari-part="media-after-text"/u, "the phone bar comes first");
assert.match(css, /\.ov-rpf\.ov-rpf--below \{[^}]*top: var\(--ov-follow-top, 100%\);/u);
assert.match(css, /\.ov-rpmsg__media-after-bar \{\s*margin-top: 2rem;/u);
assert.match(read("components/overhaul/RpMessageFooter.tsx"), /':scope > \[data-mari-part="media-after-text"\]'/u);

// p6-07: a picked character's remove button is 20px but takes taps over 44px (an ::after 12px past each side).
assert.match(read("components/ui/PickerParts.tsx"), /after:absolute after:-inset-3 after:content-\[''\] flex h-5 w-5/u);

// p9-06: a preset story choice is the app's dropdown, never a native <select>; a long multi-pick list is the
// checkbox rows in a scrolling box (owner's call, small i).
const choiceField = read("components/presets/ChoiceOptionsField.tsx");
assert.match(choiceField, /<Select\b/u);
assert.equal((choiceField.match(/<select\b/gu) ?? []).length, 0, "no native select is left in the story choices");
assert.match(choiceField, /listboxMode\s*\?\s*"space-y-1\.5 max-h-64 overflow-y-auto/u);

console.log("qc7 follow-up layout: ok");
