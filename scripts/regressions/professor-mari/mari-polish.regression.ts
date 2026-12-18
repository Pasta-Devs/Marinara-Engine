import { MARI_PRESET_IDS } from "../../../packages/shared/src/types/professor-mari-workspace.js";
// Mari panel polish batch (#5741 header combine, #5742 chip scroll affordance,
// #5743 compact mobile bookmarks, #5752 New-chat discoverability, #5753 chips
// slot hygiene, #5754 same-frame verification without the apology round).
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { documentationOverview } from "../../../packages/server/src/services/professor-mari/documentation-tools.js";
import {
  hasMariPreset,
  mariHistoryReply,
  mariSpeech,
  quickMariSpeech,
} from "../../../packages/server/src/services/professor-mari/mari-voice.js";
import { singleSpeakerPrompt } from "../../../packages/server/src/services/professor-mari/mari-single-speaker.js";
import {
  buildMariSystemPrompt,
  resolveWorkspaceMutationVerification,
  type WorkspaceCommandResult,
} from "../../../packages/server/src/services/professor-mari/workspace-agent.service.js";

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const readSource = (path: string) => readFileSync(join(repositoryRoot, path), "utf8");
const flatten = (source: string) => source.replace(/\s+/gu, " ");

// ── #5754 functional: a read in the SAME batch as the write verifies it ─────
// This ordering fact is what lets the prompt teach zero-extra-round
// verification - if it ever stops holding, the same-frame guidance breaks.
const writeResult: WorkspaceCommandResult = {
  id: "w1",
  name: "write",
  input: { path: "notes/a.md", content: "x" },
  output: "ok",
  success: true,
};
const readResult: WorkspaceCommandResult = {
  id: "r1",
  name: "read",
  input: { path: "notes/a.md" },
  output: "x",
  success: true,
};
assert.equal(resolveWorkspaceMutationVerification([]), "none");
assert.equal(resolveWorkspaceMutationVerification([writeResult]), "unverified");
assert.equal(
  resolveWorkspaceMutationVerification([writeResult, readResult]),
  "verified",
  "a same-batch read AFTER the write must count as verification",
);
assert.equal(
  resolveWorkspaceMutationVerification([readResult, writeResult]),
  "unverified",
  "a read BEFORE the write proves nothing about the written state",
);

// ── #5754 prompt + coaching: same-frame read taught, apology banned ─────────
const workspaceAgent =
  readSource("packages/server/src/services/professor-mari/workspace-agent.service.ts") +
  readSource("packages/server/src/services/professor-mari/workspace-round-review.ts");
