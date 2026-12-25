import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { openGame, withImports } from "./game-ruleset-fight-fixture.js";

/**
 * The Narrated battle system (#11583): the Game Master tells fights in the story. A turn that ends with
 * [state: combat] puts the scene in combat and nothing else: no battle screen, no battle asked for, the
 * composer as before. Another [state:] ends it. The same turn in a Turn-Based game opens the battle.
 */

const OPENING = "The ford is quiet.";
const FIGHT_STARTS = "A bandit steps out and draws his blade. [state: combat]";
const FIGHT_GOES_ON = "Steel rings, and he gives ground.";
const FIGHT_ENDS = "He throws down the blade and runs. [state: exploration]";

/** A Game Master that answers with these replies, one a turn, and keeps what it was sent. */
async function scriptedGameMaster(replies: string[]) {
  const prompts: string[] = [];
  const server = createServer(async (incoming, response) => {
    let body = "";
    for await (const chunk of incoming) body += chunk;
    if (incoming.method !== "POST") {
      response.writeHead(404).end();
      return;
    }
    prompts.push(body);
    response.writeHead(200, { "content-type": "text/event-stream", connection: "close" });
    const write = (delta: unknown, finishReason: string | null = null) =>
      response.write(`data: ${JSON.stringify({ choices: [{ index: 0, delta, finish_reason: finishReason }] })}\n\n`);
    write({ content: replies.shift() ?? "Nothing more was scripted." });
    write({}, "stop");
    response.end("data: [DONE]\n\n");
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("The model fixture did not bind");
  return {
    baseUrl: `http://127.0.0.1:${address.port}/v1`,
    prompts,
    close: async () => {
      server.closeAllConnections();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}

async function metadataOf(request: APIRequestContext, chatId: string) {
  const row = await (await request.get(`/api/chats/${chatId}`)).json();
  return (typeof row.metadata === "string" ? JSON.parse(row.metadata) : row.metadata) as Record<string, any>;
}

/** A game under way with this Game Master. */
async function gameOf(
  request: APIRequestContext,
  baseUrl: string,
  setup: { combatStyle: "narrated" | "classic" } & Record<string, unknown>,
): Promise<{ chatId: string; remove: () => Promise<void> }> {
  const connection = await request.post("/api/connections", {
    data: {
      name: "Narrated battle fixture",
      provider: "custom",
      baseUrl,
      apiKey: "synthetic-test-key",
      model: "narrated-battle-fixture",
      maxContext: 32768,
      treatAsLocalEndpoint: true,
    },
  });
  expect(connection.ok(), await connection.text()).toBeTruthy();
  const connectionId = (await connection.json()).id as string;
  const created = await request.post("/api/game/create", {
    data: {
      name: "The ford",
      connectionId,
      setupConfig: {
        genre: "Fantasy",
        setting: "A river ford",
        tone: "Adventure",
        difficulty: "normal",
        playerGoals: "Cross the river",
        gmMode: "standalone",
        rating: "sfw",
        partyCharacterIds: [],
        combatDirector: false,
        gmBossControl: false,
        ...setup,
      },
    },
  });
  expect(created.ok(), await created.text()).toBeTruthy();
  const chatId = (await created.json()).sessionChat.id as string;
  const patched = await request.patch(`/api/chats/${chatId}/metadata`, {
    data: {
      gameSessionStatus: "active",
      gameIntroPresented: true,
      gameImageAutoGenerationEnabled: false,
      gameStoryboardAutoIllustrationsEnabled: false,
      enableAgents: false,
      enableTools: false,
    },
  });
  expect(patched.ok(), await patched.text()).toBeTruthy();
  const opening = await request.post(`/api/chats/${chatId}/messages`, {
    data: { role: "assistant", content: OPENING },
  });
  expect(opening.ok(), await opening.text()).toBeTruthy();
  return {
    chatId,
    remove: async () => {
      await request.delete(`/api/chats/${chatId}?force=true`).catch(() => undefined);
      await request.delete(`/api/connections/${connectionId}`).catch(() => undefined);
    },
  };
}

const narration = (page: Page) => page.locator('[data-component="GameNarration.ActivePanel"]');
const composer = (page: Page) => page.getByPlaceholder("What do you do?", { exact: true });

/** Every battle screen: the Turn-Based one (a phone's is a sheet), the board and a ruleset's own. */
const battleScreen = (page: Page) =>
  page.locator(
    '[data-game-section="combat-actions"], [data-game-section="combat-sheet"], [data-component="TacticalCombatUI"], [data-game-section="combat-director"]',
  );

async function say(page: Page, words: string) {
  await composer(page).fill(words);
  await page.getByRole("button", { name: "Send game turn", exact: true }).click();
}

/** What the page asked the Engine for a battle: the encounter, a board, a ruleset's fight. */
function battleRequests(page: Page): string[] {
  const asked: string[] = [];
  page.on("request", (sent) => {
    const { pathname } = new URL(sent.url());
    if (pathname.startsWith("/api/encounter") || pathname.startsWith("/api/game/combat")) {
      if (sent.method() !== "GET") asked.push(pathname);
    }
  });
  return asked;
}

/** A fight told from start to end: the battle starts, a reload finds it, a turn goes on, and it ends. */
async function playNarratedFight(
  page: Page,
  request: APIRequestContext,
  chatId: string,
  prompts: string[],
  screenshot: string,
) {
  const asked = battleRequests(page);
  await openGame(page, chatId);
  await expect(narration(page)).toContainText(OPENING, { timeout: 40_000 });

  await say(page, "I wade across.");
  await expect(narration(page)).toContainText("draws his blade", { timeout: 40_000 });
  await expect.poll(async () => (await metadataOf(request, chatId)).gameActiveState).toBe("combat");
  await expect
    .poll(async () => (await metadataOf(request, chatId)).gameCombatState)
    .toMatchObject({ combatStyle: "narrated" });
  expect(prompts.at(-1)).toContain("- Combat style: narrated.");
  await expect(composer(page)).toBeEditable();
  await expect(battleScreen(page)).toHaveCount(0);
  await page.screenshot({ path: screenshot });

  // The game set to Turn-Based in the middle, and a reload: this fight stays in the story.
  const changed = await request.patch(`/api/chats/${chatId}/metadata`, { data: { gameCombatStyle: "classic" } });
  expect(changed.ok(), await changed.text()).toBeTruthy();
  await page.reload();
  await expect(narration(page)).toContainText("draws his blade", { timeout: 40_000 });
  await expect(composer(page)).toBeEditable();
  expect((await metadataOf(request, chatId)).gameActiveState).toBe("combat");

  await say(page, "I strike at his arm.");
  await expect(narration(page)).toContainText("he gives ground", { timeout: 40_000 });
  expect(prompts.at(-1)).toContain("- Combat style: narrated.");
  expect((await metadataOf(request, chatId)).gameActiveState).toBe("combat");
  await expect(battleScreen(page)).toHaveCount(0);

  await say(page, "I press him to the bank.");
  await expect(narration(page)).toContainText("throws down the blade", { timeout: 40_000 });
  await expect.poll(async () => (await metadataOf(request, chatId)).gameActiveState).toBe("exploration");
  await expect.poll(async () => (await metadataOf(request, chatId)).gameCombatState ?? null).toBeNull();
  await expect(battleScreen(page)).toHaveCount(0);
  await expect(composer(page)).toBeEditable();
  expect(asked).toEqual([]);
  // One request to the model for each of the three turns, and none for a battle.
  expect(prompts).toHaveLength(3);
}

test("a narrated fight stays in the story: no battle screen, no battle asked for, until the state changes", async ({
  page,
  request,
}, testInfo) => {
  test.setTimeout(180_000);
  const gameMaster = await scriptedGameMaster([FIGHT_STARTS, FIGHT_GOES_ON, FIGHT_ENDS]);
  let game: Awaited<ReturnType<typeof gameOf>> | undefined;
  try {
    game = await gameOf(request, gameMaster.baseUrl, { combatStyle: "narrated" });
    await playNarratedFight(page, request, game.chatId, gameMaster.prompts, testInfo.outputPath("narrated-fight.png"));
  } finally {
    await game?.remove();
    await gameMaster.close();
  }
});

test("a ruleset that runs its own fights leaves a narrated one to the story @desktop-only", async ({
  page,
  request,
}, testInfo) => {
  test.setTimeout(180_000);
  const doc = JSON.parse(readFileSync(new URL("../docs/examples/rulesets/ember-roads.json", import.meta.url), "utf8"));
  doc.id = "ember-narrated-e2e";
  await withImports(request, async (cleanup) => {
    const imported = await request.post("/api/game-rulesets/import", { data: { definition: JSON.stringify(doc) } });
    expect(imported.ok(), await imported.text()).toBeTruthy();
    const rulesetId = (await imported.json()).rulesetId as string;
    const gameMaster = await scriptedGameMaster([FIGHT_STARTS, FIGHT_GOES_ON, FIGHT_ENDS]);
    let game: Awaited<ReturnType<typeof gameOf>> | undefined;
    try {
      game = await gameOf(request, gameMaster.baseUrl, {
        combatStyle: "narrated",
        combatDirector: true,
        ruleset: { id: rulesetId, version: doc.version ?? 1, packageId: null, options: {} },
      });
      cleanup.push({ chatId: game.chatId, rulesetId, anchor: "" });
      await playNarratedFight(
        page,
        request,
        game.chatId,
        gameMaster.prompts,
        testInfo.outputPath("narrated-ruleset-fight.png"),
      );
    } finally {
      await game?.remove();
      await gameMaster.close();
    }
  });
});

test("the same turn in a Turn-Based game opens the battle", async ({ page, request }) => {
  test.setTimeout(120_000);
  const gameMaster = await scriptedGameMaster([FIGHT_STARTS]);
  let game: Awaited<ReturnType<typeof gameOf>> | undefined;
  try {
    game = await gameOf(request, gameMaster.baseUrl, { combatStyle: "classic" });
    const asked = battleRequests(page);
    await page.route("**/api/encounter/init", (route) =>
      route.fulfill({
        json: {
          combatState: {
            party: [
              {
                name: "Wader",
                hp: 24,
                maxHp: 24,
                attacks: [{ name: "Slash", type: "single-target", description: "A blade strike." }],
                items: [],
                statuses: [],
                isPlayer: true,
              },
            ],
            enemies: [
              {
                name: "Bandit",
                hp: 18,
                maxHp: 18,
                attacks: [{ name: "Cut", type: "single-target", description: "A quick cut." }],
                statuses: [],
                description: "A bandit at the ford.",
                sprite: "",
              },
            ],
            environment: "A river ford",
            styleNotes: { environmentType: "plains", atmosphere: "tense", timeOfDay: "day", weather: "clear" },
            itemEffects: [],
            mechanics: [],
            dialogueCues: [],
          },
        },
      }),
    );
    await openGame(page, game.chatId);
    await expect(narration(page)).toContainText(OPENING, { timeout: 40_000 });
    await say(page, "I wade across.");
    await expect(battleScreen(page)).toBeVisible({ timeout: 60_000 });
    expect(asked).toContain("/api/encounter/init");
    expect(gameMaster.prompts[0]).not.toContain("Combat style: narrated");
  } finally {
    await game?.remove();
    await gameMaster.close();
  }
});
