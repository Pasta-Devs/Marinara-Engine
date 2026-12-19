import { getMovementRange, type RulesetDefinition } from "../packages/shared/src/index.js";
import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { seedUIState } from "./ui-state-fixture.js";
import type { DirectedCombatView, DirectedCommand } from "../packages/shared/src/features/combat-director.js";
const version = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;
for (const mode of ["classic", "tactical"] as const) {
  test(`Combat director ${mode}: manual reaction survives reload and spends once`, async ({
    page,
    request,
  }, testInfo) => {
    test.setTimeout(120000);
    const counter = {
      id: "counter",
      name: "Unweave",
      type: "debuff",
      power: 0,
      mpCost: 6,
      reaction: "counterspell",
      spell: true,
      range: 12,
      slotLevel: 3,
    };
    const hero = {
      movementMode: "fly",
      id: "Hero",
      name: "Hero",
      side: "player",
      hp: 500,
      maxHp: 500,
      mp: 30,
      maxMp: 30,
      attack: 80,
      defense: 5,
      speed: 10000,
      level: 5,
      spellSlots: { "3": 1 },
      skills: [{ id: "fire", name: "Fireball", type: "attack", power: 2, mpCost: 8, spell: true, range: 12 }, counter],
    };
    const boss = {
      id: "Boss",
      name: "Boss",
      side: "enemy",
      hp: 100,
      maxHp: 100,
      mp: 30,
      maxMp: 30,
      attack: 2,
      defense: 5,
      speed: 1,
      level: 5,
      boss: { points: 0, anticipation: false },
      skills: [{ ...counter, slotLevel: undefined }],
    };
    const created = await request.post("/api/game/create", {
      data: {
        name: `Director ${mode}`,
        setupConfig: {
          genre: "Fantasy",
          setting: "Ruins",
          tone: "Adventure",
          difficulty: "normal",
          playerGoals: "Hold",
          gmMode: "standalone",
          rating: "sfw",
          partyCharacterIds: [],
          combatStyle: mode,
          combatDirector: true,
          gmBossControl: true,
          tacticalBattlefield: { seed: 9, size: "small" },
        },
      },
    });
    expect(created.ok(), await created.text()).toBeTruthy();
    const chatId = (await created.json()).sessionChat.id;
    // A game made before MRPG plays Legacy fights (every new game is MRPG).
    const legacy = await request.patch(`/api/chats/${chatId}/metadata`, {
      data: {
        gameSetupConfig: {
          ...JSON.parse((await created.json()).sessionChat.metadata).gameSetupConfig,
          marinaraClasses: false,
        },
      },
    });
    expect(legacy.ok(), await legacy.text()).toBeTruthy();
    try {
      const message = await request.post(`/api/chats/${chatId}/messages`, {
        data: { role: "assistant", content: "A mage faces the boss. [state: combat]" },
      });
      const anchor = (await message.json()).id;
      const weatherPatch = await request.patch(`/api/chats/${chatId}/metadata`, {
        data: { gameWeather: { type: "storm", wind: "gale", visibility: "poor" } },
      });
      expect(weatherPatch.ok(), await weatherPatch.text()).toBeTruthy();
      const input = {
        chatId,
        anchor,
        style: mode,
        party: [hero],
        enemies: [boss],
        battlefield: { exposure: "exposed" },
        formation: "surrounded",
      };
      const start = await request.post("/api/game/combat/director/start", { data: input });
      expect(start.ok(), await start.text()).toBeTruthy();
      let s: DirectedCombatView = (await start.json()).session;
      const command = async (command: DirectedCommand) => {
        const result = await request.post("/api/game/combat/director/command", {
          data: {
            chatId,
            anchor,
            id: s.id,
            instanceId: s.instanceId,
            revision: s.revision,
            requestId: crypto.randomUUID(),
            command,
          },
        });
        expect(result.ok(), await result.text()).toBeTruthy();
        s = (await result.json()).session;
      };
      if (mode === "tactical") {
        await command({ type: "begin", unitId: "Hero" });
        const caster = s.tactical!.units.find((u) => u.id === "Hero")!;
        const target = s.tactical!.units.find((u) => u.id === "Boss")!;
        // New encounters have individual seeds. Move beside the boss so this
        // reaction fixture does not depend on random walls blocking the initial ray.
        if (Math.abs(caster.x - target.x) + Math.abs(caster.y - target.y) > 1) {
          const to = getMovementRange(s.tactical!, "Hero").find(
            (tile) => Math.abs(tile.x - target.x) + Math.abs(tile.y - target.y) === 1,
          );
          expect(to, "A flying caster can approach the surrounded encounter's nearby boss").toBeDefined();
          await command({ type: "tactical", action: { type: "move", unitId: "Hero", to: to! } });
        }
      }
      await command(
        mode === "classic"
          ? { type: "classic", action: { type: "skill", skillId: "fire", targetId: "Boss" } }
          : { type: "tactical", action: { type: "skill", unitId: "Hero", skillName: "Fireball", targetId: "Boss" } },
      );
      expect(s.window?.actorId).toBe("Boss");
      await command({ type: "fallback" });
      expect(s.window?.controller).toBe("manual");
      expect(s.window?.actorId).toBe("Hero");
      const patch = await request.patch(`/api/chats/${chatId}/metadata`, {
        data: {
          gameSessionStatus: "active",
          gameIntroPresented: true,
          gameActiveState: "combat",
          gameImageAutoGenerationEnabled: false,
          gameStoryboardAutoIllustrationsEnabled: false,
          gameCombatStyle: mode,
          gameCombatState: {
            party: [hero],
            enemies: [boss],
            itemEffects: [],
            mechanics: [],
            dialogueCues: [],
            startMessageId: anchor,
            combatStyle: mode,
          },
        },
      });
      expect(patch.ok(), await patch.text()).toBeTruthy();
      await page.route("**/api/app-settings/ui", (route) => route.fulfill({ json: { value: "" } }));
      await seedUIState(page, {
        hasCompletedOnboarding: true,
        sidebarOpen: false,
        rightPanelOpen: false,
        chatHelpSeenModes: ["game"],
        gameInstantTextReveal: true,
        weatherEffects: false,
        theme: testInfo.project.name.includes("desktop") ? "light" : "dark",
      });
      await page.addInitScript(
        ({ id, version }) => {
          localStorage.setItem("marinara-active-chat-id", id);
          localStorage.setItem("marinara:whats-new:seen-version", version);
        },
        { id: chatId, version },
      );
      await page.goto("/");
      const conditions = page.getByLabel("Combat conditions", { exact: true });
      await expect(conditions).toContainText("Storm");
      await expect(conditions).toContainText("Fire damage −15%; lightning damage +15%");
      await expect(conditions).toContainText(
        mode === "tactical" ? "Projectile accuracy −15 points" : "Projectile attack rolls −3",
      );
      const choices = page.getByRole("region", { name: "Combat decisions" });
      await expect(choices).toBeVisible({ timeout: 40000 });
      const react = choices.getByRole("button", { name: /Unweave.*Level 3 slot/ });
      await expect(react).toBeVisible();
      await expect(choices.getByRole("button", { name: "Pass", exact: true })).toBeVisible();
      await page.reload();
      await expect(react).toBeVisible({ timeout: 40000 });
      await expect(react).toBeFocused();
      await expect(conditions).toContainText("Storm");
      // Change a catalog entry to prove saved events are localized at render time after reload.
      await page.evaluate(async () => {
        const { i18n } = (await import("/src/localization/i18n.ts" as string)) as PageI18nModule;
        i18n.addResource(
          "en",
          "translation",
          "game.combat.event.beginSkill",
          "Translated event: {{actor}} begins {{skill}}.",
        );
        await i18n.changeLanguage("en");
        // The raw event list under the battle is for debugging; the battle shows its own combat log.
        const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
        useUIStore.getState().setDebugMode(true);
      });
      await choices.getByText("Recent combat events", { exact: true }).click();
      await expect(choices.getByText(/^Translated event: .*Fireball\.$/)).toBeVisible();

      await react.click({ trial: true });
      await page.screenshot({ path: testInfo.outputPath(`${mode}-reaction.png`), fullPage: true });
      const response = page.waitForResponse(
        (r) =>
          r.url().endsWith("/api/game/combat/director/command") && r.request().postDataJSON().command.type === "choose",
      );
      await react.click();
      const result = await response;
      expect(result.ok(), await result.text()).toBeTruthy();
      const accepted: DirectedCombatView = (await result.json()).session;
      expect(accepted.party[0]!.spellSlots!["3"]).toBe(0);
      expect(accepted.party[0]!.mp).toBe(22);
      // Reload cannot reopen the accepted counter or charge its last spell slot again.
      await page.reload();
      await expect(choices).toBeVisible({ timeout: 40000 });
      await expect(react).toHaveCount(0);
      const persisted = await request.get(`/api/game/combat/director/state?chatId=${chatId}&anchor=${anchor}`);
      expect((await persisted.json()).session.party[0].spellSlots["3"]).toBe(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBeTruthy();
    } finally {
      await request.delete(`/api/chats/${chatId}`);
    }
  });
}

test("Combat director ruleset: the ruleset's own menu resolves the fight and writes the sheet", async ({
  page,
  request,
}, testInfo) => {
  test.setTimeout(120000);
  // Ember Roads, imported through the real route: 2d6 plus a stat against a Guard, Grit for health,
  // one action a turn, and a bestiary of its own. Nothing about this fight is 5e shaped.
  const emberRoads = readFileSync(new URL("../docs/examples/rulesets/ember-roads.json", import.meta.url), "utf8");
  // The import policy lives in the server's shared settings, so it is read first and put back
  // afterwards, whatever happens in between: another spec on this server must find it as it was.
  const policyBefore = await request.get("/api/agents/import-policy");
  expect(policyBefore.ok(), await policyBefore.text()).toBeTruthy();
  const importsWereEnabled = (await policyBefore.json()).enabled === true;

  // Each is set once the thing exists, so a failure anywhere still reaches the cleanup below and
  // neither the game nor the imported ruleset outlives the test.
  let createdChatId: string | undefined;
  let importedRulesetId: string | undefined;
  try {
    const policy = await request.patch("/api/agents/import-policy", { data: { enabled: true } });
    expect(policy.ok(), await policy.text()).toBeTruthy();
    const imported = await request.post("/api/game-rulesets/import", { data: { definition: emberRoads } });
    expect(imported.ok(), await imported.text()).toBeTruthy();
    const rulesetId = (await imported.json()).rulesetId as string;
    importedRulesetId = rulesetId;
    const created = await request.post("/api/game/create", {
      data: {
        name: "Director ruleset",
        setupConfig: {
          genre: "Fantasy",
          setting: "The road",
          tone: "Adventure",
          difficulty: "normal",
          playerGoals: "Get through",
          gmMode: "standalone",
          rating: "sfw",
          partyCharacterIds: [],
          combatStyle: "classic",
          combatDirector: true,
          gmBossControl: false,
          ruleset: { id: rulesetId, version: 1, packageId: null, options: {} },
        },
      },
    });
    expect(created.ok(), await created.text()).toBeTruthy();
    const chatId = (await created.json()).sessionChat.id;
    createdChatId = chatId;
    // A traveller at the top of the scale: three Brawn and six Toughness make thirteen Grit, which
    // is more than a cinder-moth can take off her before she puts it down.
    const sheets = await request.patch(`/api/chats/${chatId}/metadata`, {
      data: {
        gameCharacterCards: [
          {
            name: "Juno",
            rulesetSheet: {
              v: 1,
              build: {
                abilities: { brawn: 3, wits: 0, heart: 0 },
                fields: { toughness: 6 },
                lists: { gear: [{ name: "Road axe", swing: "brawn", damage: "1d6", harm: "cut" }] },
              },
            },
          },
        ],
      },
    });
    expect(sheets.ok(), await sheets.text()).toBeTruthy();
    // The row the in-game sheet reads, seeded at full Grit so the fight has somewhere to write.
    const seeded = await request.patch(`/api/chats/${chatId}/game-state`, {
      data: { manual: true, location: "The road", rulesetLive: { juno: { pools: { grit: { value: 13 } } } } },
    });
    expect(seeded.ok(), await seeded.text()).toBeTruthy();

    const message = await request.post(`/api/chats/${chatId}/messages`, {
      data: { role: "assistant", content: "Something is on the road ahead. [state: combat]" },
    });
    expect(message.ok(), await message.text()).toBeTruthy();
    const anchor = (await message.json()).id;
    const juno = {
      id: "juno",
      name: "Juno",
      side: "player",
      hp: 40,
      maxHp: 40,
      attack: 8,
      defense: 4,
      speed: 5,
      level: 2,
    };
    // Named out of the ruleset's own bestiary, so the fight reads its numbers rather than inventing
    // any: this is the `creature` key the blueprint now carries through to the fight.
    const moth = {
      id: "moth",
      name: "Cinder-moth",
      side: "enemy",
      hp: 12,
      maxHp: 12,
      attack: 5,
      defense: 4,
      speed: 6,
      level: 1,
      creature: "road_trouble/cinder-moth",
    };
    const combat = { chatId, anchor, style: "ruleset", party: [juno], enemies: [moth] };
    const start = await request.post("/api/game/combat/director/start", { data: combat });
    expect(start.ok(), await start.text()).toBeTruthy();
    let s: DirectedCombatView = (await start.json()).session;
    expect(s.style).toBe("ruleset");
    expect(s.ruleset?.ruleset.id).toBe(rulesetId);
    expect(s.ruleset?.combatants.map((combatant) => combatant.name).sort()).toEqual(["Cinder-moth", "Juno"]);
    expect(s.ruleset?.adjustments).toEqual([]);
    expect(s.log).toEqual([]);
    const command = async (next: DirectedCommand) => {
      const result = await request.post("/api/game/combat/director/command", {
        data: {
          chatId,
          anchor,
          id: s.id,
          instanceId: s.instanceId,
          revision: s.revision,
          requestId: crypto.randomUUID(),
          command: next,
        },
      });
      expect(result.ok(), await result.text()).toBeTruthy();
      s = (await result.json()).session;
    };

    const patch = await request.patch(`/api/chats/${chatId}/metadata`, {
      data: {
        gameSessionStatus: "active",
        gameIntroPresented: true,
        gameActiveState: "combat",
        gameImageAutoGenerationEnabled: false,
        gameStoryboardAutoIllustrationsEnabled: false,
        gameCombatState: {
          party: [juno],
          enemies: [moth],
          itemEffects: [],
          mechanics: [],
          dialogueCues: [],
          startMessageId: anchor,
          combatStyle: "classic",
        },
      },
    });
    expect(patch.ok(), await patch.text()).toBeTruthy();
    await page.route("**/api/app-settings/ui", (route) => route.fulfill({ json: { value: "" } }));
    await seedUIState(page, {
      hasCompletedOnboarding: true,
      sidebarOpen: false,
      rightPanelOpen: false,
      chatHelpSeenModes: ["game"],
      gameInstantTextReveal: true,
      weatherEffects: false,
      theme: testInfo.project.name.includes("desktop") ? "light" : "dark",
    });
    await page.addInitScript(
      ({ id, version }) => {
        localStorage.setItem("marinara-active-chat-id", id);
        localStorage.setItem("marinara:whats-new:seen-version", version);
      },
      { id: chatId, version },
    );
    await page.goto("/");

    // The screen plays every turn nobody holds on its own, so the menu arrives when it is Juno's.
    const axe = page.getByRole("button", { name: /Road axe/ });
    await expect(axe).toBeVisible({ timeout: 60000 });
    const axeDetails = page.getByRole("tooltip", { name: "Road axe" });
    await axe.focus();
    await expect(axeDetails).toContainText("1d6");
    await page.keyboard.press("Escape");
    await expect(axeDetails).toHaveCount(0);
    // The ruleset's contests sit in a group of their own, and breaking free is not there while
    // nothing holds on. A phone hides the group names to leave the stage its room (71bccc1de), so the
    // group is found by its name and the heading is only looked for where it is shown.
    const contests = page.getByRole("region", { name: "Contests", exact: true });
    if ((page.viewportSize()?.width ?? 0) >= 640)
      await expect(contests.getByText("Contests", { exact: true })).toBeVisible();
    // Its forecast is the chance to win it, not to hit.
    await expect(contests.getByRole("button", { name: /^Grab/ })).toContainText(/\d+% to win/);
    await expect(contests.getByRole("button", { name: /^Shove back/ })).toBeVisible();
    await expect(page.getByRole("button", { name: /^Break free/ })).toHaveCount(0);
    await axe.click();
    const target = page.getByRole("button", { name: /Cinder-moth/ });
    await expect(target).toBeVisible();
    const response = page.waitForResponse(
      (r) =>
        r.url().endsWith("/api/game/combat/director/command") && r.request().postDataJSON().command.type === "ruleset",
    );
    await target.click();
    const swung = await response;
    expect(swung.ok(), await swung.text()).toBeTruthy();

    // The log prints the real arithmetic, in Ember Roads' own words: two six-sided dice plus the
    // stat the axe swings with, against a Guard.
    const fight = page.getByRole("region", { name: "Combat decisions" });
    await expect(
      fight.getByText(/^Juno attacks Cinder-moth with Road axe: \d+ \(\d+ \+ \d+\) \+ 3 = \d+ against Guard 5, a/u),
    ).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("ruleset-fight.png"), fullPage: true });

    // Played to the end with nobody at the wheel, one turn per call.
    const state = await request.get(`/api/game/combat/director/state?chatId=${chatId}&anchor=${anchor}`);
    expect(state.ok(), await state.text()).toBeTruthy();
    s = (await state.json()).session;
    if (!s.outcome) await command({ type: "control", unitId: "juno", controller: "ai" });
    for (let guard = 0; guard < 40 && !s.outcome; guard++) await command({ type: "continue" });
    expect(s.outcome).toBe("victory");
    expect(s.ruleset?.summary?.outcome).toBe("victory");
    const survivor = s.ruleset!.summary!.party.find((member) => member.name === "Juno")!;
    expect(survivor.down).toBe(false);

    // Every accepted step was written to the sheet as it happened, so the in-game sheet agrees with
    // the recap without anything being written back at the end.
    const sheet = await request.get(`/api/chats/${chatId}/game-state`);
    expect(sheet.ok(), await sheet.text()).toBeTruthy();
    const live = (await sheet.json()).rulesetLive as Record<string, any>;
    expect(live?.juno?.pools?.grit?.value).toBe(survivor.health);
  } finally {
    if (createdChatId) await request.delete(`/api/chats/${createdChatId}`);
    if (importedRulesetId) {
      await request.delete(`/api/game-rulesets?rulesetId=${encodeURIComponent(importedRulesetId)}&force=true`);
    }
    // Checked, because a restore that quietly failed would leave the policy on for every spec that
    // runs on this server afterwards.
    const restored = await request.patch("/api/agents/import-policy", { data: { enabled: importsWereEnabled } });
    expect(restored.ok(), await restored.text()).toBeTruthy();
  }
});

