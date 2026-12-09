// Slash commands: which quick posts run as commands, the arguments of a targeted hide, and the completions offered,
// including commands that need a capability package.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { api } from "../../../packages/client/src/lib/api-client.js";
import {
  getSlashCompletions,
  matchSlashCommand,
  parseTargetedHideArguments,
  shouldExecuteQuickPostAsCommand,
  type SlashCommandContext,
} from "../../../packages/client/src/lib/slash-commands.js";

assert.equal(shouldExecuteQuickPostAsCommand("/illustrate"), true);
assert.equal(shouldExecuteQuickPostAsCommand("  /roll 1d20  "), true);
assert.equal(shouldExecuteQuickPostAsCommand("/not-a-real-command"), false);
assert.deepEqual(parseTargetedHideArguments("34-40", "roleplay"), {
  kind: "global",
  indices: [34, 35, 36, 37, 38, 39, 40],
});
assert.deepEqual(
  parseTargetedHideArguments('"Lady Maria" 12,18-20', "roleplay", [
    { id: "maria", name: "Lady Maria" },
    { id: "maukie", name: "Maukie" },
  ]),
  {
    kind: "targeted",
    character: { id: "maria", name: "Lady Maria" },
    indices: [12, 18, 19, 20],
  },
);
assert.deepEqual(
  parseTargetedHideArguments("mau 34", "roleplay", [
    { id: "maukie", name: "Maukie" },
    { id: "maurice", name: "Maurice" },
  ]),
  { kind: "error", reason: "ambiguous", targetName: "mau" },
);
const noCapabilityPackages = new Set<string>();
const illustratorCapabilityPackages = new Set(["illustrator"]);
const roleplayCommandsWithoutIllustrator = getSlashCompletions("/", {
  mode: "roleplay",
  availableCapabilityIds: noCapabilityPackages,
});
assert.equal(roleplayCommandsWithoutIllustrator[0]?.name, "help");
assert.equal(
  roleplayCommandsWithoutIllustrator.some((command) => command.name === "illustrate"),
  false,
);
assert.equal(
  roleplayCommandsWithoutIllustrator.some((command) => command.name === "selfie"),
  false,
);
assert.equal(
  getSlashCompletions("/", {
    mode: "roleplay",
    availableCapabilityIds: illustratorCapabilityPackages,
  }).some((command) => command.name === "illustrate"),
  true,
);
assert.equal(
  getSlashCompletions("/", {
    mode: "conversation",
    availableCapabilityIds: illustratorCapabilityPackages,
  }).some((command) => command.name === "selfie"),
  true,
);
assert.equal(
  getSlashCompletions("/", {
    mode: "conversation",
    availableCapabilityIds: illustratorCapabilityPackages,
  }).some((command) => command.name === "illustrate"),
  false,
);
assert.equal(
  matchSlashCommand("/illustrate", {
    mode: "roleplay",
    availableCapabilityIds: noCapabilityPackages,
  }),
  null,
);
assert.equal(
  matchSlashCommand("/illustrate", {
    mode: "roleplay",
    availableCapabilityIds: illustratorCapabilityPackages,
  })?.command.name,
  "illustrate",
);
assert.equal(
  shouldExecuteQuickPostAsCommand("/selfie", {
    mode: "conversation",
    availableCapabilityIds: noCapabilityPackages,
  }),
  false,
);

const english = JSON.parse(
  readFileSync(new URL("../../../packages/client/src/localization/locales/en.json", import.meta.url), "utf8"),
);
const { i18n } = await import("../../../packages/client/src/localization/i18n.js");
i18n.addResourceBundle("en", "translation", english);

// SillyTavern's /note sets the chat's Author's Note, in Roleplay (QC panel 6 p2-09); with no text it shows it.
{
  assert.equal(matchSlashCommand("/note Keep it tense.", { mode: "conversation" }), null);
  const note = matchSlashCommand("/note Keep it tense.", { mode: "roleplay" });
  assert.equal(note?.command.name, "note");
  assert.equal(note.args, "Keep it tense.");
  let stored: Record<string, unknown> = { authorNotes: "Old note." };
  const patches: Array<[string, unknown]> = [];
  let invalidated = 0;
  const originalGet = api.get;
  const originalPatch = api.patch;
  (api as { get: unknown }).get = async () => ({ id: "note-chat", metadata: JSON.stringify(stored) });
  (api as { patch: unknown }).patch = async (url: string, body: Record<string, unknown>) => {
    patches.push([url, body]);
    stored = { ...stored, ...body };
    return {};
  };
  const context = {
    chatId: "note-chat",
    mode: "roleplay",
    characterNames: [],
    invalidate: () => {
      invalidated++;
    },
    generate: async () => assert.fail("/note does not generate"),
    createMessage: async () => assert.fail("/note posts nothing"),
    prepareUserMessage: async (text: string) => text,
  } satisfies SlashCommandContext;
  try {
    const shown = await matchSlashCommand("/note", { mode: "roleplay" })!.command.execute("", context);
    assert.match(String(shown.feedback), /Old note\./u);
    assert.deepEqual(patches, [], "showing changes nothing");
    const set = await note.command.execute(note.args, context);
    assert.equal(set.handled, true);
    assert.deepEqual(patches, [["/chats/note-chat/metadata", { authorNotes: "Keep it tense." }]]);
    assert.equal(invalidated, 1);
  } finally {
    (api as { get: unknown }).get = originalGet;
    (api as { patch: unknown }).patch = originalPatch;
  }
}

