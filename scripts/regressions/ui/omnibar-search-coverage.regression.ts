// Ctrl+K search coverage (QC panel 7 p8-04, p8-05, p7-21, p8-13, p2-14): words people type for pages and records
// that exist find them; "archive" is no longer a name for backups; Keyboard shortcuts is one row, not two.
import assert from "node:assert/strict";
import { createSystemCommandDefinitions } from "../../../packages/client/src/lib/command-center-system-commands.js";
import { getOmnibarSettingsDestinations } from "../../../packages/client/src/lib/omnibar-settings.js";
import { searchOmnibar } from "../../../packages/client/src/lib/omnibar-search.js";
import { FEATURE_FINDER_ENTRIES } from "../../../packages/client/src/lib/feature-finder.js";

const commands = createSystemCommandDefinitions({});
const byId = new Map(commands.map((command) => [command.id, command]));

assert.ok(byId.get("persona-library")?.aliases?.includes("change my avatar"), "your avatar lives on your persona");
assert.ok(!byId.get("backups")?.aliases?.includes("archive"), "archive is not a name for backups");
assert.ok(byId.get("backups")?.keywords?.includes("archive"), "but a backup still turns up, lower down");

const destinations = getOmnibarSettingsDestinations();
assert.equal(
  destinations.filter((destination) => /keyboard-shortcuts/u.test(destination.id)).length,
  0,
  "the Keyboard shortcuts command is the only row for the shortcut list",
);
assert.ok(!destinations.some((destination) => destination.aliases.includes("archive")));

const data = {
  commands: [
    {
      id: "recently-deleted",
      title: "Recently deleted",
      aliases: ["recently deleted", "deleted chats", "trash", "bin"],
      action: { kind: "open-library-item", section: "deleted-chats" } as const,
    },
    {
      id: "regex:collapse",
      title: "Collapse Excess Newlines",
      action: { kind: "open-library-item", section: "regex", id: "collapse" } as const,
    },
    {
      id: "background:cliff",
      title: "castle_cliff",
      aliases: ["castle_cliff.jpg"],
      action: { kind: "open-library-item", section: "backgrounds", id: "cliff" } as const,
    },
  ],
  chats: [],
  resources: [],
  connections: [],
};
assert.equal(searchOmnibar("trash", data)[0]?.id, "recently-deleted");
assert.equal(searchOmnibar("collapse", data)[0]?.id, "regex:collapse");
assert.equal(searchOmnibar("castle", data)[0]?.id, "background:cliff");

const background = FEATURE_FINDER_ENTRIES.find((entry) => entry.id === "defaultBackground");
assert.ok(background?.plain.includes("default background"), "default background names the feature that exists");

const themes = FEATURE_FINDER_ENTRIES.find((entry) => entry.id === "themes");
assert.ok(themes?.plain.includes("change the theme"), '"change the theme" finds the Theme settings (p5-06)');
assert.equal(themes?.guide.startsWith("appearance/appearance-settings.md"), true, "not the CSS theme author's guide");

console.log("omnibar-search-coverage: ok");
