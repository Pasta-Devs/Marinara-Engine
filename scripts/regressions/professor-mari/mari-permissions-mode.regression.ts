// #5725: Professor Mari's Permissions Mode (Auto / Manual / Accept edits /
// Plan / Bypass). Functional checks on the pure pieces plus source pins on the
// enforcement seams.
import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  DEFAULT_MARI_PERMISSIONS_MODE,
  isMariPermissionsMode,
  MARI_PERMISSIONS_MODE_LABELS,
  MARI_PERMISSIONS_MODES,
} from "../../../packages/shared/src/constants/mari-permissions-mode.js";
import {
  isMutatingWorkspaceCommand,
  mariPermissionsModePrompt,
  workspaceCommandKnowledgePrompt,
  readStoredMariPermissionsMode,
  shellEmbedsMariWrite,
} from "../../../packages/server/src/services/professor-mari/workspace-agent.service.js";
import { shouldDeferRoundMutations } from "../../../packages/server/src/services/professor-mari/workspace-round-review.js";
import {
  awaitMariPermissionsModeWrites,
  enqueueMariPermissionsModeWrite,
} from "../../../packages/client/src/lib/mari-permissions-write-chain.js";

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const readSource = (path: string) => readFileSync(join(repositoryRoot, path), "utf8");

// ── Constants are self-consistent ───────────────────────────────────────────
assert.equal(DEFAULT_MARI_PERMISSIONS_MODE, "auto");
assert.deepEqual([...MARI_PERMISSIONS_MODES], ["auto", "manual", "accept-edits", "plan", "bypass"]);
for (const mode of MARI_PERMISSIONS_MODES) {
  assert.ok(isMariPermissionsMode(mode));
  assert.ok(MARI_PERMISSIONS_MODE_LABELS[mode].label.length > 0);
  assert.ok(MARI_PERMISSIONS_MODE_LABELS[mode].description.length > 0);
}
assert.equal(isMariPermissionsMode("yolo"), false);
assert.equal(isMariPermissionsMode(null), false);

// ── The stored-mode reader tolerates junk, absence, and storage failure ─────
const fakeStorage = (value: string | null, throws = false) => ({
  get: async () => {
    if (throws) throw new Error("storage down");
    return value;
  },
});
assert.equal(await readStoredMariPermissionsMode(fakeStorage("plan")), "plan");
assert.equal(await readStoredMariPermissionsMode(fakeStorage(null)), "auto");
assert.equal(await readStoredMariPermissionsMode(fakeStorage("garbage")), "auto");
assert.equal(await readStoredMariPermissionsMode(fakeStorage(null, true)), "auto");

// ── The prompt renderer: auto is silent; every other mode instructs ─────────
assert.equal(mariPermissionsModePrompt("auto"), null);
for (const mode of ["manual", "plan", "accept-edits", "bypass"] as const) {
  const block = mariPermissionsModePrompt(mode);
  assert.ok(block && block.startsWith("<permissions_mode>") && block.endsWith("</permissions_mode>"), mode);
  assert.match(block, /may further RESTRICT but never loosen/u, `${mode}: memory precedence rule`);
}
assert.match(mariPermissionsModePrompt("plan") ?? "", /refused by the server/u);
// Mari names the modes the way the mode menu shows them, never by internal ids.
for (const mode of ["manual", "plan", "accept-edits", "bypass"] as const) {
  const block = mariPermissionsModePrompt(mode) ?? "";
  assert.ok(block.includes(`"${MARI_PERMISSIONS_MODE_LABELS[mode].label}"`), `${mode}: block names the visible mode`);
  assert.doesNotMatch(block, /\b(?:Bypass permissions|Accept edits)\b|: (?:manual|plan|accept-edits|bypass)\./u, mode);
}
for (const mode of MARI_PERMISSIONS_MODES) {
  assert.ok(
    workspaceCommandKnowledgePrompt().includes(`"${MARI_PERMISSIONS_MODE_LABELS[mode].label}"`),
    `${mode}: workspace prompt lists its name`,
  );
}
assert.deepEqual(
  MARI_PERMISSIONS_MODES.map((mode) => MARI_PERMISSIONS_MODE_LABELS[mode].label),
  ["Ask me when unsure", "Always ask first", "Edit without asking", "Only plan", "Never ask"],
);
assert.match(
  mariPermissionsModePrompt("accept-edits") ?? "",
  /Every applied change shows the user a change card with Undo/u,
);
assert.match(
  mariPermissionsModePrompt("bypass") ?? "",
  /Sensitive file changes and dependency installs still require/u,
);

