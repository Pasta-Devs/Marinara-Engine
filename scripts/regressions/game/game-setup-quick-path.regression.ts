import assert from "node:assert/strict";
import { createRequire } from "node:module";

// Panel p8-03: the game setup page was five phone screens of settings before Party and Goals, and Your persona
// started on None. The page now opens on who's playing with the rest folded under More options, which unfolds by
// itself when one of its fields blocks Start, and Your persona starts like a new Conversation's.
const requireClient = createRequire(new URL("../../../packages/client/package.json", import.meta.url));
const React = requireClient("react");
const { renderToStaticMarkup } = requireClient("react-dom/server");
(globalThis as { React?: unknown }).React = React;
const { SetupMoreOptions } = await import("../../../packages/client/src/components/chat/ChatSetupPage.js");
const { gameSetupStartPersonaId } = await import("../../../packages/client/src/lib/new-chat-persona.js");

const more = (openWhen: boolean) =>
  renderToStaticMarkup(
    React.createElement(
      SetupMoreOptions,
      { summary: "Game, world", openWhen },
      React.createElement("p", null, "folded"),
    ),
  ) as string;
assert.match(more(false), /aria-expanded="false"/u, "More options starts folded");
assert.doesNotMatch(more(false), /folded/u, "its settings are hidden until asked for");
assert.match(more(true), /aria-expanded="true"/u, "it unfolds when one of its fields blocks Start");
assert.match(more(true), /<p>folded<\/p>/u);

const personas = [{ id: "ada" }, { id: "bo" }];
const chats = [
  { personaId: "ada", updatedAt: "2026-11-01" },
  { personaId: "bo", updatedAt: "2026-11-20" },
];
assert.equal(gameSetupStartPersonaId(null, chats, personas), "bo", "the persona used last, not None");
assert.equal(gameSetupStartPersonaId("ada", chats, personas), "ada", "the persona the game was made with wins");
assert.equal(gameSetupStartPersonaId("gone", chats, personas), "bo", "a deleted persona is not kept");
assert.equal(gameSetupStartPersonaId(null, [], [{ id: "only" }]), "only", "else the only persona");
assert.equal(gameSetupStartPersonaId(null, [], personas), null);

console.info("Game setup page: the rest folded until needed, persona pre-filled.");
