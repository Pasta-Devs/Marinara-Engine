import assert from "node:assert/strict";
import type { TFunction } from "i18next";

import { buildConversationSlashCompletions } from "../../../packages/client/src/components/chat/composer/conversation-slash-completions.js";

// A typed `/selfie `, `/video ` or `/remind ` in Conversation keeps the command's usage card, as `/guided ` does in
// roleplay: the space after a command name is not yet its details. Details after it close the list.

const keyAsText = ((key: string) => key) as unknown as TFunction;
const characters = [
  { id: "emma", name: "Emma" },
  { id: "james", name: "James" },
];
const labels = (input: string) =>
  buildConversationSlashCompletions(input, characters, new Set(["illustrator"]), [], keyAsText).map(
    (completion) => completion.label,
  );

for (const command of ["selfie", "video", "remind", "roll"]) {
  assert.deepEqual(labels(`/${command} `), [`/${command}`], `/${command} with a space keeps its card`);
  assert.deepEqual(labels(`/${command}  `), [`/${command}`], `/${command} with spaces keeps its card`);
  assert.ok(labels(`/${command}`).includes(`/${command}`), `/${command} still lists itself`);
}
assert.deepEqual(labels("/video Emma"), [], "details close the list");
assert.deepEqual(labels("/remind 5m stretch"), []);
// /status keeps its own list of statuses, then names.
assert.deepEqual(labels("/status "), ["online", "idle", "dnd", "offline", "clear"]);
assert.deepEqual(labels("/status idle "), ["Emma", "James"]);
// Text that is not a command lists nothing.
assert.deepEqual(labels("hello /video "), []);

console.info("conversation-slash-usage-card: a command and a space keep the usage card");
