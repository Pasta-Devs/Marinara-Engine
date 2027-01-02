import { expect, test, type Page, type Locator } from "@playwright/test";
import { readFileSync } from "node:fs";
import { clickTopbarPanel } from "./topbar-navigation.js";
import { ONE_THEME, isolateSyncedUISettings, seedUIState } from "./ui-state-fixture.js";

const version = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;
const savedPlace = { doc: "agents/memory.md", scrollTop: 99 };
const source = "https://raw.githubusercontent.com/Pasta-Devs/Marinara-Agents/staging/packages/guide-fixture/README.md";
const topics = [
  { id: "overview", title: "Overview", sourceUrl: source },
  { id: "setup", title: "Set up", sourceUrl: source.replace("README.md", "docs/setup.md") },
];
const activate = (page: Page, target: Locator) => (page.viewportSize()!.width < 640 ? target.tap() : target.click());
const starterSets = ["Starter set", "Second set", "Third set"].map((name, i) => ({
  id: "starter-" + i,
  name,
  required: true,
  bytes: 2097152,
  sha256: String(i).repeat(64),
}));
const expansion = { id: "extra", name: "Expansion set", required: false, bytes: 5242880, sha256: "c".repeat(64) };
test.beforeEach(async ({ page }, info) => {
  await page.setViewportSize({ width: info.project.name.startsWith("desktop") ? 1440 : 390, height: 900 });
});

