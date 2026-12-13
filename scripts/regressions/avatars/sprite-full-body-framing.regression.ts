// #10752: the framing paragraphs appended to every full-body sprite prompt ("MANDATORY FULL-BODY COMPOSITION …") are
// the Full-Body Sprite Framing Prompt Override. Without an override the prompt is byte for byte what it was before;
// a saved template replaces the paragraphs; a blank one appends nothing, not even the blank line before it. The
// negative framing tags stay in every case.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runNamedCases } from "../fixtures/named-cases.js";

// The built-in paragraphs as they were before they became an override (captured from the old contract).
const FRAMING =
  "MANDATORY FULL-BODY COMPOSITION: use tall, pulled-back long shots. In every requested image or sheet cell, show the complete character continuously from the top of the hair through both shoes and the soles of both feet. Keep every silhouette inside its frame with generous empty matte above the head, beside the body, and below the feet. Each character may occupy at most 76% of its image or cell height. A waist-up, knees-up, bust, portrait, close-up, cropped-leg, or missing-feet result is invalid." +
  "\n\n" +
  "Portrait reference images define identity and facial expression only. Never copy their camera distance, crop, canvas proportions, or missing lower body.";
const NEGATIVE =
  "waist-up, bust portrait, close-up, medium shot, cowboy shot, knees-up crop, cropped legs, cropped feet, missing feet, cut-off shoes, body outside frame, oversized character";

const fixtureDir = mkdtempSync(join(tmpdir(), "marinara-sprite-full-body-framing-"));
const previous = {
  DATA_DIR: process.env.DATA_DIR,
  FILE_STORAGE_DIR: process.env.FILE_STORAGE_DIR,
  MARINARA_ENV_FILE: process.env.MARINARA_ENV_FILE,
};
process.env.DATA_DIR = fixtureDir;
process.env.FILE_STORAGE_DIR = join(fixtureDir, "storage");
process.env.MARINARA_ENV_FILE = join(fixtureDir, ".env");
writeFileSync(process.env.MARINARA_ENV_FILE, "", "utf8");
let closeDb: (() => Promise<void>) | null = null;
try {
  const { getDB, closeDB } = await import("../../../packages/server/src/db/connection.js");
  const { previewSpriteSheetPrompts } =
    await import("../../../packages/server/src/services/sprites/sprite-generation.js");
  const { withFullBodyCompositionContract } =
    await import("../../../packages/server/src/services/sprites/sprite-prompts.js");
  const { SPRITES_FULL_BODY_FRAMING } = await import("../../../packages/server/src/services/prompt-overrides/index.js");
  const { createPromptOverridesStorage } =
    await import("../../../packages/server/src/services/storage/prompt-overrides.storage.js");
  const db = await getDB();
  closeDb = closeDB;
  const overrides = createPromptOverridesStorage(db);
  const conn = { model: "sdxl", baseUrl: "http://127.0.0.1:9", imageService: "comfyui" } as Parameters<
    typeof previewSpriteSheetPrompts
  >[2];
  const appearance = "auburn hair, green eyes, leather jacket";
  const previews = async () => {
    const sheet = await previewSpriteSheetPrompts(
      db,
      { spriteType: "full-body", cols: 2, rows: 1, expressions: ["idle", "walk"], appearance },
      conn,
    );
    const perExpression = await previewSpriteSheetPrompts(
      db,
      { spriteType: "full-body", fullBodyExpressionMode: true, cols: 1, rows: 1, expressions: ["happy"], appearance },
      conn,
    );
    return [sheet!.items[0]!, perExpression!.items[0]!];
  };

  await runNamedCases([
    {
      name: "the built-in framing is the old text, and the contract appends it unchanged",
      run: async () => {
        assert.equal(SPRITES_FULL_BODY_FRAMING.defaultBuilder({}), FRAMING);
        assert.equal(SPRITES_FULL_BODY_FRAMING.allowEmpty, true);
        assert.deepEqual(
          withFullBodyCompositionContract({ prompt: "BASE", negativePrompt: "neg" }, "full-body", FRAMING),
          {
            prompt: `BASE\n\n${FRAMING}`,
            negativePrompt: `neg, ${NEGATIVE}`,
          },
        );
        const portrait = { prompt: "BASE", negativePrompt: "neg" };
        assert.equal(
          withFullBodyCompositionContract(portrait, "expressions", FRAMING),
          portrait,
          "portraits untouched",
        );
        for (const item of await previews()) {
          assert.ok(item.prompt.endsWith(`\n\n${FRAMING}`), `${item.title}: ends with the built-in framing`);
          assert.ok(item.negativePrompt.endsWith(NEGATIVE), `${item.title}: keeps the framing negatives`);
        }
      },
    },
    {
      name: "a saved template replaces the framing; a blank one appends nothing; reset restores it",
      run: async () => {
        const builtIn = await previews();
        await overrides.upsert({
          key: SPRITES_FULL_BODY_FRAMING.key,
          template: "Long shot, feet visible.",
          enabled: true,
        });
        const custom = await previews();
        for (const [index, item] of custom.entries()) {
          const base = builtIn[index]!.prompt.slice(0, -`\n\n${FRAMING}`.length);
          assert.equal(item.prompt, `${base}\n\nLong shot, feet visible.`, `${item.title}: custom framing`);
          assert.ok(item.negativePrompt.endsWith(NEGATIVE), `${item.title}: negatives stay with a custom framing`);
        }
        for (const blank of ["", " \n "]) {
          await overrides.upsert({ key: SPRITES_FULL_BODY_FRAMING.key, template: blank, enabled: true });
          for (const [index, item] of (await previews()).entries()) {
            const base = builtIn[index]!.prompt.slice(0, -`\n\n${FRAMING}`.length);
            assert.equal(item.prompt, base, `${item.title}: a blank framing appends nothing`);
            assert.ok(item.negativePrompt.endsWith(NEGATIVE), `${item.title}: negatives stay with a blank framing`);
          }
        }
        await overrides.remove(SPRITES_FULL_BODY_FRAMING.key);
        assert.deepEqual(await previews(), builtIn, "reset restores the exact built-in prompts");
      },
    },
    {
      name: "a reviewed full-body expression is sent as the user left it, without the framing added again",
      run: async () => {
        const [, item] = await previews();
        const reviewed = { prompt: "Mira waving, no framing", negativePrompt: "blurry" };
        const again = await previewSpriteSheetPrompts(
          db,
          {
            spriteType: "full-body",
            fullBodyExpressionMode: true,
            cols: 1,
            rows: 1,
            expressions: ["happy"],
            appearance,
            promptOverrides: [{ id: item!.id, ...reviewed }],
          },
          conn,
        );
        const sent = again!.items[0]!;
        assert.equal(sent.prompt, reviewed.prompt, "no framing or reference lines appended to a reviewed prompt");
        assert.equal(sent.negativePrompt, reviewed.negativePrompt, "no framing negatives appended either");
      },
    },
  ]);
} finally {
  await closeDb?.();
  for (const [key, value] of Object.entries(previous)) {
    if (value === undefined) delete process.env[key as keyof typeof previous];
    else process.env[key as keyof typeof previous] = value;
  }
  rmSync(fixtureDir, { recursive: true, force: true });
}
