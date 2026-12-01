// "This chat's settings live here" popped over the first exchange right after Send (QC panel 3, p8-08), and after
// Chat settings had already been used (p3-20c). It now waits until you have been idle with the message box not in
// use, and having opened Chat settings answers it for good.
import assert from "node:assert/strict";

const { TIP_IDLE_MS, chatSettingsTipMayShow, chatSettingsAnswersTip } =
  await import("../../../packages/client/src/components/modals/chat-settings-tip.js");

assert.ok(TIP_IDLE_MS >= 1000, "an idle gap before the tip");
const element = (selector: string) => ({ matches: (query: string) => query.split(", ").includes(selector) });
const now = 100_000;
assert.equal(chatSettingsTipMayShow(now, now - TIP_IDLE_MS + 1, null), false, "not right after Send or a tap");
assert.equal(chatSettingsTipMayShow(now, now - TIP_IDLE_MS, null), true, "after a quiet moment");
assert.equal(chatSettingsTipMayShow(now, 0, element("textarea")), false, "never while the message box has focus");
assert.equal(chatSettingsTipMayShow(now, 0, element("input")), false);
assert.equal(chatSettingsTipMayShow(now, 0, element("button")), true);

assert.equal(chatSettingsAnswersTip(true, true, false), true, "opening Chat settings dismisses the tip");
assert.equal(chatSettingsAnswersTip(false, true, false), false);
assert.equal(chatSettingsAnswersTip(true, false, false), false, "not before saved settings have loaded");
assert.equal(chatSettingsAnswersTip(true, true, true), false, "already answered");

console.log("The Chat settings tip waits for a quiet moment and is answered by using Chat settings.");
