// #9955: Chat Settings search. It finds sections by their title or help, and the settings inside them (nested ones
// too) from the catalog, best match first, only for the sections the open chat shows. Every catalog key must exist
// in the English catalog, or a result would show a raw key.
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
    // Owner call 16: the Usage section answers "tokens", "cost" and "usage" from its title and help.
    name: "Usage is found by tokens, cost and usage",
    run: () => {
      const sections = [
        ...roleplaySections,
        { id: "roleplay-usage", title: en["chat.settings.usage"]!, help: en["chat.settings.usageHelp"] },
      ];
      for (const query of ["tokens", "cost", "usage", "cached"]) {
        assert.equal(
          searchChatSettings(query, sections, localize, roleplay)[0]?.sectionId,
          "roleplay-usage",
          `"${query}" finds Usage`,
        );
      }
    },
  },
  {
    name: "every catalog key is in the English catalog",
    run: () => {
      const missing = CHAT_SETTINGS_CATALOG.flatMap((entry) =>
        [entry.label, entry.description, entry.cardTitle, entry.shownBy, entry.keywords].filter(
          (key): key is string => !!key && !(key in en),
        ),
      );
      assert.deepEqual(missing, []);
    },
  },
  {
    // H1: the Tracker panel switch has no section of its own; Find a setting (and Ctrl+K, which searches the same
    // catalog) lands on its row under Agents › Trackers Control, and names Enable agents as the switch that shows it.
    name: "the Tracker panel switch is found by its name and by the words people type for it",
    run: () => {
      for (const query of ["tracker panel", "trackers", "hud", "dice"]) {
        const found = searchChatSettings(query, roleplaySections, localize, roleplay).find(
          (result) => result.label === en["ui.panels.trackerpanelappearancedrawer.trackerPanel"],
        );
        assert.ok(found, `"${query}" finds the Tracker panel switch`);
        assert.equal(found.sectionId, "roleplay-agents");
        assert.equal(found.setting?.card, "trackers-control");
        assert.equal(found.setting?.shownBy, en["ui.chat.chatsettingsdrawer.enableAgents"]);
      }
      assert.equal(
        searchChatSettings("tracker panel", roleplaySections, localize, roleplay)[0]?.label,
        "Tracker panel",
      );
    },
  },
  {
    // QC Dec 8 p10-08: the Illustrator card's switches.
    name: "the Illustrator's Attach card appearance and Send avatar references are found inside its card",
    run: () => {
      for (const [query, label] of [
        ["attach card", "Attach card appearance"],
        ["avatar references", "Send avatar references"],
      ] as const) {
        const found = searchChatSettings(query, roleplaySections, localize, roleplay).find(
          (result) => result.label === label,
        );
        assert.ok(found, `"${query}" finds ${label}`);
        assert.equal(found.setting?.card, "illustrator");
      }
    },
  },
  {
    name: "the generation fields are found by their names and the words people type for them",
    run: () => {
      const advanced: ChatSettingsFindSection[] = [
        { id: "advanced-parameters", title: en["ui.chatSettings.advancedparameterssection.advancedParameters"]! },
      ];
      const first = (query: string) => searchChatSettings(query, advanced, localize, roleplay)[0]?.label;
      assert.equal(first("temperature"), "Temperature");
      assert.equal(first("max tokens"), "Max Output Tokens");
      assert.equal(first("stop"), "Stop sequences");
      assert.equal(first("context size"), "Limit context messages");
      assert.ok(searchChatSettings("samplers", advanced, localize, roleplay).length > 1);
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
      // Memory: Off / Simple / Advanced (p2-02): it shows under Advanced.
      assert.equal(first.setting?.shownBy, "Advanced");
    },
  },
  {
    name: "the stock preset's story choices are found by their plain names, inside Story choices (p2-03)",
    run: () => {
      const preset = [{ id: "prompt-preset", title: en["ui.chatSettings.conversationpromptsection.promptPreset"]! }];
      for (const query of ["length", "reply length", "short"]) {
        const [first] = searchChatSettings(query, preset, localize, roleplay);
        assert.equal(first?.label, "Reply length", `"${query}" finds Reply length`);
        assert.equal(first?.setting?.card, "story-choices");
        assert.deepEqual(first?.path, [preset[0]!.title, "Story choices"]);
      }
      // Story choices are Roleplay's alone.
      assert.deepEqual(searchChatSettings("reply length", preset, localize, { mode: "conversation" }), []);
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
      const functionCalling = [{ id: "function-calling", title: "Function calling" }];
      const dice = (mode: "roleplay" | "game") =>
        searchChatSettings("dice", functionCalling, localize, { mode }).map((result) => result.label);
      // "Let the model use tools" is in every mode (its description mentions dice rolls); the dice switches are Game's.
      assert.deepEqual(dice("roleplay"), ["Let the model use tools"]);
      assert.ok(dice("game").includes("Narrate dice outcomes immediately"), dice("game").join(", "));
      const memory = (mode: "conversation" | "game") =>
        searchChatSettings("advanced memory", [{ id: `${mode}-memory-recall`, title: "Memory Recall" }], localize, {
          mode,
        }).map((result) => result.label);
      assert.deepEqual(memory("conversation"), []);
      assert.ok(memory("game").includes("Memory"), "the old name finds the Memory choice");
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