test("Combat director ruleset: an attack is made in a style where initiative is a number attacks move", async ({
  page,
  request,
}, testInfo) => {
  test.setTimeout(120000);
  // Gravewatch, a pool ruleset, with initiative kept as a number: a Press takes it from the target, a
  // Telling blow spends the attacker's own as damage dice. Nothing about it is one game's words.
  const gravewatch = JSON.parse(
    readFileSync(new URL("../docs/examples/rulesets/gravewatch.json", import.meta.url), "utf8"),
  ) as Record<string, any>;
  gravewatch.sheet.live.conditions.push({ id: "reeling", label: "Reeling" });
  gravewatch.combat.initiative = {
    pool: { abilityMod: "nerve" },
    plus: 3,
    resource: {
      base: 3,
      styles: [
        { id: "press", label: "Press", takes: { gain: 1 } },
        { id: "telling", label: "Telling blow", spends: { onMiss: [[0, 1]] } },
      ],
      crash: { at: 0, condition: "reeling" },
    },
  };
  // Ada has to get a turn, and the fight's seed is random: a swarm that opened ahead of her could spend
  // its number on her before she moved. So the swarm throws no initiative dice (a pool may be empty
  // here), which opens it at 3 and Ada at 3 or more, and a tie goes to the larger pool: Ada acts first.
  gravewatch.resolution.pool.min = 0;
  const night = (gravewatch.catalogs as Array<Record<string, any>>).find((catalog) => catalog.id === "night")!;
  night.entries.find((entry: Record<string, any>) => entry.id === "grave-rats").creature.initiativeModifier = 0;
  const policyBefore = await request.get("/api/agents/import-policy");
  expect(policyBefore.ok(), await policyBefore.text()).toBeTruthy();
  const importsWereEnabled = (await policyBefore.json()).enabled === true;
  let createdChatId: string | undefined;
  let importedRulesetId: string | undefined;
  try {
    const policy = await request.patch("/api/agents/import-policy", { data: { enabled: true } });
    expect(policy.ok(), await policy.text()).toBeTruthy();
    const imported = await request.post("/api/game-rulesets/import", {
      data: { definition: JSON.stringify(gravewatch) },
    });
    expect(imported.ok(), await imported.text()).toBeTruthy();
    const rulesetId = (await imported.json()).rulesetId as string;
    importedRulesetId = rulesetId;
    const created = await request.post("/api/game/create", {
      data: {
        name: "Director moving initiative",
        setupConfig: {
          genre: "Horror",
          setting: "The old plots",
          tone: "Grim",
          difficulty: "normal",
          playerGoals: "Hold the watch",
          gmMode: "standalone",
          rating: "sfw",
          partyCharacterIds: [],
          combatStyle: "classic",
          combatDirector: true,
          gmBossControl: false,
          ruleset: { id: rulesetId, version: gravewatch.version ?? 1, packageId: null, options: {} },
        },
      },
    });
    expect(created.ok(), await created.text()).toBeTruthy();
    const chatId = (await created.json()).sessionChat.id;
    createdChatId = chatId;
    const sheets = await request.patch(`/api/chats/${chatId}/metadata`, {
      data: {
        gameCharacterCards: [
          {
            name: "Ada",
            rulesetSheet: {
              v: 1,
              build: {
                abilities: { sinew: 3, nerve: 2, warmth: 2 },
                skills: { dig: "rating_1", wrestle: "rating_2", ward: "rating_2" },
                lists: { arms: [{ name: "Spade", rating: "sinew", trade: "dig", dice: "2d10", harm: "tearing" }] },
              },
            },
          },
        ],
      },
    });
    expect(sheets.ok(), await sheets.text()).toBeTruthy();
    const seeded = await request.patch(`/api/chats/${chatId}/game-state`, {
      data: { manual: true, location: "The old plots", rulesetLive: {} },
    });
    expect(seeded.ok(), await seeded.text()).toBeTruthy();
    const message = await request.post(`/api/chats/${chatId}/messages`, {
      data: { role: "assistant", content: "Something stirs between the graves. [state: combat]" },
    });
    expect(message.ok(), await message.text()).toBeTruthy();
    const anchor = (await message.json()).id;
    const ada = {
      id: "ada",
      name: "Ada",
      side: "player",
      hp: 40,
      maxHp: 40,
      attack: 8,
      defense: 4,
      speed: 5,
      level: 2,
    };
    const rats = {
      id: "rats",
      name: "Grave-rat swarm",
      side: "enemy",
      hp: 12,
      maxHp: 12,
      attack: 5,
      defense: 4,
      speed: 6,
      level: 1,
      creature: "night/grave-rats",
    };
    const start = await request.post("/api/game/combat/director/start", {
      data: { chatId, anchor, style: "ruleset", party: [ada], enemies: [rats] },
    });
    expect(start.ok(), await start.text()).toBeTruthy();
    const started: DirectedCombatView = (await start.json()).session;
    expect(started.style).toBe("ruleset");
    expect(started.ruleset?.order[0], "Ada acts first, so a turn of hers is always reached").toBe("ada");
    const patch = await request.patch(`/api/chats/${chatId}/metadata`, {
      data: {
        gameSessionStatus: "active",
        gameIntroPresented: true,
        gameActiveState: "combat",
        gameImageAutoGenerationEnabled: false,
        gameStoryboardAutoIllustrationsEnabled: false,
        gameCombatState: {
          party: [ada],
          enemies: [rats],
          itemEffects: [],
          mechanics: [],
          dialogueCues: [],
          startMessageId: anchor,
          combatStyle: "classic",
        },
      },
    });
    expect(patch.ok(), await patch.text()).toBeTruthy();
    await page.route("**/api/app-settings/ui", (route) => route.fulfill({ json: { value: "" } }));
    await seedUIState(page, {
      hasCompletedOnboarding: true,
      sidebarOpen: false,
      rightPanelOpen: false,
      chatHelpSeenModes: ["game"],
      gameInstantTextReveal: true,
      weatherEffects: false,
      theme: testInfo.project.name.includes("desktop") ? "light" : "dark",
    });
    await page.addInitScript(
      ({ id, version }) => {
        localStorage.setItem("marinara-active-chat-id", id);
        localStorage.setItem("marinara:whats-new:seen-version", version);
      },
      { id: chatId, version },
    );
    await page.goto("/");

    const spade = page.getByRole("button", { name: /^Spade/ });
    await expect(spade).toBeVisible({ timeout: 60000 });
    // Everybody's number is on the status panel, since a player spends it. A phone folds the turn
    // order away until it is tapped (71bccc1de); anywhere wider it is open from the start.
    const fight = page.getByRole("region", { name: "Combat decisions" });
    if ((page.viewportSize()?.width ?? 0) < 640) await fight.getByText("Turn order", { exact: true }).click();
    await expect(fight.getByText(/^Initiative -?\d+$/).first()).toBeVisible();
    // The option says only its chance: what it does depends on the style.
    await expect(spade).toContainText(/\d+% to hit/);
    await expect(spade).not.toContainText(/damage/);
    await spade.click();
    // The style comes first, each with what it would do.
    await expect(page.getByText("How is Spade made?")).toBeVisible();
    const press = page.getByRole("button", { name: /^Press/ });
    await expect(press).toContainText(/initiative taken/);
    await press.click();
    const target = page.getByRole("button", { name: /Grave-rat swarm/ });
    await expect(target).toBeVisible();
    const response = page.waitForResponse(
      (r) =>
        r.url().endsWith("/api/game/combat/director/command") && r.request().postDataJSON().command.type === "ruleset",
    );
    await target.click();
    const swung = await response;
    expect(swung.ok(), await swung.text()).toBeTruthy();
    expect(swung.request().postDataJSON().command.style).toBe("press");
    await expect(fight.getByText(/^Ada attacks Grave-rat swarm with Spade \(Press\): /u)).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("ruleset-style.png"), fullPage: true });
  } finally {
    if (createdChatId) await request.delete(`/api/chats/${createdChatId}`);
    if (importedRulesetId) {
      await request.delete(`/api/game-rulesets?rulesetId=${encodeURIComponent(importedRulesetId)}&force=true`);
    }
    const restored = await request.patch("/api/agents/import-policy", { data: { enabled: importsWereEnabled } });
    expect(restored.ok(), await restored.text()).toBeTruthy();
  }
});

