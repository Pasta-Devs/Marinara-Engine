// Specs in which no test checks anything a phone changes. The two mobile projects in playwright.config.ts skip
// these files, so only desktop Chromium runs them. A single test in another spec ends its title with
// @desktop-only instead. CONTRIBUTING.md (Validation) says when a spec may be listed here and when it must not be.
export const desktopOnlySpecs = [
  "bot-browser-pygmalion-login.e2e.ts",
  "card-tag-search.e2e.ts",
  "chat-diagnose-mari.e2e.ts",
  "connection-account-cleanup.e2e.ts",
  "game-inventory-later-turn.e2e.ts",
  "game-map-places.e2e.ts",
  "game-overworld-sites.e2e.ts",
  "game-rolled-turn-buys.e2e.ts",
  "game-ruleset-ammo.e2e.ts",
  "game-ruleset-armor.e2e.ts",
  "game-ruleset-check-effects.e2e.ts",
  "game-ruleset-classic-items.e2e.ts",
  "game-ruleset-item-charges.e2e.ts",
  "game-ruleset-item-gate.e2e.ts",
  "game-ruleset-item-use.e2e.ts",
  "game-ruleset-starting-gear.e2e.ts",
  "game-ruleset-weapon-modes.e2e.ts",
  "game-tool-outcomes.e2e.ts",
  "game-turn-macros.e2e.ts",
  "game-world-places.e2e.ts",
  "game-world-story.e2e.ts",
  "impersonate-draft.e2e.ts",
  "mari-decision-authoring.e2e.ts",
  "semantic-recall-controls.e2e.ts",
];
