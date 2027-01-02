// A turn that is no story (commands alone, a model speaking as itself, a line cut short) offers another try.
import { expect, test } from "@playwright/test";
import { openGame } from "./game-ruleset-fight-fixture.js";

const TURNS = [
  [
    "wordless",
    '[world: days="9" result="ok"][place: name="Uplandrest" size="village" result="ok"]',
    /commands but no story/,
  ],
  ["refusal", "I'm Claude, an AI assistant made by Anthropic. I'm glad to help.", /answered as itself/],
  ["cut", "The gate opens onto a yard full of", /stops mid-sentence/],
] as const;

test("a turn that is no story offers another try", async ({ page, request }) => {
  test.setTimeout(150_000);
  for (const [gameBrokenTurn, content, words] of TURNS) {
    const made = await request.post("/api/chats", { data: { name: gameBrokenTurn, mode: "game", characterIds: [] } });
    const chatId = (await made.json()).id as string;
    await request.patch(`/api/chats/${chatId}/metadata`, {
      data: { gameId: `broken-${gameBrokenTurn}`, gameSessionStatus: "active", gameIntroPresented: true },
    });
    await request.post(`/api/chats/${chatId}/messages`, {
      data: {
        role: "assistant",
        content: "The road bends north.",
        createdAt: new Date(Date.now() - 9000).toISOString(),
      },
    });
    await request.post(`/api/chats/${chatId}/messages`, { data: { role: "user", content: "On." } });
    const saved = await request.post(`/api/chats/${chatId}/messages`, {
      data: { role: "assistant", content, extra: { gameBrokenTurn } },
    });
    expect(saved.ok(), await saved.text()).toBeTruthy();
    await openGame(page, chatId);
    await expect(page.getByText(words)).toBeVisible({ timeout: 40_000 });
    await expect(page.getByRole("button", { name: "Regenerate turn" })).toBeVisible();
    await page.screenshot({ path: test.info().outputPath(`${gameBrokenTurn}.png`) });
  }
});