assert.match(workspaceAgent, /include the confirmatory read in the SAME response whenever you can/u);
assert.match(workspaceAgent, /never present it with an apology \("Oops", "my bad"\)/u);
// Speech filtering happens after claim checks and never touches code or requested excerpts.
const spoken = "Look—two sets of tracks. Wait — There's a third.";
assert.equal(mariSpeech(spoken), "Look, two sets of tracks. Wait. There's a third.");
assert.equal(mariSpeech("Here &mdash; look &#8212; now."), "Here, look, now.");
assert.equal(
  mariSpeech("Found it — in `user—key`.\n\n> A — B\n\n~~~txt\nC — D\n~~~"),
  "Found it, in `user—key`.\n\n> A — B\n\n~~~txt\nC — D\n~~~",
);
for (const block of ["~~~\nfoo`\n~~~", "    foo`", "\tfoo`", "foo`\n", "> foo`"]) {
  const snippet = block + "\nUse `A—B`.";
  assert.equal(mariSpeech(snippet + " Look — here."), snippet + " Look, here.");
}
const code = "Use `` `A—B` ``.\n\n    item — value\n\n\titem — value";
assert.equal(mariSpeech(code + "\nLook — here."), code + "\nLook, here.");
for (const input of [
  code + "\nLook — here.",
  spoken,
  "Wait &mdash; What?",
  "See here — try it.\n\n```text\nX — Y\n```",
  "Yes.\n\n> *Source: `docs/chats/demo.md` — Demo*",
]) {
  for (let cut = 0; cut <= input.length; cut++) {
    let visible = "";
    const speech = quickMariSpeech((chunk) => {
      visible += chunk;
    });
    speech.push(input.slice(0, cut));
    speech.push(input.slice(cut));
    speech.finish(input);
    assert.equal(visible, mariSpeech(input));
  }
}
for (const marker of ["````", "~~~~"]) {
  const example = marker + "markdown\n```\n~~~\nA — B";
  assert.equal(mariSpeech(example), example);
  assert.equal(mariSpeech(example + "\n" + marker + "\nLook — here."), example + "\n" + marker + "\nLook, here.");
}
let exact = "";
const echo = quickMariSpeech((text) => {
  exact += text;
}, "Echo alpha—beta");
echo.push("alpha");
echo.push("—beta");
echo.finish("alpha—beta");
assert.equal(exact, "alpha—beta");
for (const label of ["“A—B”", '"A—B"', "'A—B'", "‘A—B’", "«A—B»", "「A—B」", "『A—B』"]) {
  const user = "The label is “A—B”.";
  const answer = `Use ${label} — then try “another—name”.`;
  const expected = `Use ${label}, then try “another, name”.`;
  assert.equal(mariSpeech(answer, user), expected);
  let visible = "";
  const stream = quickMariSpeech((token) => (visible += token), user);
  for (const token of answer) stream.push(token);
  stream.finish(answer);
  assert.equal(visible, expected);
}
assert.equal(mariSpeech('Use "A—B" and "C—D".', 'The labels are "C—D" and "A—B".'), 'Use "A—B" and "C—D".');
assert.equal(mariSpeech('Use "A—B".', "Choose a label."), 'Use "A. B".');
const classicVoice = buildMariSystemPrompt("catalog");
assert.equal(buildMariSystemPrompt("catalog", "__proto__"), classicVoice, "unknown presets fall back safely");
const identities = new Set<string>();
for (const preset of MARI_PRESET_IDS) {
  assert.ok(hasMariPreset(preset));
  const identity = singleSpeakerPrompt(preset);
  identities.add(identity);
  assert.ok(buildMariSystemPrompt("catalog", preset).includes(identity));
  assert.match(identity, /No em dashes in your speech/u);
  assert.equal(mariHistoryReply("Here.", preset, { preset, path: "work" }), "Here.");
  assert.equal(mariHistoryReply("Wait.", preset, { preset, path: "skipped" }), "Wait.");
  assert.match(mariHistoryReply("Here.", preset, { preset: "other", path: "direct" }), /<prior_reply>/u);
}
assert.equal(identities.size, MARI_PRESET_IDS.length);
assert.equal(hasMariPreset("__proto__"), false);
const wholePage = documentationOverview({
  path: "docs/demo.md",
  heading: "Demo",
  startLine: 1,
  truncated: false,
  content: "# Demo\nAn introduction.\n## Proofing\nOpen the drawer.\n## Preferences\nPick a size.",
})!;
assert.ok(wholePage.sections?.some((section) => section.heading === "Proofing"));
const incomplete = documentationOverview({
  path: "docs/demo.md",
  heading: "Demo",
  startLine: 1,
  truncated: true,
  content: "# Demo\nIntro\n## Proofing\nOpen",
});
assert.equal(incomplete?.sections, undefined);
const overview = (content: string) =>
  documentationOverview({ path: "docs/demo.md", heading: "Demo", startLine: 1, truncated: false, content })?.text;
