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
