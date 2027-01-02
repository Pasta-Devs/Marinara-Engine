import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { clickTopbarChats } from "./topbar-navigation.js";
import { seedUIState } from "./ui-state-fixture.js";
import { nextFrames } from "./settle.js";

const version = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;

for (const mode of ["conversation", "roleplay"] as const) {
  test(`${mode} opens at the latest message after history loads and when reopened`, async ({
    page,
    request,
    baseURL,
  }, testInfo) => {
    const imageUrl = new URL("/scroll-opening-fixture.svg", baseURL).href;
    const transcript = [
      JSON.stringify({ user_name: "You", character_name: "Guide", chat_metadata: {} }),
      ...Array.from({ length: 80 }, (_, index) =>
        JSON.stringify({
          name: index % 2 ? "Guide" : "You",
          is_user: index % 2 === 0,
          mes: `Opening transcript message ${index + 1}. ![Delayed illustration](${imageUrl})`,
        }),
      ),
    ].join("\n");
    const response = await request.post("/api/import/st-chat", {
      multipart: {
        file: { name: `opening-${mode}.jsonl`, mimeType: "application/jsonl", buffer: Buffer.from(transcript) },
        mode,
      },
    });
    expect(response.ok(), await response.text()).toBeTruthy();
    const { chatId } = (await response.json()) as { chatId: string };
    const otherResponse = await request.post("/api/import/st-chat", {
      multipart: {
        file: {
          name: `other-${mode}.jsonl`,
          mimeType: "application/jsonl",
          buffer: Buffer.from(transcript.replaceAll("Opening transcript", "Other transcript")),
        },
        mode,
      },
    });
    expect(otherResponse.ok()).toBeTruthy();
    const { chatId: otherChatId } = (await otherResponse.json()) as { chatId: string };
    let releaseImages!: () => void;
    const imagesReady = new Promise<void>((resolve) => {
      releaseImages = resolve;
    });
    // An older page waits until the test has noted where the reader is.
    let releaseOlderPage!: () => void;
    let olderPageReady = Promise.resolve();
    const holdOlderPage = () => {
      olderPageReady = new Promise<void>((resolve) => {
        releaseOlderPage = resolve;
      });
    };
    try {
      await page.route("**/api/app-settings/ui", (route) => route.fulfill({ json: { value: null } }));
      await seedUIState(
        page,
        {
          hasCompletedOnboarding: true,
          sidebarOpen: false,
          rightPanelOpen: false,
          chatHelpSeenModes: ["conversation", "roleplay", "game"],
          messagesPerPage: 20,
          theme: testInfo.project.name.includes("mobile") ? "dark" : "light",
        },
        "if-missing",
      );
      await page.addInitScript(
        ({ id, version }) => {
          localStorage.setItem("marinara-active-chat-id", id);
          localStorage.setItem("marinara:whats-new:seen-version", version);
        },
        { id: chatId, version },
      );
      // Exercise an initially empty transcript before the saved history arrives.
      await page.route(`**/api/chats/${chatId}/messages?*`, async (route) => {
        const result = await route.fetch();
        await new Promise((resolve) => setTimeout(resolve, 300));
        if (new URL(route.request().url()).searchParams.has("before")) await olderPageReady;
        await route.fulfill({ response: result });
      });
      await page.route("**/scroll-opening-fixture.svg", async (route) => {
        await imagesReady;
        await route.fulfill({
          contentType: "image/svg+xml",
          body: '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600"><rect width="600" height="600" fill="#344e5b"/></svg>',
        });
      });
      await page.goto("/", { waitUntil: "domcontentloaded" });
      const scroller = page.locator("[data-chat-scroll]:visible");
      const latest = page.getByText(/^Opening transcript message 80\./);
      const distanceFromBottom = () =>
        scroller.evaluate((element) => element.scrollHeight - element.clientHeight - element.scrollTop);
      await expect(latest).toBeVisible();
      await expect(page.locator('img[alt="Delayed illustration"]').first()).toBeAttached();
      await expect.poll(distanceFromBottom).toBeLessThan(30);
      await expect(latest).toBeInViewport();

      // Images arrive only after the old, fixed two-frame opening scroll has finished: a fixed wait, longer than two
      // frames.
      await page.waitForTimeout(100);
      releaseImages();
      await expect
        .poll(() =>
          page
            .locator('img[alt="Delayed illustration"]')
            .last()
            .evaluate((img: HTMLImageElement) => img.naturalWidth),
        )
        .toBe(600);
      await nextFrames(page);
      await expect.poll(distanceFromBottom).toBeLessThan(30);
      await page.screenshot({ path: testInfo.outputPath(`${mode}-opening.png`) });

      await page.reload();
      await expect(latest).toBeInViewport();
      await expect.poll(distanceFromBottom).toBeLessThan(30);

      // Layout that shrinks the transcript and grows it back within one frame moves scrollTop up
      // (the shrink clamps it). That is not the reader leaving the bottom: the follow keeps going.
      const clamp = await scroller.evaluate((element) => {
        const rows = element.querySelectorAll<HTMLElement>("[data-message-id]");
        const row = rows[rows.length - 1]!;
        const top = element.scrollTop;
        row.style.display = "none";
        const clamped = element.scrollTop;
        row.style.display = "";
        const growth = document.createElement("div");
        growth.style.height = "400px";
        row.append(growth);
        return top - clamped;
      });
      expect(clamp).toBeGreaterThan(0);
      await expect.poll(distanceFromBottom).toBeLessThan(30);

      // A move up with no input (find in page selects its match) can reach the follow through a
      // selectionchange before its own scroll event. The follow stops there instead of scrolling back.
      await scroller.evaluate((element) => {
        element.scrollTop = Math.max(0, element.scrollTop - 400);
        document.dispatchEvent(new Event("selectionchange"));
      });
      await page.evaluate(
        () => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
      );
      expect(await distanceFromBottom()).toBeGreaterThan(300);

      // A reader can move into history without being pulled back down. Reaching the top also loads an older page
      // (#12235). It lands above the message they are on, which stays where it is, also when they scroll on meanwhile.
      holdOlderPage();
      await scroller.dispatchEvent("wheel", { deltaY: -600 });
      await scroller.evaluate((element) => {
        element.scrollTop = 0;
        element.querySelector<HTMLElement>("[data-message-id]")!.style.paddingBottom = "80px";
      });
      await expect(scroller.locator(".mari-chat-load-more .shimmer").first()).toBeVisible();
      await scroller.evaluate((element) => {
        element.scrollTop = 400;
      });
      await nextFrames(page);
      const first = await scroller.locator("[data-message-id]").first().getAttribute("data-message-id");
      const reading = scroller.locator(`[data-message-id="${first}"]`);
      const place = () => reading.evaluate((row) => row.getBoundingClientRect().top);
      const before = await place();
      releaseOlderPage();
      await expect(scroller.locator("[data-message-id]").first()).not.toHaveAttribute("data-message-id", first!);
      // A fixed wait: the app must not move the list in this time.
      await page.waitForTimeout(350);
      expect(Math.abs((await place()) - before)).toBeLessThan(5);

      // The same with no input, further down: neither the loading placeholders nor the page may move the message.
      holdOlderPage();
      const still = await scroller.evaluate((element) => {
        element.scrollTop = 300;
        const top = element.getBoundingClientRect().top;
        const row = [...element.querySelectorAll("[data-message-id]")].find(
          (message) => message.getBoundingClientRect().bottom > top,
        )!;
        element.querySelector<HTMLButtonElement>(".mari-chat-load-more button")!.click();
        return { id: row.getAttribute("data-message-id")!, top: row.getBoundingClientRect().top };
      });
      const read = scroller.locator(`[data-message-id="${still.id}"]`);
      const moved = async () => Math.abs((await read.evaluate((row) => row.getBoundingClientRect().top)) - still.top);
      const loaded = await scroller.locator("[data-message-id]").count();
      await expect(scroller.locator(".mari-chat-load-more .shimmer").first()).toBeAttached();
      await nextFrames(page);
      expect(await moved()).toBeLessThan(5);
      releaseOlderPage();
      await expect.poll(() => scroller.locator("[data-message-id]").count()).toBeGreaterThan(loaded);
      await page.waitForTimeout(350);
      expect(await moved()).toBeLessThan(5);
      await clickTopbarChats(page);
      const sidebar = page.locator('[data-component="ChatSidebar"]');
      await sidebar.locator(`[data-tour="chat-mode-${mode}"]`).click();
      await sidebar.locator(`[data-chat-id="${otherChatId}"]`).click();
      await expect(latest).toHaveCount(0);
      await expect(page.getByText(/^Other transcript message 80\./)).toBeInViewport();
      await expect.poll(distanceFromBottom).toBeLessThan(30);
      if (testInfo.project.name.includes("mobile")) await clickTopbarChats(page);
      await sidebar.locator(`[data-chat-id="${chatId}"]`).click();
      await expect(latest).toBeVisible();
      await expect(page.locator('img[alt="Delayed illustration"]').first()).toBeAttached();
      await expect.poll(distanceFromBottom).toBeLessThan(30);
      if (testInfo.project.name.includes("mobile")) await expect(sidebar).not.toBeInViewport();
      await page.screenshot({ path: testInfo.outputPath(`${mode}-reopened.png`) });

      // Returning from Home must also re-arm the same chat's opening position.
      await page.locator('[data-topbar-hover-key="home"]').click();
      await expect(scroller).toHaveCount(0);
      // Mount without a layout box, as when the chat is covered by another pane.
      const pendingLayout = await page.addStyleTag({ content: "[data-chat-scroll] { display: none !important; }" });
      if (testInfo.project.name.includes("mobile")) await clickTopbarChats(page);
      await sidebar.locator(`[data-tour="chat-mode-${mode}"]`).click();
      await sidebar.locator(`[data-chat-id="${chatId}"]`).click();
      await expect(latest).toBeAttached();
      // Layout stays pending for a fixed time, past the old two-frame opening scroll.
      await page.waitForTimeout(100);
      await pendingLayout.evaluate((element) => element.parentNode?.removeChild(element));
      await expect(latest).toBeInViewport();
      await expect.poll(distanceFromBottom).toBeLessThan(30);
    } finally {
      releaseImages();
      releaseOlderPage?.();
      await request.delete(`/api/chats/${chatId}?force=true`);
      await request.delete(`/api/chats/${otherChatId}?force=true`);
    }
  });
}
