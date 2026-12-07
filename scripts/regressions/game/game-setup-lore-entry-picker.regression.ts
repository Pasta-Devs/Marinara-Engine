import assert from "node:assert/strict";
import { createRequire } from "node:module";

// Panel p8-03: in New Game > Lorebooks the entry picker said "Search lorebooks…" like the attach list above it,
// ticking an entry moved its book to the top of the list (the row jumped away under the thumb) and added a row of
// picks above the list (pushing it down). The books now keep library order, each says how many of its entries are
// picked, a count that is always there sits above the list, and the picks are listed under it.
const requireClient = createRequire(new URL("../../../packages/client/package.json", import.meta.url));
const React = requireClient("react");
const { renderToStaticMarkup } = requireClient("react-dom/server");
const { QueryClient, QueryClientProvider } =
  await import("../../../packages/client/node_modules/@tanstack/react-query/build/modern/index.js");
(globalThis as { React?: unknown }).React = React;
const { GameSetupLoreEntryPicker } =
  await import("../../../packages/client/src/components/game/GameSetupLoreEntryPicker.js");

const books = [
  { id: "a", name: "Alpha Book" },
  { id: "b", name: "Beta Book" },
  { id: "c", name: "Gamma Book" },
];
const picked = { id: "e1", lorebookId: "c", name: "The lighthouse", enabled: true, constant: false, order: 0 };

const render = (selectedEntries: (typeof picked)[]) =>
  renderToStaticMarkup(
    React.createElement(
      QueryClientProvider,
      { client: new QueryClient() },
      React.createElement(GameSetupLoreEntryPicker, {
        books,
        selectedEntries,
        isUsable: () => true,
        disabled: false,
        onPick() {},
        onUnpick() {},
      }),
    ),
  ) as string;

const none = render([]);
const one = render([picked]);
const order = (html: string) => ["Alpha Book", "Beta Book", "Gamma Book"].map((name) => html.indexOf(name));

for (const html of [none, one]) {
  const [alpha, beta, gamma] = order(html);
  assert.ok(alpha >= 0 && alpha < beta && beta < gamma, "books stay in library order, picked or not");
  assert.match(html, /placeholder="game\.setupLore\.searchEntries"/u, "the search says it finds entries");
  assert.match(html, /role="status"[^>]*>game\.setupLore\.picked</u, "the picked count is above the list");
}
assert.ok(
  none.indexOf("game.setupLore.picked") === one.indexOf("game.setupLore.picked"),
  "the first pick adds nothing above the list, so the rows under the finger do not move",
);
assert.ok(
  one.indexOf("The lighthouse") > one.indexOf("Gamma Book"),
  "the picks are listed under the books, not above them",
);
assert.match(one, /game\.setupLore\.bookPicked/u, "the picked book says how many of its entries are picked");

console.info("Game setup lore entry picker: stable order, picked count, entry search wording.");
