import { expect, test } from "@playwright/test";
import { activeGame, createChat, openChat } from "./chat-fixture.js";
import { prepareApp } from "./ui-state-fixture.js";

const MINUTE = 60_000;

for (const [mode, theme] of [
  ["roleplay", "dark"],
  ["conversation", "light"],
  ["game", "dark"],
] as const) {
  test(`${mode} shows how long the prompt cache lasts, warns and then says it ran out`, async ({
    page,
    request,
  }, info) => {
    const chat = await createChat(request, {
      name: "Cache timer proof",
      mode,
      metadata: mode === "game" ? activeGame("cache-timer") : {},
      messages: [{ role: "assistant", content: "The kettle is still warm." }],
    });
    let status: unknown = null;
    await page.route(`**/api/chats/${chat.id}/prompt-cache*`, (route) => route.fulfill({ json: { status } }));
    const timer = page.locator('[data-component="PromptCacheTimer"]');
    const open = async (next: unknown) => {
      status = next;
      await openChat(page, chat.id, { theme, showCacheTimer: true });
    };
    const shot = (name: string) =>
      page.screenshot({ path: info.outputPath(`${mode}-${name}.png`), animations: "disabled" });
    try {
      await open(null);
      await expect(timer).toHaveCount(0);
      const composer = page.locator("textarea[data-chat-composer]");
      const height = (await composer.boundingBox())!.height;

      await open({ remainingMs: 42 * MINUTE, lifetimeMs: 60 * MINUTE, refreshes: 2, refreshLimit: 3 });
      await expect(timer).toHaveText("42m");
      await expect(timer).toHaveAccessibleName(/^Prompt cache until .+ Kept warm 2 times\.$/u);
      const calm = await timer.evaluate((element) => getComputedStyle(element).color);
      expect((await composer.boundingBox())!.height, "the hint text still fits on one line").toBe(height);
      const time = (await timer.boundingBox())!;
      expect(time.x + time.width).toBeLessThan((await composer.boundingBox())!.x + 1);
      await shot("running");

      await open({ remainingMs: 50_000, lifetimeMs: 5 * MINUTE, refreshes: 0, refreshLimit: 0 });
      await expect(timer).toHaveText(/^(?:50|4\d)s$/u);
      expect(await timer.evaluate((element) => getComputedStyle(element).color)).not.toBe(calm);
      await shot("ending");

      await open({ remainingMs: 50_000, lifetimeMs: 5 * MINUTE, refreshes: 1, refreshLimit: 3 });
      await expect(timer).toHaveText(/^(?:50|4\d)s$/u);
      expect(
        await timer.evaluate((element) => getComputedStyle(element).color),
        "no warning while the server is about to keep it warm",
      ).toBe(calm);

      await open({ remainingMs: 50_000, lifetimeMs: 5 * MINUTE, refreshes: 0, refreshLimit: 0, changed: true });
      await expect(timer).toHaveText("");
      await expect(timer).toHaveAccessibleName(/^The prompt changed/u);
      expect(await timer.evaluate((element) => getComputedStyle(element).color)).toBe(calm);
      await shot("changed");

      await open({ remainingMs: 0, lifetimeMs: 5 * MINUTE, refreshes: 0, refreshLimit: 0 });
      await expect(timer).toHaveText("");
      await expect(timer).toHaveAccessibleName(/ran out/u);
      await shot("over");
    } finally {
      await page.close();
      await request.delete(`/api/chats/${chat.id}`);
    }
  });
}

for (const provider of ["anthropic", "claude_subscription"] as const) {
  test(`${provider} saves how often its cache is kept warm`, async ({ page, request }, info) => {
    await prepareApp(page, { ui: { theme: provider === "anthropic" ? "light" : "dark" } });
    const { id } = await (
      await request.post("/api/connections", {
        data: {
          name: "Keep warm fixture",
          provider,
          model: "claude-opus-5-6",
          enableCaching: provider === "anthropic",
        },
      })
    ).json();
    const open = async () => {
      await page.goto("/");
      await page.evaluate(async (connectionId) => {
        const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
        useUIStore.getState().openConnectionDetail(connectionId);
      }, id);
      await expect(page.getByPlaceholder("Model name", { exact: true })).toHaveValue("Keep warm fixture");
    };
    const save = async (expected: number) => {
      await page.getByRole("button", { name: "Save", exact: true }).click();
      await expect
        .poll(async () => (await (await request.get(`/api/connections/${id}`)).json()).cacheKeepWarm)
        .toBe(expected);
    };
    const toggle = page.getByRole("switch", { name: /^Keep cache warm/u });
    const times = page.getByRole("textbox", { name: /^Times in a row/u });
    try {
      await open();
      await expect(toggle).not.toBeChecked();
      await expect(times).toHaveCount(0);
      await toggle.press("Space");
      await expect(times).toHaveValue("3");
      await times.scrollIntoViewIfNeeded();
      await page.screenshot({ path: info.outputPath(`${provider}-keep-warm.png`), animations: "disabled" });
      await save(3);
      await open();
      await expect(times).toHaveValue("3");
      await times.fill("");
      await times.blur();
      await save(-1);
      await open();
      await expect(toggle).toBeChecked();
      await expect(times).toHaveValue("");
      await toggle.press("Space");
      await save(0);
    } finally {
      await page.close();
      await request.delete(`/api/connections/${id}`);
    }
  });
}

test("the cache timer switch sits in Message Tools and starts off", async ({ page }, info) => {
  await prepareApp(page);
  await page.goto("/");
  await page.evaluate(async () => {
    const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
    const store = useUIStore.getState();
    store.openRightPanel("settings");
    store.setSettingsTab("advanced");
  });
  await page.getByRole("button", { name: "Message Tools", exact: true }).click();
  const toggle = page.locator("#settings-control-show-cache-timer").getByRole("switch");
  await expect(toggle).not.toBeChecked();
  await toggle.press("Space");
  await expect(toggle).toBeChecked();
  await page.screenshot({ path: info.outputPath("message-tools.png"), animations: "disabled" });
});
