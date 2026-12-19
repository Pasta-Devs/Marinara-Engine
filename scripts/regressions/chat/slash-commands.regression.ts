// Slash commands: which quick posts run as commands, the arguments of a targeted hide, and the completions offered,
// including commands that need a capability package, and /as posting the composer's files as the character.
import assert from "node:assert/strict";
import { ApiError } from "../../../packages/client/src/lib/api-client.js";
import {
  getSlashCompletions,
  matchSlashCommand,
  parseTargetedHideArguments,
  shouldExecuteQuickPostAsCommand,
  withComposerReplyAndAttachments,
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

// /prompt opens the prompt preview in both modes, as {{prompt}} does, and says so when a surface can't.
for (const mode of ["conversation", "roleplay"] as const) {
  const match = matchSlashCommand("/prompt", { mode });
  assert.equal(match?.command.name, "prompt", `${mode} has /prompt`);
  let peeked = 0;
  const opened = await match!.command.execute("", {
    chatId: "chat",
    mode,
    peekPrompt: () => void (peeked += 1),
  } as unknown as SlashCommandContext);
  assert.deepEqual([opened.handled, peeked], [true, 1]);
  const unavailable = await match!.command.execute("", { chatId: "chat", mode } as unknown as SlashCommandContext);
  assert.equal(unavailable.handled, true);
  assert.ok(unavailable.feedback);
}
// The macro list points to /prompt instead of listing {{prompt}} as a macro.
const macros = await matchSlashCommand("/macros", { mode: "roleplay" })!.command.execute("", {} as SlashCommandContext);
assert.match(macros.feedback ?? "", /use \/prompt \(typing/);
const help = await matchSlashCommand("/help", { mode: "roleplay" })!.command.execute("", {
  chatId: "chat",
  mode: "roleplay",
} as SlashCommandContext);
assert.match(help.feedback ?? "", /\/prompt - Open the prompt preview/);
assert.doesNotMatch(macros.feedback ?? "", /^\{\{prompt\}\} - /m);

// /as takes the files attached in the composer with the character's message (#10674); without files it still asks the
// character to reply, and other messages a command posts still leave them out.
{
  const picture = { type: "image/png", data: "data:image/png;base64,AAAA", name: "sunset.png" };
  const runAs = async (line: string, attachments: (typeof picture)[]) => {
    const posted: Array<{
      role: string;
      content: string;
      characterId?: string | null;
      extra?: Record<string, unknown>;
    }> = [];
    const generated: Array<{ userMessage?: string }> = [];
    const match = matchSlashCommand(line, { mode: "conversation" });
    assert.ok(match, `${line} must match`);
    const ctx = {
      chatId: "chat",
      mode: "conversation",
      characterNames: ["Mari"],
      characters: [{ id: "mari", name: "Mari" }],
      createMessage: async (data: (typeof posted)[number]) => {
        posted.push(data);
      },
      generate: async (params: { userMessage?: string }) => {
        generated.push(params);
      },
    } as unknown as SlashCommandContext;
    const result = await match.command.execute(match.args, withComposerReplyAndAttachments(ctx, { attachments }));
    return { result, posted, generated };
  };

  const withText = await runAs("/as Mari look at this", [picture]);
  assert.deepEqual(withText.result, { handled: true });
  assert.equal(withText.posted.length, 1);
  assert.equal(withText.posted[0].role, "assistant");
  assert.equal(withText.posted[0].characterId, "mari");
  assert.equal(withText.posted[0].content, "look at this");
  assert.deepEqual(
    (withText.posted[0].extra?.attachments as Array<{ name: string; data: string }>).map((a) => [a.name, a.data]),
    [["sunset.png", picture.data]],
  );
  assert.equal("fromComposer" in withText.posted[0], false, "the marker stays out of the stored message");
  assert.equal(withText.generated.length, 0);

  const filesOnly = await runAs("/as Mari", [picture]);
  assert.equal(filesOnly.posted.length, 1, "files with no text post as the character");
  assert.equal(filesOnly.posted[0].content, "");
  assert.equal((filesOnly.posted[0].extra?.attachments as unknown[]).length, 1);
  assert.equal(filesOnly.generated.length, 0, "files with no text do not ask for a reply");

  const bare = await runAs("/as Mari", []);
  assert.equal(bare.posted.length, 0);
  assert.deepEqual(
    bare.generated.map((g) => g.userMessage),
    ["[Respond as Mari]"],
  );

  const textOnly = await runAs("/as Mari hi", []);
  assert.equal(textOnly.posted[0].extra?.attachments, undefined, "no files, none stored");
}

// /dm texts a character from a Roleplay (#10937): `private` or `group` first, then the name and the text.
{
  const sent: Array<{ characterId?: string; message: string; private: boolean }> = [];
  const ctx = {
    chatId: "rp",
    mode: "roleplay",
    characterNames: ["Raven", "Mari Lou"],
    characters: [
      { id: "raven", name: "Raven" },
      { id: "mari", name: "Mari Lou" },
    ],
    sendPersonaDm: async (input: (typeof sent)[number]) => {
      sent.push(input);
    },
  } as unknown as SlashCommandContext;
  const dm = async (line: string) => {
    const match = matchSlashCommand(line, { mode: "roleplay" });
    assert.ok(match, `${line} must match`);
    return match.command.execute(match.args, ctx);
  };
  assert.equal(matchSlashCommand("/dm Raven hi", { mode: "conversation" }), null, "Roleplay only");
  await dm('/dm Raven "Where are you?"');
  await dm('/dm private "Mari Lou" Just us.');
  assert.deepEqual(sent, [
    { characterId: "raven", message: "Where are you?", private: false },
    { characterId: "mari", message: "Just us.", private: true },
  ]);
  // Feedback goes through translateSlash, which gives back the key outside the app.
  assert.equal((await dm("/dm Nobody hi")).feedback, "chat.slash.dm.notFound");
  assert.equal((await dm("/dm Raven")).feedback, "chat.slash.dm.usage");
  assert.equal(sent.length, 2, "nothing sent for a refused line");
  // Everyone in the linked chat: `group` skips the name lookup (a typo alone stays an error, above).
  await dm("/dm group Who wants to hang out?");
  await dm("/dm group Raven is late again");
  assert.deepEqual(sent.slice(2), [
    { message: "Who wants to hang out?", private: false },
    { message: "Raven is late again", private: false },
  ]);
  assert.equal((await dm("/dm group")).feedback, "chat.slash.dm.usage");
  assert.equal((await dm("/dm private")).feedback, "chat.slash.dm.usage");
  // The old `to=` words are no longer read: they are just a name that doesn't exist.
  assert.equal((await dm("/dm to=private Raven hi")).feedback, "chat.slash.dm.notFound");
  // A failed send throws, so the composer gives the typed line back.
  const failing = { ...ctx, sendPersonaDm: async () => Promise.reject(new Error("offline")) } as SlashCommandContext;
  const failMatch = matchSlashCommand("/dm Raven hi", { mode: "roleplay" })!;
  await assert.rejects(failMatch.command.execute(failMatch.args, failing), /chat\.slash\.dm\.failed/);
  // An out-of-character linked chat takes no text to everyone, and the message says why (#11192).
  const refusal = new ApiError(400, "The linked chat is out of character", { code: "linked_chat_out_of_character" });
  const outOfCharacter = { ...ctx, sendPersonaDm: async () => Promise.reject(refusal) } as SlashCommandContext;
  const everyone = matchSlashCommand("/dm group hi all", { mode: "roleplay" })!;
  await assert.rejects(everyone.command.execute(everyone.args, outOfCharacter), /chat\.slash\.dm\.outOfCharacter/);
}

// /hide and /unhide also refresh the Roleplays whose "Text from" cards the server rewrote with the reply.
{
  const realFetch = globalThis.fetch;
  let hiddenNow = false;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const body =
      (init?.method ?? "GET") === "GET"
        ? [{ id: "m1", extra: { hiddenFromAI: hiddenNow } }]
        : url.endsWith("/bulk-hidden")
          ? { updated: 1, syncedStoryChatIds: ["story"] }
          : { id: "m1", syncedStoryChatId: "story" };
    return new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });
  }) as typeof fetch;
  const refreshed: Array<readonly string[] | undefined> = [];
  const ctx = {
    chatId: "convo",
    mode: "roleplay",
    characters: [{ id: "raven", name: "Raven" }],
    characterNames: ["Raven"],
    invalidate: (linkedChatIds?: readonly string[]) => void refreshed.push(linkedChatIds),
  } as unknown as SlashCommandContext;
  const run = async (line: string) => {
    const match = matchSlashCommand(line, { mode: "roleplay" });
    assert.ok(match, `${line} must match`);
    await match.command.execute(match.args, ctx);
  };
  try {
    await run("/hide 1");
    await run('/hide 1 "Raven"');
    hiddenNow = true;
    await run("/unhide 1");
    await run("/hide 1");
  } finally {
    globalThis.fetch = realFetch;
  }
  assert.deepEqual(refreshed, [["story"], ["story"], ["story"], undefined], "a /hide with nothing to hide names none");
}
