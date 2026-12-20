import { clickTopbarPanel } from "./topbar-navigation.js";
import { expect, test } from "@playwright/test";
import { seedUIState } from "./ui-state-fixture";

for (const theme of ["light", "dark"] as const) {
  test(`Conversation background opacity applies immediately and survives reload (${theme})`, async ({
    page,
    request,
  }, testInfo) => {
    const convoGradient = { dark: { from: "#102030", to: "#405060" }, light: { from: "#d0e0f0", to: "#7980b0" } };
    let syncedUi = JSON.stringify({ theme, convoGradient, chibiProfessorMariEnabled: false });
    // This test is about the background, so keep the first-visit Help overlay (600 ms after opening) from racing its clicks.
    await seedUIState(
      page,
      { theme, hasCompletedOnboarding: true, chatHelpSeenModes: ["conversation", "roleplay", "game"] },
      "if-missing",
    );
    await page.route("**/api/app-settings/ui", async (route) => {
      if (route.request().method() === "PUT") syncedUi = route.request().postDataJSON().value;
      await route.fulfill({ json: { value: syncedUi } });
    });
    await page.emulateMedia({ reducedMotion: theme === "dark" ? "reduce" : "no-preference" });
    const filename = "conversation-opacity-smoke.svg";
    const backgroundUrl = `/api/backgrounds/file/${filename}`;
    let chatId = "";

    try {
      const chatResponse = await request.post("/api/chats", {
        data: { name: "Conversation Background Opacity Smoke", mode: "conversation", characterIds: [] },
      });
      expect(chatResponse.ok(), await chatResponse.text()).toBeTruthy();
      chatId = ((await chatResponse.json()) as { id: string }).id;
      await page.route(`**${backgroundUrl}**`, async (route) => {
        await route.fulfill({
          status: 200,
          contentType: "image/svg+xml",
          body: '<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900"><path fill="#245a70" d="M0 0h1600v900H0z"/></svg>',
        });
      });
      await page.addInitScript((activeChatId) => {
        localStorage.setItem("marinara-active-chat-id", activeChatId);
      }, chatId);
      await page.goto("/");

      await expect(page.locator("[data-conversation-background-gradient-veil]")).toHaveCount(0);

      const metadataResponse = await request.patch(`/api/chats/${chatId}/metadata`, {
        data: { background: filename },
      });
      expect(metadataResponse.ok(), await metadataResponse.text()).toBeTruthy();
      await page.reload();

      const activeBackground = page.locator(`img.mari-background[src^="${backgroundUrl}"]`);
      await expect(activeBackground).toHaveCSS("opacity", "0.45");
      await expect(page.locator("[data-conversation-background-gradient-veil]")).toHaveCSS("opacity", "0.35");
      await page.screenshot({ path: testInfo.outputPath(`background-default-${theme}.png`) });

      await clickTopbarPanel(page, "settings");
      await page.getByRole("tab", { name: "Appearance", exact: true }).click();
      await expect(page.locator("#settings-topic-conversation-theme")).toHaveCount(0);
      await page.locator("#settings-topic-chat-backgrounds").click();
      const backgrounds = page.locator("#settings-section-chat-backgrounds");
      for (const id of ["background-blur", "chat-list-backgrounds", "chat-background-picker"]) {
        await expect(backgrounds.locator("#settings-control-" + id)).toBeVisible();
      }
      await expect(
        backgrounds.locator(
          "#settings-control-conversation-gradient, #settings-control-conversation-background-image-opacity",
        ),
      ).toHaveCount(0);
      await page.getByRole("button", { name: "Back to topics", exact: true }).click();
      await page.getByRole("button", { name: "Conversation Presentation", exact: true }).click();
      const presentation = page.locator("#settings-section-chat-display");
      const gradient = presentation.locator("#settings-control-conversation-gradient");
      const veil = page.locator("[data-conversation-background-gradient-veil]");
      await expect(gradient.getByRole("button", { name: "Edit color stop 1" })).toBeVisible();
      await expect(gradient.getByRole("button", { name: "Edit color stop 2" })).toBeVisible();
      const scheme = theme === "dark" ? "Dark" : "Light";
      const otherScheme = theme === "dark" ? "Light" : "Dark";
      await gradient.getByRole("button", { name: otherScheme, exact: true }).click();
      await expect(gradient.getByRole("button", { name: otherScheme, exact: true })).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      await gradient.getByRole("button", { name: scheme, exact: true }).click();
      await expect(veil).toHaveCSS("background-image", theme === "dark" ? /rgb\(16, 32, 48\)/ : /rgb\(208, 224, 240\)/);
      await gradient.getByRole("button", { name: "Reset " + scheme + " to default" }).click();
      await expect(veil).toHaveAttribute("style", /var\(--marinara-conversation-gradient-from/);
      await expect(veil).toHaveCSS(
        "background-image",
        theme === "dark" ? /rgb\(18, 17, 20\).*rgb\(32, 31, 34\)/ : /rgb\(242, 239, 247\).*rgb\(234, 230, 240\)/,
      );
      await expect
        .poll(() => JSON.parse(syncedUi).convoGradient?.[theme === "dark" ? "light" : "dark"])
        .toEqual(convoGradient[theme === "dark" ? "light" : "dark"]);
      const opacitySlider = presentation.getByLabel("Conversation background image opacity", { exact: true });
      for (const opacity of [0, 100]) {
        await opacitySlider.fill(String(opacity));
        await expect(activeBackground).toHaveCSS("opacity", String(opacity / 100));
      }
      await opacitySlider.fill("80");
      await expect(activeBackground).toHaveCSS("opacity", "0.8");
      await expect
        .poll(() =>
          page.evaluate(
            () =>
              JSON.parse(localStorage.getItem("marinara-engine-ui") ?? '{"state":{}}').state
                ?.conversationBackgroundImageOpacity,
          ),
        )
        .toBe(80);

      await expect.poll(() => JSON.parse(syncedUi).conversationBackgroundImageOpacity).toBe(80);
      await opacitySlider.scrollIntoViewIfNeeded();
      await page.screenshot({ path: testInfo.outputPath(`background-control-${theme}.png`) });
      await page.reload();
      await expect(activeBackground).toHaveCSS("opacity", "0.8");
      await expect(page.locator("[data-conversation-background-gradient-veil]")).toHaveCSS("opacity", "0.35");
      await clickTopbarPanel(page, "settings");
      await expect(page.getByRole("heading", { name: "Settings", exact: true })).not.toBeVisible();
      await page.screenshot({ path: testInfo.outputPath(`background-eighty-${theme}.png`) });
    } finally {
      if (chatId) await request.delete(`/api/chats/${chatId}?force=true`).catch(() => undefined);
    }
  });
}