async function setupPackageRoutes(
  page: Page,
  options: {
    theme?: "light" | "dark";
    visualTheme?: "default" | "sillytavern";
    status?: "available" | "cached" | "unavailable";
    tapTimings?: boolean;
    catalogFails?: boolean;
    withHeaderAgents?: boolean;
    packs?: boolean;
    previous?: "plain" | "packs";
  } = {},
) {
  await isolateSyncedUISettings(page);
  await seedUIState(page, {
    hasCompletedOnboarding: true,
    sidebarOpen: false,
    rightPanelOpen: false,
    theme: options.theme ?? "dark",
    visualTheme: options.visualTheme ?? "default",
  });
  await page.addInitScript(
    ({ version, savedPlace, tapTimings }) => {
      localStorage.setItem("marinara:whats-new:seen-version", version);
      sessionStorage.setItem("marinara-docs-viewer-place", JSON.stringify(savedPlace));
      if (tapTimings) localStorage.setItem("marinara-tap-timings", "1");
    },
    { version, savedPlace, tapTimings: options.tapTimings ?? true },
  );
  const manifest = {
    schemaVersion: 1,
    id: "guide-fixture",
    name: "Guide fixture",
    version: "1.0.0",
    description: "A package with topic guides.",
    engine: { min: "2.3.0", maxExclusive: "4.0.0" },
    kind: ["agent"],
    entrypoints: options.withHeaderAgents ? { client: "client.js", agents: "agents.json" } : { agents: "agents.json" },
    ...(options.withHeaderAgents
      ? { contributions: { agentDetail: { agentIds: ["guide-feature-agent"], header: "engine" } } }
      : {}),
    files: options.withHeaderAgents
      ? [
          { path: "client.js", sha256: "0".repeat(64), bytes: 1 },
          { path: "agents.json", sha256: "0".repeat(64), bytes: 1 },
        ]
      : [{ path: "agents.json", sha256: "0".repeat(64), bytes: 1 }],
    permissions: ["ui"],
    ...(options.packs
      ? {
          schemaVersion: 2,
          capabilityApi: { major: 1, minor: 885 },
          builtAgainst: { engineVersion: version, engineCommit: "a".repeat(40) },
          contributions: { contentPacks: [...starterSets, expansion] },
        }
      : {}),
    restartRequired: false,
  };
  await page.route("**/api/capability-packages/catalog", (route) =>
    options.catalogFails
      ? route.fulfill({ status: 500, json: { error: "Catalog unavailable" } })
      : route.fulfill({
          json: {
            schemaVersion: 1,
            generatedAt: "2026-11-25T00:00:00.000Z",
            packages: [
              {
                manifest,
                category: "misc",
                artifact: { url: "https://example.org/fixture.zip", sha256: "a".repeat(64), bytes: 100 },
                documentationUrl: source,
              },
            ],
          },
        }),
  );
  const previous = options.previous && {
    ...manifest,
    version: "0.9.0",
    contributions:
      options.previous === "plain"
        ? undefined
        : {
            contentPacks: [
              { ...starterSets[0], name: "Old starter" },
              { ...expansion, name: "Earlier expansion" },
            ],
          },
  };
  let installed: typeof previous | typeof manifest = previous;
  let optionalContentPacks: string[] = options.previous === "packs" ? [expansion.id] : [];
  if (options.packs) {
    await page.route("**/api/capability-packages/guide-fixture/install", (route) => {
      expect(route.request().postDataJSON().expectedContentPacks).toEqual(starterSets);
      installed = manifest;
      return route.fulfill({ json: { status: "active" } });
    });
    await page.route("**/api/capability-packages/guide-fixture/content-packs/extra", (route) => {
      const { expectedSha256, selected } = route.request().postDataJSON();
      expect(expectedSha256).toBe(expansion.sha256);
      optionalContentPacks = selected ? [expansion.id] : [];
      return route.fulfill({ json: {} });
    });
  }
  await page.route("**/api/capability-packages/installed", (route) =>
    route.fulfill({
      json:
        options.withHeaderAgents || installed
          ? [
              {
                id: manifest.id,
                version: installed?.version ?? manifest.version,
                status: "active",
                readiness: "ready",
                readinessError: null,
                error: null,
                installedAt: "2026-11-25T00:00:00.000Z",
                optionalContentPacks,
                manifest: installed ?? manifest,
              },
            ]
          : [],
    }),
  );
  await page.route("**/api/capability-packages/agents", (route) =>
    route.fulfill({
      json: options.withHeaderAgents
        ? [
            {
              id: "guide-agent",
              packageId: manifest.id,
              name: "Guide Agent",
              description: "Package pipeline agent.",
              phase: "post_processing",
              enabledByDefault: false,
              category: "misc",
              execution: "pipeline",
            },
            {
              id: "guide-feature-agent",
              packageId: manifest.id,
              name: "Guide Feature Agent",
              description: "Custom-UI feature agent.",
              author: "Pasta Devs",
              phase: "post_processing",
              enabledByDefault: false,
              category: "misc",
              execution: "feature",
            },
          ]
        : [],
    }),
  );
  await page.route("**/api/agents", (route) =>
    route.fulfill({
      json: options.withHeaderAgents
        ? [
            {
              id: "custom-agent-1",
              type: "custom-agent-1",
              name: "My Custom Agent",
              description: "User-created custom agent.",
              phase: "post_processing",
              enabled: "true",
              connectionId: null,
              imagePath: null,
              promptTemplate: "Help",
              settings: "{}",
              createdAt: "2026-11-25T00:00:00.000Z",
              updatedAt: "2026-11-25T00:00:00.000Z",
            },
          ]
        : [],
    }),
  );
  await page.route("**/api/library-folders/agents", (route) => route.fulfill({ json: [] }));
  if (options.withHeaderAgents) {
    await page.route("**/api/capability-packages/guide-fixture/client?*", (route) =>
      route.fulfill({
        contentType: "application/javascript",
        body: `
          class GuideFixtureDetail extends HTMLElement {
            set capabilityProps(props) { this._props = props; this.render(); }
            get capabilityProps() { return this._props; }
            connectedCallback() { this.render(); }
            render() {
              const props = this._props || {};
              this.innerHTML = '';
              const wrap = document.createElement('div');
              wrap.className = 'p-4 flex flex-wrap gap-2';
              const topicBtn = document.createElement('button');
              topicBtn.type = 'button';
              topicBtn.textContent = 'Open Set up topic';
              topicBtn.addEventListener('click', () => props.onOpenDocs && props.onOpenDocs('setup'));
              const invalidBtn = document.createElement('button');
              invalidBtn.type = 'button';
              invalidBtn.textContent = 'Open invalid topic';
              invalidBtn.addEventListener('click', () => props.onOpenDocs && props.onOpenDocs('../bad'));
              wrap.append(topicBtn, invalidBtn);
              this.append(wrap);
            }
          }
          if (!customElements.get('marinara-capability-guide-fixture')) {
            customElements.define('marinara-capability-guide-fixture', GuideFixtureDetail);
          }
        `,
      }),
    );
  }
  await page.route("**/api/capability-packages/guide-fixture/release-notes", (route) =>
    route.fulfill({
      json: Array.from({ length: 8 }, (_, index) => ({
        version: `1.0.${8 - index}`,
        date: "2026-11-25",
        notes: `Fixture release ${index + 1}`,
        highlight: false,
      })),
    }),
  );
  await page.route("**/api/capability-packages/guide-fixture/documentation?*", (route) => {
    const guideId = new URL(route.request().url()).searchParams.get("guide") ?? "overview";
    return route.fulfill({
      json: {
        packageId: manifest.id,
        packageVersion: manifest.version,
        guideId,
        title: guideId === "setup" ? "Set up" : "Overview",
        topics,
        status: options.status ?? "available",
        sourceUrl: topics.find((topic) => topic.id === guideId)!.sourceUrl,
        content:
          options.status === "unavailable"
            ? undefined
            : guideId === "setup"
              ? `# Set up\n\nChoose a character.\n\n## Steps\n\n${"Read the instructions for this step.\n\n".repeat(50)}## Troubleshooting\n\n[Return to start](#set-up)`
              : '# Guide fixture\n\nRead the [Set up](docs/setup.md) guide.\n\n[Use `Set up`](docs/setup.md)\n\n[Heading via GitHub](https://github.com/Pasta-Devs/Marinara-Agents/blob/staging/packages/guide-fixture/docs/setup.md#troubleshooting)\n\n`[Inline UI](http://localhost:3000)`\n\n```md\n```js\n[Local UI](http://localhost:3000)\n[Guide](docs/setup.md)\n<details>\n```\n\n<script>window.__guideExecuted = true</script>\n\n<svg onload="window.__guideExecuted=true"></svg>\n\n[Unsafe](javascript:alert(1))\n\n![Unsafe image](data:image/svg+xml,evil)',
        retrievedAt: "2026-11-25T00:00:00.000Z",
      },
    });
  });
}

