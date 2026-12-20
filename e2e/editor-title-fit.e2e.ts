import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { clickTopbarPanel } from "./topbar-navigation.js";
import { seedUIState } from "./ui-state-fixture.js";

const APP_VERSION = (
  JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { version: string }
).version;

// #6946: the author byline used to claim 24rem and shrink names that had room to show in full.
test("character editor shows the whole name when it fits beside the byline", async ({ page, request }, testInfo) => {
  await page.route("**/api/app-settings/ui", (route) =>
    route.fulfill({ json: route.request().method() === "GET" ? { value: null } : { success: true } }),
  );
  await seedUIState(page, { hasCompletedOnboarding: true, sidebarOpen: false, rightPanelOpen: false });
  await page.addInitScript((version) => localStorage.setItem("marinara:whats-new:seen-version", version), APP_VERSION);
  const name = "Alexandria Nightshade";
  const response = await request.post("/api/characters", {
    data: {
      data: { name, creator: "Professor Mari and the Fatui Research Collective", character_version: "12.34" },
    },
  });
  expect(response.ok(), await response.text()).toBeTruthy();
  const character = (await response.json()) as { id: string };
  try {
    await page.goto("/");
    await clickTopbarPanel(page, "characters");
    await page.locator(`[data-character-id="${character.id}"]`).getByText(name, { exact: true }).click();
    const titleLine = page.locator(".mari-editor-shell .mari-editor-title-line");
    const nameInput = titleLine.locator(".mari-editor-title-input");
    await expect(nameInput).toHaveValue(name);
    const expectFullName = async () => {
      await expect(titleLine.locator(".mari-editor-byline")).toBeVisible();
      // WebKit counts about 2px of caret room in scrollWidth even when the text fits.
      await expect
        .poll(() => nameInput.evaluate((input) => input.scrollWidth - input.clientWidth))
        .toBeLessThanOrEqual(2);
    };

    if (testInfo.project.name.includes("mobile")) {
      // The phone header leaves the byline to Basics and shortens a long name; the Name field in Basics has all of it.
      await expect(titleLine.locator(".mari-editor-byline")).toBeHidden();
      await expect(nameInput).toHaveCSS("text-overflow", "ellipsis");
      expect((await nameInput.boundingBox())!.width).toBeGreaterThanOrEqual(100);
      await expect
        .poll(() =>
          page
            .locator('.mari-editor-shell [data-editor-section="metadata"] input:not(.mari-editor-title-input)')
            .evaluateAll(
              (inputs, full) =>
                inputs.some(
                  (input) =>
                    input instanceof HTMLInputElement && input.value === full && input.getClientRects().length > 0,
                ),
              name,
            ),
        )
        .toBe(true);
      // The Onboarding section (#7308) and Ask Professor Mari (#7312) pushed the actions onto a row of their own.
      // The sections left the header (#9227): the header holds the actions, the section switcher sits under it.
      const header = page.locator(".mari-editor-shell .mari-editor-header");
      const switcher = page.locator(".mari-editor-shell .mari-editor-body .mari-editor-section-switcher");
      await expect(switcher.getByRole("button", { name: "Editor sections", exact: true })).toBeVisible();
      const [headerBox, switcherBox] = await Promise.all([header.boundingBox(), switcher.boundingBox()]);
      expect(headerBox).not.toBeNull();
      expect(switcherBox).not.toBeNull();
      if (headerBox && switcherBox) {
        expect(switcherBox.y, "the section switcher sits under the header").toBeGreaterThanOrEqual(
          headerBox.y + headerBox.height - 1,
        );
      }
      const row = await header.evaluate((element) => {
        const controls = [...element.querySelectorAll(".mari-editor-actions > :not(.mari-editor-status)")]
          .filter((item): item is HTMLElement => item instanceof HTMLElement && item.getBoundingClientRect().width > 0)
          .map((item) => {
            const bounds = item.getBoundingClientRect();
            return { left: bounds.left, right: bounds.right, center: bounds.top + bounds.height / 2 };
          });
        const bounds = element.getBoundingClientRect();
        return { left: bounds.left, right: bounds.right, controls };
      });
      const rowCenters = row.controls.map((control) => control.center);
      // Save, the favourite star and "…"; Revert only shows once something is unsaved.
      expect(row.controls).toHaveLength(3);
      expect(Math.max(...rowCenters) - Math.min(...rowCenters), "every action shares one row").toBeLessThanOrEqual(1);
      for (const [index, control] of row.controls.entries()) {
        expect(control.left, "each control stays inside the header").toBeGreaterThanOrEqual(row.left);
        expect(control.right, "each control stays inside the header").toBeLessThanOrEqual(row.right);
        if (index > 0) {
          expect(row.controls[index - 1]!.right, "neighboring controls must not overlap").toBeLessThanOrEqual(
            control.left,
          );
        }
      }
      return;
    }
    // At 1600px beside the panel the byline steps aside, but the name keeps its full width.
    await page.setViewportSize({ width: 1600, height: 900 });
    await expect
      .poll(() => nameInput.evaluate((input) => input.scrollWidth - input.clientWidth))
      .toBeLessThanOrEqual(2);
    // Just past the 80rem breakpoint (beside the 320px panel) the header is crowded; wider screens have room to spare.
    const rootFontSize = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
    for (const width of [80 * rootFontSize + 321, 1920, 2560]) {
      await page.setViewportSize({ width, height: 900 });
      await expectFullName();
    }
  } finally {
    await request.delete(`/api/characters/${character.id}`);
  }
});
