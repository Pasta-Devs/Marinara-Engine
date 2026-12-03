// Ultrawide Home's Continue panel showed your quick reply only after the whole answer had arrived (QC panel 4 #50).
// It now shows a sent reply at once, until the chat's own saved copy is loaded, and never both.
import assert from "node:assert/strict";
import type { Message } from "@marinara-engine/shared";
import {
  pendingTurnMessage,
  pendingTurnSaved,
} from "../../../packages/client/src/components/overhaul/ultrawide/pending-turn";

const sentAt = Date.parse("2026-12-03T10:00:00.000Z");
const pending = { chatId: "c1", content: "Hold the lantern higher.", sentAt };
const shown = pendingTurnMessage(pending);
assert.equal(shown.role, "user");
assert.equal(shown.chatId, "c1");
assert.equal(shown.content, pending.content);

const saved = (content: string, at: string, role: Message["role"] = "user"): Message => ({
  ...shown,
  id: `m-${at}`,
  role,
  content,
  createdAt: at,
});
assert.equal(pendingTurnSaved(null, pending), false, "nothing loaded yet: the sent reply shows");
assert.equal(pendingTurnSaved([saved("Earlier line", "2026-12-03T09:59:00.000Z")], pending), false);
assert.equal(
  pendingTurnSaved([saved("Hold the lantern higher.", "2026-12-03T10:00:01.000Z")], pending),
  true,
  "the saved copy replaces the one shown while sending",
);
assert.equal(
  pendingTurnSaved([saved("Hold the lantern higher.", "2026-12-02T10:00:00.000Z")], pending),
  false,
  "the same words sent a day earlier are another message",
);
assert.equal(
  pendingTurnSaved([saved("Hold the lantern higher.", "2026-12-03T10:00:01.000Z", "assistant")], pending),
  false,
  "a character repeating the words is not your reply",
);
console.log("home continue pending turn: ok");
