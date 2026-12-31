import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { seedUIState } from "./ui-state-fixture.js";

const { version } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as {
  version: string;
};

// The first two older pages load on reaching the top; the next one takes a second push past it.
test("a long chat loads two pages by itself, then asks for a harder pull @desktop-only", async ({ page, request }) => {
  const created = await request.post("/api/chats", {
    data: { name: "History pull proof", mode: "roleplay", characterIds: [] },
  });
  expect(created.ok()).toBeTruthy();
  const { id } = (await created.json()) as { id: string };
  try {
    for (let index = 1; index <= 50; index++) {
      const saved = await request.post(`/api/chats/${id}/messages`, {
        data: {
          role: index % 2 ? "user" : "assistant",
          content: `Pull line ${index}. ${"Still raining. ".repeat(20)}`,
        },
      });
      expect(saved.ok()).toBeTruthy();
    }
    await seedUIState(page, {
      hasCompletedOnboarding: true,
      sidebarOpen: false,
      chatHelpSeenModes: ["conversation", "roleplay", "game"],
      messagesPerPage: 10,
    });
    await page.addInitScript(
      (seed) => {
        localStorage.setItem("marinara-active-chat-id", seed.id);
        localStorage.setItem("marinara:whats-new:seen-version", seed.version);
      },
      { id, version },
    );
    await page.goto("/");
    const transcript = page.locator("[data-chat-scroll]");
    const messages = transcript.locator("[data-message-id]");
    await expect(messages).toHaveCount(10);
    for (const loaded of [20, 30]) {
      await transcript.evaluate(async (element) => {
        element.scrollTop = 300;
        await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
        element.scrollTop = 0;
      });
      await expect(messages).toHaveCount(loaded);
    }
    await transcript.evaluate((element) => {
      element.scrollTop = 0;
    });
    const box = (await transcript.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    // A wheel that has rested starts a new gesture.
    await page.waitForTimeout(300);
    await page.mouse.wheel(0, -100);
    // Half a push: the ring empties again and nothing loads.
    await page.waitForTimeout(600);
    await expect(messages).toHaveCount(30);
    for (let step = 0; step < 4; step++) await page.mouse.wheel(0, -120);
    await expect(messages).toHaveCount(40);
  } finally {
    await request.delete(`/api/chats/${id}?force=true`);
  }
});

// Past the 80-message render window, one load draws the whole page it fetched, however large the page is.
for (const answer of ["usual", "instant"]) {
  test(`a page of 100 past the render window is drawn whole, with ${answer} answers @desktop-only`, async ({
    page,
    request,
  }) => {
    const created = await request.post("/api/chats", {
      data: { name: "Big page proof", mode: "roleplay", characterIds: [] },
    });
    expect(created.ok()).toBeTruthy();
    const { id } = (await created.json()) as { id: string };
    try {
      for (let index = 1; index <= 250; index++) {
        const saved = await request.post(`/api/chats/${id}/messages`, {
          data: { role: index % 2 ? "user" : "assistant", content: `Big line ${index}.` },
        });
        expect(saved.ok()).toBeTruthy();
      }
      await seedUIState(page, {
        hasCompletedOnboarding: true,
        sidebarOpen: false,
        chatHelpSeenModes: ["conversation", "roleplay", "game"],
        messagesPerPage: 100,
      });
      await page.addInitScript(
        (seed) => {
          localStorage.setItem("marinara-active-chat-id", seed.id);
          localStorage.setItem("marinara:whats-new:seen-version", seed.version);
        },
        { id, version },
      );
      // A quick server and a busy device: the answer is there before the app has drawn that it is loading.
      if (answer === "instant")
        await page.addInitScript(() => {
          const browserFetch = window.fetch;
          window.fetch = async (input, init) => {
            const url = input instanceof Request ? input.url : String(input);
            if (!url.includes("before=")) return browserFetch(input, init);
            const older = new XMLHttpRequest();
            older.open("GET", url, false);
            older.send();
            const response = new Response(older.responseText, { status: older.status });
            response.json = async () => JSON.parse(older.responseText) as unknown;
            return response;
          };
        });
      await page.goto("/");
      const transcript = page.locator("[data-chat-scroll]");
      const line = (number: number) =>
        transcript.locator("[data-message-id]").filter({ hasText: `Big line ${number}.` });
      await expect(line(250)).toBeAttached();
      await transcript.evaluate(async (element) => {
        element.scrollTop = 300;
        await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
        element.scrollTop = 0;
      });
      await expect(line(51)).toBeAttached();
    } finally {
      await request.delete(`/api/chats/${id}?force=true`);
    }
  });
}
