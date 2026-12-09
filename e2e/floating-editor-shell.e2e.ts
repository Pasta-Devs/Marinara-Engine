import { expect, test, type APIRequestContext, type Page, type TestInfo } from "@playwright/test";
import { readFileSync } from "node:fs";
import { clickTopbarPanel } from "./topbar-navigation.js";
import { seedUIState } from "./ui-state-fixture.js";

const version = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version as string;

/** Creates a character and opens its editor on the full page. Returns the card id. */
async function openCharacterEditor(page: Page, request: APIRequestContext, testInfo: TestInfo, prefix: string) {
  // The mobile projects share one server, so each project gets its own card.
  const name = prefix + " " + testInfo.project.name;
  const res = await request.post("/api/characters", {
    data: { data: { name, description: "Floats over the chat." } },
  });
  expect(res.ok(), await res.text()).toBeTruthy();
  const { id } = await res.json();
  await seedUIState(page, { hasCompletedOnboarding: true, sidebarOpen: false, rightPanelOpen: false });
  await page.route("**/api/app-settings/ui", (route) =>
    route.fulfill({ json: route.request().method() === "GET" ? { value: null } : { success: true } }),
  );
  await page.addInitScript((v) => localStorage.setItem("marinara:whats-new:seen-version", v), version);
  await page.goto("/");
  await clickTopbarPanel(page, "characters");
  await page.getByText(name, { exact: true }).first().click();
  await expect(page.locator(".mari-editor-shell .mari-editor-title-input")).toHaveValue(name);
  return { id, name };
}

test("character editor floats over the chat and keeps an unsaved edit", async ({ page, request }, testInfo) => {
  test.skip(testInfo.project.name.includes("mobile"), "Floating is a computer-only feature.");
  const { id, name } = await openCharacterEditor(page, request, testInfo, "Float Vale");
  try {
    const host = page.locator('[data-component="EditorFloatHost"]');
    const title = page.locator(".mari-editor-shell .mari-editor-title-input");
    await expect(host).toHaveAttribute("data-editor-presentation", "page");
    await title.press("End");
    await title.pressSequentially(" draft");
    await expect(title).toHaveValue(name + " draft");

    await page.getByRole("button", { name: "Float over the chat" }).click();
    await expect(host).toHaveAttribute("data-editor-presentation", "float");
    await expect(title).toHaveValue(name + " draft");
    await expect(page.locator(".mari-editor-header .mari-surface-close")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Float over the chat" })).toHaveCount(0);
    await expect(page.locator('[data-chat-covered="true"]')).toHaveCount(0);
    await page.screenshot({ path: testInfo.outputPath("float.png"), animations: "disabled" });

    await page.getByRole("button", { name: "Back to a full page" }).click();
    await expect(host).toHaveAttribute("data-editor-presentation", "page");
    await expect(title).toHaveValue(name + " draft");
    await page.screenshot({ path: testInfo.outputPath("page.png"), animations: "disabled" });
  } finally {
    await request.delete("/api/characters/" + id);
  }
});

test("pulling the editor header down tears it off into a window", async ({ page, request }, testInfo) => {
  test.skip(testInfo.project.name.includes("mobile"), "Floating is a computer-only feature.");
  const { id } = await openCharacterEditor(page, request, testInfo, "Tear Vale");
  try {
    const host = page.locator('[data-component="EditorFloatHost"]');
    await expect(host).toHaveAttribute("data-editor-presentation", "page");
    const header = page.locator(".mari-editor-header");
    const box = await header.boundingBox();
    expect(box).not.toBeNull();
    // Find a point on the header that is not a control: walk right to left along its middle.
    const y = box!.y + box!.height / 2;
    let x = 0;
    for (let px = box!.x + box!.width - 4; px > box!.x; px -= 8) {
      const onControl = await page.evaluate(
        ([cx, cy]) => !!document.elementFromPoint(cx, cy)?.closest("button, input, a, textarea, select, [role=button]"),
        [px, y],
      );
      const inHeader = await page.evaluate(
        ([cx, cy]) => !!document.elementFromPoint(cx, cy)?.closest(".mari-editor-header"),
        [px, y],
      );
      if (inHeader && !onControl) {
        x = px;
        break;
      }
    }
    expect(x).toBeGreaterThan(0);
    await page.mouse.move(x, y);
    await page.mouse.down();
    for (let step = 1; step <= 10; step++) await page.mouse.move(x, y + step * 25);
    await page.mouse.up();
    await expect(host).toHaveAttribute("data-editor-presentation", "float");
    await page.screenshot({ path: testInfo.outputPath("torn-off.png"), animations: "disabled" });

    await page.getByRole("button", { name: "Close the editor" }).click();
    await expect(host).toHaveCount(0);
  } finally {
    await request.delete("/api/characters/" + id);
  }
});

test("phones never float the editor", async ({ page, request }, testInfo) => {
  test.skip(!testInfo.project.name.includes("mobile"), "Phone-only check.");
  const { id } = await openCharacterEditor(page, request, testInfo, "Phone Vale");
  try {
    await expect(page.getByRole("button", { name: "Float over the chat" })).toHaveCount(0);
    await expect(page.locator('[data-component="EditorFloatHost"]')).toHaveAttribute(
      "data-editor-presentation",
      "page",
    );
    await page.screenshot({ path: testInfo.outputPath("mobile.png"), animations: "disabled" });
  } finally {
    await request.delete("/api/characters/" + id);
  }
});
