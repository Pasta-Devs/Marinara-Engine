import { test } from "node:test";
import assert from "node:assert/strict";
import { pixelRouterStill, pixelRouterClip } from "../../../packages/server/src/services/generation/pixelrouter.js";
import { inferVideoSource, resolveImageBackend } from "../../../packages/shared/src/constants/model-lists.js";
const key = "pr_test_" + "a".repeat(48);

async function exercise() {
  assert.equal(inferVideoSource("auto", "https://pixelrouter.ai/v1"), "pixelrouter");
  assert.equal(resolveImageBackend("auto", "https://pixelrouter.ai/v1", "", "auto"), "pixelrouter");
  const image = await pixelRouterStill(key, { prompt: "lake", width: 1200, height: 600 });
  assert.equal(image.mimeType, "image/png");
  const video = await pixelRouterClip(key, { prompt: "lake", aspectRatio: "16:9", durationSeconds: 5 });
  assert.equal(video.mimeType, "video/mp4");
}

test("Pixel Router verifies the receipt and never repeats an uncertain POST", async () => {
  const original = globalThis.fetch;
  const oldKey = process.env.PIXELROUTER_API_KEY;
  const oldMax = process.env.PIXELROUTER_MAX_USD;
  process.env.PIXELROUTER_API_KEY = key;
  process.env.PIXELROUTER_MAX_USD = "0.25";
  let count = 0;
  let price = 0.05;
  let lost = false;
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    const headers = new Headers(init?.headers);
    assert.equal(init?.redirect, "error");
    if (url.startsWith("https://pixelrouter.ai/media/")) {
      assert.ok(!headers.has("Authorization"));
      return new Response(
        Uint8Array.from(url.endsWith(".png") ? [137, 80, 78, 71, 13, 10, 26, 10] : [0, 0, 0, 24, 102, 116, 121, 112]),
      );
    }
    assert.equal(headers.get("authorization"), "Bearer " + key);
    const { model, type, max_cost } = JSON.parse(String(init?.body));
    const quote = { sandbox: true, type, model: "fixture/" + type, cost_usd: price };
    if (url === "https://pixelrouter.ai/v1/quotes") return Response.json(quote);
    assert.equal(url, "https://pixelrouter.ai/v1/generations");
    assert.ok(headers.get("idempotency-key"));
    assert.equal(model, quote.model);
    assert.equal(max_cost, price);
    count++;
    if (lost) throw new Error("connection lost");
    return Response.json({
      ...quote,
      status: "completed",
      id: "gen_00000000-0000-0000-0000-000000000001",
      output: type === "image" ? "/media/art.png" : "/media/art.mp4",
    });
  };
  try {
    await exercise();
    assert.equal(count, 2);
    price = 1;
    await assert.rejects(exercise, /over-budget/);
    assert.equal(count, 2);
    price = 0.05;
    lost = true;
    await assert.rejects(exercise, /uncertain/);
    assert.equal(count, 2 + 1);
  } finally {
    globalThis.fetch = original;
    if (oldKey === undefined) delete process.env.PIXELROUTER_API_KEY;
    else process.env.PIXELROUTER_API_KEY = oldKey;
    if (oldMax === undefined) delete process.env.PIXELROUTER_MAX_USD;
    else process.env.PIXELROUTER_MAX_USD = oldMax;
  }
});
