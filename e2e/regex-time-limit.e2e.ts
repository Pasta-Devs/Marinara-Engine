// Display regexes the safety check turns down run away from the page's own thread, under a time limit
// (packages/client/src/lib/slow-regex.ts). They used to be left out, so a preset's panels showed as plain tags.
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { nextFrames } from "./settle.js";
import { waitForSidebar } from "./topbar-navigation.js";
import { APP_VERSION, seedUIState } from "./ui-state-fixture.js";

const SCRIPTS = {
  panel: {
    name: "Status panel fixture",
    findRegex: String.raw`\[status((?:\|[^|\]]+)+)\]`,
    replaceString: '<div style="min-height:180px;border:1px solid">Status panel $1</div>',
  },
  // Tries every way to split a line into five parts when the line has no Q.
  endless: { name: "Endless fixture", findRegex: ".*.*.*.*.*Q", replaceString: "never" },
};

/** Makes Roleplay chats with these messages, and this script, and removes them after the test. */
async function withChats(
  request: APIRequestContext,
  script: (typeof SCRIPTS)[keyof typeof SCRIPTS],
  chats: string[][],
  run: (...chatIds: string[]) => Promise<void>,
) {
  const chatIds: string[] = [];
  for (const messages of chats) {
    const transcript = [
      JSON.stringify({ user_name: "You", character_name: "Guide", chat_metadata: {} }),
      ...messages.map((mes, index) =>
        JSON.stringify({ name: index % 2 ? "Guide" : "You", is_user: index % 2 === 0, mes }),
      ),
    ].join("\n");
    const imported = await request.post("/api/import/st-chat", {
      multipart: {
        file: { name: "regex-time-limit.jsonl", mimeType: "application/jsonl", buffer: Buffer.from(transcript) },
        mode: "roleplay",
      },
    });
    expect(imported.ok(), await imported.text()).toBeTruthy();
    chatIds.push(((await imported.json()) as { chatId: string }).chatId);
  }
  const saved = await request.post("/api/regex-scripts", {
    data: { ...script, flags: "g", placement: ["ai_output"], applyMode: "display" },
  });
  expect(saved.ok(), await saved.text()).toBeTruthy();
  const { id: scriptId } = (await saved.json()) as { id: string };
  try {
    await run(...chatIds);
  } finally {
    await request.delete(`/api/regex-scripts/${scriptId}`);
    for (const chatId of chatIds) await request.delete(`/api/chats/${chatId}`);
  }
}

async function openChat(page: Page, chatId: string) {
  await seedUIState(page, {
    hasCompletedOnboarding: true,
    sidebarOpen: false,
    rightPanelOpen: false,
    chatHelpSeenModes: ["conversation", "roleplay", "game"],
    messagesPerPage: 60,
  });
  await page.addInitScript(
    ({ id, version }) => {
      localStorage.setItem("marinara-active-chat-id", id);
      localStorage.setItem("marinara:whats-new:seen-version", version);
      // Notes whether a frame ever showed a message's tags.
      const look = () => {
        if (document.querySelector("[data-chat-scroll]")?.textContent?.includes("[status|")) {
          (window as { tagsShown?: boolean }).tagsShown = true;
        }
        requestAnimationFrame(look);
      };
      requestAnimationFrame(look);
    },
    { id: chatId, version: APP_VERSION },
  );
  await page.goto("/", { waitUntil: "domcontentloaded" });
}

test("a display regex the safety check turns down draws its panels, and a chat opens at the latest one", async ({
  page,
  request,
}) => {
  const status = (index: number) => `The road bends north.\n\n[status|calm|message ${index + 1}]`;
  const short = ["I raise the lantern.", status(1)];
  const long = Array.from({ length: 40 }, (_, index) => (index % 2 ? status(index) : "I raise the lantern."));
  await withChats(request, SCRIPTS.panel, [short, long], async (shortChat, longChat) => {
    await openChat(page, shortChat!);
    const scroller = page.locator("[data-chat-scroll]:visible");
    const panels = scroller.getByText(/^Status panel \|calm\|message \d+$/);
    await expect(panels).toHaveCount(1);

    // The scripts are here and the worker runs by now, so the next chat never shows its tags.
    await page.evaluate(async (id) => {
      const { useChatStore } = await import("/src/stores/chat.store.ts" as string);
      (window as { tagsShown?: boolean }).tagsShown = false;
      useChatStore.getState().setActiveChatId(id);
    }, longChat!);
    await expect(panels).toHaveCount(20);
    await expect(panels.last()).toBeInViewport();
    await nextFrames(page);
    await expect
      .poll(() => scroller.evaluate((element) => element.scrollHeight - element.clientHeight - element.scrollTop))
      .toBeLessThan(30);
    expect(await page.evaluate(() => (window as { tagsShown?: boolean }).tagsShown)).toBe(false);
  });
});

test("a display regex that never finishes is stopped and labelled, and the page keeps working", async ({
  page,
  request,
}) => {
  const reply = `${"The road bends north. ".repeat(200)}Here it ends.`;
  await withChats(request, SCRIPTS.endless, [["I raise the lantern.", reply]], async (chatId) => {
    await openChat(page, chatId!);
    const composer = page.locator("textarea[data-chat-composer]");
    await composer.fill("I walk on.");
    await expect(page.getByText(/Here it ends\.$/)).toBeVisible();
    await expect(page.getByText(/The regex "Endless fixture" took too long and was stopped/)).toHaveCount(1);
    await expect(composer).toHaveValue("I walk on.");

    await page.evaluate(async () => {
      const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
      useUIStore.getState().openRightPanel("presets");
    });
    await waitForSidebar(page);
    await page
      .getByRole("group", { name: "Presets", exact: true })
      .getByRole("button", { name: "Regexes", exact: true })
      .click();
    const label = page.getByText("Took too long", { exact: true });
    await expect(label).toHaveCount(1);
    await expect(label).toHaveAttribute("title", "Marinara stopped this regex because it took too long on a text.");
    await expect(label.locator("xpath=..")).toContainText("Endless fixture");
  });
});
