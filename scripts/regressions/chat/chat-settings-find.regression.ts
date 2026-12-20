// #9955: Chat Settings search. It finds sections by their title or help, and the settings inside them (nested ones
// too) from the catalog, best match first, only for the sections the open chat shows. Every catalog key must exist
// in the English catalog, or a result would show a raw key. The jump, Quick Access and the pin buttons are covered in
// e2e/chat-settings-find.e2e.ts.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  CHAT_SETTINGS_CATALOG,
  searchChatSettings,
  type ChatSettingsFindSection,
} from "../../../packages/client/src/features/chat-settings/chat-settings-find-catalog.js";
import { runNamedCases } from "../fixtures/named-cases.js";

const en = JSON.parse(
  readFileSync(new URL("../../../packages/client/src/localization/locales/en.json", import.meta.url), "utf8"),
) as Record<string, string>;
const localize = (key: string) => en[key] ?? key;

const roleplay = { mode: "roleplay" } as const;
const roleplaySections: ChatSettingsFindSection[] = [
  { id: "connection", title: en["ui.chatSettings.connectionsection.connection"]! },
  { id: "roleplay-memory-recall", title: en["ui.chat.chatsettingsdrawer.memoryRecall"]!, help: "Explains zymurgy" },
  { id: "roleplay-agents", title: en["navigation.topbar.agents"]! },
  { id: "translation", title: en["ui.chatSettings.translationsection.translation"]! },
];

await runNamedCases([
  {
    name: "every catalog key is in the English catalog",
    run: () => {
      const missing = CHAT_SETTINGS_CATALOG.flatMap((entry) =>
        [entry.label, entry.description, entry.cardTitle, entry.shownBy].filter(
          (key): key is string => !!key && !(key in en),
        ),
      );
      assert.deepEqual(missing, []);
    },
  },
  {
    name: "a nested setting is found by its own words, with its section path and the switch that shows it",
    run: () => {
      const [first] = searchChatSettings("character recollections", roleplaySections, localize, roleplay);
      assert.ok(first);
      assert.equal(first.label, "Character recollections");
      assert.equal(first.sectionId, "roleplay-memory-recall");
      assert.deepEqual(first.path, ["Memory Recall"]);
      assert.equal(first.setting?.shownBy, "Advanced Memory Recall");
    },
  },
  {
    name: "a section is found by its title or its help, and a section result has no setting",
    run: () => {
      const [byTitle] = searchChatSettings("memory recall", roleplaySections, localize, roleplay);
      assert.equal(byTitle?.sectionId, "roleplay-memory-recall");
      assert.equal(byTitle?.setting, undefined);
      const byHelp = searchChatSettings("zymurgy", roleplaySections, localize, roleplay);
      assert.deepEqual(
        byHelp.map((result) => result.key),
        ["roleplay-memory-recall"],
      );
    },
  },
  {
    name: "every word must match, accents and case aside, and a label that starts with the query comes first",
    run: () => {
      const results = searchChatSettings("TRANSLATE", roleplaySections, localize, roleplay);
      assert.ok(results.length > 1);
      assert.ok(results[0]!.label.toLowerCase().startsWith("translate"), results[0]!.label);
      assert.deepEqual(searchChatSettings("translate zebra", roleplaySections, localize, roleplay), []);
      assert.deepEqual(
        searchChatSettings("recolléctions", roleplaySections, localize, roleplay).map((result) => result.label),
        ["Character recollections"],
      );
    },
  },
  {
    name: "a setting in a card carries the card, and settings of sections this chat lacks stay out",
    run: () => {
      const weather = searchChatSettings("weather versions", roleplaySections, localize, roleplay);
      assert.equal(weather[0]?.setting?.card, "illustrator");
      assert.deepEqual(weather[0]?.path, ["Agents", "Illustrator"]);
      // Generated Selfies belongs to Conversation's agents, and Game's sequential tasks to Game's.
      assert.deepEqual(searchChatSettings("generated selfies", roleplaySections, localize, roleplay), []);
      assert.deepEqual(searchChatSettings("one at a time", roleplaySections, localize, roleplay), []);
      assert.deepEqual(searchChatSettings("", roleplaySections, localize, roleplay), []);
    },
  },
  {
    name: "a row for a section every mode has shows only in the modes that show it, and Lite drops what it never shows",
    run: () => {
      const functionCalling = [{ id: "function-calling", title: "Function Calling" }];
      const dice = (mode: "roleplay" | "game") =>
        searchChatSettings("dice", functionCalling, localize, { mode }).map((result) => result.label);
      // Enable Tool Use is in every mode (its description mentions dice rolls); the dice switches are Game's.
      assert.deepEqual(dice("roleplay"), ["Enable Tool Use"]);
      assert.ok(dice("game").includes("Narrate dice outcomes immediately"), dice("game").join(", "));
      const memory = (mode: "conversation" | "game") =>
        searchChatSettings("advanced memory", [{ id: `${mode}-memory-recall`, title: "Memory Recall" }], localize, {
          mode,
        }).map((result) => result.label);
      assert.deepEqual(memory("conversation"), []);
      assert.ok(memory("game").includes("Advanced Memory Recall"));
      // Character recollections is Roleplay's alone; Game's Memory Recall never shows it.
      assert.deepEqual(memory("game").includes("Character recollections"), false);
      const summaries = [{ id: "conversation-automatic-summarization", title: "Automatic Summarization" }];
      const semantic = (lite: boolean) =>
        searchChatSettings("semantic", summaries, localize, { mode: "conversation", lite }).length;
      assert.equal(semantic(false), 1);
      assert.equal(semantic(true), 0);
      // Roleplay-only rows stay out of Conversation's sections of the same kind.
      assert.deepEqual(
        searchChatSettings("color persona", [{ id: "conversation-persona", title: "Persona" }], localize, {
          mode: "conversation",
        }),
        [],
      );
    },
  },
  {
    name: "a Conversation's link settings are found under the names they have for the linked chat's mode",
    run: () => {
      const connected = [{ id: "conversation-connected-chats", title: "Connected Chats" }];
      const find = (query: string, linkedGame: boolean) =>
        searchChatSettings(query, connected, localize, { mode: "conversation", linkedGame }).map(
          (result) => result.label,
        );
      assert.deepEqual(find("time together", false), ["Time together"]);
      assert.deepEqual(find("time together", true), ["Time together"]);
      // Same name, but the description says which chat it counts.
      assert.deepEqual(find("time in the roleplay", false), ["Time together"]);
      assert.deepEqual(find("time in the roleplay", true), []);
      assert.deepEqual(find("time in the game", true), ["Time together"]);
      assert.deepEqual(find("time in the game", false), []);
      // The choice is for a Roleplay link only.
      assert.deepEqual(find("part of the story", false), ["Part of the story"]);
      assert.deepEqual(find("part of the story", true), []);
    },
  },
]);
