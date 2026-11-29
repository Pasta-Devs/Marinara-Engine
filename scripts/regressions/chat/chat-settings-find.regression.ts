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
      const [first] = searchChatSettings("character recollections", roleplaySections, localize);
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
      const [byTitle] = searchChatSettings("memory recall", roleplaySections, localize);
      assert.equal(byTitle?.sectionId, "roleplay-memory-recall");
      assert.equal(byTitle?.setting, undefined);
      const byHelp = searchChatSettings("zymurgy", roleplaySections, localize);
      assert.deepEqual(
        byHelp.map((result) => result.key),
        ["roleplay-memory-recall"],
      );
    },
  },
  {
    name: "every word must match, accents and case aside, and a label that starts with the query comes first",
    run: () => {
      const results = searchChatSettings("TRANSLATE", roleplaySections, localize);
      assert.ok(results.length > 1);
      assert.ok(results[0]!.label.toLowerCase().startsWith("translate"), results[0]!.label);
      assert.deepEqual(searchChatSettings("translate zebra", roleplaySections, localize), []);
      assert.deepEqual(
        searchChatSettings("recolléctions", roleplaySections, localize).map((result) => result.label),
        ["Character recollections"],
      );
    },
  },
  {
    name: "a setting in a card carries the card, and settings of sections this chat lacks stay out",
    run: () => {
      const weather = searchChatSettings("weather versions", roleplaySections, localize);
      assert.equal(weather[0]?.setting?.card, "illustrator");
      assert.deepEqual(weather[0]?.path, ["Agents", "Illustrator"]);
      // Generated Selfies belongs to Conversation's agents, and Game's sequential tasks to Game's.
      assert.deepEqual(searchChatSettings("generated selfies", roleplaySections, localize), []);
      assert.deepEqual(searchChatSettings("one at a time", roleplaySections, localize), []);
      assert.deepEqual(searchChatSettings("", roleplaySections, localize), []);
    },
  },
]);
