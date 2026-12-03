import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";

// Panel 4 #49, the smaller character editor points.
const requireClient = createRequire(new URL("../../../packages/client/package.json", import.meta.url));
const React = requireClient("react") as typeof import("react");
const { renderToStaticMarkup } = requireClient("react-dom/server") as typeof import("react-dom/server");
(globalThis as { React?: unknown }).React = React;
const { QueryClient, QueryClientProvider } =
  (await import("../../../packages/client/node_modules/@tanstack/react-query/build/modern/index.js")) as typeof import("@tanstack/react-query");
const { cardVersionRowLines, COMPARE_CHANGES_ONLY_BY_DEFAULT, formatCardVersionTimestamp, showsComparedField } =
  await import("../../../packages/client/src/lib/card-version-history.js");
const { getActiveAgentMenuDescription } =
  await import("../../../packages/client/src/features/chat-settings/agents/agent-menu-description.js");
const { CardFieldAlternatives } =
  await import("../../../packages/client/src/components/characters/CardFieldAlternatives.js");

const en = JSON.parse(
  readFileSync(new URL("../../../packages/client/src/localization/locales/en.json", import.meta.url), "utf8"),
) as Record<string, string>;
const t = ((key: string) => key) as never;

// A saved revision is named by its date (two can share "Card v1.1"), with what it is on the line under it; the current
// card keeps its title.
const createdAt = "2026-03-04T05:06:07.000Z";
const date = formatCardVersionTimestamp(createdAt);
assert.deepEqual(cardVersionRowLines({ isCurrent: false, revision: 3, version: "1.1", createdAt }, t), {
  main: date,
  detail: "ui.cardversionhistory.revisionWithCardVersion",
});
assert.deepEqual(cardVersionRowLines({ isCurrent: true, revision: 4, version: "1.1", createdAt }, t), {
  main: "ui.cardversionhistory.currentRevisionWithCardVersion",
  detail: date,
});

// The compare window shows only the changed fields by default; Changes only off adds the unchanged ones with text.
assert.equal(COMPARE_CHANGES_ONLY_BY_DEFAULT, true, "Changes only is on by default");
assert.equal(showsComparedField("new", "old", true), true);
assert.equal(showsComparedField("same", "same", true), false);
assert.equal(showsComparedField("same", "same", false), true);
assert.equal(showsComparedField("", "", false), false, "an empty field stays out either way");

// Inside Chat settings, an installed agent's "Add the Agent in Chat Settings → …" hint is cut whatever its case.
assert.equal(
  getActiveAgentMenuDescription("Draws scenes. Add the Agent in Chat Settings → Agents → Illustrator."),
  "Draws scenes.",
  "the setup hint is matched case-blind",
);
assert.equal(getActiveAgentMenuDescription("Draws scenes."), "Draws scenes.");

// Headings: an alternative field's name is an h3 under the section's h2.
const alternatives = renderToStaticMarkup(
  React.createElement(
    QueryClientProvider,
    { client: new QueryClient() },
    React.createElement(CardFieldAlternatives, {
      kind: "character",
      entityId: null,
      field: "description",
      label: "Description",
      card: { description: "A cartographer." } as never,
      alternatives: [{ id: "a1", field: "description", value: "A sailor.", chatIds: [] }],
      onChange: () => {},
    }),
  ),
);
assert.match(alternatives, /<h3\b/u);
assert.doesNotMatch(alternatives, /<h4\b/u);

assert.equal(en["ui.characters.characterversionhistorypanel.changesOnly"], "Changes only");
assert.equal(en["ui.overhaul.editorrail.label"], "Card summary");
console.log("character editor details: OK");
