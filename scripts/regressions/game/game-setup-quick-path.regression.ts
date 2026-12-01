import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Panel p8-03: the game setup page was five phone screens of settings before Party and Goals, and Your persona
// started on None. The page now opens on who's playing (persona, party, goal, model) with the rest folded.
const source = readFileSync(
  new URL("../../../packages/client/src/components/game/GameSetupWizard.tsx", import.meta.url),
  "utf8",
).replace(/\r\n?/gu, "\n");
const page = readFileSync(new URL("../../../packages/client/src/components/chat/ChatSetupPage.tsx", import.meta.url), "utf8");

const quick = /const renderPageQuick = \(\) => \(([\s\S]*?)\n  \);\n/u.exec(source)?.[1] ?? "";
assert.ok(quick, "the page has a quick part");
for (const [what, pattern] of [
  ["persona", /chat\.setupPage\.yourPersona/u],
  ["party members", /game\.setupPage\.partyMembers/u],
  ["goals", /\$\{activeChatId\}:goals/u],
  ["Game Master model", /\$\{activeChatId\}:gm-model/u],
] as const) {
  assert.match(quick, pattern, `the quick part holds ${what}`);
}
assert.match(
  source,
  /\{renderPageQuick\(\)\}\s*\{\/\*[^*]*\*\/\}\s*<SetupMoreOptions summary=\{localizeUi\("game\.setupPage\.more"\)\} openWhen=\{foldedFieldNeedsFix\}>[\s\S]*?\{renderPageGame\(\)\}\s*\{renderPageWorld\(\)\}\s*\{renderPageParty\(\)\}/u,
  "game, world and Game Master settings sit under More options on the same page",
);
assert.match(page, /if \(openWhen\) setOpen\(true\);/u, "More options unfolds when one of its fields blocks Start");
assert.match(
  source,
  /: defaultNewChatPersonaId\(allChats, personas\);\s*if \(startPersona\) setPersonaId\(\(current\) => current \?\? startPersona\);/u,
  "Your persona starts like a new Conversation's, not on None",
);

console.info("Game setup page: quick path first, the rest folded, persona pre-filled.");
