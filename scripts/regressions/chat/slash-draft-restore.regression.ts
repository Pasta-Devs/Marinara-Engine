import assert from "node:assert/strict";
import "../fixtures/english-ui.js";
import {
  createSubmittedDraftHold,
  runHeldSlashCommand,
} from "../../../packages/client/src/components/chat/slash-draft-hold.js";
import { matchSlashCommand, type SlashCommandContext } from "../../../packages/client/src/lib/slash-commands.js";

// The text typed for /impersonate or /guided comes back when the run fails: on a throw, and when the run reports an
// unsaved turn (`false`, as a run that settled in the background without saving its reply does). The stored draft
// keeps the text until the command succeeds, so a reload or a killed app cannot lose it. A command that is refused
// (a wrong name, nothing typed after it, already running) gives its text back too (#12141); an answer does not.

const CHAT = "chat-1";
const stored = new Map<string, string>();
const drafts = createSubmittedDraftHold({
  get: (chatId) => stored.get(chatId),
  set: (chatId, text) => void stored.set(chatId, text),
  clear: (chatId) => void stored.delete(chatId),
});

type Outcome = { kind: "returns"; value: boolean | void } | { kind: "throws" };

async function run(commandLine: string, outcome: Outcome, duringRun?: () => void) {
  stored.clear();
  const match = matchSlashCommand(commandLine, { mode: "roleplay" });
  assert.ok(match, `${commandLine} is a command`);
  const generated: Array<Parameters<SlashCommandContext["generate"]>[0]> = [];
  const ctx: SlashCommandContext = {
    chatId: CHAT,
    mode: "roleplay",
    characterNames: [],
    invalidate: () => {},
    createMessage: () => assert.fail("a generating command posts nothing itself"),
    prepareUserMessage: async (text) => text,
    generate: async (params) => {
      generated.push(params);
      assert.equal(stored.get(CHAT), commandLine, "the stored draft keeps the text while the command runs");
      duringRun?.();
      if (outcome.kind === "throws") throw new Error("network down");
      return outcome.value;
    },
  };
  let restored = 0;
  let thrown: unknown;
  try {
    await runHeldSlashCommand({
      drafts,
      chatId: CHAT,
      text: commandLine,
      ctx,
      execute: (trackedCtx) => match.command.execute(match.args, trackedCtx),
      restore: () => {
        restored += 1;
      },
    });
  } catch (error) {
    thrown = error;
  }
  assert.equal(generated.length, 1, `${commandLine} starts one generation`);
  return { restored, thrown, generated };
}

for (const commandLine of ["/impersonate she opens the door", "/guided the storm breaks"]) {
  const unsaved = await run(commandLine, { kind: "returns", value: false });
  assert.equal(unsaved.restored, 1, `${commandLine}: an unsaved turn hands the text back`);
  assert.equal(unsaved.thrown, undefined);
  assert.equal(stored.get(CHAT), commandLine, `${commandLine}: an unsaved turn keeps the stored draft`);

  const failed = await run(commandLine, { kind: "throws" });
  assert.equal(failed.restored, 1, `${commandLine}: a failed run hands the text back`);
  assert.equal((failed.thrown as Error | undefined)?.message, "network down", "the error still reaches the caller");
  assert.equal(stored.get(CHAT), commandLine, `${commandLine}: a failed run keeps the stored draft`);

  const succeeded = await run(commandLine, { kind: "returns", value: true });
  assert.equal(succeeded.restored, 0, `${commandLine}: a success hands nothing back`);
  assert.equal(stored.has(CHAT), false, `${commandLine}: a success clears the stored draft`);

  const noVerdict = await run(commandLine, { kind: "returns", value: undefined });
  assert.equal(noVerdict.restored, 0, `${commandLine}: a generate with no verdict counts as a success`);
  assert.equal(stored.has(CHAT), false);
}

const impersonated = await run("/impersonate she opens the door", { kind: "returns", value: true });
assert.equal(impersonated.generated[0]?.impersonate, true);
assert.equal(impersonated.generated[0]?.userMessage, "she opens the door");
assert.equal(impersonated.generated[0]?.impersonatePublicFaces, undefined, "Send Public Faces is off by default");

