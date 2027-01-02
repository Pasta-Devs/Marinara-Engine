import { expect, test } from "@playwright/test";
import { mkdirSync, readFileSync } from "node:fs";
import { waitForSidebar } from "./topbar-navigation.js";
import { seedUIState } from "./ui-state-fixture.js";

// Run: pnpm exec playwright test e2e/connections-design-reference.e2e.ts (desktop-chromium project)
// Everything is mocked with route.fulfill; no persistent data is read or written.
const version = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;
const now = "2026-01-01T00:00:00.000Z";
const account = (id: string, name: string, provider: string, baseUrl: string, modelCount: number) => ({
  id,
  name,
  provider,
  baseUrl,
  hasApiKey: true,
  apiKeyLast4: "1234",
  hasManagementToken: false,
  showUsageWidget: false,
  showUsageFiveHour: false,
  showUsageWeekly: false,
  treatAsLocalEndpoint: false,
  enabled: true,
  maxRequestsPerMinute: null,
  maxParallelJobs: null,
  profileImportReviewRequired: false,
  modelCount,
  state: "ok",
  createdAt: now,
  updatedAt: now,
});
const connection = (
  id: string,
  name: string,
  provider: string,
  model: string,
  accountId: string | null,
  extra = {},
) => ({
  id,
  name,
  provider,
  baseUrl: "",
  model,
  pinnedModels: "[]",
  imagePath: null,
  maxContext: 128000,
  isDefault: false,
  fallbackForMain: false,
  useForRandom: false,
  defaultForAgents: false,
  fallbackForAgents: false,
  enableCaching: false,
  anthropicExtendedCacheTtl: false,
  cachingAtDepth: 5,
  embeddingModel: null,
  embeddingBaseUrl: null,
  embeddingConnectionId: null,
  openrouterProvider: null,
  imageGenerationSource: null,
  comfyuiWorkflow: null,
  imageService: null,
  imageEndpointId: null,
  imagePromptInstructions: null,
  imageReferenceConnectionId: null,
  videoGenerationSource: null,
  videoService: null,
  videoPromptInstructions: null,
  audioSource: null,
  audioVoice: null,
  audioSoundEffects: false,
  audioMusic: false,
  accountId,
  createdAt: now,
  updatedAt: now,
  ...extra,
});

const bifrost = account("acc-bifrost", "Bifrost Proxy", "custom", "https://llm.home.wubx.de/v1", 5);
const arli = account("acc-arli", "Arli AI", "image_generation", "http://10.0.0.110:8081", 1);
const accounts = [bifrost, arli];
const connections = [
  connection("c-glm", "GLM 5.2", "custom", "nanogpt/zai-org/glm-5.2", bifrost.id, {
    isDefault: true,
    defaultForAgents: true,
  }),
  connection("c-gpt", "GPT-5.5", "custom", "linkapi/openai/gpt-5.5", bifrost.id),
  connection("c-grok", "Grok 4.3", "custom", "arliai/xai/grok-4.3", bifrost.id),
  connection("c-ds", "DeepSeek V3.2", "custom", "nanogpt/deepseek/deepseek-v3.2", bifrost.id),
  connection("c-decision", "Decision provider", "decision", "jev-latest", bifrost.id, {
    decisionSource: "openai",
    credentialsFromConnectionId: "c-glm",
  }),
  connection("c-arli", "Arli Krea2 (VPN)", "image_generation", "Krea-2-Turbo", arli.id, {
    imageGenerationSource: "automatic1111",
    imageService: "arli",
    defaultForAgents: true,
  }),
];

const sizes = [
  { name: "panel-512x768", width: 512, height: 768, deviceScaleFactor: 2 },
  { name: "320", width: 320, height: 720 },
  { name: "390", width: 390, height: 844 },
  { name: "768", width: 768, height: 1024 },
  { name: "1440", width: 1440, height: 960 },
];

