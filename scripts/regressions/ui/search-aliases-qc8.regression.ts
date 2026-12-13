// QC panel 8, V-47: the words people typed that found nothing (or the wrong page) in Chat settings' Find a setting
// and in Ctrl+K now lead to the feature: Chat setup, each Roleplay command, Archive, Rename, Peek prompt, narrator,
// repetition and token count.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  CHAT_SETUP_FIND_ID,
  searchChatSettings,
  type ChatSettingsFindSection,
} from "../../../packages/client/src/features/chat-settings/chat-settings-find-catalog.js";
import { matchFeatures } from "../../../packages/client/src/lib/feature-finder.js";
import { searchSettings } from "../../../packages/client/src/lib/settings-registry.js";

const en = JSON.parse(
  readFileSync(new URL("../../../packages/client/src/localization/locales/en.json", import.meta.url), "utf8"),
) as Record<string, string>;
const localize = (key: string) => en[key] ?? key;
const sections: ChatSettingsFindSection[] = [
  { id: "connection", title: en["ui.chatSettings.connectionsection.connection"]! },
  { id: "roleplay-agents", title: en["navigation.topbar.agents"]! },
];

// Each Roleplay command by its own name, inside the Commands card, shown once Commands is on.
for (const [query, key] of [
  ["whisper", "whisper"],
  ["interruptions", "interrupt"],
  ["html artifacts", "html"],
  ["personal notes", "notes"],
] as const) {
  const result = searchChatSettings(query, sections, localize, { mode: "roleplay" })[0];
  assert.equal(result?.label, en[`roleplay.commands.${key}.label`], `"${query}" finds the command`);
  assert.equal(result?.setting?.card, "roleplay-commands");
  assert.equal(result?.setting?.shownBy, en["roleplay.commands.title"]);
  assert.deepEqual(result?.path, [en["navigation.topbar.agents"], en["roleplay.commands.title"]]);
  assert.equal(
    searchChatSettings(query, sections, localize, { mode: "conversation" }).length,
    0,
    "not offered outside Roleplay",
  );
}

// Chat setup: offered where Chat settings shows the picker, by its name and the words people use for it.
for (const query of ["chat setup", "profile", "reuse", "template"]) {
  const result = searchChatSettings(query, sections, localize, { mode: "roleplay", chatSetup: true })[0];
  assert.equal(result?.sectionId, CHAT_SETUP_FIND_ID, `"${query}" finds Chat setup`);
  assert.deepEqual(result?.path, [en["chat.settingsProfile.builder.edit"]], "and says it is under Edit");
}
assert.equal(
  searchChatSettings("chat setup", sections, localize, { mode: "roleplay" }).length,
  0,
  "not offered where there is no picker",
);

// Ctrl+K feature rows.
const first = (query: string) => matchFeatures(query)[0]?.feature.id;
const expected: [string, string][] = [
  ["reuse settings", "settingsProfiles"],
  ["chat template", "settingsProfiles"],
  ["whisper", "whisper"],
  ["interruptions", "interruptions"],
  ["html artifacts", "htmlArtifacts"],
  ["personal notes", "personalNotes"],
  ["archive", "archivedChats"],
  ["hide chat", "archivedChats"],
  ["rename chat", "renameChat"],
  ["what the AI was sent", "peekPrompt"],
  ["what was sent", "peekPrompt"],
  ["narrator", "groupChats"],
  ["repeating", "generationParameters"],
  ["repetition", "generationParameters"],
];
for (const [query, id] of expected) assert.equal(first(query), id, `"${query}" -> ${id}`);
for (const entry of ["archivedChats", "renameChat", "whisper", "interruptions", "htmlArtifacts", "personalNotes"]) {
  assert.ok(en[`featureFinder.${entry}.name`] && en[`featureFinder.${entry}.summary`], `${entry} has its text`);
}

// "token count" finds both token settings.
const t = (_key: string, fallback: string) => fallback;
const tokenRows = searchSettings("token count", (text) => text, t).flatMap((result) =>
  result.type === "control" ? [result.control.id] : [],
);
assert.ok(tokenRows.includes("show-token-usage"));
assert.ok(tokenRows.includes("show-context-usage"));

console.log("search-aliases-qc8: ok");
