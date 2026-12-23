import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRequire } from "node:module";

// #10095: a sprite folder some wardrobe item links stays out of a plain roll while the chat doesn't wear that item.
// It stays listed and pickable by its full name; folders no item links stay filing only and roll as before (#8580).
const directory = mkdtempSync(join(tmpdir(), "marinara-wardrobe-folder-roll-"));
process.env.DATA_DIR = join(directory, "data");
const requireFromServer = createRequire(new URL("../../../packages/server/package.json", import.meta.url));
const app = requireFromServer("fastify")();
const png =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aU1cAAAAASUVORK5CYII=";
const owner = "wardrobe-folder-roll";
const base = `/api/sprites/${owner}`;
const random = Math.random;
const rolls = [0, 0.2, 0.4, 0.6, 0.8, 0.99];

try {
  const { spritesRoutes } = await import("../../../packages/server/src/routes/sprites.routes.ts");
  const { listCharacterSprites } = await import("../../../packages/server/src/services/game/sprite.service.ts");
  const { buildAvailableSpriteCharacter, validateSpriteExpressionEntries, completeRequiredSpriteExpressionEntries } =
    await import("../../../packages/server/src/routes/generate/expression-agent-utils.ts");
  const { heldBackSpriteFolderIds, wardrobeLinkedSpriteFolderIds } =
    await import("../../../packages/shared/src/index.ts");
  await app.register(spritesRoutes, { prefix: "/api/sprites" });

  const post = async (url: string, payload: unknown) => {
    const response = await app.inject({ method: "POST", url, payload });
    assert.equal(response.statusCode, 200, response.body);
    return response.json();
  };
  const folder = async (name: string, category: "expressions" | "full-body") =>
    (await post(`${base}/folders`, { name, category })).folders.find(
      (entry: { name: string; category: string }) => entry.name === name && entry.category === category,
    ).id as string;
  const upload = async (expression: string, folderId: string | null = null) =>
    (await post(base, { expression, image: png, ...(folderId ? { folderId } : {}) })).expression as string;

  const white = await folder("White Raven", "expressions");
  const whiteBody = await folder("White Raven", "full-body");
  const possessed = await folder("Possessed", "expressions");
  const extras = await folder("Extras", "expressions");

  const neutral = await upload("neutral");
  const happy = await upload("happy");
  const idle = (await upload("full_idle")).replace(/^full_/u, "");
  const neutralWhite = await upload("neutral_white", white);
  // A sprite labelled plain `neutral` inside the outfit folder: the label coin flip must pass over it too.
  const plainLabelWhite = await upload("neutral", white);
  const smileWhite = await upload("smile", white);
  const idleWhite = (await upload("full_idle_white", whiteBody)).replace(/^full_/u, "");
  const neutralPossessed = await upload("neutral_possessed", possessed);
  // Numbered faceted variants, one plain and one in the outfit folder: `happy_blush` must not flip onto the outfit's.
  const blushPlain = await upload("sad_blush_01");
  const blushWhite = await upload("sad_blush_02", white);
  // A label that differs only in case: the held one first must not hide the free one.
  const calmWhite = await upload("calm", white);
  const calmPlain = await upload("Calm");
  const calmSmile = await upload("calm_smile");
  const calmSoft = await upload("calm_soft");
  // A held exact name with a single free variant, and a held label whose only free twin differs in case.
  const gloomyWhite = await upload("gloomy", white);
  const gloomySoft = await upload("gloomy_soft");

  const happyBlush = await upload("happy_blush", extras);
  await upload("happy_shy", extras);
  assert.notEqual(plainLabelWhite, neutral, "equal labels in different folders get their own handles");

  const linked = wardrobeLinkedSpriteFolderIds({
    extensions: {
      wardrobe: {
        items: [
          { id: "o1", name: "White Raven", mode: "outfit", prose: "", spriteFolderId: white },
          { id: "f1", name: "Possessed", mode: "transformation", prose: "", spriteFolderId: possessed },
          { id: "o2", name: "Plain", mode: "outfit", prose: "" },
          { id: "o3", name: "Again", mode: "outfit", prose: "", spriteFolderId: white },
        ],
      },
    },
  });
  assert.deepEqual(linked, [white, possessed], "each linked folder once, items without a link skipped");

  const available = async (options: Parameters<typeof listCharacterSprites>[1], modes = ["expressions", "full-body"]) =>
    buildAvailableSpriteCharacter(owner, "Raven", (await listCharacterSprites(owner, options))!, modes as never)!;
  const pickAll = (character: Awaited<ReturnType<typeof available>>, expression: string) =>
    rolls.map((roll) => {
      Math.random = () => roll;
      return validateSpriteExpressionEntries([{ characterId: owner, expression }], [character]).expressions[0]
        ?.expression;
    });

  // Folder ids: the linked folders plus their namesake in the other family, minus what is worn.
  const folders = [
    { id: white, name: "White Raven", category: "expressions" as const },
    { id: whiteBody, name: "white raven ", category: "full-body" as const },
    { id: possessed, name: "Possessed", category: "expressions" as const },
    { id: extras, name: "Extras", category: "expressions" as const },
  ];
  assert.deepEqual([...heldBackSpriteFolderIds(folders, linked, null)].sort(), [white, whiteBody, possessed].sort());
  assert.deepEqual(
    [...heldBackSpriteFolderIds(folders, linked, { folderId: white, locked: false })],
    [possessed],
    "the worn folder and its namesake roll; the other item's folder stays held back",
  );
  assert.deepEqual([...heldBackSpriteFolderIds(folders, [...linked, "gone"], null)].length, 3, "a dangling link");

  // Nothing worn.
  const unworn = await available({ link: null, linkedFolderIds: linked });
  for (const handle of [neutralWhite, plainLabelWhite, smileWhite, neutralPossessed])
    assert.ok(unworn.expressions.includes(handle), `${handle} stays listed`);
  assert.deepEqual(
    [...new Set(pickAll(unworn, "neutral"))],
    [neutral],
    "a plain neutral never lands on an unworn outfit's or Form's sprite",
  );
  assert.deepEqual([...new Set(pickAll(unworn, "neutral_white"))], [neutralWhite], "the full name still picks it");
  assert.deepEqual(
    [...new Set(pickAll(unworn, "neutral_possessed"))],
    [neutralPossessed],
    "a Form's sprite by full name",
  );
  assert.deepEqual(
    [...new Set(pickAll(unworn, "smile"))],
    [smileWhite],
    "an expression only the linked folder has still resolves to it",
  );
  assert.deepEqual(
    [...new Set(pickAll(unworn, "neutral_soaked"))],
    [neutral],
    "a faceted name falling back to its group key passes over held-back sprites too",
  );
  assert.deepEqual(
    [...new Set(pickAll(unworn, "sad_blush"))],
    [blushPlain],
    "a faceted name's own variants pass over an unworn outfit's numbered one",
  );
  assert.deepEqual([...new Set(pickAll(unworn, "sad_blush_02"))], [blushWhite], "the numbered handle by name");
  for (const pick of pickAll(unworn, "calm"))
    assert.notEqual(pick, calmWhite, `a case-only label difference keeps the free sprite in the roll (${pick})`);
  assert.ok(pickAll(unworn, "calm").some((pick) => [calmPlain, calmSmile, calmSoft].includes(pick!)));
  assert.deepEqual(
    [...new Set(pickAll(unworn, "gloomy"))],
    [gloomySoft],
    "a held plain name gives way to its only free variant",
  );
  assert.deepEqual([...new Set(pickAll(unworn, "gloomy_soft"))], [gloomySoft]);
  // Labels keep their case when renamed (uploads lowercase them), so build that list by hand: the held `wary`
  // comes first and is the spelling `uniqueStrings` keeps; the free `Wary` must still win.
  const cased = {
    characterId: "cased",
    characterName: "Cased",
    expressions: ["wary_sprite_aaaaaaaaaaaa", "wary_sprite_bbbbbbbbbbbb"],
    expressionAliases: { wary_sprite_aaaaaaaaaaaa: "wary", wary_sprite_bbbbbbbbbbbb: "Wary" },
    heldBack: ["wary_sprite_aaaaaaaaaaaa"],
  };
  for (const roll of rolls) {
    Math.random = () => roll;
    assert.equal(
      validateSpriteExpressionEntries([{ characterId: "cased", expression: "wary" }], [cased]).expressions[0]
        ?.expression,
      "wary_sprite_bbbbbbbbbbbb",
      "a free label that differs only in case wins over the held one",
    );
  }
  assert.ok(pickAll(unworn, "happy").includes(happyBlush), "an unlinked folder's variant still rolls (#8653)");
  assert.ok(pickAll(unworn, "happy").includes(happy));
  assert.deepEqual([...new Set(pickAll(unworn, "idle"))], [idle], "the outfit's same-named body folder is held back");

  const filled = completeRequiredSpriteExpressionEntries([], [unworn], [owner], { defaultSourceText: "" });
  assert.ok(
    ![neutralWhite, plainLabelWhite, smileWhite, neutralPossessed, idleWhite].includes(
      filled.expressions[0]!.expression as string,
    ),
    "the stand-in for an omitted character is never a held-back sprite",
  );

  // Without wardrobe links the roll is unchanged: the outfit variant joins the plain roll.
  const legacy = await available({ link: null });
  assert.equal(legacy.heldBack, undefined);
  assert.ok(pickAll(legacy, "neutral").includes(neutralWhite), "folders no item links keep rolling (#8580)");

  // The White Raven outfit worn: its folder's sprites are the pool, the Form's stays out.
  const worn = await available({ link: { folderId: white, locked: false }, linkedFolderIds: linked });
  for (const pick of pickAll(worn, "neutral"))
    assert.ok([neutralWhite, plainLabelWhite].includes(pick!), `worn outfit: ${pick} comes from its folder`);
  assert.deepEqual([...new Set(pickAll(worn, "idle"))], [idleWhite], "worn outfit: its body folder");
  assert.deepEqual(worn.heldBack ?? [], [], "the Form's folder is out of the narrowed pool already");
} finally {
  Math.random = random;
  await app.close();
  rmSync(directory, { recursive: true, force: true });
}
console.log("wardrobe folder roll regression passed");