// ── Enforcement seams (source pins) ─────────────────────────────────────────
const workspaceAgent =
  readSource("packages/server/src/services/professor-mari/workspace-agent.service.ts") +
  readSource("packages/server/src/services/professor-mari/workspace-commands.ts") +
  readSource("packages/server/src/services/professor-mari/workspace-round-review.ts") +
  readSource("packages/server/src/services/professor-mari/workspace-message-store.ts");
// Mode read fresh per run and per status call - never latched at construction.
assert.match(
  workspaceAgent,
  /const \{ mode: permissionsMode \} = await this\.resolvePermissionsMode\(args\.chatId\);/u,
);
assert.match(workspaceAgent, /permissionsMode: resolved\.mode,/u);
assert.doesNotMatch(
  workspaceAgent,
  /activeRunPermissionsMode\s*=\s*await/u,
  "the transient run field must be assigned from the per-run read, synchronously",
);
// Plan mode is a hard server-side floor in the executor, dry-runs allowed.
assert.match(
  workspaceAgent,
  /this\.getRun\(\)\.permissionsMode === "plan" && isMutatingWorkspaceCommand\(command\)/u,
  "plan mode must refuse mutating commands in the executor, not just in the prompt",
);
// Manual forces the deferral; Bypass suppresses it. The run loop reads the
// run's LOCAL mode so an overlapping prompt() cannot change decisions
// mid-flight (the executor's instance-field reads sit behind signal checks).
assert.match(workspaceAgent, /permissionsMode !== "bypass" &&/u);
// Plan never defers - accepting a deferral would be a dead end (the next Plan
// run refuses the commands); the executor floor's refusal drives the plan.
assert.match(workspaceAgent, /permissionsMode !== "plan" &&/u);
assert.match(workspaceAgent, /permissionsMode === "manual" \|\|/u);
// The checks live in workspace-round-review; pin the loop's call sites so it
// keeps passing the run's LOCAL mode and ONE review state for the whole run.
assert.ok(
  workspaceAgent.includes("shouldDeferRoundMutations({ permissionsMode, parsedAction, runAskedForApproval })"),
  "the run loop must pass its local permissionsMode to the deferral check",
);
assert.ok(workspaceAgent.includes("reviewRoundClaim(reviewState, {"));
assert.ok(workspaceAgent.includes("reviewRepeatedFailures(reviewState, commandResults)"));
assert.equal(
  workspaceAgent.split("newRoundReviewState(").length - 1,
  2,
  "one review state per run: the definition plus a single call before the round loop",
);
// Manual is also a FLOOR: silent (empty-say) mutating frames execute only in
// a run that began right after an approved deferral; otherwise the executor
// refuses them with describe-and-ask guidance.
// The arming flag is a PERSISTED message-extra flag - the stored content is
// only the visible say text, so a content scan can never see the deferral
// (CodeRabbit round 1: the substring check never armed, deadlocking Manual).
// Which replies arm it is checked against the real prompt builder at the end.
assert.match(workspaceAgent, /if \(run\.endedWithDeferral\) extraUpdate\.mariDeferredMutations = true;/u);
// The deferral marker is retryable: the row is retained across a failed extra
// write and the persisted flag flips only after the extras land.
assert.match(workspaceAgent, /persistedAssistantMessage \?\?/u);
const persistIdx = workspaceAgent.indexOf("persistedAssistantMessage ??");
const persistedFlagIdx = workspaceAgent.indexOf("assistantMessagePersisted = true;", persistIdx);
const extraWriteIdx = workspaceAgent.indexOf("saveAssistantMessageExtra(chatStorage, message.id,", persistIdx);
assert.ok(
  extraWriteIdx > 0 && persistedFlagIdx > extraWriteIdx,
  "assistantMessagePersisted must flip only after the extra writes land",
);
assert.match(workspaceAgent, /runEndedWithDeferral = true;/u);
assert.match(workspaceAgent, /this\.getRun\(\)\.manualSilentMutationBlocked && isMutatingWorkspaceCommand\(command\)/u);

