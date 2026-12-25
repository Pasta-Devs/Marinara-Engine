// Settings search, QC panel 8 (V-03, V-46): every feature switch is found by its own name and lands on its own row,
// Weighted Shuffle is reachable, "recover deleted" finds the Data settings, and the Advanced tab no longer promises
// backups.
import assert from "node:assert/strict";
import { FEATURE_SWITCH_DEFAULTS, type FeatureSwitchName } from "../../../packages/shared/src/index.js";
import { FEATURE_SWITCH_CONTROL_IDS } from "../../../packages/client/src/components/panels/settings/FeatureSwitchesSettings.js";
import {
  SETTINGS_SEARCHABLE_CONTROLS,
  SETTINGS_TABS,
  searchSettings,
} from "../../../packages/client/src/lib/settings-registry.js";
import { getOmnibarSettingsDestinations } from "../../../packages/client/src/lib/omnibar-settings.js";
import { jumpLandsOnSection } from "../../../packages/client/src/components/overhaul/settings-tabs.js";

const localize = (text: string) => text;
const t = (_key: string, fallback: string) => fallback;
const firstControl = (query: string) =>
  searchSettings(query, localize, t).find((result) => result.type === "control")?.control;

// Each switch has a search row with the anchor id its row renders, so a jump lands on that switch.
const switchNames = Object.keys(FEATURE_SWITCH_DEFAULTS) as FeatureSwitchName[];
for (const name of switchNames) {
  const id = FEATURE_SWITCH_CONTROL_IDS[name];
  assert.ok(id, `${name} has an anchor id`);
  assert.ok(
    SETTINGS_SEARCHABLE_CONTROLS.some((control) => control.id === id),
    `${name} has its own Settings search row`,
  );
}
assert.equal(new Set(Object.values(FEATURE_SWITCH_CONTROL_IDS)).size, switchNames.length, "one anchor per switch");

assert.equal(firstControl("weighted")?.id, "weighted-shuffle");
assert.equal(firstControl("weighted")?.sectionId, "request-timeouts");
assert.equal(firstControl("retry")?.id, "provider-retry");
assert.equal(firstControl("retry")?.sectionId, "request-timeouts", "retry no longer lands on the lorebook switches");
assert.equal(firstControl("vectors")?.sectionId, "features");

for (const query of ["phone", "tablet", "qr", "QR code", "address"]) {
  assert.ok(
    searchSettings(query, localize, t).some(
      (result) => result.type === "section" && result.section.id === "access-status",
    ),
    `${query} finds the address and QR code in Access`,
  );
}

const recover = searchSettings("recover deleted", localize, t).flatMap((result) =>
  result.type === "control" ? [result.control.id] : [],
);
assert.ok(recover.includes("recover-deleted-messages"), "recover deleted finds the message switch");
assert.ok(recover.includes("recently-deleted"), "and Recently deleted");

// Ctrl+K: the switch rows are there; Recently deleted is one row, its own command, not a second settings row.
const destinations = getOmnibarSettingsDestinations();
assert.ok(destinations.some((destination) => destination.controlId === "weighted-shuffle"));
assert.ok(!destinations.some((destination) => destination.controlId === "recently-deleted"));
const featuresSection = destinations.find(
  (destination) => destination.sectionId === "features" && !destination.controlId,
);
assert.ok(!featuresSection?.aliases.includes("provider retry"), "the lorebook switches are not called provider retry");

const advanced = SETTINGS_TABS.find((tab) => tab.id === "advanced");
assert.ok(advanced && !/backup/iu.test(advanced.description), "the Advanced tab does not promise backups");
assert.ok(advanced && !advanced.aliases.includes("backup"));

// V-49: "text size" finds the app-wide Display size first, and a jump keeps the section's title in view while the
// setting still fits under it.
const textSize = searchSettings("text size", localize, t).flatMap((result) =>
  result.type === "control" ? [result.control.id] : [],
);
assert.ok(textSize.includes("display-size"), "text size finds Display size");
assert.ok(textSize.indexOf("display-size") < textSize.indexOf("chat-font-size"), "before Chat font size");
assert.equal(jumpLandsOnSection(420, 40, 700), true, "Chat font size, 420px down a 700px view: the title shows");
assert.equal(jumpLandsOnSection(900, 40, 700), false, "a setting far down its section lands on itself");
assert.equal(jumpLandsOnSection(100, 900, 700), true, "near the top of a tall section: the title");

// O-06: the data folder line under Backup & restore is findable by the words people use.
for (const query of ["data folder", "DATA_DIR", "where is my data"]) {
  assert.equal(firstControl(query)?.id, "data-folder", query);
}

console.log("settings-search-qc8: ok");
