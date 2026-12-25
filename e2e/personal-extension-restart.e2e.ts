import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { waitForSidebar } from "./topbar-navigation.js";
import { seedUIState } from "./ui-state-fixture";

// #7260: when the sandbox stops a client extension's worker, the host must
// remove its dead controls, say so, and start a fresh sandbox on Restart.
const version = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;
const fixtures = [
  { id: "restart-fixture", name: "Restart Fixture", contentHash: `sha256:${"a".repeat(64)}` },
  { id: "other-fixture", name: "Other Fixture", contentHash: `sha256:${"b".repeat(64)}` },
] as const;
type Fixture = (typeof fixtures)[number];

// Stands in for the server sandbox bootstrap: it registers one top-bar button
// as soon as it loads, like a real extension does on start-up.
const fixtureSandbox = (fixture: Fixture) => `<!doctype html><script>
window.parent.postMessage({
  channel: "marinara-personal-extension",
  type: "ui-contribution-register",
  contentHash: ${JSON.stringify(fixture.contentHash)},
  contribution: { id: "fixture-action", kind: "button", label: "Fixture action", icon: "sparkles" },
}, "*");
</script>`;

async function openHomeWithFixtureExtension(page: Page) {
  await page.route("**/api/app-settings/ui", (route) =>
    route.fulfill({ json: route.request().method() === "GET" ? { value: "" } : { success: true } }),
  );
  await page.route("**/api/personal-extensions/runtime/client", (route) =>
    route.fulfill({
      json: fixtures.map((fixture) => ({
        id: fixture.id,
        name: fixture.name,
        description: "",
        capabilities: [],
        contentHash: fixture.contentHash,
        executionMode: "sandboxed",
        runtimeUrl: `/api/personal-extensions/${fixture.id}/sandbox.html?hash=${encodeURIComponent(fixture.contentHash)}`,
        styleUrl: null,
      })),
    }),
  );
  for (const fixture of fixtures) {
    await page.route(`**/api/personal-extensions/${fixture.id}/sandbox.html*`, (route) =>
      route.fulfill({ contentType: "text/html; charset=utf-8", body: fixtureSandbox(fixture) }),
    );
  }
  await seedUIState(page, {
    hasCompletedOnboarding: true,
    sidebarOpen: false,
    rightPanelOpen: false,
    chibiProfessorMariEnabled: false,
  });
  await page.addInitScript((appVersion) => {
    localStorage.setItem("marinara:whats-new:seen-version", appVersion);
  }, version);
  await page.goto("/");
}

async function postFromSandbox(page: Page, fixture: Fixture, message: Record<string, unknown>) {
  const sandbox = page.frames().find((frame) => frame.url().includes(`/${fixture.id}/sandbox.html`));
  if (!sandbox) throw new Error(`The ${fixture.name} sandbox is not running`);
  await sandbox.evaluate(
    (data) => window.parent.postMessage({ channel: "marinara-personal-extension", ...data }, "*"),
    { ...message, contentHash: fixture.contentHash },
  );
}

const stoppedMessage = {
  type: "error",
  stopped: true,
  message: "Browser extension was stopped because its sandbox became unresponsive",
};

test("a stopped client extension drops its controls and Restart starts a fresh sandbox", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chromium", "Top-bar extension buttons sit in the More menu on phones.");
  await openHomeWithFixtureExtension(page);

  const [restarted, other] = fixtures;
  const sandboxes = (fixture: Fixture) => page.locator(`iframe[data-personal-extension-sandbox="${fixture.id}"]`);
  const action = (fixture: Fixture) =>
    page.locator('[data-component="TopBar"]').getByTitle(`Fixture action (${fixture.name})`, { exact: true });
  const notice = (fixture: Fixture) =>
    page.locator("[data-sonner-toast]").filter({ hasText: `${fixture.name} stopped working.` });
  for (const fixture of fixtures) {
    await expect(action(fixture)).toBeVisible();
    await expect(sandboxes(fixture)).toHaveCount(1);
  }
  await sandboxes(restarted).evaluate((iframe) => iframe.setAttribute("data-fixture-generation", "first"));

  // An ordinary extension error keeps the extension and its controls.
  await postFromSandbox(page, restarted, { type: "error", message: "Fixture handler failed" });
  await expect(notice(restarted)).toHaveCount(0);
  await expect(action(restarted)).toBeVisible();

  // A sandbox-stopped worker removes the dead controls and shows a notice.
  // Stop the other extension first so the restarted one's notice is in front.
  for (const fixture of [other, restarted]) await postFromSandbox(page, fixture, stoppedMessage);
  for (const fixture of fixtures) {
    await expect(notice(fixture)).toBeVisible();
    await expect(action(fixture)).toHaveCount(0);
    await expect(sandboxes(fixture)).toHaveCount(0);
  }
  await expect(notice(restarted).getByText("Its buttons and panels are hidden until you restart it.")).toBeVisible();

  // Restart starts only the chosen extension, in a fresh sandbox.
  await notice(restarted).getByRole("button", { name: "Restart", exact: true }).click();
  await expect(sandboxes(restarted)).toHaveCount(1);
  await expect(sandboxes(restarted)).not.toHaveAttribute("data-fixture-generation", "first");
  await expect(action(restarted)).toBeVisible();
  await expect(sandboxes(other)).toHaveCount(0);
  await expect(action(other)).toHaveCount(0);
});