// Per-chat override (#5725): the run resolves chat override
// ?? global default; status is chat-aware; the override is read from chat
// metadata with junk tolerated.
assert.match(workspaceAgent, /resolvePermissionsMode\(args\.chatId\)/u);
assert.match(workspaceAgent, /async status\(connectionId\?: string \| null, chatId\?: string \| null\)/u);
assert.match(workspaceAgent, /const override = metadata\?\.mariPermissionsMode;/u);
assert.match(
  workspaceAgent,
  /if \(isMariPermissionsMode\(override\)\) return \{ mode: override, defaultMode, source: "chat" \};/u,
);

// The mode block is spliced AFTER the memories block.
const instructionsIdx = workspaceAgent.indexOf("if (instructionsPrompt) messages.push");
const modeBlockIdx = workspaceAgent.indexOf(
  "const permissionsModePrompt = mariPermissionsModePrompt(permissionsMode);",
);
assert.ok(instructionsIdx > 0 && modeBlockIdx > instructionsIdx, "mode guidance must come after saved memories");

const mariDb = readSource("packages/server/src/services/mari-db/mari-db.service.ts");
// Mari can never rewrite her own mode row - a change-level planMutation floor
// blocks every raw-db path (insert/patch/replace/delete/transform).
assert.match(mariDb, /change\.table === "app_settings" && change\.id === MARI_PERMISSIONS_MODE_SETTINGS_KEY/u);
assert.match(mariDb, /can only be changed by the user/u);
// ...and the same floor covers the per-chat override in chat metadata (a
// whole-chat delete stays allowed - it removes the override legitimately).
assert.match(mariDb, /change\.table !== "chats" \|\| !change\.afterRaw/u);
assert.match(
  mariDb,
  /chatModeMetadataValue\(change\.afterRaw\.metadata\) !== chatModeMetadataValue\(change\.beforeRaw\?\.metadata\)/u,
);