async function openFixture(
  page: Page,
  options: {
    packs?: boolean;
    previous?: "plain" | "packs";
    theme?: "light" | "dark";
    visualTheme?: "default" | "sillytavern";
    status?: "available" | "cached" | "unavailable";
  } = {},
) {
  await setupPackageRoutes(page, options);
  await page.goto("/");
  await clickTopbarPanel(page, "agents", page.viewportSize()!.width < 640 ? "tap" : "click");
  await page
    .getByRole("region", { name: "Agents", exact: true })
    .getByRole("button", {
      name: options.previous ? /^Agent organizer(?: 1 update)?$/u : "Agent organizer",
      exact: true,
    })
    .click();
  const catalog = page.locator('[data-component="AgentCatalogView"]');
  await catalog
    .getByRole("button", { name: /Guide fixture A package/u })
    .first()
    .click();
  return catalog;
}

for (const previous of ["plain", "packs"] as const) {
  test(`content packs show update requirements over a previous ${previous} install`, async ({ page }) => {
    const catalog = await openFixture(page, { packs: true, previous });
    const article = catalog.locator("article").first();
    const section = article.locator("section").filter({ has: page.getByRole("heading", { name: "Content packs" }) });
    for (const pack of starterSets) await expect(section.getByText(pack.name, { exact: true })).toBeVisible();
    await expect(section).not.toContainText("Old starter");
    await expect(section.getByText(expansion.name, { exact: true })).toHaveCount(0);
    if (previous === "packs") {
      await expect(section.getByRole("button", { name: "Remove Earlier expansion" })).toBeEnabled();
    } else {
      await expect(section.getByRole("button")).toHaveCount(0);
    }
  });
}