test.use({ reducedMotion: "reduce" });
test("connections concept A reference renders without overflow", async ({ browser, baseURL }) => {
  test.setTimeout(120_000);
  mkdirSync(".tmp/concept-a-correction/screenshots", { recursive: true });
  for (const size of sizes) {
    const context = await browser.newContext({
      baseURL,
      viewport: { width: size.width, height: size.height },
      deviceScaleFactor: size.deviceScaleFactor ?? 1,
      reducedMotion: "reduce",
    });
    const page = await context.newPage();
    await page.route("**/api/**", (route) => route.abort());
    await page.route("**/api/app-settings/ui", (route) => route.fulfill({ json: { value: "" } }));
    // Reads are mocked; any other /api write is blocked so persistent data never changes.
    await page.route("**/api/connections", (route) =>
      route.request().method() === "GET" ? route.fulfill({ json: connections }) : route.abort(),
    );
    await page.route("**/api/connection-accounts", (route) =>
      route.request().method() === "GET" ? route.fulfill({ json: accounts }) : route.abort(),
    );
    await seedUIState(page, {
      hasCompletedOnboarding: true,
      sidebarOpen: false,
      rightPanelOpen: true,
      rightPanel: "connections",
      chibiProfessorMariEnabled: false,
      theme: "dark",
      appAccentColor: "#ff4fa3",
    });
    await page.addInitScript((v) => localStorage.setItem("marinara:whats-new:seen-version", v), version);
    await page.goto("/");
    const panel = page.locator("[data-connections-panel]");
    await expect(panel).toBeVisible({ timeout: 30_000 });
    await waitForSidebar(page);
    await expect(panel).toContainText("Bifrost Proxy");
    await expect(panel).toContainText("Arli AI");
    await expect(panel.locator("[data-connection-account-id] [data-connection-group-count]")).toHaveCount(2);
    // The Decision row borrows credentials from GLM, so all 5 stay under Bifrost.
    const proxy = panel.locator('[data-connection-account-id="acc-bifrost"]');
    await expect(proxy.locator("[data-connection-id]")).toHaveCount(5);
    await expect(panel.locator("[data-connection-id]")).toHaveCount(6);

    // A proxy's upstreams are foldable headings in one well; the unprefixed Decision model sits under "Other models".
    await expect(proxy.locator("[data-connection-upstream]")).toHaveCount(3);
    for (const [upstream, label, count] of [
      ["nanogpt", "NanoGPT", 2],
      ["linkapi", "LinkAPI", 1],
      ["arliai", "ArliAI", 1],
    ] as const) {
      const section = proxy.locator(`[data-connection-upstream="${upstream}"]`);
      const heading = section.locator(".mari-connection-model-section-head");
      await expect(heading).toContainText(label);
      await expect(heading).toHaveAttribute("aria-expanded", "true");
      await expect(section.locator("[data-connection-id]")).toHaveCount(count);
    }
    await expect(proxy.getByRole("button", { name: /^Other models/ })).toBeVisible();
    // No "Add models" row per card: "+ Add" at the top and the card's ⋯ menu are the doors.
    await expect(panel.locator("[data-add-models]")).toHaveCount(0);

    // No "Chat" word: only the non-chat kinds get an outlined pill.
    const pills = panel.locator("[data-connection-id] [data-connection-type]");
    await expect(pills).toHaveCount(2);
    await expect(panel.locator('[data-connection-id="c-decision"] [data-connection-type]')).toHaveText("Decision");
    await expect(panel.locator('[data-connection-id="c-arli"] [data-connection-type]')).toHaveText("Image");
    for (const pill of await pills.all()) {
      expect(await pill.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
      expect(
        await pill.evaluate(
          // One line: its line height plus the outline's two 1px borders.
          (el) => el.getBoundingClientRect().height <= parseFloat(getComputedStyle(el).lineHeight) + 3,
        ),
      ).toBe(true);
    }

    // Two role names show; a third or more folds into "+N" with the full list in its tooltip.
    await expect(panel.locator("[data-connection-role]")).toHaveCount(2);
    const glmRole = panel.locator('[data-connection-id="c-glm"] [data-connection-role]');
    await expect(glmRole).toHaveAttribute("title", "Main, Agents");
    await expect(glmRole.locator("> span")).toHaveCount(2);
    await expect(glmRole.locator("> span").first()).toHaveText("Main");
    await expect(glmRole.locator("> span").nth(1)).toHaveText("Agents");
    await expect(panel.locator('[data-connection-id="c-arli"] [data-connection-role]')).toHaveText("Images");
    for (const role of await panel.locator("[data-connection-role] > span").all())
      expect(await role.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);

    // Rows stay two lines at every width.
    for (const row of await panel.locator("[data-connection-id] .mari-connection-model-choice").all())
      expect(await row.evaluate((el) => el.getBoundingClientRect().height)).toBeLessThanOrEqual(72);
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
    expect(await panel.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(false);

    // The picture tiles (card heading and model row) are their own buttons and open the picture menu.
    for (const name of ["Change picture for Bifrost Proxy", "Change picture for GLM 5.2"]) {
      await panel.getByRole("button", { name, exact: true }).click();
      const menu = page.getByRole("menu");
      await expect(menu.getByRole("menuitem")).toHaveText([
        "Upload image",
        "Choose service logo",
        "Use letters",
        "Reset to default",
      ]);
      // An outside press closes the menu (Escape would also close a narrow panel): the panel's top corner.
      const corner = (await panel.boundingBox())!;
      await page.mouse.click(corner.x + 2, corner.y + 2);
      await expect(menu).toHaveCount(0);
    }

    const base = `.tmp/concept-a-correction/screenshots/${size.name}`;
    await page.screenshot({ path: `${base}-screen.png` });
    await panel.screenshot({ path: `${base}-panel.png` });
    if (size.width === 512) {
      const card = panel.locator('[data-connection-account-id="acc-bifrost"]');
      await card.scrollIntoViewIfNeeded();
      await card.screenshot({ path: `${base}-bifrost.png` });
    }
    if (size.name !== "panel-512x768") await page.screenshot({ path: `${base}-full.png` });
    if (size.width === 320) {
      const standalone = connection("c-standalone", "Standalone fixture", "custom", "local/fixture", null);
      // A second Model with no account brings the list to 8, where the search box shows.
      const spare = connection("c-standalone-2", "Second standalone", "custom", "local/fixture-2", null);
      await page.route("**/api/connections", (route) => route.fulfill({ json: [...connections, standalone, spare] }));
      await page.reload();
      await waitForSidebar(page);
      const search = panel.getByRole("searchbox", { name: /^Search \d+ models?$/u });
      const row = panel.locator('[data-connection-id="c-standalone"]');
      // A search lists a Model with no account in place.
      await search.fill("Standalone fixture");
      await expect(row).toBeVisible();
      expect(await row.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
      await search.fill("");
      await panel.locator('[data-connections-row="other"]').click();
      await expect(row).toBeVisible();
      expect(await row.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    }
    await context.close();
  }
});

// The card header (name alone on line 1), the usage meter, cost badges and Escape inside ⋯ menus.
// Mocked like the test above; screenshots go to .tmp/combined-design/result-f/.
const nanoAccount = {
  ...account("acc-nano", "NanoGPT subscription with a long name", "nanogpt", "https://nano-gpt.com/api/v1", 2),
  showUsageWidget: true,
  showUsageWeekly: true,
  billing: null,
};
const claudeAccount = {
  ...account("acc-claude", "Claude Max", "claude_subscription", "", 1),
  showUsageWidget: true,
  showUsageFiveHour: true,
  showUsageWeekly: true,
  billing: "plan",
};
const sliceFConnections = [
  connection("c-nano-a", "GLM 5.2", "nanogpt", "zai-org/glm-5.2", nanoAccount.id, { isDefault: true }),
  connection("c-nano-b", "GPT-5.5", "nanogpt", "openai/gpt-5.5", nanoAccount.id),
  connection("c-claude", "Claude Opus", "claude_subscription", "claude-opus-4", claudeAccount.id),
];
const resetAt = Date.parse("2026-01-01T14:20:00.000Z");
const usage: Record<string, unknown> = {
  "c-claude": {
    provider: "claude_subscription",
    plan: "max",
    windows: [
      { id: "five_hour", used: null, remaining: null, percentUsed: 0.42, resetAt, degraded: false },
      { id: "seven_day", used: null, remaining: null, percentUsed: 0.18, resetAt, degraded: false },
    ],
  },
  "c-nano-a": {
    provider: "nanogpt",
    active: true,
    state: "active",
    limits: { dailyInputTokens: null, weeklyInputTokens: 60_000_000, dailyImages: null },
    dailyInputTokens: null,
    weeklyInputTokens: { used: 61_000_000, remaining: 0, percentUsed: 1.02, resetAt, degraded: false },
    dailyImages: null,
    currentPeriodEnd: null,
    credential: "api_key",
  },
};
const nanoCatalog = {
  billing: null,
  fetchedAt: new Date(Date.now() - 5 * 60_000).toISOString(),
  models: [
    { id: "zai-org/glm-5.2", name: "GLM 5.2", context: 200_000, cost: "included" },
    { id: "openai/gpt-5.5", name: "GPT-5.5", context: 400_000, cost: "multiplier:2" },
    { id: "anthropic/claude-opus-4", name: "Claude Opus 4", cost: "paid" },
    { id: "old/model-1", name: "Old model", cost: "included", deprecated: true, retiresAt: "2026-11-30" },
  ],
};

for (const [size, theme] of [
  { name: "390", width: 390, height: 844 },
  { name: "1440", width: 1440, height: 960 },
].flatMap((size) => (["dark", "light"] as const).map((theme) => [size, theme] as const))) {
  test(`slice F: card header, usage meter, cost badges and Escape at ${size.name} ${theme}`, async ({
    browser,
    baseURL,
  }) => {
    test.setTimeout(90_000);
    const out = ".tmp/combined-design/result-f";
    mkdirSync(out, { recursive: true });
    const context = await browser.newContext({
      baseURL,
      viewport: { width: size.width, height: size.height },
      reducedMotion: "reduce",
    });
    const page = await context.newPage();
    await page.route("**/api/**", (route) => route.abort());
    await page.route("**/api/app-settings/ui", (route) => route.fulfill({ json: { value: "" } }));
    await page.route("**/api/connections", (route) =>
      route.request().method() === "GET" ? route.fulfill({ json: sliceFConnections }) : route.abort(),
    );
    await page.route("**/api/connection-accounts", (route) =>
      route.request().method() === "GET" ? route.fulfill({ json: [nanoAccount, claudeAccount] }) : route.abort(),
    );
    let usageRequests = 0;
    await page.route("**/api/connections/*/subscription-usage", (route) => {
      usageRequests += 1;
      const id = new URL(route.request().url()).pathname.split("/").at(-2)!;
      return usage[id] ? route.fulfill({ json: usage[id] }) : route.fulfill({ status: 404, json: {} });
    });
    await page.route(/\/api\/connections\/[^/]+\/models(\?.*)?$/, (route) => route.fulfill({ json: nanoCatalog }));
    await seedUIState(page, {
      hasCompletedOnboarding: true,
      sidebarOpen: false,
      rightPanelOpen: true,
      rightPanel: "connections",
      chibiProfessorMariEnabled: false,
      theme,
    });
    await page.addInitScript((v) => localStorage.setItem("marinara:whats-new:seen-version", v), version);
    await page.goto("/");
    const panel = page.locator("[data-connections-panel]").filter({ visible: true });
    await expect(panel).toBeVisible({ timeout: 30_000 });

    await waitForSidebar(page);
    // Line 1 is the name alone; the count moved to line 2 with the plan word and host.
    const claude = panel.locator('[data-connection-account-id="acc-claude"]');
    const nano = panel.locator('[data-connection-account-id="acc-nano"]');
    const nanoHeading = nano.locator("[data-connection-group-heading] strong");
    // Line 1 shows the account's own name; line 2 holds facts only and never repeats it.
    await expect(nanoHeading).toHaveText("NanoGPT subscription with a long name");
    await expect(nano.locator("[data-connection-group-heading]")).toContainText("2 starred · nano-gpt.com");
    await expect(nano.locator("[data-connection-identity-meta]")).not.toContainText("long name");
    await expect(nanoHeading.locator("[data-connection-group-count]")).toHaveCount(0);
    await expect(nano.locator("[data-connection-group-count]")).toHaveText("2 starred");
    const countTop = await nano
      .locator("[data-connection-group-count]")
      .evaluate((el) => el.getBoundingClientRect().top);
    const nameBottom = await nanoHeading.evaluate((el) => el.getBoundingClientRect().bottom);
    expect(countTop).toBeGreaterThanOrEqual(nameBottom - 1);
    // The plan word lives on the account's page now; the heading keeps the count.
    await expect(claude.locator("[data-connection-group-heading]")).toContainText("1 starred");
    await expect(claude.locator("[data-connection-group-heading]")).not.toContainText("Plan");

    // The usage meter: two windows, the limit reads as the problem; still there with the card folded.
    const claudeMeter = claude.locator("[data-connection-usage-meter]");
    await expect(claudeMeter.locator('[data-usage-window="five_hour"]')).toContainText("42% of 5-hour limit used");
    await expect(claudeMeter.locator('[data-usage-window="seven_day"]')).toContainText("18% of weekly limit used");
    await expect(claudeMeter).toHaveAttribute("title", /5-hour window: 42% used, resets/);
    const nanoWeek = nano.locator('[data-connection-usage-meter] [data-usage-window="week"]');
    await expect(nanoWeek).toHaveAttribute("data-usage-level", "limit");
    await expect(nanoWeek).toContainText(/weekly limit reached · resets/);
    await claude.locator("[data-connections-toggle]").click();
    await expect(claude.locator("[data-connection-id]")).toHaveCount(0);
    await expect(claudeMeter).toBeVisible();
    await claude.locator("[data-connections-toggle]").click();
    // One request per Connection: the meter shares the widget's query.
    expect(usageRequests).toBe(2);
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
    // The Jobs box is the same box every connection card is, and the rows sit on the panel's own paint: no blue tint
    // and no navy app background. Since #9053 that box has no fill of its own, only a
    // thin accent edge (the chrome panel border), so the rows still read as one group. Since #10353 the Jobs box is
    // on its own tab, so each tab is read in turn.
    const readPaint = (element: Element) => {
      const paint = (css: string) => {
        const probe = document.createElement("span");
        probe.style.backgroundColor = css;
        element.append(probe);
        const value = getComputedStyle(probe).backgroundColor;
        probe.remove();
        return value;
      };
      const background = (selector: string) =>
        [...element.querySelectorAll(selector)].map((node) => getComputedStyle(node).backgroundColor);
      return {
        groups: background(".mari-connection-group"),
        edges: [
          ...new Set(
            [...element.querySelectorAll(".mari-connection-group")].map((node) => {
              const style = getComputedStyle(node);
              return `${style.borderTopWidth} ${style.borderTopStyle} ${style.borderTopColor}`;
            }),
          ),
        ],
        edge: (() => {
          const probe = document.createElement("span");
          probe.style.borderTop = "1px solid var(--marinara-chat-chrome-panel-border)";
          element.append(probe);
          const value = getComputedStyle(probe);
          const edge = `${value.borderTopWidth} ${value.borderTopStyle} ${value.borderTopColor}`;
          probe.remove();
          return edge;
        })(),
        wells: [...new Set(background(".mari-connection-model-well"))],
        sidebar: paint("var(--sidebar)"),
      };
    };
    const tab = (name: RegExp) =>
      panel.locator('[data-component="ConnectionsTabs"]').getByRole("tab", { name }).click();
    const cards = await panel.evaluate(readPaint);
    await page.screenshot({ path: `${out}/panel-${size.name}-${theme}.png` });
    await tab(/^Jobs/u);
    await expect(panel.locator("[data-connections-jobs-page]")).toBeVisible();
    const jobs = await panel.evaluate(readPaint);
    await tab(/^Accounts$/u);
    expect(jobs.groups).toHaveLength(1);
    expect(cards.groups.length).toBeGreaterThan(0);
    expect(jobs.groups[0]).toBe(cards.groups[0]);
    expect(cards.groups[0]).toBe("rgba(0, 0, 0, 0)");
    expect([...new Set([...cards.edges, ...jobs.edges])]).toEqual([cards.edge]);
    expect([...new Set([...cards.wells, ...jobs.wells])]).toEqual([cards.sidebar]);

    // Escape closes a ⋯ menu or the picture menu, never the panel under it.
    await nano.getByRole("button", { name: "Actions for NanoGPT subscription with a long name" }).click();
    await expect(page.getByRole("menu")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("menu")).toHaveCount(0);
    await expect(panel).toBeVisible();
    await panel.getByRole("button", { name: "Change picture for GLM 5.2", exact: true }).click();
    await expect(page.getByRole("menuitem", { name: "Upload image" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("menu")).toHaveCount(0);
    await expect(panel).toBeVisible();

    // The Add models catalog: shared rows with cost badges, a retiring hint and "Updated …".
    await nano.getByRole("button", { name: "Actions for NanoGPT subscription with a long name" }).click();
    await page.getByRole("menuitem", { name: "Add model", exact: true }).click();
    // #8456: opened from an account, the window is titled with its step, "Add models to <account>".
    const catalog = page.getByRole("dialog", {
      name: "Add models to NanoGPT subscription with a long name",
      exact: true,
    });
    // NanoGPT also offers image and video: the screen opens on Chat, and its chips switch kinds.
    await expect(catalog.locator('[data-add-connection-capability="chat"]')).toHaveAttribute("aria-pressed", "true");
    await expect(catalog.locator('[data-model-id="zai-org/glm-5.2"] [data-model-cost="included"]')).toHaveText("Plan");
    await expect(catalog.locator('[data-model-id="openai/gpt-5.5"] [data-model-cost="multiplier"]')).toHaveText(
      "Plan ×2",
    );
    await expect(catalog.locator('[data-model-id="anthropic/claude-opus-4"] [data-model-cost="paid"]')).toHaveText(
      "Paid",
    );
    await expect(catalog.locator('[data-model-id="old/model-1"] [data-model-retiring]')).toContainText("Retiring");
    await expect(catalog.locator("[data-model-updated]")).toContainText(/Updated \d+m ago/);
    // On a phone a badged row keeps its id readable; the context size moves to the tooltip.
    const glmMeta = catalog.locator('[data-model-id="zai-org/glm-5.2"] [data-model-metadata]');
    if (size.width < 640) await expect(glmMeta).toBeHidden();
    else await expect(glmMeta).toBeVisible();
    await expect(catalog.locator('[data-model-id="zai-org/glm-5.2"] .mari-connection-model-choice')).toHaveCount(1);
    await page.screenshot({ path: `${out}/add-models-${size.name}-${theme}.png` });
    await page.keyboard.press("Escape");
    await expect(catalog).toHaveCount(0);

    // The catalog is now cached, so the panel rows and the Defaults box wear the same badges.
    await expect(nano.locator('[data-connection-id="c-nano-a"] [data-model-cost="included"]')).toBeVisible();
    await expect(nano.locator('[data-connection-id="c-nano-b"] [data-model-cost="multiplier"]')).toHaveText("Plan ×2");
    await tab(/^Jobs/u);
    await expect(panel.locator('[data-defaults-role="main"] [data-model-cost="included"]')).toBeVisible();
    await tab(/^Accounts$/u);

    // One panel setting hides every badge.
    await panel.getByRole("button", { name: "More actions", exact: true }).click();
    const toggle = page.getByRole("menuitemcheckbox", { name: "Show cost badges" });
    await expect(toggle).toHaveAttribute("aria-checked", "true");
    await toggle.click();
    await expect(panel.locator("[data-model-cost]")).toHaveCount(0);
    await tab(/^Jobs/u);
    await expect(panel.locator('[data-defaults-role="main"]')).toBeVisible();
    await expect(panel.locator("[data-model-cost]")).toHaveCount(0);
    await context.close();
  });
}

// Edit account of a DeepSeek account says until when DeepSeek charges half, from the clock alone: outside reads are
// not allowed here. The prices next to its models follow the same hours. Mocked like the tests above.
test("DeepSeek's half-price hours and prices change on the hour, only at its own address @desktop-only", async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({ baseURL, timezoneId: "America/New_York", reducedMotion: "reduce" });
  const page = await context.newPage();
  // A Friday, 4:58 AM in New York: DeepSeek's last peak hour of the week ends at 10:00 UTC.
  await page.clock.install({ time: new Date("2027-01-08T09:58:00Z") });
  const official = { ...account("acc-ds", "DeepSeek", "deepseek", "", 1), balanceSource: "deepseek", usageKeys: {} };
  const proxy = { ...official, id: "acc-ds-proxy", name: "DeepSeek proxy", baseUrl: "https://proxy.example/v1" };
  await page.route("**/api/**", (route) => route.abort());
  await page.route("**/api/app-settings/ui", (route) => route.fulfill({ json: { value: "" } }));
  await page.route("**/api/connection-accounts", (route) => route.fulfill({ json: [official, proxy] }));
  await page.route("**/api/connections", (route) =>
    route.fulfill({
      json: [official, proxy].map(({ id }) => connection(`c-${id}`, "V4 Pro", "deepseek", "deepseek-v4-pro", id)),
    }),
  );
  // The server marks only the prices of DeepSeek's own API; "Other" stands for a price without the mark.
  const model = (id: string, name: string, prompt: number, completion: number, marked: boolean) => ({
    id,
    name,
    cost: "paid",
    pricing: { prompt, completion, source: "models.dev", fetchedAt: now, ...(marked ? { doublesAtPeak: true } : {}) },
  });
  await page.route(/\/api\/connections\/[^/]+\/models(\?.*)?$/, (route) => {
    const own = route.request().url().includes(`/c-${official.id}/`);
    return route.fulfill({
      json: {
        billing: null,
        fetchedAt: now,
        models: [
          model("deepseek-v4-pro", "V4 Pro", 0.66, 1.98, own),
          model("deepseek-next", "Next", 0.15, 0.6, own),
          model("other", "Other", 0.2, 0.8, false),
        ],
      },
    });
  });
  await seedUIState(page, {
    hasCompletedOnboarding: true,
    chibiProfessorMariEnabled: false,
    rightPanelOpen: true,
    rightPanel: "connections",
  });
  await page.addInitScript((v) => localStorage.setItem("marinara:whats-new:seen-version", v), version);
  await page.goto("/");
  const openAccount = (accountId: string) =>
    page.evaluate(async (accountId) => {
      const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
      useUIStore.getState().openModal("connection-account", { accountId });
    }, accountId);
  const editor = page.getByRole("dialog", { name: "Edit account", exact: true });
  const usage = editor.locator("[data-connection-usage]");
  const price = (accountId: string) =>
    page.locator(`[data-connections-panel] [data-connection-id="c-${accountId}"] [data-model-cost="price"]`);

  await expect(price(official.id)).toHaveText("$1.32 · $3.96");
  await expect(price(official.id)).toHaveAttribute("title", /\nFull price until 5:00\sAM, then half price$/);
  await openAccount(official.id);
  const hours = usage.locator("[data-price-hours]");
  await expect(hours).toContainText("Full price until 5:00 AM, then half price");
  await expect(hours.getByRole("link", { name: /^DeepSeek's prices/ })).toHaveAttribute(
    "href",
    "https://api-docs.deepseek.com/quick_start/pricing",
  );
  await page.clock.fastForward("02:00");
  await expect(hours).toContainText("Half price until Sunday, 8:00 PM");
  await expect(price(official.id)).toHaveText("$0.66 · $1.98");
  await expect(price(official.id)).toHaveAttribute("title", /\nHalf price until Sunday, 8:00\sPM$/);
  await expect(price(proxy.id)).toHaveText("$0.66 · $1.98");
  await expect(price(proxy.id)).not.toHaveAttribute("title", /price until/);

  await editor.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(editor).toHaveCount(0);
  await openAccount(proxy.id);
  await expect(editor.locator("[data-account-name]")).toHaveValue("DeepSeek proxy");
  await expect(usage).toBeVisible();
  await expect(hours).toHaveCount(0);
  await editor.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(editor).toHaveCount(0);

  // The picker sorts what it does not recommend by the price of the moment, and its details show that price. Peak
  // hours begin again on Monday, 01:00 UTC.
  await page.getByRole("button", { name: "Actions for DeepSeek", exact: true }).click();
  await page.getByRole("menuitem", { name: "Add model", exact: true }).click();
  const picker = page.getByRole("dialog", { name: "Add models to DeepSeek", exact: true });
  await picker.getByRole("combobox", { name: "Sort models" }).click();
  await page.getByRole("option", { name: "Cheapest first" }).click();
  const order = () =>
    picker
      .locator('[data-model-section="all"] [data-model-id]')
      .evaluateAll((rows) => rows.map((row) => row.getAttribute("data-model-id")));
  await expect.poll(order).toEqual(["deepseek-next", "other"]);
  await picker.locator('[data-model-id="deepseek-next"]').hover();
  const detail = picker.locator("[data-model-detail]");
  await expect(detail).toContainText("$0.15 in · $0.60 out per 1M tokens");
  await page.clock.fastForward(63 * 3_600_000);
  await expect.poll(order).toEqual(["other", "deepseek-next"]);
  await expect(detail).toContainText("$0.30 in · $1.20 out per 1M tokens");
  await context.close();
});
