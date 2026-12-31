import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { findMissingGameSetupFields } from "../../../packages/shared/src/utils/game-setup-required.js";

const requireClient = createRequire(new URL("../../../packages/client/package.json", import.meta.url));
// The dialog draws into the page through a portal; here it is drawn in place. Set before any client file is loaded:
// a file that imports react-dom earlier would keep the real one.
requireClient("react-dom").createPortal = (children: unknown) => children;

// Phone panel p8-09: the repair dialog said "JSON is valid." above `{}` while the server rejected it for missing
// fields. Both now use one list of required setup fields.
assert.deepEqual(findMissingGameSetupFields({}), ["storyArc", "worldOverview", "plotTwists", "startingNpcs"]);
assert.deepEqual(findMissingGameSetupFields(null), ["storyArc", "worldOverview", "plotTwists", "startingNpcs"]);
assert.deepEqual(
  findMissingGameSetupFields({
    storyArc: "arc",
    worldOverview: "world",
    plotTwists: ["twist"],
    startingNpcs: [{ name: "Ada" }, { name: " " }],
  }),
  ["startingNpcs[1].name"],
);
assert.deepEqual(
  findMissingGameSetupFields({ storyArc: "a", worldOverview: "w", plotTwists: ["t"], startingNpcs: [{ name: "Ada" }] }),
  [],
);

// The repair dialog's own check names what is missing instead of "JSON is valid".
const { validateJson } = await import("../../../packages/client/src/components/game/game-json-check.js");
assert.deepEqual(validateJson("```json\n{}\n```", "game_setup"), {
  valid: false,
  parsed: {},
  missing: ["storyArc", "worldOverview", "plotTwists", "startingNpcs"],
});
assert.equal(validateJson("{}").valid, true, "other repairs only need JSON that parses");
assert.equal(validateJson("{ nope", "game_setup").valid, false);
const en = JSON.parse(
  readFileSync(new URL("../../../packages/client/src/localization/locales/en.json", import.meta.url), "utf8"),
) as Record<string, string>;
assert.match(
  en["ui.game.gamejsonrepairmodal.missingFields"] ?? "",
  /\{\{fields\}\}/u,
  "the dialog names the missing ones",
);
// The server rejects the same payload with the same list.
const { validateGameSetupPayload } = await import("../../../packages/server/src/services/game/game-setup-blueprint.js");
assert.match(validateGameSetupPayload({ storyArc: "a" }) ?? "", /missing: worldOverview, plotTwists, startingNpcs\./u);
assert.equal(
  validateGameSetupPayload({ storyArc: "a", worldOverview: "w", plotTwists: ["t"], startingNpcs: [{ name: "Ada" }] }),
  null,
);

console.info("Game setup repair: the dialog and the server agree on the required fields.");

// Panel 4, #13: typed on an iPhone or iPad, Smart Punctuation curls the quotes, and the JSON never parsed.
{
  const { straightenQuotes, describeMissingSetupField, jsonRepairTitleKey } =
    await import("../../../packages/client/src/components/game/game-json-check.js");
  assert.equal(straightenQuotes("{\u201CstoryArc\u201D: \u201Cx\u2019s\u201D}"), '{"storyArc": "x\'s"}');
  assert.deepEqual(validateJson("{\u201CstoryArc\u201D: \u201Cx\u201D}", "game_setup"), {
    valid: false,
    parsed: { storyArc: "x" },
    missing: ["worldOverview", "plotTwists", "startingNpcs"],
  });
  // The dialog names the fields in words and says what failed, not "Repair Game Setup JSON".
  for (const field of ["storyArc", "worldOverview", "plotTwists", "startingNpcs", "startingNpcs[1].name"]) {
    const described = describeMissingSetupField(field);
    assert.ok(described.key && en[described.key], `${field} has words`);
    assert.ok(!/[A-Z\[]/.test(en[described.key!]!), `${field} reads as words`);
  }
  assert.deepEqual(describeMissingSetupField("startingNpcs[1].name"), {
    key: "game.setup.repair.field.startingNpcName",
    index: 2,
  });
  assert.deepEqual(describeMissingSetupField("somethingNew"), { key: null, raw: "somethingNew" });
  assert.equal(en[jsonRepairTitleKey("game_setup")!], "The game couldn't be set up");
  assert.ok(en[jsonRepairTitleKey("session_conclusion")!], "other repairs have a plain title");
  assert.doesNotMatch(en["ui.game.gamejsonrepairmodal.missingFields"] ?? "", /JSON/u);
  const { repairApplyBody } = await import("../../../packages/client/src/components/game/game-json-check.js");
  assert.deepEqual(
    repairApplyBody({ chatId: "c1" }, "{\u201CstoryArc\u201D: 1}"),
    { chatId: "c1", rawJson: '{"storyArc": 1}' },
    "apply sends the straightened reply",
  );

  // The dialog's editor: no autocorrect, and the line numbers fold away on a phone.
  const React = requireClient("react");
  const { renderToStaticMarkup } = requireClient("react-dom/server");
  (globalThis as { React?: unknown }).React = React;
  // The dialog asks the window whether it is a phone sheet; in node it is drawn on a wide screen.
  const { GameJsonRepairModal } = await import("../../../packages/client/src/components/game/GameJsonRepairModal.js");
  const page = globalThis as { document?: unknown; window?: unknown };
  page.document = { body: {} };
  page.window = { matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }) };
  try {
    const dialog = renderToStaticMarkup(
      React.createElement(GameJsonRepairModal, {
        request: { kind: "game_setup", rawJson: "{}", applyEndpoint: "/game/setup" },
        onClose: () => {},
        onApplied: () => {},
      }),
    ) as string;
    assert.match(dialog, /<textarea[^>]*autoCorrect="off"/u, "no autocorrect in the editor");
    assert.match(dialog, /<pre[^>]*class="[^"]*\bmax-sm:hidden\b/u, "the line numbers fold away on phone");
  } finally {
    delete page.document;
    delete page.window;
  }
  console.info("Game setup repair: curly quotes parse, and the dialog speaks in words.");
}