// #9042: a long extension editor keeps its way back to the list pinned, and the phone's Back takes the same step.
test("the extension editor keeps its back link pinned and Back returns to the list", async ({ page }, info) => {
  const stamp = "2026-11-11T00:00:00.000Z";
  const fixture = {
    id: "step-back-fixture",
    name: "Step Back Fixture",
    version: "1.0.0",
    description: "A long extension for the step-back proof.",
    runtime: "client",
    capabilities: [],
    css: null,
    js: Array.from({ length: 80 }, (_, line) => `// line ${line}`).join("\n"),
    serverJs: null,
    enabled: false,
    contentHash: `sha256:${"c".repeat(64)}`,
    approvedHash: null,
    source: "professor_mari",
    revisions: [],
    installedAt: stamp,
    createdAt: stamp,
    updatedAt: stamp,
  };
  const external = { ...fixture, id: "external-fixture", name: "External Fixture", source: "external" };
  await page.route("**/api/personal-extensions", (route) =>
    route.request().method() === "GET" ? route.fulfill({ json: [fixture, external] }) : route.fallback(),
  );
  await page.route("**/api/personal-extensions/policy", (route) =>
    route.fulfill({ json: { externalExtensionsEnabled: true, externalExtensionsEnvEnabled: true } }),
  );
  await page.route("**/api/app-settings/ui", (route) => route.fulfill({ json: { value: "" } }));
  await seedUIState(page, {
    hasCompletedOnboarding: true,
    sidebarOpen: false,
    rightPanelOpen: true,
    rightPanel: "settings",
    settingsTab: "addons",
    chibiProfessorMariEnabled: false,
  });
  await page.addInitScript((appVersion) => {
    localStorage.setItem("marinara:whats-new:seen-version", appVersion);
  }, version);
  // A short window, so the editor is taller than the panel and has to scroll.
  await page.setViewportSize({ width: page.viewportSize()!.width, height: 550 });
  await page.goto("/");

  const panel = page.locator("#settings-panel-addons");
  const personalTopic = panel.locator("#settings-topic-personal-extensions");
  const topics = page.getByRole("button", { name: "Back to topics", exact: true });
  const historyTopic = panel.locator("#settings-topic-extension-history");
  await waitForSidebar(page);
  await personalTopic.click();
  const row = panel.getByRole("button", { name: /Step Back Fixture/ }).first();
  await row.click();
  const back = panel.getByRole("button", { name: "Personal Extensions", exact: true });
  await expect(back).toBeVisible();
  // Scroll inside the editor while its lower controls are still below the viewport.
  const scrolled = await back.evaluate((element) => {
    const scroller = element.closest(".overflow-y-auto")!;
    const editor = element.parentElement!.parentElement!;
    const start = editor.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop;
    scroller.scrollTop = start + 200;
    const editorBottom = editor.getBoundingClientRect().bottom;
    return {
      moved: scroller.scrollTop - start,
      editorStillBelowView: editorBottom > scroller.getBoundingClientRect().bottom + 50,
      pinnedGap: element.parentElement!.getBoundingClientRect().top - scroller.getBoundingClientRect().top,
    };
  });
  expect(scrolled.moved).toBeGreaterThan(150);
  expect(scrolled.editorStillBelowView).toBe(true);
  // Pinned flush with the top of the scroller, with no strip of scrolled content showing above it.
  expect(Math.abs(scrolled.pinnedGap)).toBeLessThan(2);
  await expect(back).toBeInViewport({ ratio: 1 });

  await topics.click();
  await historyTopic.click();
  await expect(panel.locator("#settings-section-personal-extensions")).toBeHidden();
  await page.getByRole("button", { name: "All settings", exact: true }).click();
  await expect(back).toBeVisible();
  await page.getByRole("button", { name: "Topics", exact: true }).click();
  await personalTopic.click();
  await expect(back).toBeVisible();

  // Back from the editor shows the list with Settings still open.
  await page.goBack();
  await expect(back).toHaveCount(0);
  await expect(row).toBeVisible();
  await expect(panel).toBeVisible();

  await panel
    .getByRole("button", { name: /External Fixture/ })
    .first()
    .click();
  const externalEditor = panel.locator("#settings-section-external-extensions");
  const description = externalEditor.getByRole("textbox", { name: "Description", exact: true });
  await description.fill("Unsaved external extension description");
  await topics.click();
  await historyTopic.click();
  await expect(externalEditor).toBeHidden();
  await topics.click();
  await personalTopic.click();
  await expect(description).toHaveValue("Unsaved external extension description");
  await row.click();
  await expect(back).toBeVisible();
  await topics.click();
  await historyTopic.click();
  await topics.click();
  await personalTopic.click();
  await page.goBack();
  await expect(back).toHaveCount(0);
  await expect(description).toHaveValue("Unsaved external extension description");
  await externalEditor.getByRole("button", { name: "External Extensions", exact: true }).click();

  if (info.project.name.startsWith("mobile-")) {
    // The phone's overlay panel is the next layer: one more Back closes it.
    await page.goBack();
    await expect(panel).toHaveCount(0);
  }
});
