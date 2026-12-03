// Chat tags show on chat rows (QC panel 4 #44, owner's call): muted text, the first two tags then "+n".
import assert from "node:assert/strict";
import { chatRowTagsText } from "../../../packages/client/src/lib/chat-tags";

assert.equal(chatRowTagsText([]), null, "an untagged chat shows nothing");
assert.equal(chatRowTagsText(["smuggling"]), "#smuggling");
assert.equal(chatRowTagsText(["smuggling", "harbor"]), "#smuggling · #harbor");
assert.equal(chatRowTagsText(["smuggling", "harbor", "slow burn", "night"]), "#smuggling · #harbor +2");
assert.equal(chatRowTagsText(["#horror"]), "#horror", "a tag typed with # is not shown as ##");
console.log("chat row tags: ok");
