import { expect, test } from "@playwright/test";
import { SILENT_AUDIO_DATA_URI } from "../packages/client/src/lib/silent-audio.js";
import { openGame } from "./game-ruleset-fight-fixture.js";

const silentAudio = Buffer.from(SILENT_AUDIO_DATA_URI.split(",")[1]!, "base64");
const lines = ["The gate opens.", "Fog rolls in.", "A bell tolls twice.", "Someone laughs.", "The torch goes out."];

test("changing voice settings in a game does not voice the whole turn again", async ({ page, request }) => {
  const created = await request.post("/api/chats", {
    data: { name: "Voice settings", mode: "game", characterIds: [] },
  });
  expect(created.ok()).toBeTruthy();
  const { id } = (await created.json()) as { id: string };
  try {
    const meta = await request.patch(`/api/chats/${id}/metadata`, {
      data: {
        gameId: id,
        gameSessionStatus: "active",
        gameSessionNumber: 1,
        gameIntroPresented: true,
        gameImageAutoGenerationEnabled: false,
        enableAgents: false,
        enableTools: false,
      },
    });
    expect(meta.ok()).toBeTruthy();
    await request.post(`/api/chats/${id}/messages`, { data: { role: "assistant", content: lines.join("\n\n") } });

    const original = await (await request.get("/api/tts/config")).json();
    let voice = `first-${id}`;
    await page.route("**/api/tts/config", (route) =>
      route.fulfill({
        json: { ...original, enabled: true, source: "openai", connectionId: "", voice, autoplayGame: true },
      }),
    );
    const spoken: string[] = [];
    const voices: string[] = [];
    await page.route("**/api/tts/speak", (route) => {
      const line = route.request().postDataJSON();
      spoken.push(line.text);
      voices.push(line.voice);
      return route.fulfill({ contentType: "audio/wav", body: silentAudio });
    });
    await openGame(page, id);
    await expect.poll(() => spoken.length, { timeout: 40_000 }).toBe(lines.length);

    voice = `second-${id}`;
    await page.evaluate(async () => {
      const { queryClient } = await import("/src/lib/query-client.ts" as string);
      await queryClient.invalidateQueries();
    });
    // A fixed wait: no line may be voiced again in this time.
    await page.waitForTimeout(1_500);
    expect(spoken).toHaveLength(lines.length);

    // Reading on voices the line reached, and has the next one ready.
    await page.getByRole("button", { name: "Next", exact: true }).click();
    await expect.poll(() => spoken.slice(lines.length)).toEqual(lines.slice(1, 3));

    // A line already read can still be played from the logs, and gets the new voice then.
    await page.getByRole("button", { name: "Logs", exact: true }).click();
    await page.getByTitle("Play voice-over", { exact: true }).filter({ visible: true }).first().click();
    await expect.poll(() => spoken.slice(lines.length)).toEqual([...lines.slice(1, 3), lines[0]]);
    expect(voices.slice(lines.length)).toEqual([voice, voice, voice]);
  } finally {
    await request.delete(`/api/chats/${id}`);
  }
});