// SillyTavern's /swipe and /del (QC panel 6 p2-09), in Roleplay and Conversation. /gen has no equivalent and stays
// unknown, so it is sent as text like any other unknown command.
{
  const { CHAT_DELETE_MESSAGES_REQUEST_EVENT, CHAT_REGENERATE_REQUEST_EVENT } =
    await import("../../../packages/client/src/lib/chat-floating-ui-events.js");
  for (const mode of ["roleplay", "conversation"] as const) {
    assert.equal(matchSlashCommand("/swipe", { mode })?.command.name, "swipe");
    assert.equal(matchSlashCommand("/del 2", { mode })?.command.name, "del");
    assert.ok(getSlashCompletions("/sw", { mode }).some((command) => command.name === "swipe"));
    assert.ok(getSlashCompletions("/de", { mode }).some((command) => command.name === "del"));
    assert.equal(matchSlashCommand("/gen", { mode }), null);
    assert.equal(shouldExecuteQuickPostAsCommand("/gen", { mode }), false);
  }

  const events: Array<[string, unknown]> = [];
  const target = new EventTarget();
  for (const type of [CHAT_REGENERATE_REQUEST_EVENT, CHAT_DELETE_MESSAGES_REQUEST_EVENT]) {
    target.addEventListener(type, (event) => events.push([type, (event as CustomEvent).detail]));
  }
  const hadWindow = "window" in globalThis;
  const originalWindow = (globalThis as { window?: unknown }).window;
  (globalThis as { window?: unknown }).window = target;
  const originalGet = api.get;
  let storedMessages: Array<{ id: string; role: string; content: string; extra?: unknown }> = [
    { id: "m1", role: "assistant", content: "Greeting" },
    { id: "m2", role: "user", content: "Hi" },
    { id: "m3", role: "assistant", content: "Internal", extra: { hiddenFromUser: true } },
    { id: "m4", role: "assistant", content: "Reply" },
  ];
  (api as { get: unknown }).get = async () => storedMessages;
  const context = (latestAssistantMessageId: string | null) =>
    ({
      chatId: "st-chat",
      mode: "roleplay",
      characterNames: [],
      latestAssistantMessageId,
      lastMessageRole: latestAssistantMessageId ? "assistant" : null,
      invalidate: () => {},
      generate: async () => assert.fail("these commands go through the chat's own regenerate and delete"),
      createMessage: async () => assert.fail("these commands post nothing"),
      prepareUserMessage: async (text: string) => text,
    }) satisfies SlashCommandContext;
  const run = (input: string, ctx: SlashCommandContext) => {
    const match = matchSlashCommand(input, { mode: "roleplay" })!;
    return match.command.execute(match.args, ctx);
  };
  try {
    // /swipe regenerates the latest reply unguided, through the Regenerate button's path.
    assert.equal((await run("/swipe", context("m4"))).feedback, undefined);
    assert.deepEqual(events, [[CHAT_REGENERATE_REQUEST_EVENT, { chatId: "st-chat", unguided: true }]]);
    events.length = 0;
    assert.match(String((await run("/swipe", context(null))).feedback), /no AI reply/u);
    assert.deepEqual(events, []);

    // /del asks to delete the last visible messages; the chat then shows its usual confirmation.
    await run("/del", context("m4"));
    await run("/del 2", context("m4"));
    await run("/del 9", context("m4"));
    assert.deepEqual(events, [
      [CHAT_DELETE_MESSAGES_REQUEST_EVENT, { chatId: "st-chat", messageIds: ["m4"] }],
      [CHAT_DELETE_MESSAGES_REQUEST_EVENT, { chatId: "st-chat", messageIds: ["m2", "m4"] }],
      [CHAT_DELETE_MESSAGES_REQUEST_EVENT, { chatId: "st-chat", messageIds: ["m1", "m2", "m4"] }],
    ]);
    events.length = 0;
    for (const bad of ["/del 0", "/del two", "/del 1.5", "/del -1"]) {
      assert.match(String((await run(bad, context("m4"))).feedback), /Usage: \/del/u, bad);
    }
    storedMessages = [];
    assert.match(String((await run("/del", context(null))).feedback), /no messages/u);
    assert.deepEqual(events, []);
  } finally {
    (api as { get: unknown }).get = originalGet;
    if (hadWindow) (globalThis as { window?: unknown }).window = originalWindow;
    else delete (globalThis as { window?: unknown }).window;
  }
}
