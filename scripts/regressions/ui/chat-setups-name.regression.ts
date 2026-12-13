// "Settings profiles" are now called "Chat setups" (owner call). Search finds the page by its new name and still by
// the old one, the feature finder answers both, and the English names people see say "chat setup".
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createSystemCommandDefinitions } from "../../../packages/client/src/lib/command-center-system-commands.js";
import { searchOmnibar } from "../../../packages/client/src/lib/omnibar-search.js";
import { matchFeatures } from "../../../packages/client/src/lib/feature-finder.js";
import { LIBRARY_SECTIONS } from "../../../packages/client/src/components/overhaul/library-navigation.js";

const commands = createSystemCommandDefinitions({});
const top = (query: string) =>
  searchOmnibar(query, { commands, chats: [], resources: [], connections: [], askProfessorTitle: "Ask" })[0]?.id;

for (const query of ["chat setups", "chat setup", "settings profiles", "settings profile"]) {
  assert.equal(top(query), "library-section:profiles", `"${query}" opens Library > Chat setups`);
}

for (const query of ["chat setups", "settings profiles", "profiles"]) {
  assert.equal(matchFeatures(query)[0]?.feature.id, "settingsProfiles", `the feature finder answers "${query}"`);
}
assert.equal(matchFeatures("chat setups")[0]?.feature.name, "Chat setups");

const row = LIBRARY_SECTIONS.find((section: { id: string }) => section.id === "profiles");
assert.equal(row?.label, "Chat setups", "the Library row");

// The English the app shows: the names changed, and none of this feature's strings says "settings profile" any more.
const en = JSON.parse(
  readFileSync(new URL("../../../packages/client/src/localization/locales/en.json", import.meta.url), "utf8"),
) as Record<string, unknown>;
assert.equal(en["featureFinder.settingsProfiles.name"], "Chat setups");
assert.equal(en["ui.overhaul.ovchatsettingseditor.settingsProfile"], "Chat setup");
assert.equal(en["chat.settingsProfile.wizard.action"], "Use a chat setup");
assert.equal(
  en["chat.settingsProfile.builder.summaryHelp"],
  "Change these in Chat settings, then use Save into chat setup.",
);
const featureKeys = Object.keys(en).filter((key) =>
  /^(chat\.settingsProfile\.|ui\.panels\.profilessection\.|ui\.overhaul\.profiles\.|featureFinder\.settingsProfiles\.)/u.test(
    key,
  ),
);
assert.ok(featureKeys.length > 50);
for (const key of featureKeys)
  assert.doesNotMatch(String(en[key]), /\bprofiles?\b/iu, `${key} still says profile: ${en[key]}`);
for (const [key, value] of Object.entries(en)) {
  // Old release notes may name it, and hidden search keywords keep the old name so it still finds the page.
  if (typeof value !== "string" || key.startsWith("ui.modals.whatsnewmodal.") || key.includes(".keywords.")) continue;
  assert.doesNotMatch(value, /\bsettings profiles?\b/iu, `${key} still says settings profile`);
}

console.log("chat-setups-name: ok");