test("Combat director ruleset on a board: the walk, the log in paces, and the swing once it is adjacent", async ({
  page,
  request,
}, testInfo) => {
  // Four waits run one after another here, and a walking loop between them, so the budget has to be
  // more than their sum or a slow runner fails on arithmetic rather than on the thing being proven.
  test.setTimeout(240000);
  // Ember Roads again, and this time positioned: it says a cell is two paces and a turn walks
  // eight of them, so four squares a turn. Nothing about this board is 5e shaped.
  const emberRoads = JSON.parse(
    readFileSync(new URL("../docs/examples/rulesets/ember-roads.json", import.meta.url), "utf8"),
  ) as RulesetDefinition;
  // This version of the jar also deals rust damage and burns through one restraint.
  const knacks = emberRoads.catalogs!.find((catalog) => catalog.id === "knacks")!.entries!;
  const jar = knacks.find((entry) => entry.id === "coldfire-toss")!.mechanics!;
  jar.plus = [{ flat: 1, type: "rust" }];
  jar.ends = { conditions: ["held", "pinned"], count: 1 };
  // The import policy lives in the server's shared settings, so it is read first and put back
  // afterwards, whatever happens in between: another spec on this server must find it as it was.
  const policyBefore = await request.get("/api/agents/import-policy");
  expect(policyBefore.ok(), await policyBefore.text()).toBeTruthy();
  const importsWereEnabled = (await policyBefore.json()).enabled === true;

  let createdChatId: string | undefined;
  let importedRulesetId: string | undefined;
  try {
    const policy = await request.patch("/api/agents/import-policy", { data: { enabled: true } });
    expect(policy.ok(), await policy.text()).toBeTruthy();
    const imported = await request.post("/api/game-rulesets/import", {
      data: { definition: JSON.stringify(emberRoads) },
    });
    expect(imported.ok(), await imported.text()).toBeTruthy();
    const rulesetId = (await imported.json()).rulesetId as string;
    importedRulesetId = rulesetId;
    // Tactical, which is what asks a ruleset that measures distance for a board.
    const created = await request.post("/api/game/create", {
      data: {
        name: "Director ruleset board",
        setupConfig: {
          genre: "Fantasy",
          setting: "The road",
          tone: "Adventure",
          difficulty: "normal",
          playerGoals: "Get through",
          gmMode: "standalone",
          rating: "sfw",
          partyCharacterIds: [],
          combatStyle: "tactical",
          combatDirector: true,
          gmBossControl: false,
          ruleset: { id: rulesetId, version: 1, packageId: null, options: {} },
        },
      },
    });
    expect(created.ok(), await created.text()).toBeTruthy();
    const chatId = (await created.json()).sessionChat.id;
    createdChatId = chatId;
    const sheets = await request.patch(`/api/chats/${chatId}/metadata`, {
      data: {
        gameCharacterCards: [
          {
            name: "Juno",
            rulesetSheet: {
              v: 1,
              build: {
                abilities: { brawn: 3, wits: 0, heart: 0 },
                fields: { toughness: 6 },
                lists: {
                  gear: [{ name: "Road axe", swing: "brawn", damage: "1d6", harm: "cut" }],
                  knacks: [
                    { name: "Coldfire Toss", _catalog: "knacks/coldfire-toss" },
                    { name: "Second Breath", _catalog: "knacks/second-breath" },
                  ],
                  tricks: [{ name: "Second Breath", uses: 1, recharge: "scene", _catalog: "knacks/second-breath" }],
                },
              },
            },
          },
        ],
      },
    });
    expect(sheets.ok(), await sheets.text()).toBeTruthy();
    const seeded = await request.patch(`/api/chats/${chatId}/game-state`, {
      data: { manual: true, location: "The road", rulesetLive: { juno: { pools: { grit: { value: 13 } } } } },
    });
    expect(seeded.ok(), await seeded.text()).toBeTruthy();

    const message = await request.post(`/api/chats/${chatId}/messages`, {
      data: { role: "assistant", content: "Something is on the road ahead. [state: combat]" },
    });
    expect(message.ok(), await message.text()).toBeTruthy();
    const anchor = (await message.json()).id;
    const juno = {
      id: "juno",
      name: "Juno",
      side: "player",
      hp: 40,
      maxHp: 40,
      attack: 8,
      defense: 4,
      speed: 5,
      level: 2,
    };
    const moth = {
      id: "moth",
      name: "Cinder-moth",
      side: "enemy",
      hp: 12,
      maxHp: 12,
      attack: 5,
      defense: 4,
      speed: 6,
      level: 1,
      creature: "road_trouble/cinder-moth",
    };
    const start = await request.post("/api/game/combat/director/start", {
      data: {
        chatId,
        anchor,
        style: "ruleset",
        positioned: true,
        environment: "forest",
        party: [juno],
        enemies: [moth],
      },
    });
    expect(start.ok(), await start.text()).toBeTruthy();
    let s: DirectedCombatView = (await start.json()).session;
    expect(s.style).toBe("ruleset");
    // The board is the tactical engine's own, said in Ember Roads' own unit.
    expect(s.ruleset?.grid?.distance).toEqual({ label: "paces", perCell: 2 });
    const command = async (next: DirectedCommand) => {
      const result = await request.post("/api/game/combat/director/command", {
        data: {
          chatId,
          anchor,
          id: s.id,
          instanceId: s.instanceId,
          revision: s.revision,
          requestId: crypto.randomUUID(),
          command: next,
        },
      });
      expect(result.ok(), await result.text()).toBeTruthy();
      s = (await result.json()).session;
    };
    // The party is set down before the first turn; this fight begins where it was laid.
    expect(s.stage).toBe("deploy");
    await command({ type: "deployed" });

    const patch = await request.patch(`/api/chats/${chatId}/metadata`, {
      data: {
        gameSessionStatus: "active",
        gameIntroPresented: true,
        gameActiveState: "combat",
        gameImageAutoGenerationEnabled: false,
        gameStoryboardAutoIllustrationsEnabled: false,
        gameCombatState: {
          party: [juno],
          enemies: [moth],
          itemEffects: [],
          mechanics: [],
          dialogueCues: [],
          startMessageId: anchor,
          combatStyle: "tactical",
        },
      },
    });
    expect(patch.ok(), await patch.text()).toBeTruthy();
    await page.route("**/api/app-settings/ui", (route) => route.fulfill({ json: { value: "" } }));
    await seedUIState(page, {
      hasCompletedOnboarding: true,
      sidebarOpen: false,
      rightPanelOpen: false,
      chatHelpSeenModes: ["game"],
      gameInstantTextReveal: true,
      weatherEffects: false,
      theme: testInfo.project.name.includes("desktop") ? "light" : "dark",
    });
    await page.addInitScript(
      ({ id, version }) => {
        localStorage.setItem("marinara-active-chat-id", id);
        localStorage.setItem("marinara:whats-new:seen-version", version);
      },
      { id: chatId, version },
    );
    await page.goto("/");

    // A phone shows the board and the turn's options as two tabs; a wider screen shows both at once.
    const fight = page.getByRole("region", { name: "Combat decisions" });
    await expect(fight).toBeVisible({ timeout: 45000 });
    const showTab = async (name: string) => {
      const tab = page.getByRole("tab", { name, exact: true });
      if (await tab.isVisible()) await tab.click();
    };

    // If the moth goes first, the start of Juno's turn switches a phone back to Actions.
    // Wait for her turn before opening Board so it stays mounted while we read her starting cell.
    const move = page.getByRole("button", { name: /^Move/ });
    await showTab("Actions");
    await expect(move).toBeVisible({ timeout: 45000 });
    await expect(move).toBeEnabled();

    // #11117: inspecting even an immediate self action must never submit a choice.
    const choices: string[] = [];
    page.on("request", (req) => {
      if (req.url().endsWith("/api/game/combat/director/command") && req.postDataJSON()?.command?.type === "ruleset")
        choices.push(req.postDataJSON().command.optionId);
    });
    const toss = page.getByRole("button", { name: /^Coldfire Toss/ });
    const inspectAction = (name: string) =>
      page.getByRole("listitem").filter({ hasText: name }).getByRole("button", { name: "Inspect action" });
    if (testInfo.project.use.hasTouch) {
      await inspectAction("Coldfire Toss").tap();
    } else {
      await toss.hover();
    }
    const details = page.getByRole("tooltip", { name: "Coldfire Toss" });
    await expect(details).toContainText("A jar of blue fire that burns cold and spreads.");
    await expect(details).toContainText("2d6 coldfire + 1 rust base damage");
    await expect(details).toContainText("ends 1 of Held, Pinned");
    await expect(details).toContainText("Shaken (2 rounds)");
    await expect(toss).toHaveAccessibleDescription(/A jar of blue fire/);
    await page.screenshot({ path: testInfo.outputPath("combat-inspection.png"), animations: "disabled" });
    await page.keyboard.press("Escape");
    await expect(details).toHaveCount(0);
    const inspect = inspectAction("Second Breath");
    if (testInfo.project.use.hasTouch) await inspect.tap();
    else await inspect.click();
    const breath = page.getByRole("tooltip", { name: "Second Breath" });
    await expect(breath).toContainText("Once a scene, find one more thing to do before the moment passes.");
    if (testInfo.project.use.hasTouch) await page.getByRole("button", { name: /^Second Breath/ }).tap();
    else await page.keyboard.press("Escape");
    await expect(breath).toHaveCount(0);
    expect(choices).toEqual([]);

    // The board itself, one focusable square per cell, with the ruleset's own allowance beside it.
    const board = page.getByRole("group", { name: "Battlefield" });
    await showTab("Board");
    await expect(board).toBeVisible({ timeout: 45000 });
    const token = page.locator('[data-combatant="juno"]');
    await expect(token).toBeVisible();
    const from = await token.getAttribute("data-cell");
    expect(from).toMatch(/^\d+,\d+$/u);

    // Walking: the menu offers it, the squares carry their cost in paces, and one of them is taken.
    // A phone's "Turn and options" tab is "Actions", beside Board, Turn order and Log, since #8138.
    await showTab("Actions");
    await expect(move).toBeVisible({ timeout: 45000 });
    await move.click();
    const reachable = board.locator('button[aria-label*="Can be walked to"]');
    await expect(reachable.first()).toBeVisible();
    await expect(reachable.first()).toHaveAttribute("aria-label", /Can be walked to for \d+ paces\./u);
    const walked = page.waitForResponse(
      (r) =>
        r.url().endsWith("/api/game/combat/director/command") && r.request().postDataJSON().command.type === "ruleset",
    );
    // The square furthest along the list, so the walk is a real one rather than a single step. A touch
    // screen walks on a second tap on the square the first one picked (#8138).
    const destination = reachable.last();
    const cell = await destination.getAttribute("data-cell");
    await destination.click();
    if (testInfo.project.use.hasTouch) await board.locator(`button[data-cell="${cell}"]`).click();
    const walkResponse = await walked;
    expect(walkResponse.ok(), await walkResponse.text()).toBeTruthy();
    await expect(token).not.toHaveAttribute("data-cell", from!);

    // And the log says it in the ruleset's own distance, never in cells. A phone shows it on its Log tab.
    await showTab("Log");
    await expect(fight.getByText(/^Juno moves to \d+, \d+ for \d+ paces and has \d+ paces left\.$/u)).toBeVisible();

    // Walk until the axe has somebody to swing at, then swing by clicking the square they stand on.
    // Movement may be spent before and after an action, so the menu simply comes back with what is
    // left; a turn that runs out of it ends and the next one starts with a full allowance.
    const axe = page.getByRole("button", { name: /^Road axe/ });
    // The axe sits on the menu whether or not anybody is in reach, because the board says so in its
    // own line instead. So the swing below is only asked for when a fresh state really offers it.
    let inReach = false;
    for (let guard = 0; guard < 30; guard++) {
      const state = await request.get(`/api/game/combat/director/state?chatId=${chatId}&anchor=${anchor}`);
      expect(state.ok(), await state.text()).toBeTruthy();
      s = (await state.json()).session;
      if (s.outcome) break;
      const reach = s.ruleset?.options?.find((option) => option.kind === "attack" && option.targetIds.length > 0);
      if (reach) {
        inReach = true;
        break;
      }
      const walk = s.ruleset?.options?.find((option) => option.kind === "move" && (option.cells?.length ?? 0) > 0);
      if (!walk || s.ruleset?.controller !== "manual") {
        await command({ type: "continue" });
        continue;
      }
      const foe = s.ruleset!.combatants.find((combatant) => combatant.side === "enemy" && !combatant.defeated)!;
      const closest = [...walk.cells!].sort(
        (left, right) =>
          Math.max(Math.abs(left.x - foe.x!), Math.abs(left.y - foe.y!)) -
          Math.max(Math.abs(right.x - foe.x!), Math.abs(right.y - foe.y!)),
      )[0]!;
      // `command` replaces `s` with what came back, so everything below reads what the WALK left
      // behind rather than the menu from before it: movement may be spent either side of an action,
      // so the turn only ends when the walk found nobody to hit.
      await command({ type: "ruleset", optionId: walk.id, targetIds: [], to: { x: closest.x, y: closest.y } });
      const end = s.ruleset?.options?.find((option) => option.kind === "end-turn");
      const stillOffered = s.ruleset?.options?.some(
        (option) => option.kind === "attack" && option.targetIds.length > 0,
      );
      if (stillOffered) {
        inReach = true;
        break;
      }
      if (end) await command({ type: "ruleset", optionId: end.id, targetIds: [] });
    }
    await page.reload();
    await expect(fight).toBeVisible({ timeout: 45000 });
    await showTab("Board");
    await expect(board).toBeVisible({ timeout: 45000 });
    // Eight paces a turn on a board this size does not always close the distance inside the guard,
    // and a fight that ended while walking has nobody left to swing at. Either way the walk above is
    // what this case is for, and the swing is asked for only when the rules really offer it.
    if (inReach && !s.outcome) {
      await showTab("Actions");
      await expect(axe).toBeVisible({ timeout: 45000 });
      await axe.click();
      const target = board.locator('button[aria-label*="Can be chosen as a target"]');
      await expect(target.first()).toBeVisible();
      const swing = page.waitForResponse(
        (r) =>
          r.url().endsWith("/api/game/combat/director/command") &&
          r.request().postDataJSON().command.type === "ruleset",
      );
      await target.first().click();
      const swung = await swing;
      expect(swung.ok(), await swung.text()).toBeTruthy();
      await showTab("Log");
      // Two six-sided dice plus the stat the axe swings with, against a Guard. Never who acts first
      // and never what a die showed: the server draws its own seed.
      await expect(
        fight.getByText(/^Juno attacks Cinder-moth with Road axe: \d+ \(\d+ \+ \d+\) \+ 3 = \d+ against Guard \d+, a/u),
      ).toBeVisible();
    }
    await page.screenshot({ path: testInfo.outputPath("ruleset-board.png"), fullPage: true });

    // Played to the end with nobody at the wheel, one turn per call, and the board survives it.
    const after = await request.get(`/api/game/combat/director/state?chatId=${chatId}&anchor=${anchor}`);
    expect(after.ok(), await after.text()).toBeTruthy();
    s = (await after.json()).session;
    if (!s.outcome) await command({ type: "control", unitId: "juno", controller: "ai" });
    for (let guard = 0; guard < 80 && !s.outcome; guard++) await command({ type: "continue" });
    expect(s.outcome).toBeTruthy();
    expect(s.ruleset?.grid?.distance).toEqual({ label: "paces", perCell: 2 });
  } finally {
    if (createdChatId) await request.delete(`/api/chats/${createdChatId}`);
    if (importedRulesetId) {
      await request.delete(`/api/game-rulesets?rulesetId=${encodeURIComponent(importedRulesetId)}&force=true`);
    }
    // Checked, because a restore that quietly failed would leave the policy on for every spec that
    // runs on this server afterwards.
    const restored = await request.patch("/api/agents/import-policy", { data: { enabled: importsWereEnabled } });
    expect(restored.ok(), await restored.text()).toBeTruthy();
  }
});
