import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { waitForPickerWindow } from "./character-picker.js";
import { clickTopbarPanel } from "./topbar-navigation.js";
import { seedUIState } from "./ui-state-fixture.js";

const version = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version as string;

test("editor save states: clean, unsaved, reverted, failed and retried", async ({ page, request }, testInfo) => {
  // The mobile projects share one server, so each project gets its own persona.
  const name = "Save State " + testInfo.project.name;
  const res = await request.post("/api/characters/personas", { data: { name, description: "Keeps a ledger." } });
  expect(res.ok(), await res.text()).toBeTruthy();
  const { id } = await res.json();
  const path = "/api/characters/personas/" + id;
  // The persona editor saves through the card route, like the character editor (#10015 D4d-2a).
  const savePath = "/api/characters/" + id;
  try {
    await seedUIState(page, { hasCompletedOnboarding: true, sidebarOpen: false, rightPanelOpen: false });
    await page.route("**/api/app-settings/ui", (route) =>
      route.fulfill({ json: route.request().method() === "GET" ? { value: null } : { success: true } }),
    );
    await page.addInitScript((v) => localStorage.setItem("marinara:whats-new:seen-version", v), version);
    await page.goto("/");
    await clickTopbarPanel(page, "personas");
    await page.getByText(name, { exact: true }).first().click();

    const header = page.locator(".mari-editor-header");
    const title = header.locator(".mari-editor-title-input");
    const status = header.locator(".mari-editor-status");
    const save = header.locator(".mari-editor-action--save");
    const revert = header.getByRole("button", { name: "Revert", exact: true });
    await expect(title).toHaveValue(name);
    // Nothing was saved yet, so the header must not claim it was.
    await expect(status).toHaveAttribute("data-state", "clean");
    await expect(status).toBeEmpty();
    await expect(save).toBeDisabled();
    // With nothing to revert, the phone header drops the button.
    if (testInfo.project.name.includes("mobile")) await expect(revert).toBeHidden();
    else await expect(revert).toBeDisabled();
    // Reloading or closing the window asks first only while there are unsaved edits, as for characters.
    const unloadBlocked = () =>
      page.evaluate(() => {
        const event = new Event("beforeunload", { cancelable: true });
        window.dispatchEvent(event);
        return event.defaultPrevented;
      });
    expect(await unloadBlocked()).toBe(false);

    await title.fill(name + " edited");
    await expect(status).toHaveAttribute("data-state", "dirty");
    await expect(save).toBeEnabled();
    expect(await unloadBlocked()).toBe(true);
    // A tag typed but not yet added is a draft too; Revert clears it.
    const tagBox = page.getByRole("combobox", { name: "Tags", exact: true });
    await tagBox.fill("villain");
    await revert.click();
    const confirm = page.getByRole("dialog").filter({ hasText: "Discard your changes?" });
    // The confirmation owns the keyboard: Ctrl+S must not save behind it.
    let patches = 0;
    page.on("request", (req) => {
      const pathname = new URL(req.url()).pathname;
      if (req.method() === "PATCH" && (pathname === savePath || pathname === path)) patches += 1;
    });
    await waitForPickerWindow(confirm);
    await page.keyboard.press("Control+s");
    await confirm.getByRole("button", { name: "Discard changes", exact: true }).click();
    await expect(title).toHaveValue(name);
    await expect(tagBox).toHaveValue("");
    await expect(status).toHaveAttribute("data-state", "clean");
    await expect(status).toBeEmpty();
    await expect(save).toBeDisabled();
    expect(patches).toBe(0);
    expect(await unloadBlocked()).toBe(false);

    let fail = true;
    await page.route("**" + savePath, (route) =>
      fail && route.request().method() === "PATCH"
        ? route.fulfill({ status: 500, json: { error: "Synthetic save failure" } })
        : route.continue(),
    );
    const finalName = name + " final";
    await title.fill(finalName);
    await page.keyboard.press("Control+s");
    const banner = page.locator(".mari-editor-save-banner");
    await expect(banner).toContainText("Your changes were not saved.");
    // The reason is in the banner, not in a toast: on a phone the toast covered Try again (#10408).
    await expect(banner).toContainText("Synthetic save failure");
    await expect(page.locator("[data-sonner-toast]").filter({ hasText: "Synthetic save failure" })).toHaveCount(0);
    await expect(status).toHaveAttribute("data-state", "failed");
    await expect(title).toHaveValue(finalName);
    await expect(save).not.toHaveAttribute("data-just-saved");
    await expect(save).toHaveText("Save");

    fail = false;
    await banner.getByRole("button", { name: "Try again", exact: true }).click();
    // The button says so itself for a moment, word and check mark, then it is Save again (#11687).
    await expect(save).toHaveAttribute("data-just-saved", "true");
    await expect(save.getByText("Saved", { exact: true })).toBeVisible();
    await expect(save.locator("svg.lucide-check")).toBeVisible();
    await expect(status).toHaveAttribute("data-state", "saved");
    await expect(status).toHaveAttribute("aria-live", "polite");
    await expect(save).not.toHaveAttribute("data-just-saved");
    await expect(save).toHaveText("Save");
    await expect(banner).toHaveCount(0);
    await expect(save).toBeDisabled();
    expect((await (await request.get(path)).json()).name).toBe(finalName);

    // "Saved" goes with the next edit and does not come back on Revert.
    await title.fill(name);
    await expect(status).toHaveAttribute("data-state", "dirty");
    await revert.click();
    await waitForPickerWindow(confirm);
    await confirm.getByRole("button", { name: "Discard changes", exact: true }).click();
    await expect(title).toHaveValue(finalName);
    await expect(status).toBeEmpty();
  } finally {
    await request.delete(path);
  }
});