assert.equal(
  overview("Some text. For example, a poem. The limit still applies."),
  "Some text. The limit still applies.",
);
for (const important of [
  'For example, "Hi" and "Welcome" can work.',
  'Both exist. "A" can run only if "B" is ready.',
  'The **Mode** setting has two options. "A" can run alongside "B".',
  "Both exist. For example, you must save twice.",
]) {
  assert.equal(overview(important), important);
}
// app_data writes verify themselves via the store read-back (see the
// mari-write-readback lane); the same-frame read guidance remains for the
// write/edit/copy/move/bash mutations that have no read-back.
assert.match(workspaceAgent, /the result's readBack confirms the persisted state/u);
// Both coaching surfaces forbid the apology framing.
assert.match(workspaceAgent, /matter-of-factly, never as an apology or correction/u);
assert.match(workspaceAgent, /never apologize or present the check as fixing a mistake/u);
// The verification guard itself is untouched.
assert.match(
  workspaceAgent,
  /Run a confirmatory read now\. Only claim completion after that read confirms the change\./u,
);

// ── #5753: the chips/plan slots are cleared only by their own chat ──────────
const useGenerate = readSource("packages/client/src/hooks/use-generate.ts");
const useGenerateFlat = flatten(useGenerate);
assert.ok(
  useGenerateFlat.includes("if (agentState.mariChipsChatId === params.chatId) clearMariChips();"),
  "a regular chat's generation must never clear another chat's Mari chips",
);
assert.ok(useGenerateFlat.includes("if (agentState.mariPlanChatId === params.chatId) clearMariPlan();"));
assert.ok(
  !useGenerateFlat.includes("clearCyoaChoices(); clearMariChips();"),
  "the unconditional app-wide chip clear must stay gone",
);
// The suggestions-disabled mount sweeps are deleted in all three composers -
// rendering already gates on the setting, and the sweeps wiped even the
// held-proposal Accept chip the delivery path deliberately exempts.
for (const file of [
  "packages/client/src/components/chat/HomeProfessorMariChat.tsx",
  // And every part of her chat.
  ...readdirSync(join(repositoryRoot, "packages/client/src/components/chat/mari")).map(
    (name) => `packages/client/src/components/chat/mari/${name}`,
  ),
  "packages/client/src/components/chat/ChatInput.tsx",
  "packages/client/src/components/chat/ConversationInput.tsx",
]) {
  assert.ok(
    !flatten(readSource(file)).includes("if (professorMariSuggestionsEnabled) return; clearMariChips();"),
    `${file} must not sweep the chips slot on mount`,
  );
}
const mariChat = readSource("packages/client/src/components/chat/HomeProfessorMariChat.tsx");
const mariChatFlat = flatten(mariChat);
// The chat's parts live in components/chat/mari/.
const mariChatDir = "packages/client/src/components/chat/mari";
const mariChatsPanelFlat = flatten(readSource(`${mariChatDir}/MariChatsPanel.tsx`));
const mariHeaderChrome = readSource(`${mariChatDir}/MariOmnibarHeaderChrome.tsx`);
const mariHeaderChromeFlat = flatten(mariHeaderChrome);

// ── #5752: New chat is discoverable ─────────────────────────────────────────
const enJson = JSON.parse(readSource("packages/client/src/localization/locales/en.json")) as Record<string, string>;
assert.equal(enJson["ui.chat.homeprofessormarichat.newChat"], "New chat");
assert.ok("ui.chat.homeprofessormarichat.newChatSavesTheCurrentChatHere" in enJson);
assert.ok("home.professorMari.newChat" in enJson);
assert.ok(!("ui.chat.homeprofessormarichat.restart" in enJson), "the misleading Restart label is gone");
assert.ok(!("ui.chat.homeprofessormarichat.restartSavesTheCurrentChatHere" in enJson));
assert.ok(!("home.professorMari.restart" in enJson));
// The Chats pane carries its own New chat button.
assert.ok(mariChatsPanelFlat.includes('setWorkspaceDestination("chat"); void runRestart();'));

// ── #5741: Skills and Memories never crowd the header ───────────────────────
// The omnibar workspace routes them through header destinations, each with its own badge.
assert.ok(
  mariHeaderChromeFlat.includes(
    'id: "skills", Icon: Brain, label: localizeUi("ui.chat.homeprofessormarichat.skills"), shortLabel: undefined, count: activeSkillCount,',
  ),
);
assert.ok(
  mariHeaderChromeFlat.includes(
    'id: "memories", Icon: BookOpen, label: localizeUi("ui.chat.homeprofessormarichat.memories"), shortLabel: undefined, count: activeMemoryCount,',
  ),
);
// Every destination fits the bar at every width, so the header has no ⋮ menu that would
// only repeat them, and New chat sits right after Chats as one group.
// The tabs are a tablist, so New chat follows it as its own button rather than inside the tab map.
const headerNewChat = mariHeaderChromeFlat.indexOf(
  '<button type="button" onClick={() => void runRestart()} disabled={isBusy} className="mari-omnibar-header-new-chat"',
);
assert.ok(
  headerNewChat > mariHeaderChromeFlat.indexOf("{headerDestinations.map("),
  "New chat closes the row after Chats",
);
// Q5: the "Chats · +" group closes the row, at the right under settings and Close, so Chats is
// the last destination (DOM order is the tab order).
const headerDestinationIds = [
  ...(mariHeaderChrome.match(/const headerDestinations = \[[\s\S]*?\] as const/u)?.[0] ?? "").matchAll(/id: "(\w+)"/gu),
].map((match) => match[1]);
// Changes (her open changes, with Undo and Keep) sits before Chats, so Chats still closes the row.
assert.deepEqual(headerDestinationIds, ["skills", "memories", "context", "approvals", "chats"]);

// ── #5742: the chip row is reachable by mouse and shows its overflow ────────
const chipsComponent = readSource("packages/client/src/components/chat/MariSuggestionChips.tsx");
const chipsFlat = flatten(chipsComponent);
// Mouse drag translates to scrollLeft; touch and pen keep native panning.
assert.ok(chipsFlat.includes('if (event.pointerType !== "mouse" || event.button !== 0) return;'));
assert.match(chipsComponent, /CHIP_DRAG_THRESHOLD_PX/u, "a plain click must never register as a drag");
assert.match(chipsComponent, /setPointerCapture/u);
// One click is swallowed after a real drag so releasing over a chip scrolls
// instead of firing it.
assert.match(chipsComponent, /wasDraggedRef/u);
// Edge fades track the live scroll position per side.
assert.match(chipsComponent, /data-fade-left/u);
assert.match(chipsComponent, /data-fade-right/u);
const globalsCss = readSource("packages/client/src/styles/globals.css");
assert.match(globalsCss, /\.mari-suggestion-chips\[data-fade-left="true"\]/u);
assert.match(globalsCss, /--mari-suggestion-chips-fade/u);
assert.match(
  globalsCss,
  /mask-image: linear-gradient\(/u,
  "the fade is a mask, never a solid overlay over chat backgrounds",
);

// ── #5743: mobile bookmarks collapse to a compact tab-strip button ──────────
const browserHub = readSource("packages/client/src/components/chat/HomeBrowserHub.tsx");
const browserHubFlat = flatten(browserHub);
assert.match(browserHub, /mobileBookmarksTriggerRef/u);
assert.ok(
  browserHubFlat.includes('aria-label={t("home.browser.bookmarksCompact")}'),
  "the compact trigger is labeled for assistive tech",
);
// The phone shell decides, not the `sm` width: a landscape phone is wider than `sm` and still gets the
// compact button, never the fake URL bar or the full bookmarks bar.
assert.match(browserHub, /const mobileShell = useMatchMedia\(MOBILE_SHELL_MEDIA_QUERY\);/u);
assert.ok(
  browserHubFlat.includes("{showHomeBrowserAddressBar && !mobileShell ? ("),
  "the fake URL bar is desktop-only",
);
// Bookmarks belong to Home alone, on desktop and in the phone shell; no setting brings them to package tabs.
assert.ok(
  browserHubFlat.includes('{mobileShell && activeTab === "home" ? ('),
  "compact trigger: phone shell, Home only",
);
assert.ok(browserHubFlat.includes('{activeTab === "home" && !mobileShell ? ( <nav'), "full bar: desktop, Home only");
assert.ok(browserHubFlat.includes('{mobileShell && mobileBookmarksOpen && activeTab === "home" ? ('));
assert.ok("home.browser.bookmarksCompact" in enJson);

// Tabs that overflow fold into a three-dots menu instead of scrolling. Home has no tab (the top bar has it), the
// open tab stays in the row, and in the legacy header the trigger follows the tablist (which may only contain tabs).
const tabListStart = browserHubFlat.indexOf('data-component="HomeBrowserHub.TabList"');
const legacyTabMenuTrigger = browserHubFlat.indexOf("{!compactAppHeader ? homeTabMenuTrigger : null}");
assert.ok(browserHubFlat.includes('data-component="HomeBrowserHub.TabMenuTrigger"'), "the tab-menu trigger exists");
assert.ok(tabListStart > 0 && legacyTabMenuTrigger > tabListStart, "the legacy folded-tab trigger follows the tablist");
assert.ok(
  browserHubFlat.includes(
    "if (!tabActive && (compactAppHeader ? compactVisibleIds && !compactVisibleIds.has(item.id) : tabsCollapsed)) return null;",
  ),
  "the open package tab stays",
);
assert.ok(
  browserHubFlat.includes('{!compactAppHeader && (!tabsCollapsed || activeTab === "professor") ? ('),
  "Professor folds unless open",
);
assert.ok(
  browserHubFlat.includes("{!compactAppHeader && tabsCollapsed && tabMenuOpen ? ("),
  "the legacy menu only exists while folded",
);
assert.match(globalsCss, /\[data-component="HomeBrowserHub\.TabMenuTrigger"\]/u, "short landscape sizes the trigger");
assert.ok("home.browser.tabMenu" in enJson);

// #5820: the Accept action for held edits must never be captioned as a mere
// suggestion. Users read "Suggestions only. Pick one, or type your own." and
// concluded Mari had silently done nothing, so the safety mechanism's only
// visible surface read as a failure of it.
// The held change is now a "Needs you" card (no chip row, no caption) whose words say
// plainly that nothing is applied yet, and whose buttons send the same Accept / decline replies.
assert.ok(
  mariChatFlat.includes("const heldChangeCard = chipRowAwaitsApproval;"),
  "a held change renders as its card, not as a suggestions row",
);
assert.ok(
  mariChatFlat.includes("onAccept={() => handleSuggestionSelect(MARI_AUTHORIZATION_ACCEPT_CHIP)}") &&
    mariChatFlat.includes("onDecline={() => handleSuggestionSelect(MARI_AUTHORIZATION_DECLINE_CHIP)}"),
  "the card's buttons are the Accept and decline replies",
);
assert.match(
  String(enJson["mari.needsYou.then.held"]),
  /nothing has changed yet/iu,
  "the card states plainly that nothing is applied yet",
);
// Declining is a click, not a composed sentence (the reporter asked for
// "apply or revert" and only apply existed). Both the reload-derived path and
// the LIVE deferral path - where the server pushes the Accept chip itself and
// the store branch is taken - must pair it, so the pin binds both call sites
// rather than the import line, which an earlier version of this pin matched.
assert.equal(
  (mariChatFlat.match(/withHeldChangeDeclineChip\(/gu) ?? []).length,
  2,
  "both the derived and the server-chip paths pair Accept with its decline action",
);
assert.ok(
  mariChatFlat.includes(
    "if (chip.id === MARI_AUTHORIZATION_ACCEPT_CHIP.id || chip.id === MARI_AUTHORIZATION_DECLINE_CHIP.id)",
  ),
  "both authorization chips send immediately instead of filling the composer",
);
// The agent reuses the id "authorization-accept" for an unrelated
// output-limit chip ("Continue the task."), so neither the approval caption
// nor the decline action may key on the id alone.
assert.ok(
  mariChatFlat.includes("const chipRowAwaitsApproval = chipRowChips.some(isMariHeldChangeApprovalChip);"),
  "the caption uses the prompt-aware predicate, not a bare id match",
);
const sharedChips = readSource("packages/shared/src/types/professor-mari-workspace.ts");
assert.ok(
  flatten(sharedChips).includes(
    "return chip.id === MARI_AUTHORIZATION_ACCEPT_CHIP.id && chip.prompt === MARI_AUTHORIZATION_ACCEPT_CHIP.prompt;",
  ),
  "a held-change approval is identified by id AND prompt",
);
assert.match(sharedChips, /Continue the task/u, "the id collision is documented where the predicate lives");

console.log("Mari polish regression passed.");