const routes = readSource("packages/server/src/routes/professor-mari-workspace.routes.ts");
assert.match(
  readSource("packages/shared/src/schemas/professor-mari-workspace.schema.ts"),
  /z\.enum\(MARI_PERMISSIONS_MODES\)\.nullable\(\)/u,
  "the PUT must validate against the shared enum (nullable clears a chat override)",
);
// The per-chat override write goes through the queued metadata patch (#5076),
// and clearing the GLOBAL default is refused.
assert.match(routes, /patchMetadata\(input\.chatId, \{[\s\S]{0,40}mariPermissionsMode: input\.mode,/u);
assert.match(routes, /The global default mode cannot be cleared/u);
assert.match(routes, /status\(req\.query\.connectionId \?\? null, req\.query\.chatId \?\? null\)/u);
assert.match(routes, /app\.get\("\/permissions-mode"/u);
assert.match(routes, /app\.put\("\/permissions-mode"/u);
assert.doesNotMatch(
  routes.slice(routes.indexOf('app.put("/permissions-mode"'), routes.indexOf('app.put("/permissions-mode"') + 600),
  /reset\(\)/u,
  "a mode switch must not abort an in-flight Mari turn",
);
// The setting is NOT writable through the generic app-settings passthrough.
const appSettingsRoutes = readSource("packages/server/src/routes/app-settings.routes.ts");
assert.doesNotMatch(appSettingsRoutes, /mari-permissions-mode/u);

// ── Localization: every mode label/description is an en.json VALUE so the
// reverse-lookup bridge (useLocalizedUiText) can translate what the shared
// constants carry; both render sites go through localize().
const enJson = JSON.parse(readSource("packages/client/src/localization/locales/en.json")) as Record<string, string>;
const enValues = new Set(Object.values(enJson));
for (const mode of MARI_PERMISSIONS_MODES) {
  assert.ok(enValues.has(MARI_PERMISSIONS_MODE_LABELS[mode].label), `en.json must carry the ${mode} label as a value`);
  assert.ok(
    enValues.has(MARI_PERMISSIONS_MODE_LABELS[mode].description),
    `en.json must carry the ${mode} description as a value`,
  );
}

// ── Client surfaces exist ───────────────────────────────────────────────────
const mariChat = readSource("packages/client/src/components/chat/HomeProfessorMariChat.tsx");
// The mode menu lives in the composer, the run's write barrier in the run hook.
const mariChatDir = "packages/client/src/components/chat/mari";
const mariChatAll = [
  mariChat,
  ...readdirSync(join(repositoryRoot, mariChatDir)).map((name) => readSource(`${mariChatDir}/${name}`)),
].join("\n");
const mariComposer = readSource(`${mariChatDir}/MariComposer.tsx`);
const mariRun = readSource(`${mariChatDir}/use-mari-workspace-run.ts`);
assert.match(mariChat, /changePermissionsMode/u);
assert.match(mariChat, /workspaceStatus\?\.permissionsMode \?\? DEFAULT_MARI_PERMISSIONS_MODE/u);
// The picker is per-chat: status polls carry the chat id, the menu has a
// use-default row, and writes name the chat.
assert.match(mariChat, /params\.set\("chatId", chatIdAtStart\)/u);
// A chat switch refetches the chat-scoped status immediately (the 15s poll
// alone left the shield on the previous chat's mode), and mode clicks are
// never short-circuited on possibly-stale check state.
assert.match(mariChat, /\}, \[chatId, refreshWorkspaceStatus\]\);/u);
assert.match(mariChat, /No same-value short-circuits/u);
assert.doesNotMatch(mariChatAll, /mode === null && !permissionsModeOverridden\) return;/u);
assert.match(mariComposer, /changePermissionsMode\(null\)/u);
assert.match(mariChat, /\{ mode, chatId: chatIdForMode \}/u);
assert.match(mariChat, /permissionsModeSource === "chat"/u);
assert.match(mariComposer, /localize\(MARI_PERMISSIONS_MODE_LABELS\[permissionsMode\]\.label\)/u);
// After a successful PUT the panel refetches - an in-flight poll must not
// clobber the optimistic patch permanently.
assert.match(
  mariChat,
  /await api\.put\("\/professor-mari\/workspace\/permissions-mode", \{ mode, chatId: chatIdForMode \}\);[\s\S]{0,500}refreshWorkspaceStatus\(/u,
);
// Mode writes are sequenced: stale failures never roll back newer selections,
// polls that predate the latest write keep the current mode fields, and the
// post-PUT refetch is guarded on both the chat and the write sequence.
assert.match(mariChat, /const writeSeq = \+\+permissionsModeWriteSeqRef\.current;/u);
// Pending mode writes hold the polled mode fields AND serialize the next run.
assert.match(mariChat, /permissionsModeWritePendingChatRef\.current === chatIdAtStart/u);
// Writes are CHAINED on the ONE shared coordinator (click order = persist
// order) covering BOTH surfaces, and runs await the whole chain - a Settings
// default change can never race a prompt on an un-overridden chat.
assert.match(mariChat, /const write = enqueueMariPermissionsModeWrite\(/u);
assert.match(mariRun, /await awaitMariPermissionsModeWrites\(\);/u);
const writeChainLib = readSource("packages/client/src/lib/mari-permissions-write-chain.ts");
assert.match(writeChainLib, /export function enqueueMariPermissionsModeWrite/u);
assert.match(writeChainLib, /export function awaitMariPermissionsModeWrites/u);
// Anchored: the chain advances through BOTH handlers, so a rejection can
// never poison it for later writes.
assert.match(writeChainLib, /chain = link\.then\(\s*\(\) => undefined,\s*\(\) => undefined,\s*\);/u);

// ── Runtime contract of the shared write coordinator ────────────────────────
// Ordering, rejection isolation, caller-visible rejection, and run-waiting.
{
  const deferred = () => {
    let resolve!: () => void;
    const promise = new Promise<void>((r) => {
      resolve = r;
    });
    return { promise, resolve };
  };
  const order: string[] = [];
  const gateA = deferred();
  const writeA = enqueueMariPermissionsModeWrite(async () => {
    await gateA.promise;
    order.push("a");
  });
  const writeB = enqueueMariPermissionsModeWrite(async () => {
    order.push("b");
    throw new Error("write b failed");
  });
  const writeC = enqueueMariPermissionsModeWrite(async () => {
    order.push("c");
  });
  await new Promise((r) => setTimeout(r, 10));
  assert.deepEqual(order, [], "later writes must not start before an earlier write settles");
  gateA.resolve();
  await writeA;
  await assert.rejects(writeB, /write b failed/u, "a caller sees its own write's rejection");
  await writeC;
  assert.deepEqual(order, ["a", "b", "c"], "writes run strictly in enqueue order");
  await awaitMariPermissionsModeWrites(); // must settle despite b's rejection

  // Run-waiting: an awaiter enqueued while a write is pending resolves only
  // after that write settles.
  const gateD = deferred();
  void enqueueMariPermissionsModeWrite(() => gateD.promise).catch(() => undefined);
  let chainSettled = false;
  const waiter = awaitMariPermissionsModeWrites().then(() => {
    chainSettled = true;
  });
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(chainSettled, false, "a run must wait while a mode write is pending");
  gateD.resolve();
  await waiter;
  assert.equal(chainSettled, true);
}
// The latest failed write refetches authoritative status - it never restores
// a rendered snapshot (which can be optimistic or another chat's).
assert.doesNotMatch(mariChatAll, /previous \? previous : current/u);
assert.match(mariChat, /if \(permissionsModeWriteSeqRef\.current !== writeSeq\) return;/u);
assert.match(mariChat, /permissionsModeWriteSeqRef\.current !== writeSeqAtStart/u);
assert.match(
  mariChat,
  /activeChatIdRef\.current === chatIdForMode && permissionsModeWriteSeqRef\.current === writeSeq/u,
);
// The Settings select moved into the omnibar settings view (PermissionsModeRow). That view
// mounts fresh on every open, so one read on mount replaces the old visibilitychange refetch.
const settingControlsSeq = readSource("packages/client/src/components/layout/omnibar/OmnibarSettingsMenu.tsx");
assert.match(settingControlsSeq, /await enqueueMariPermissionsModeWrite\(\(\) =>/u);
assert.match(settingControlsSeq, /const writeSeq = \+\+writeSeqRef\.current;/u);
assert.match(settingControlsSeq, /writeSeqRef\.current === seqAtStart/u);
// The field reads its mode's description as its accessible description.
assert.match(settingControlsSeq, /aria-describedby=\{`\$\{selectId\}-description`\}/u);
assert.match(settingControlsSeq, /function PermissionsModeRow\(/u);
assert.match(settingControlsSeq, /localize\(MARI_PERMISSIONS_MODE_LABELS\[value\]\.label\)/u);

// An editing-tooling incident once wrote a literal U+0008 into a regex in
// these sources (valid JS, silently broken behavior) - ban the class.
for (const [name, source] of [
  ["workspace-agent", workspaceAgent],
  ["mari-db", mariDb],
  ["routes", routes],
  ["mariChat", mariChat],
  ["settingControls", settingControlsSeq],
] as const) {
  const control = [...source].find((ch) => ch.charCodeAt(0) < 32 && ch !== "\n" && ch !== "\r" && ch !== "\t");
  assert.equal(control, undefined, `${name} must not contain raw control characters`);
}

// ── Manual: only Accept answers a held change ───────────────────────────────
// Run through the real prompt builder against a file-native store. A reply that
// arms the run lets Mari's silent change frames apply; anything else must not.
const storageDir = mkdtempSync(join(tmpdir(), "marinara-mari-permissions-"));
const previousStorageDir = process.env.FILE_STORAGE_DIR;
process.env.FILE_STORAGE_DIR = storageDir;
const { getDB, closeDB } = await import("../../../packages/server/src/db/connection.js");
try {
  const db = await getDB();
  const { createChatsStorage } = await import("../../../packages/server/src/services/storage/chats.storage.js");
  const { createAppSettingsStorage } =
    await import("../../../packages/server/src/services/storage/app-settings.storage.js");
  const { ProfessorMariWorkspaceService } =
    await import("../../../packages/server/src/services/professor-mari/workspace-agent.service.js");
  const { MARI_AUTHORIZATION_ACCEPT_CHIP, MARI_AUTHORIZATION_DECLINE_CHIP } =
    await import("../../../packages/shared/src/types/professor-mari-workspace.js");
  await createAppSettingsStorage(db).set("mari-runtime", "classic");
  const chats = createChatsStorage(db);
  const agent = new ProfessorMariWorkspaceService({ db } as never) as unknown as {
    buildPromptMessages: (
      chatId: string,
      connection: unknown,
      mode: string,
      handoff: string | null,
    ) => Promise<{ manualApprovalArmed: boolean; heldCalls: unknown[] }>;
  };
  const connection = { id: "c", name: "Regression", provider: "custom", model: "m", maxContext: 200_000 };
  const heldCall = {
    name: "app_data",
    arguments: { action: "persona.update", personaId: "p1", patch: { description: "new" } },
  };
  const afterHeldChange = async (reply: string | null) => {
    const chat = await chats.create({ name: "Manual approval", mode: "conversation", characterIds: [] });
    await chats.createMessage({ chatId: chat!.id, role: "user", characterId: null, content: "Rewrite my persona." });
    await chats.createMessage({
      chatId: chat!.id,
      role: "assistant",
      characterId: null,
      content: "I'll rewrite your persona's description. Accept to apply it.",
      extra: { mariDeferredMutations: true, mariHeldCalls: [heldCall] },
    });
    if (reply !== null) {
      await chats.createMessage({ chatId: chat!.id, role: "user", characterId: null, content: reply });
    }
    return agent.buildPromptMessages(chat!.id, connection, "manual", null);
  };

  const accepted = await afterHeldChange(MARI_AUTHORIZATION_ACCEPT_CHIP.prompt);
  assert.equal(accepted.manualApprovalArmed, true, "Accept arms the run");
  assert.equal(accepted.heldCalls.length, 1, "Accept gets the stored held call");
  assert.equal((await afterHeldChange(` ${MARI_AUTHORIZATION_ACCEPT_CHIP.prompt}\n`)).manualApprovalArmed, true);
  for (const reply of [
    "Actually, what does my character's backstory say?",
    MARI_AUTHORIZATION_DECLINE_CHIP.prompt,
    "yes",
    "Yes, go ahead and apply it.",
  ]) {
    assert.equal(
      (await afterHeldChange(reply)).manualApprovalArmed,
      false,
      `"${reply}" is not Accept, so Mari's next change must be held again`,
    );
  }
  assert.equal(
    (await afterHeldChange(null)).manualApprovalArmed,
    false,
    "a Retry that ends on her row answers nothing",
  );

  // ── #11444: every changing mari command waits, on a computer and in the installed app ──
  // The ids name nothing, so a command that slips through changes nothing either.
  const presetChanges = [
    "update",
    ...["section", "group", "choice-block"].flatMap((part) => [`add-${part}`, `update-${part}`, `delete-${part}`]),
  ];
  const changes = [
    ...presetChanges.map((sub) => `mari presets ${sub} nobody --apply`),
    `mari presets create --json '{"name":""}' --apply`,
    "mari preset delete-section nobody '--apply'",
    "mari presets update nobody --json '{}' --apply=true",
    "mari images add --asset nobody --target background --apply",
    "mari images replace --asset nobody --target background --apply",
    "mari images remove --target background --name nobody --apply",
    "mari images clear --target background --name nobody --apply",
    "mari theme update nobody --apply",
    "mari theme set-active nobody --apply",
    "mari image assign --asset nobody --target background --apply",
    "mari media delete --target background --name nobody --apply",
    // Making or editing a picture asks a provider, with or without --apply.
    "mari image generate --prompt dusk",
    "mari media edit --prompt dusk",
    // Caught before too.
    "mari characters delete nobody --apply",
    "mari images generate --prompt dusk",
    // Other shell text that carries --apply.
    "cd packages && mari presets delete-section nobody --apply",
    "node scripts/compact-lorebook-scans.mjs nowhere --apply",
    // Spellings the CLI does not read as its own flag: a shell separator on it, or the program's name in capitals.
    "mari presets delete-section nobody --apply;echo done",
    "mari presets list ; node scripts/compact-lorebook-scans.mjs nowhere --apply; echo done",
    "MARI presets delete-section nobody --apply",
    // Each command of a shell line is read on its own, a quoted flag and a script handed to a shell included.
    'mari presets update nobody "--apply" | cat',
    "sh -c 'mari presets update nobody --apply'",
    "rg dusk scripts; node scripts/compact-lorebook-scans.mjs nowhere --apply",
    "rg dusk scripts # what's here\nnode scripts/compact-lorebook-scans.mjs nowhere --apply # it's a script",
    'rg "$(node scripts/compact-lorebook-scans.mjs nowhere --apply)" scripts',
    "cd packages && mari image generate --prompt dusk",
    "mari chats list ; mari image generate --prompt dusk",
    "FOO=1 mari media edit --prompt dusk",
    // Run without a shell, so an unquoted ";" is part of a value and the flag after it counts.
    "mari themes update nobody --css a{b:c;d:e} '--apply'",
  ];
  const reads = [
    "mari --help",
    "mari presets --help",
    "mari presets update --help",
    "mari presets list",
    "mari characters list",
    "mari characters search dusk",
    "mari personas list",
    "mari lorebooks list",
    "mari theme list",
    "mari themes active",
    "mari images help",
    "mari image styles",
    "mari images list backgrounds",
    "mari chats list",
    // Here --apply is text to look for.
    "mari chats search 'mari presets update --apply'",
    "mari db tables",
    "mari wiki help",
  ];
  const bashCall = (command: string) => ({ id: "bash", name: "bash" as const, arguments: { command } });
  // These need a record, an image connection or the network, so only their sorting is checked.
  for (const command of [
    "mari presets get some-id",
    "mari presets sections some-id",
    "mari characters get some-id",
    "mari images get some-id",
    "mari images look some-id",
    "mari media preview --prompt dusk",
    "mari chats messages some-id --last 5",
    "mari wiki search dusk --wiki some-wiki",
    'mari presets list --query " --apply "',
    "mari chats search 'mari presets update --apply' | head -5",
    "mari chats search mari image generate",
    "mari --help | rg -- '--apply'",
    "mari presets list | grep -e --apply",
    "rg 'mari presets update --apply' scripts",
    "rg 'dusk|mari image generate' scripts | head -5",
  ]) {
    assert.equal(isMutatingWorkspaceCommand(bashCall(command)), false, `${command} is a read`);
  }

  const floors = agent as unknown as {
    activeRunPermissionsMode: string;
    activeRoundManualSilentMutationBlocked: boolean;
    activeRoundAskLatchSilentMutationBlocked: boolean;
    executeWorkspaceCommand: (
      call: ReturnType<typeof bashCall>,
      signal: AbortSignal,
      trace: unknown[],
      onEvent: () => void,
      actionResults: unknown[],
    ) => Promise<{ success: boolean; output: string }>;
  };
  const run = (command: string) =>
    floors.executeWorkspaceCommand(bashCall(command), new AbortController().signal, [], () => undefined, []);
  const previousPackagedApp = process.env.MARINARA_PACKAGED_APP;
  try {
    for (const host of ["a computer", "the installed app"]) {
      if (host === "a computer") delete process.env.MARINARA_PACKAGED_APP;
      else process.env.MARINARA_PACKAGED_APP = "true";
      for (const command of changes) {
        const label = `${command} on ${host}`;
        assert.equal(isMutatingWorkspaceCommand(bashCall(command)), true, `${label} is a change`);
        floors.activeRunPermissionsMode = "plan";
        assert.match((await run(command)).output, /^The "Only plan" mode is active/u, label);
        floors.activeRunPermissionsMode = "manual";
        floors.activeRoundManualSilentMutationBlocked = true;
        assert.match((await run(command)).output, /^The "Always ask first" mode is active/u, label);
        floors.activeRoundManualSilentMutationBlocked = false;
        floors.activeRunPermissionsMode = "auto";
        floors.activeRoundAskLatchSilentMutationBlocked = true;
        assert.match((await run(command)).output, /^You already asked the user for approval/u, label);
        floors.activeRoundAskLatchSilentMutationBlocked = false;
        // Described in words, the same command waits behind Accept: always in Manual, and after a question elsewhere.
        for (const [permissionsMode, runAskedForApproval] of [
          ["manual", false],
          ["auto", true],
        ] as const) {
          const parsedAction = {
            visibleText: "Next step.",
            awaitingAuthorization: false,
            commands: [bashCall(command)],
          };
          assert.equal(shouldDeferRoundMutations({ permissionsMode, parsedAction, runAskedForApproval }), true, label);
        }
      }
      // #11453: once it may run, a line with a changing mari command in it is refused before the shell sandbox. There
      // the change cannot reach the server, and the rest of the line would still end with exit code 0.
      if (host === "a computer") {
        floors.activeRunPermissionsMode = "auto";
        for (const command of [
          "cd packages && mari presets delete-section nobody --apply; echo done",
          "mari presets update nobody --apply | cat",
          "sh -c 'mari theme update nobody --apply'; echo done",
          "mari chats list ; mari image generate --prompt dusk",
          "cd packages && mari characters delete nobody --apply",
          "NOTE='a b' mari presets update nobody --apply; echo done",
          'bash -lc "cd packages && mari presets update nobody --apply"; echo done',
          "echo 'mari presets update nobody --apply' | sh; echo done",
          'echo "$(mari presets update nobody --apply)"; echo done',
          `awk 'BEGIN{system("mari presets update nobody --apply")}'; echo done`,
          "M=mari; $M presets update nobody --apply; echo done",
          "M=mari; $M images generate dusk.png; echo done",
          "M=mari; $M image edit x; echo done",
          'run() { mari "$@"; }; run presets update nobody --apply; echo done',
          `echo 'mari presets update nobody --apply' | awk '{system($0)}'; echo done`,
          `python3 notes.py --run 'mari presets update nobody --apply'; echo done`,
        ]) {
          const { success, output } = await run(command);
          assert.equal(success, false, command);
          assert.match(output, /^mari CLI mutations cannot run inside the shell sandbox/u, command);
        }
        // Text to print or record: nothing in these lines runs the CLI.
        for (const command of [
          'echo "mari --apply"; true',
          "printf '%s' 'mari presets update nobody --apply'",
          'git commit -m "document mari presets update --apply"',
          "git commit -m 'mari images generate'",
          "mari chats list ; rg 'images generate' docs",
          "cd packages && mari chats search 'images generate'",
          "git -C app --no-pager log --grep='mari presets update --apply'",
          "git commit -m 'feat: mari cards' && node gen.mjs --apply",
          "cd src/mari && node gen.mjs --apply",
          "cd packages && echo -e 'mari --apply' > notes.md || true",
        ]) {
          assert.equal(shellEmbedsMariWrite(command), false, command);
        }
      }
      floors.activeRunPermissionsMode = "plan";
      for (const command of reads) {
        const { output } = await run(command);
        assert.match(output, /\(direct mari runtime\)/u, `${command} runs in Plan mode on ${host}:\n${output}`);
      }
    }
  } finally {
    if (previousPackagedApp === undefined) delete process.env.MARINARA_PACKAGED_APP;
    else process.env.MARINARA_PACKAGED_APP = previousPackagedApp;
  }
} finally {
  await closeDB();
  if (previousStorageDir === undefined) delete process.env.FILE_STORAGE_DIR;
  else process.env.FILE_STORAGE_DIR = previousStorageDir;
  rmSync(storageDir, { recursive: true, force: true });
}

console.log("Mari permissions-mode regression passed.");