// #9427: with Send Public Faces on, /impersonate asks for Public Faces. The store persists, which needs storage.
Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  value: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
});
const { useUIStore } = await import("../../../packages/client/src/stores/ui.store.js");
useUIStore.setState({ impersonatePublicFaces: true });
const faced = await run("/impersonate go", { kind: "returns", value: true });
assert.equal(faced.generated[0]?.impersonatePublicFaces, true, "/impersonate sends the switch");
useUIStore.setState({ impersonatePublicFaces: false });

// While the command runs, the box is empty: storing that empty box keeps the held text, and reopening the chat does
// not put the held text back in the box.
await run("/impersonate wait for me", { kind: "returns", value: false }, () => {
  drafts.storeEmpty(CHAT);
  assert.equal(stored.get(CHAT), "/impersonate wait for me", "an empty box does not clear a held draft");
  assert.equal(drafts.shownDraft(CHAT, stored.get(CHAT) ?? ""), "", "a held draft stays out of the box");
  assert.equal(drafts.shownDraft(CHAT, "something else"), "something else");
});
drafts.storeEmpty(CHAT);
assert.equal(stored.has(CHAT), false, "once the command ends, an empty box clears the draft again");

// A success keeps a new draft the user typed while the command ran.
await run("/guided go north", { kind: "returns", value: true }, () => {
  stored.set(CHAT, "a new thought");
});
assert.equal(stored.get(CHAT), "a new thought", "a success clears only the text it sent");

// A command sent with only blank text holds nothing.
stored.set(CHAT, "old");
drafts.hold(CHAT, "   ");
assert.equal(stored.has(CHAT), false);
drafts.storeEmpty(CHAT);
assert.equal(stored.has(CHAT), false);

// /impersonate_draft that the chat refuses to start (busy) hands the typed direction back; a started one does not.
for (const startsDraft of [false, true]) {
  stored.clear();
  const commandLine = "/impersonate_draft she knocks";
  const match = matchSlashCommand(commandLine, { mode: "roleplay" });
  assert.ok(match);
  let restored = 0;
  await runHeldSlashCommand({
    drafts,
    chatId: CHAT,
    text: commandLine,
    ctx: {
      chatId: CHAT,
      mode: "roleplay",
      characterNames: [],
      invalidate: () => {},
      createMessage: () => assert.fail("a draft posts nothing"),
      prepareUserMessage: async (text) => text,
      generate: async () => assert.fail("a draft does not run a normal generation"),
      impersonateDraft: () => startsDraft,
    },
    execute: (trackedCtx) => match.command.execute(match.args, trackedCtx),
    restore: () => {
      restored += 1;
    },
  });
  assert.equal(
    restored,
    startsDraft ? 0 : 1,
    startsDraft ? "a started draft keeps nothing back" : "a refused draft hands the text back",
  );
  assert.equal(stored.has(CHAT), !startsDraft);
}