test("Install all submits only the content packs the player approved", async ({ page }) => {
  const catalog = await openFixture(page, { packs: true });
  await catalog.getByRole("button", { name: "More actions", exact: true }).click();
  await page.getByRole("menuitem", { name: "Install 1 agent", exact: true }).click();
  const dialog = page.getByRole("dialog").last();
  for (const pack of starterSets) await expect(dialog).toContainText(pack.name);
  await expect(dialog).not.toContainText(expansion.name);
  await dialog.getByRole("button", { name: "Download and install", exact: true }).click();
  await expect(catalog.getByRole("button", { name: "Download Expansion set" })).toBeVisible();
});

test("content packs show the install total and optional downloads need a separate choice", async ({ page }, info) => {
  const catalog = await openFixture(page, {
    packs: true,
    theme: info.project.name === "mobile-chromium" ? "light" : "dark",
  });
  const article = catalog.locator("article").first();
  await expect(article).toBeVisible();
  await expect(article.getByText("Starter set", { exact: true })).toBeVisible();
  await expect(article.getByText("6.0 MB", { exact: true })).toBeVisible();
  await article.getByRole("button", { name: "Get Guide fixture" }).click();
  const dialog = page.getByRole("dialog").last();
  for (const pack of starterSets) await expect(dialog).toContainText(pack.name);
  await expect(dialog).toContainText("6.0 MB");
  await expect(dialog).not.toContainText("Expansion set");
  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(article.getByRole("button", { name: "Download Expansion set" })).toHaveCount(0);
  await article.getByRole("button", { name: "Get Guide fixture" }).click();
  await dialog.getByRole("button", { name: "Download and install", exact: true }).click();
  const download = article.getByRole("button", { name: "Download Expansion set" });
  await download.scrollIntoViewIfNeeded();
  expect((await download.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  await page.screenshot({ path: info.outputPath("content-packs.png"), scale: "css" });
  await download.click();
  await expect(dialog).toContainText("5.0 MB");
  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
  await page.route(
    "**/api/capability-packages/guide-fixture/content-packs/extra",
    (route) => route.fulfill({ status: 502, json: { error: "Interrupted pack download" } }),
    { times: 1 },
  );
  const refresh = page.waitForResponse("**/api/capability-packages/installed");
  await download.click();
  await dialog.getByRole("button", { name: "Download pack", exact: true }).click();
  await refresh;
  await expect(download).toBeEnabled();
  await download.click();
  await dialog.getByRole("button", { name: "Download pack", exact: true }).click();
  await article.getByRole("button", { name: "Remove Expansion set" }).click();
  await expect(dialog).toContainText("saves");
  await dialog.getByRole("button", { name: "Remove pack", exact: true }).click();
  await expect(article.getByRole("button", { name: "Download Expansion set" })).toBeVisible();
  expect(await article.evaluate((node) => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(1);
});

async function openAgentsPanelFixture(
  page: Page,
  options: {
    theme?: "light" | "dark";
    catalogFails?: boolean;
  } = {},
) {
  await setupPackageRoutes(page, {
    theme: options.theme ?? "dark",
    tapTimings: false,
    catalogFails: options.catalogFails,
    withHeaderAgents: true,
  });
  await page.goto("/");
  await clickTopbarPanel(page, "agents", page.viewportSize()!.width < 640 ? "tap" : "click");
  return page.getByRole("region", { name: "Agents", exact: true });
}

for (const visualTheme of ["default", "sillytavern"] as const)
  for (const theme of ONE_THEME) {
    test(`agent guides reuse the docs modal, preserve reading place and collapse history (${visualTheme}, ${theme})`, async ({
      page,
    }, info) => {
      const catalog = await openFixture(page, { theme, visualTheme });
      await expect(catalog.getByText("Fixture release 4", { exact: true })).toHaveCount(0);
      await catalog.getByRole("button", { name: "Show older versions" }).click();
      await expect(catalog.getByText("Fixture release 4", { exact: true })).toBeVisible();
      await catalog.getByRole("button", { name: "Show fewer versions" }).click();
      await expect(catalog.getByText("Fixture release 4", { exact: true })).toHaveCount(0);
      await catalog.getByRole("heading", { name: "Permissions", exact: true }).scrollIntoViewIfNeeded();
      await activate(page, catalog.getByRole("button", { name: "Read how this agent works" }));
      const dialog = page.getByRole("dialog", { name: "Guide fixture guides", exact: true });
      await expect(dialog.getByRole("heading", { name: "Guide fixture", exact: true })).toBeVisible();
      await expect(dialog.getByText("Guide language: English", { exact: true })).toBeVisible();
      await expect(dialog.locator('svg[onload], script, a[href^="javascript:"], img[src^="data:"]')).toHaveCount(0);
      expect(await page.evaluate(() => (window as unknown as Record<string, unknown>).__guideExecuted)).toBeUndefined();
      await activate(page, dialog.getByRole("link", { name: "Set up", exact: true }));
      await expect(dialog.getByText("Choose a character.", { exact: true })).toBeVisible();
      expect(page.context().pages()).toHaveLength(1);
      expect(await page.evaluate(() => (window as unknown as Record<string, unknown>).__guideExecuted)).toBeUndefined();
      if (page.viewportSize()!.width < 640) {
        await dialog.getByRole("button", { name: "Back to guide list" }).tap();
        await dialog.getByRole("button", { name: "Overview", exact: true }).tap();
        await expect(dialog.getByRole("heading", { name: "Guide fixture", exact: true })).toBeVisible();
      }
      await page.screenshot({ path: info.outputPath(`${visualTheme}-${theme}-guide.png`) });
      const readings = await page.locator('[data-component="TapTimings"]').innerText();
      await info.attach("tap-timings", { body: readings, contentType: "text/plain" });
      await dialog.getByRole("button", { name: /^Close /u }).click();
      await expect(catalog.getByRole("heading", { name: "Permissions", exact: true })).toBeVisible();
      expect(await page.evaluate(() => JSON.parse(sessionStorage.getItem("marinara-docs-viewer-place")!))).toEqual(
        savedPlace,
      );
    });
  }

for (const status of ["unavailable", "cached"] as const)
  test(`agent guide ${status} state retains its source`, async ({ page }) => {
    await openFixture(page, { status });
    await page.getByRole("button", { name: "Read how this agent works" }).click();
    const dialog = page.getByRole("dialog", { name: "Guide fixture guides", exact: true });
    if (status === "unavailable") await expect(dialog.getByText(/This guide could not be loaded/u)).toBeVisible();
    else await expect(dialog.getByRole("status")).toContainText("Saved guide, source currently unavailable");
    await expect(dialog.getByRole("link", { name: "View source" })).toHaveAttribute("href", source);
  });

test("agent guide tablet layout keeps topics and content together", async ({ page }, info) => {
  test.skip(!info.project.name.startsWith("desktop"));
  await page.setViewportSize({ width: 744, height: 1000 });
  await openFixture(page);
  await page.getByRole("button", { name: "Read how this agent works" }).click();
  const dialog = page.getByRole("dialog", { name: "Guide fixture guides", exact: true });
  await expect(dialog.getByRole("button", { name: "Set up", exact: true })).toBeVisible();
  await dialog.getByRole("button", { name: "Set up", exact: true }).click();
  await expect(dialog.getByText("Choose a character.", { exact: true })).toBeVisible();
  expect(await dialog.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
  await page.screenshot({ path: info.outputPath("tablet-guide.png") });
});

test("package guide links preserve code examples, GitHub aliases and headings", async ({ page }) => {
  await openFixture(page);
  await page.getByRole("button", { name: "Read how this agent works" }).click();
  const dialog = page.getByRole("dialog", { name: "Guide fixture guides", exact: true });
  await expect(dialog.getByRole("link", { name: "Use `Set up`", exact: true })).toHaveAttribute(
    "href",
    topics[1]!.sourceUrl,
  );
  await expect(dialog.locator("pre code")).toHaveText(
    "```js\n[Local UI](http://localhost:3000)\n[Guide](docs/setup.md)\n<details>",
  );
  await expect(dialog.getByText("[Inline UI](http://localhost:3000)", { exact: true })).toBeVisible();
  await dialog.getByRole("link", { name: "Heading via GitHub", exact: true }).click();
  await expect(dialog.getByRole("heading", { name: "Troubleshooting", exact: true })).toBeInViewport();
  expect(page.context().pages()).toHaveLength(1);
  await dialog.getByRole("link", { name: "Return to start", exact: true }).click();
  await expect(dialog.getByRole("heading", { name: "Set up", exact: true })).toBeInViewport();
});

for (const theme of ONE_THEME) {
  test(`AgentEditor header opens package guides offline, keeps unsaved edits, and skips custom agents (${theme})`, async ({
    page,
  }, info) => {
    const panel = await openAgentsPanelFixture(page, { theme, catalogFails: true });
    await activate(page, panel.getByRole("button", { name: /Guide Agent/u }).first());
    const nameInput = page.getByPlaceholder("Agent name");
    await expect(nameInput).toHaveValue("Guide Agent");
    await nameInput.fill("Guide Agent Edited");
    // The icon shows on every width; narrow layouts hide only the label.
    const dirtyIcon = page.locator('.mari-editor-status[data-state="dirty"] > svg');
    await expect(page.locator(".mari-editor-status")).toHaveAttribute("data-state", "dirty");
    await expect(dirtyIcon).toBeVisible();
    await page.screenshot({ path: info.outputPath(`agent-editor-header-${theme}.png`) });

    const helpButton = page.getByRole("button", { name: "Read how this agent works" });
    await expect(helpButton).toBeVisible();
    await activate(page, helpButton);

    const dialog = page.getByRole("dialog", { name: "Guide Agent guides", exact: true });
    await expect(dialog.getByRole("heading", { name: "Guide fixture", exact: true })).toBeVisible();
    await activate(page, dialog.getByRole("button", { name: /^Close /u }));
    await expect(nameInput).toHaveValue("Guide Agent Edited");
    await expect(page.locator(".mari-editor-status")).toHaveAttribute("data-state", "dirty");
    await expect(dirtyIcon).toBeVisible();

    if (page.viewportSize()!.width < 768) {
      await activate(page, page.getByRole("button", { name: /^Back/u }));
      await activate(page, page.getByRole("button", { name: "Discard", exact: true }));
      if (!(await panel.isVisible())) await clickTopbarPanel(page, "agents", "tap");
    }
    await activate(page, panel.getByRole("button", { name: /My Custom Agent/u }).first());
    await expect(page.getByPlaceholder("Agent name")).toHaveValue("My Custom Agent");
    await expect(page.getByRole("button", { name: "Read how this agent works" })).toHaveCount(0);
  });

  test(`FeatureAgentDetailHost header button and onOpenDocs topic callback (${theme})`, async ({ page }, info) => {
    const panel = await openAgentsPanelFixture(page, { theme });
    await activate(page, panel.getByRole("button", { name: /Guide Feature Agent/u }).first());

    const detail = page.locator('[data-component="FeatureAgentDetailHost"]');
    await expect(detail.getByRole("heading", { name: "Guide Feature Agent", exact: true })).toBeVisible();
    const helpButton = detail.getByRole("button", { name: "Read how this agent works" });
    await expect(helpButton).toBeVisible();
    await expect(detail.getByRole("button", { name: "Manage package" })).toBeVisible();
    await page.screenshot({ path: info.outputPath(`feature-agent-header-${theme}.png`) });

    await activate(page, helpButton);
    const dialog = page.getByRole("dialog", { name: "Guide fixture guides", exact: true });
    await expect(dialog.getByRole("heading", { name: "Guide fixture", exact: true })).toBeVisible();
    await activate(page, dialog.getByRole("button", { name: /^Close /u }));

    await activate(page, detail.getByRole("button", { name: "Open Set up topic", exact: true }));
    await expect(dialog.getByText("Choose a character.", { exact: true })).toBeVisible();
    await page.screenshot({ path: info.outputPath(`feature-agent-topic-modal-${theme}.png`) });
    await activate(page, dialog.getByRole("button", { name: /^Close /u }));

    await activate(page, detail.getByRole("button", { name: "Open invalid topic", exact: true }));
    await expect(dialog.getByRole("heading", { name: "Guide fixture", exact: true })).toBeVisible();
  });
}
