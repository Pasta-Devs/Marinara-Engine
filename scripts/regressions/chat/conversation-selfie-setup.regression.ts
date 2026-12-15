// Selfies in Conversation mode: which image model a selfie uses and the setup it starts from.
import assert from "node:assert/strict";
import { resolveConversationSelfieSetup } from "../../../packages/client/src/lib/conversation-selfie-setup.js";

assert.deepEqual(
  resolveConversationSelfieSetup({ commandToggles: {}, selfieCommandAvailable: true, selfieCommandEnabled: true }),
  { conversationCommandToggles: { selfie: true } },
  "setup turns the Selfie command on and leaves the image model to the default Images model",
);
assert.deepEqual(
  resolveConversationSelfieSetup({
    commandToggles: { react: true },
    selfieCommandAvailable: true,
    selfieCommandEnabled: false,
  }),
  { conversationCommandToggles: { react: true, selfie: false } },
  "turning selfies off keeps the other toggles",
);
assert.deepEqual(
  resolveConversationSelfieSetup({
    commandToggles: { react: true },
    selfieCommandAvailable: false,
    selfieCommandEnabled: true,
  }),
  { conversationCommandToggles: { react: true } },
  "without the Illustrator package the Selfie toggle is left alone",
);

console.log("conversation-selfie-setup regression passed");
