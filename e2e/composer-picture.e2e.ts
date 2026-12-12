// Generate a picture, in both composers (roleplay ChatInput, Conversation ConversationInput): the plus menu's Attach row
// and `/photo` open the form; Generate shows the picture; Attach puts it on the next message as a chip and closes the
// form; a try you don't attach is deleted when the form closes. "Write the prompt for me" is remembered and sent as
// writePrompt; a writer error and the reference-pictures line come from the stubbed route. The image route is stubbed,
// so no connection is needed.
import { expect, test, type Page, type Route } from "@playwright/test";
import { mkdirSync, readFileSync } from "node:fs";
import { crc32, deflateSync } from "node:zlib";
import { seedUIState } from "./ui-state-fixture.js";

const version = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;
const MODES = ["roleplay", "conversation"] as const;
const SHOTS = "test-results/composer-picture";
// Under /api like a real gallery picture: the form reads it through the API client.
const PICTURE_URL = "/api/e2e-fixtures/composer-picture.png";

/** A square PNG with a soft diagonal gradient, so the screenshots show a picture and not a blank box. */
function gradientPng(size: number): Buffer {
  const rows: Buffer[] = [];
  for (let y = 0; y < size; y += 1) {
    const row = Buffer.alloc(1 + size * 3);
    for (let x = 0; x < size; x += 1) {
      const t = (x + y) / (2 * size);
      row[1 + x * 3] = Math.round(236 - 120 * t);
      row[2 + x * 3] = Math.round(72 + 90 * t);
      row[3 + x * 3] = Math.round(153 + 80 * t);
    }
    rows.push(row);
  }
  const chunk = (type: string, data: Buffer) => {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(body));
    return Buffer.concat([length, body, crc]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header[8] = 8; // bit depth
  header[9] = 2; // RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(Buffer.concat(rows))),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}
const PICTURE = gradientPng(256);

/** The Illustrator package, which the row and `/photo` need (as composer-menu stubs it). */
async function mockInstalledIllustrator(page: Page) {
  await page.route("**/api/capability-packages/installed", (route) =>
    route.fulfill({
      json: [
        {
          id: "illustrator",
          version: "1.0.0",
          manifest: {
            schemaVersion: 1,
            id: "illustrator",
            name: "Illustrator",
            version: "1.0.0",
            description: "Composer picture fixture.",
            engine: { min: "2.0.0", maxExclusive: "3.0.0" },
            kind: ["agent"],
            entrypoints: { agents: "agents.json" },
            files: [{ path: "agents.json", sha256: "0".repeat(64), bytes: 1 }],
            permissions: ["agent-runtime"],
            restartRequired: false,
          },
          installedAt: "2026-01-01T00:00:00.000Z",
          status: "active",
          error: null,
          readiness: "ready",
          readinessError: null,
          legacy: false,
        },
      ],
    }),
  );
}

/**
 * Stubs the picture request and the gallery deletes. Each Generate answers with a new picture id; the returned lists
 * hold what the form asked for and what it deleted.
 */
async function stubPictures(
  page: Page,
  chatId: string,
  stub: {
    usesReferences?: boolean;
    /** What the prompt writer failed with: answered to a request that asks for the prompt to be written. */
    writerError?: string;
    /** NovelAI captions the preview comes back with. */
    captions?: Array<{ name: string; prompt: string }>;
  } = {},
) {
  const requests: Array<Record<string, unknown>> = [];
  const deleted: string[] = [];
  await page.route(PICTURE_URL, (route) => route.fulfill({ body: PICTURE, contentType: "image/png" }));
  await page.route(`**/api/gallery/${chatId}/generate-image`, async (route: Route) => {
    const body = route.request().postDataJSON() as Record<string, unknown>;
    requests.push(body);
    if (stub.writerError && body.writePrompt === true) {
      await route.fulfill({ status: 400, json: { error: stub.writerError } });
      return;
    }
    if (body.previewOnly === true) {
      await route.fulfill({
        json: {
          items: [
            {
              id: "picture-preview",
              kind: "illustration",
              title: "Picture",
              prompt: "a written prompt",
              negativePrompt: "",
              width: 256,
              height: 256,
              usesReferences: stub.usesReferences === true,
              ...(stub.captions ? { characterPrompts: stub.captions } : {}),
            },
          ],
        },
      });
      return;
    }
    await route.fulfill({
      json: {
        usesReferences: stub.usesReferences === true,
        id: `picture-${requests.length}`,
        chatId,
        filePath: `${chatId}/picture-${requests.length}.png`,
        prompt: String(body.prompt),
        provider: "image_generation",
        model: "fixture",
        width: 256,
        height: 256,
        generation: JSON.stringify({
          version: 1,
          prompt: String(body.prompt),
          requestSize: { width: 256, height: 256 },
        }),
        url: PICTURE_URL,
      },
    });
  });
  await page.route(
    (url) => url.pathname.startsWith("/api/gallery/picture-"),
    async (route) => {
      if (route.request().method() !== "DELETE") return route.fallback();
      deleted.push(new URL(route.request().url()).pathname.split("/").pop()!);
      await route.fulfill({ json: { success: true } });
    },
  );
  return { requests, deleted };
}

async function openChat(
  page: Page,
  chatId: string,
  theme: "dark" | "light" = "dark",
  ui: Parameters<typeof seedUIState>[1] = {},
) {
  await page.route("**/api/app-settings/ui", (route) => route.fulfill({ json: { value: "" } }));
  await mockInstalledIllustrator(page);
  await seedUIState(page, {
    hasCompletedOnboarding: true,
    rightPanelOpen: false,
    sidebarOpen: false,
    chatHelpSeenModes: ["conversation", "roleplay", "game"],
    theme,
    ...ui,
  });
  await page.addInitScript(
    ({ id, appVersion }) => {
      localStorage.setItem("marinara-active-chat-id", id);
      localStorage.setItem("marinara:whats-new:seen-version", appVersion);
    },
    { id: chatId, appVersion: version },
  );
  await page.goto("/");
  // The first load on a cold dev server compiles the app, which can outlast the default 10 s.
  await expect(page.locator("textarea[data-chat-composer]")).toBeVisible({ timeout: 30_000 });
}

const plusButton = (page: Page) => page.getByRole("button", { name: "Attach and more", exact: true });
const menu = (page: Page) => page.getByRole("menu", { name: "Attach and more", exact: true });
const pictureRow = (page: Page) => menu(page).getByRole("menuitem", { name: /^Generate a picture/ });
const composer = (page: Page) => page.locator("textarea[data-chat-composer]");
const form = (page: Page) => page.getByRole("dialog", { name: "Generate a picture", exact: true });
const description = (page: Page) => form(page).getByLabel("What it shows", { exact: true });
const generateButton = (page: Page) => form(page).getByRole("button", { name: "Generate", exact: true });
const writeSwitch = (page: Page) => form(page).getByRole("switch", { name: /^Write the prompt for me/ });
const referencesHint = (page: Page) =>
  form(page).getByText("Avatars were sent as reference pictures, as this chat's settings ask.", { exact: true });
const openForm = async (page: Page) => {
  await plusButton(page).click();
  await pictureRow(page).click();
  await expect(form(page)).toBeVisible();
};
const result = (page: Page) => form(page).locator('[data-composer-picture="result"] img');

for (const mode of MODES) {
  test.describe(`Generate a picture (${mode})`, () => {
    let characterId = "";
    let personaId = "";
    let chatId = "";

    test.beforeEach(async ({ request }) => {
      const character = await request.post("/api/characters", {
        data: { data: { name: "Picture fixture", first_mes: "" } },
      });
      expect(character.ok()).toBeTruthy();
      characterId = (await character.json()).id;
      const persona = await request.post("/api/characters/personas", { data: { name: "Pat Fixture" } });
      expect(persona.ok()).toBeTruthy();
      personaId = (await persona.json()).id;
      const chat = await request.post("/api/chats", {
        data: { name: `Composer picture ${mode}`, mode, characterIds: [characterId] },
      });
      expect(chat.ok()).toBeTruthy();
      chatId = (await chat.json()).id;
      expect((await request.patch(`/api/chats/${chatId}`, { data: { personaId } })).ok()).toBeTruthy();
    });

    test.afterEach(async ({ request }) => {
      if (chatId) await request.delete(`/api/chats/${chatId}?force=true`);
      if (characterId) await request.delete(`/api/characters/${characterId}`);
      if (personaId) await request.delete(`/api/characters/personas/${personaId}`);
    });

    test("the Attach row opens the form, and Attach puts the picture on the next message", async ({
      page,
    }, testInfo) => {
      const { requests, deleted } = await stubPictures(page, chatId);
      await openChat(page, chatId);
      await composer(page).fill("look at this");
      await plusButton(page).click();
      await expect(pictureRow(page)).toHaveAttribute("aria-haspopup", "dialog");
      await pictureRow(page).click();
      await expect(form(page)).toBeVisible();

      // Generate with nothing described says so at the field and asks for nothing.
      await generateButton(page).click();
      await expect(form(page).getByText("Describe the picture first.", { exact: true })).toBeVisible();
      expect(requests).toHaveLength(0);

      await description(page).fill("A cat asleep on a sunny windowsill");
      await form(page).getByText("Picture fixture", { exact: true }).click();
      await form(page).getByText("Pat Fixture", { exact: true }).click();
      await form(page).getByRole("radio", { name: "Wide", exact: true }).click();
      await generateButton(page).click();
      await expect(result(page)).toBeVisible();
      expect(requests).toHaveLength(1);
      expect(requests[0]).toMatchObject({
        kind: "picture",
        shape: "wide",
        prompt: "A cat asleep on a sunny windowsill",
        characterIds: [characterId],
        includePersona: true,
      });
      // Edit opens the full image viewer over the form.
      await form(page).getByRole("button", { name: "Edit", exact: true }).click();
      const viewer = page.getByRole("dialog", { name: "Image preview", exact: true });
      await expect(viewer).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(viewer).toHaveCount(0);
      await expect(form(page)).toBeVisible();

      await form(page).getByRole("button", { name: "Attach", exact: true }).click();
      await expect(form(page)).toHaveCount(0);
      await expect(page.locator("[data-composer-attachment]")).toHaveCount(1);
      await expect(composer(page)).toHaveValue("look at this");
      expect(deleted, "the attached picture is kept").toEqual([]);
      testInfo.annotations.push({ type: "project", description: testInfo.project.name });
    });

    test("/photo opens the form with its description, keeps attached files, and closing it deletes the try", async ({
      page,
    }) => {
      const { requests, deleted } = await stubPictures(page, chatId);
      await openChat(page, chatId);
      // A file attached before the command stays attached: the picture would join it.
      await page
        .locator('input[type="file"]')
        .first()
        .setInputFiles({ name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("hello notes") });
      await expect(page.locator("[data-composer-attachment]")).toHaveCount(1);
      await composer(page).fill("/photo A lighthouse in a storm");
      await composer(page).press("Escape");
      // Roleplay sends with Ctrl+Enter by default (Enter makes a new line).
      await composer(page).press(mode === "roleplay" ? "Control+Enter" : "Enter");
      await expect(form(page)).toBeVisible();
      await expect(description(page)).toHaveValue("A lighthouse in a storm");
      await generateButton(page).click();
      await expect(result(page)).toBeVisible();
      expect(requests[0]).toMatchObject({ shape: "square", characterIds: [], includePersona: false });

      await page.keyboard.press("Escape");
      await expect(form(page)).toHaveCount(0);
      await expect.poll(() => deleted).toEqual(["picture-1"]);
      await expect(page.locator("[data-composer-attachment]")).toHaveCount(1);
    });

    test("Write the prompt for me is off by default, is sent when on, and is remembered", async ({ page }) => {
      const { requests } = await stubPictures(page, chatId);
      await openChat(page, chatId);
      await openForm(page);
      await expect(writeSwitch(page)).not.toBeChecked();
      await description(page).fill("A cat asleep on a sunny windowsill");
      await generateButton(page).click();
      await expect(result(page)).toBeVisible();
      expect(requests[0]).toMatchObject({ writePrompt: false });
      await expect(referencesHint(page)).toHaveCount(0);
      await page.keyboard.press("Escape");
      await expect(form(page)).toHaveCount(0);

      await openForm(page);
      await writeSwitch(page).click();
      await expect(writeSwitch(page)).toBeChecked();
      await description(page).fill("A cat asleep on a sunny windowsill");
      await generateButton(page).click();
      await expect(result(page)).toBeVisible();
      expect(requests[1]).toMatchObject({ writePrompt: true });
      await page.keyboard.press("Escape");
      await expect(form(page)).toHaveCount(0);

      // Each opening starts fresh, but the choice stays.
      await openForm(page);
      await expect(writeSwitch(page)).toBeChecked();
    });

    test("a failed prompt writer shows its message, and no picture is made", async ({ page }) => {
      const message = "No prompt model to write the picture's prompt: pick one in this chat's settings.";
      const { requests } = await stubPictures(page, chatId, { writerError: message });
      await openChat(page, chatId, "dark", { composerPictureWritesPrompt: true });
      await openForm(page);
      await expect(writeSwitch(page)).toBeChecked();
      await description(page).fill("A cat asleep on a sunny windowsill");
      await generateButton(page).click();
      await expect(page.getByText(message, { exact: true })).toBeVisible();
      await expect(result(page)).toHaveCount(0);
      expect(requests).toHaveLength(1);
    });

    test("the request carries the debug setting", async ({ page }) => {
      const { requests } = await stubPictures(page, chatId);
      await openChat(page, chatId, "dark", { debugMode: true });
      await openForm(page);
      await description(page).fill("A cat asleep on a sunny windowsill");
      await generateButton(page).click();
      await expect(result(page)).toBeVisible();
      expect(requests[0]).toMatchObject({ debugMode: true });
    });

    test("a picture made with reference pictures says so", async ({ page }) => {
      await stubPictures(page, chatId, { usesReferences: true });
      await openChat(page, chatId);
      await openForm(page);
      await description(page).fill("A cat asleep on a sunny windowsill");
      await generateButton(page).click();
      await expect(result(page)).toBeVisible();
      await expect(referencesHint(page)).toBeVisible();
    });

    test("with prompt review on, the captions come back with the reviewed prompt", async ({ page }) => {
      const captions = [{ name: "Picture fixture", prompt: "girl, red hair" }];
      const { requests } = await stubPictures(page, chatId, { captions });
      await openChat(page, chatId, "dark", { reviewImagePromptsBeforeSend: true, composerPictureWritesPrompt: true });
      await openForm(page);
      await description(page).fill("A cat asleep on a sunny windowsill");
      await generateButton(page).click();
      const review = page.getByRole("dialog", { name: /^Review/ });
      await expect(review).toBeVisible();
      await expect(review.getByText("girl, red hair")).toBeVisible();
      expect(requests[0]).toMatchObject({ previewOnly: true, writePrompt: true });
      await review.getByRole("button", { name: "Generate", exact: true }).click();
      await expect(result(page)).toBeVisible();
      expect(requests).toHaveLength(2);
      expect(requests[1]).toMatchObject({
        writePrompt: true,
        promptOverride: "a written prompt",
        characterPromptsOverride: captions,
      });
    });

    test("an attached picture keeps its gallery link in the sent message, and opens with Regenerate", async ({
      page,
      request,
    }) => {
      await stubPictures(page, chatId);
      // Sending starts a generation, which carries the attachments; the stub records them and refuses.
      const sent: Array<{ attachments?: Array<{ galleryId?: string; url?: string }> }> = [];
      await page.route("**/api/generate", (route) => {
        sent.push(route.request().postDataJSON());
        return route.fulfill({ status: 400, json: { error: "stubbed" } });
      });
      await openChat(page, chatId);
      await openForm(page);
      await description(page).fill("A cat asleep on a sunny windowsill");
      await generateButton(page).click();
      await expect(result(page)).toBeVisible();
      // The choice opens at the mode's default: Conversation sends the picture, Roleplay uses it as a reference.
      const defaultUse = mode === "conversation" ? "Sent in the chat" : "Reference for the narrator";
      await expect(form(page).getByRole("radio", { name: defaultUse, exact: true })).toBeChecked();
      await form(page).getByRole("button", { name: "Attach", exact: true }).click();
      await expect(form(page)).toHaveCount(0);
      // Conversation sends the attachments with the generation. Roleplay needs a chat connection to send at all, which
      // this fixture has none of, so its send step is left to the Conversation run.
      if (mode === "conversation") {
        await composer(page).fill("look at this");
        await composer(page).press("Enter");
        await expect.poll(() => sent.length).toBe(1);
        expect(sent[0]!.attachments?.[0]).toMatchObject({
          galleryId: "picture-1",
          url: PICTURE_URL,
          pictureUse: "sent",
          description: "A cat asleep on a sunny windowsill",
        });
      }

      // A sent message carrying that link opens the picture in the viewer with Regenerate offered.
      const message = await request.post("/api/chats/" + chatId + "/messages", {
        data: {
          chatId,
          role: "user",
          content: "sent with a picture",
          extra: {
            attachments: [
              {
                type: "image/png",
                data: "",
                filename: "picture.png",
                name: "picture.png",
                galleryId: "picture-1",
                url: PICTURE_URL,
                prompt: "A cat asleep on a sunny windowsill",
              },
            ],
          },
        },
      });
      expect(message.ok()).toBeTruthy();
      await page.reload();
      await expect(composer(page)).toBeVisible({ timeout: 30_000 });
      await page.locator('img[src*="composer-picture.png"]').first().click();
      const viewer = page.getByRole("dialog", { name: "Image preview", exact: true });
      await expect(viewer).toBeVisible();
      await expect(viewer.getByRole("button", { name: /Regenerate/ }).first()).toBeVisible();
    });

    for (const theme of ["dark", "light"] as const) {
      test(`screenshots: the form and its picture (${theme})`, async ({ page }, testInfo) => {
        await stubPictures(page, chatId);
        await openChat(page, chatId, theme);
        mkdirSync(SHOTS, { recursive: true });
        await plusButton(page).click();
        await pictureRow(page).click();
        await expect(form(page)).toBeVisible();
        await description(page).fill("A cat asleep on a sunny windowsill");
        await form(page).getByText("Pat Fixture", { exact: true }).click();
        await page.waitForTimeout(400);
        await page.screenshot({ path: `${SHOTS}/${mode}-describe-${testInfo.project.name}-${theme}.png` });
        await generateButton(page).click();
        await expect(result(page)).toBeVisible();
        await page.waitForTimeout(400);
        await page.screenshot({ path: `${SHOTS}/${mode}-result-${testInfo.project.name}-${theme}.png` });
      });
    }

    for (const theme of ["dark", "light"] as const) {
      test(`screenshots: the switch on, and the reference-pictures line (${theme})`, async ({ page }, testInfo) => {
        await stubPictures(page, chatId, { usesReferences: true });
        await openChat(page, chatId, theme, { composerPictureWritesPrompt: true });
        mkdirSync(SHOTS, { recursive: true });
        await openForm(page);
        await description(page).fill("A cat asleep on a sunny windowsill");
        await page.waitForTimeout(400);
        await page.screenshot({ path: `${SHOTS}/${mode}-writer-${testInfo.project.name}-${theme}.png` });
        await generateButton(page).click();
        await expect(referencesHint(page)).toBeVisible();
        await page.waitForTimeout(400);
        await page.screenshot({ path: `${SHOTS}/${mode}-references-${testInfo.project.name}-${theme}.png` });
      });
    }
  });
}