// A refused command gives its text back and says why; an answer or a command that did its work leaves the box empty.
{
  const { useGalleryStore } = await import("../../../packages/client/src/stores/gallery.store.js");
  const raven = { id: "raven", name: "Raven" };
  const mari = { id: "mari", name: "Mari Lou" };
  const illustrator = new Set(["illustrator", "game"]);
  const conversationGames = [{ packageId: "game", packageName: "Uno", command: "/uno", aliases: [] }];
  const realFetch = globalThis.fetch;
  const sprites: Record<string, string[]> = { raven: ["joy", "sad"], mari: ["joy"] };
  let statusFails = false;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const reply = (body: unknown, status = 200) =>
      new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
    const spritesOf = /\/sprites\/(\w+)/u.exec(url)?.[1];
    if (spritesOf) return reply((sprites[spritesOf] ?? []).map((expression) => ({ expression })));
    if (/\/characters\/\w+/u.test(url) && statusFails) return reply({ error: "offline" }, 500);
    if (url.endsWith("/messages")) return reply([{ id: "m1", extra: {} }]);
    return reply(url.endsWith("/agents") ? [] : {});
  }) as typeof fetch;

  /** Runs a typed line as the message boxes do; `stored` is what the chat's draft holds afterwards. */
  const type = async (line: string, overrides: Partial<SlashCommandContext> = {}) => {
    stored.clear();
    const mode = overrides.mode ?? "roleplay";
    const match = matchSlashCommand(line, { mode, availableCapabilityIds: illustrator, conversationGames });
    assert.ok(match, `${line} is a ${mode} command`);
    const events: string[] = [];
    const result = await runHeldSlashCommand({
      drafts,
      chatId: CHAT,
      text: line,
      ctx: {
        chatId: CHAT,
        mode,
        characterNames: ["Raven", "Mari Lou"],
        characters: [raven, mari],
        invalidate: () => {},
        createMessage: () => {},
        prepareUserMessage: async (text) => text,
        generate: async () => assert.fail(`${line} must not ask the model`),
        sendPersonaDm: async () => ({ outOfCharacter: true }),
        setSpriteExpression: () => {},
        illustrate: () => {},
        html: () => {},
        availableCapabilityIds: illustrator,
        conversationGames,
        ...overrides,
      },
      execute: (trackedCtx) => match.command.execute(match.args, trackedCtx),
      restore: () => void events.push("restored"),
    });
    return { result, restored: events.length, stored: stored.get(CHAT) };
  };
  const refused = async (line: string, why: RegExp, overrides?: Partial<SlashCommandContext>) => {
    const run = await type(line, overrides);
    assert.match(run.result.feedback ?? "", why, `${line} says why`);
    assert.equal(run.restored, 1, `${line}: the refused text comes back`);
    assert.equal(run.stored, line, `${line}: the stored draft keeps the refused text`);
  };
  const cleared = async (line: string, says: RegExp | null, overrides?: Partial<SlashCommandContext>) => {
    const run = await type(line, overrides);
    if (says) assert.match(run.result.feedback ?? "", says, `${line} answers`);
    assert.equal(run.restored, 0, `${line}: nothing comes back`);
    assert.equal(run.stored, undefined, `${line}: the stored draft is cleared`);
  };
  const conversation = { mode: "conversation" as const };

  try {
    // A name that is not found, or a target that is missing.
    await refused("/guided she hesitates", /respond as/u, { requiresManualGuideTarget: true });
    await refused("/guided respond as Ravne she hesitates", /Available: Raven, Mari Lou/u);
    await refused("/as Ravne a long message", /"Ravne" not found/u);
    await refused("/as Raven hi", /still loading/u, { characters: [] });
    await refused("/dm Ravne hi", /No character named "Ravne"/u);
    await refused('/emote "Ravne" joy', /"Ravne" not found/u);
    await refused("/status online Ravne", /"Ravne" not found/u, conversation);
    await refused('/selfie "Ravne" waving', /Nobody here is called Ravne/u, { ...conversation, selfie: () => {} });
    await refused("/video Ravne", /Character not found: Ravne/u, { ...conversation, video: () => {} });
    await refused("/hide 1 Ravne", /Character not found: Ravne/u);
    // Nothing typed after a command that needs it.
    for (const line of ["/guided ", "/as ", "/sys ", "/send ", "/dm Raven", "/html ", "/goto", "/impersonate_prompt "])
      await refused(line, /^Usage: /u);
    // Arguments it cannot read.
    await refused("/roll nonsense", /Invalid dice notation/u);
    await refused("/remind soon check the oven", /^Usage: /u);
    await refused("/unhide 9", /Message 9 does not exist/u);
    await refused("/illustrate range=9 the gate", /Message 9 does not exist/u);
    await refused("/illustrate template=nope the gate", /prompt mode not found: nope/u);
    await refused("/status away", /Status must be one of/u, conversation);
    await refused("/emote angry", /not available for all characters/u);
    await refused("/uno now", /^Usage: \/uno/u, conversation);
    // Not available here, already running, or failed.
    await refused("/games", /conversation chats/u);
    await refused("/prompt", /not available/u);
    await refused("/html a letter", /not available/u, { html: undefined });
    useGalleryStore.getState().setChatIllustrating(CHAT, true);
    await refused("/illustrate the gate", /already running/u);
    useGalleryStore.getState().setChatIllustrating(CHAT, false);
    statusFails = true;
    await refused("/status idle Raven", /Couldn't update the status/u, conversation);
    statusFails = false;
    const failedSelfie = await type("/selfie Raven at the beach", {
      ...conversation,
      selfie: async () => Promise.reject(new Error("no image account")),
    });
    assert.equal(failedSelfie.restored, 1, "a selfie that failed with a toast gives its text back");
    assert.equal(failedSelfie.stored, "/selfie Raven at the beach");
    // A picture or clip that was not made, which the run reports as `false` after its own notice.
    for (const [line, overrides] of [
      ["/illustrate the gate", { illustrate: async () => false }],
      ["/video the gate", { roleplayVideo: async () => false }],
    ] as const) {
      const failed = await type(line, overrides);
      assert.equal(failed.restored, 1, `${line}: a failed run gives its text back`);
      assert.equal(failed.stored, line);
      assert.equal(failed.result.feedback, undefined, `${line}: the run already said why`);
    }

    // Answers, and commands that did their work.
    await cleared("/help", /Available commands/u);
    await cleared("/macros", /Supported macros/u);
    await cleared("/emote", /Available emotes/u);
    await cleared('/emote "Raven"', /Available emotes for Raven/u);
    await cleared("/emote joy", /Emote updated for 2 characters/u);
    await cleared('/emote "Raven" sad', /Emote updated: Raven/u);
    await cleared("/status", /^Usage: /u, conversation);
    await cleared("/status idle Raven", /Set Raven to idle/u, conversation);
    await cleared("/impersonate_prompt You play Pat.", /Impersonate prompt updated/u);
    await cleared("/impersonate_prompt reset", /reset to the default/u);
    await cleared("/dm Raven hi", /out of character/u);
    await cleared("/roll 2d6", null);
    await cleared("/illustrate the gate", null);
    await cleared("/illustrate the gate", null, { illustrate: async () => true });
    await cleared("/video the gate", null, { roleplayVideo: async () => true });
    await cleared("/selfie Raven at the beach", null, { ...conversation, selfie: () => {} });

    // What was typed while the command looked something up stays the draft, and another chat's draft is left alone.
    const line = "/unhide 9";
    const match = matchSlashCommand(line, { mode: "roleplay" })!;
    stored.clear();
    stored.set("chat-2", "for the other chat");
    await runHeldSlashCommand({
      drafts,
      chatId: CHAT,
      text: line,
      ctx: { chatId: CHAT, mode: "roleplay", characterNames: [], characters: [] } as unknown as SlashCommandContext,
      execute: (trackedCtx) => {
        stored.set(CHAT, "a newer thought");
        return match.command.execute(match.args, trackedCtx);
      },
      restore: () => {},
    });
    assert.equal(stored.get(CHAT), "a newer thought", "a refusal does not store its text over a newer one");
    assert.equal(stored.get("chat-2"), "for the other chat");

    // A chat left and opened again while the command ran has a new box: it gets the text and why, once refused.
    const shown: string[] = [];
    const close = drafts.onGivenBack(CHAT, (text, why) => void shown.push(`${text} | ${why}`));
    await refused("/unhide 9", /Message 9 does not exist/u);
    assert.equal(shown.length, 1);
    assert.match(shown[0]!, /^\/unhide 9 \| Message 9 does not exist/u);
    await cleared("/help", /Available commands/u);
    assert.equal(shown.length, 1, "a success gives nothing back");
    stored.set(CHAT, "a newer thought");
    drafts.giveBack(CHAT, "/unhide 9", "why");
    assert.equal(shown.pop(), " | why", "next to a newer draft only the reason (and the box's files) come");
    const closeNewer = drafts.onGivenBack(CHAT, (text) => void shown.push(`newer box: ${text}`));
    close();
    await refused("/unhide 9", /Message 9 does not exist/u);
    assert.equal(shown[1], "newer box: /unhide 9", "an older box closing late leaves the newer one listening");
    closeNewer();
    await refused("/unhide 9", /Message 9 does not exist/u);
    assert.equal(shown.length, 2, "a closed box gets nothing");
  } finally {
    globalThis.fetch = realFetch;
  }
}

console.info("Slash-command drafts survive a failed or refused run.");
