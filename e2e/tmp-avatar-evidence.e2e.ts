// TEMPORARY browser-evidence spec for the shared Avatar change. Deleted after the run; not for review.
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { openChatSettings } from "./chat-settings-tools.js";
import { seedUIState } from "./ui-state-fixture.js";
import { clickTopbarPanel } from "./topbar-navigation.js";

const version = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version as string;
const avatarPath = "/api/avatars/file/avatar-evidence.png";
const stamp = Date.now().toString(36);
const croppedName = `Evidence cropped ${stamp}`;
const zoomedName = `Evidence zoomed ${stamp}`;
const plainName = `Evidence plain ${stamp}`;
const personaName = `Evidence persona ${stamp}`;
const bookName = `Evidence lorebook ${stamp}`;
const currentCrop = { srcX: 0.25, srcY: 0.1, srcWidth: 0.5, srcHeight: 1 / 3 };
const legacyCrop = { zoom: 2.5, offsetX: 10, offsetY: -5 };
const portrait =
  '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1800"><rect width="1200" height="1800" fill="#526679"/><circle cx="600" cy="500" r="300" fill="#e2b78b"/><rect x="300" y="900" width="600" height="900" fill="#699eb7"/></svg>';

test.use({ actionTimeout: 15_000 });

let personaNeedle: string | null = null;

async function sample(page: Page, label: string, scope = "body") {
  const needles = [avatarPath, personaNeedle].filter((value): value is string => Boolean(value));
  const data = await page.evaluate(
    ({ needles: paths, plain, scopeSelector }) => {
      type Sample = Record<string, unknown>;
      const root: ParentNode = document.querySelector(scopeSelector) ?? document.body;
      const frames = new Map<Element, HTMLImageElement | null>();
      for (const img of Array.from(root.querySelectorAll<HTMLImageElement>("img"))) {
        if (!paths.some((path) => (img.getAttribute("src") ?? "").includes(path))) continue;
        if (img.parentElement) frames.set(img.parentElement, img);
      }
      for (const icon of Array.from(root.querySelectorAll("svg"))) {
        let candidate: HTMLElement | null = icon.parentElement;
        while (candidate && candidate !== root) {
          const rect = candidate.getBoundingClientRect();
          if (rect.width > 12 && rect.width <= 64 && Math.abs(rect.width - rect.height) <= 2) {
            if (getComputedStyle(candidate).overflow === "hidden" && candidate.querySelector("img") === null) {
              frames.set(candidate, null);
            }
            break;
          }
          candidate = candidate.parentElement;
        }
      }
      const plainRow = Array.from(root.querySelectorAll("button, [role='button'], [data-character-id], li, tr")).find(
        (element) => (element.textContent ?? "").includes(plain),
      );
      if (plainRow) {
        const icon = plainRow.querySelector("svg");
        let candidate: HTMLElement | null = icon?.parentElement ?? null;
        while (candidate) {
          const rect = candidate.getBoundingClientRect();
          if (rect.width > 0 && rect.width <= 64 && Math.abs(rect.width - rect.height) <= 2) break;
          const parent: HTMLElement | null = candidate.parentElement;
          if (!parent || parent === plainRow) break;
          candidate = parent;
        }
        if (candidate) frames.set(candidate, null);
      }
      const r = (value: number) => Math.round(value * 10) / 10;
      return Array.from(frames.entries()).map(([frame, img]): Sample => {
        const frameBox = frame.getBoundingClientRect();
        const frameStyle = getComputedStyle(frame);
        const sample: Sample = {
          frame: { w: r(frameBox.width), h: r(frameBox.height), x: r(frameBox.x), y: r(frameBox.y) },
          radius: frameStyle.borderRadius,
          overflow: frameStyle.overflow,
          background: frameStyle.backgroundColor,
          shadow: frameStyle.boxShadow === "none" ? "none" : frameStyle.boxShadow.slice(0, 48),
        };
        if (img) {
          const box = img.getBoundingClientRect();
          const style = getComputedStyle(img);
          sample.img = {
            w: r(box.width),
            h: r(box.height),
            x: r(box.x),
            y: r(box.y),
            objectFit: style.objectFit,
            position: style.position,
            transform: style.transform,
            alt: img.getAttribute("alt"),
            loading: img.getAttribute("loading"),
          };
        } else {
          sample.fallbackText = frame.textContent?.trim().slice(0, 4) ?? "";
        }
        return sample;
      });
    },
    { needles: paths, plain: plainName, scopeSelector: scope },
  );
  console.log(
    `AVATAR_EVIDENCE ${JSON.stringify({ project: test.info().project.name, label, count: data.length, data })}`,
  );
  return data;
}

type Seeded = {
  characterIds: string[];
  personaId: string;
  bookId: string;
  chatId: string;
  personaAvatarPath: string | null;
};

async function seed(page: Page, request: APIRequestContext): Promise<Seeded> {
  await page.route((url) => url.pathname === avatarPath, (route) =>
    route.fulfill({ contentType: "image/svg+xml", body: portrait }),
  );
  await page.route("**/api/app-settings/ui", (route) =>
    route.fulfill({ json: route.request().method() === "GET" ? { value: "" } : { success: true } }),
  );
  const characterIds: string[] = [];
  for (const [name, crop] of [
    [croppedName, currentCrop],
    [zoomedName, legacyCrop],
    [plainName, null],
  ] as const) {
    const response = await request.post("/api/characters", {
      data: {
        ...(crop !== null ? { avatarPath } : {}),
        data: { name, ...(crop ? { extensions: { avatarCrop: crop } } : {}) },
      },
    });
    expect(response.ok(), await response.text()).toBeTruthy();
    characterIds.push(((await response.json()) as { id: string }).id);
  }
  const personaResponse = await request.post("/api/characters/personas", { data: { name: personaName } });
  expect(personaResponse.ok(), await personaResponse.text()).toBeTruthy();
  const persona = (await personaResponse.json()) as { id: string };
  const upload = await request.post(`/api/characters/personas/${persona.id}/avatar`, {
    data: { avatar: readFileSync(new URL("../packages/client/public/icon-512.png", import.meta.url)).toString("base64") },
  });
  expect(upload.ok(), await upload.text()).toBeTruthy();
  const { avatarPath: personaAvatarPath } = (await upload.json()) as { avatarPath: string };
  await request.patch(`/api/characters/personas/${persona.id}`, { data: { avatarCrop: currentCrop } });
  await page.route((url) => url.pathname === personaAvatarPath, (route) =>
    route.fulfill({ contentType: "image/svg+xml", body: portrait }),
  );
  const book = await (
    await request.post("/api/lorebooks", {
      data: { name: bookName, imagePath: avatarPath, imageCrop: currentCrop },
    })
  ).json();
  const chat = await (
    await request.post("/api/chats", {
      data: { name: `Avatar evidence ${stamp}`, mode: "roleplay", characterIds: characterIds.slice(0, 2) },
    })
  ).json();
  await seedUIState(page, {
    hasCompletedOnboarding: true,
    sidebarOpen: true,
    rightPanelOpen: false,
    chatHelpSeenModes: ["conversation", "roleplay", "game"],
  });
  await page.addInitScript(
    ({ chatId, appVersion }) => {
      localStorage.setItem("marinara-active-chat-id", chatId);
      localStorage.setItem("marinara:whats-new:seen-version", appVersion);
    },
    { chatId: chat.id, appVersion: version },
  );
  return {
    characterIds,
    personaId: persona.id,
    bookId: book.id,
    chatId: chat.id,
    personaAvatarPath,
  };
}

test("avatar evidence", async ({ page, request }, info) => {
  test.setTimeout(240_000);
  let seeded: Seeded | undefined;
  try {
    seeded = await seed(page, request);
    await page.goto("/");
    await expect(page.locator("textarea[data-chat-composer]")).toBeVisible();
    await sample(page, "chat-sidebar");
    await page.screenshot({ path: info.outputPath("chat-sidebar.png"), animations: "disabled" });

    const settings = await openChatSettings(page);
    for (const sectionId of ["roleplay-characters", "roleplay-persona"] as const) {
      const section = settings.locator(`[data-chat-settings-section="${sectionId}"]`);
      await section.scrollIntoViewIfNeeded();
      const header = section.locator(":scope > .mari-drawer__header [data-drawer-toggle]");
      if ((await header.getAttribute("aria-expanded")) !== "true") await header.click();
      await page.waitForTimeout(200);
      await sample(page, `chat-settings-${sectionId}`, `[data-chat-settings-section="${sectionId}"]`);
      await section.screenshot({ path: info.outputPath(`chat-settings-${sectionId}.png`), animations: "disabled" });
    }
    await settings.getByRole("button", { name: "Close chat settings", exact: true }).click();
    await expect(settings).toBeHidden();

    await page.getByRole("tab", { name: "CONVO" }).click();
    const managerButton = page.getByRole("button", { name: "Character Schedule Manager", exact: true });
    await managerButton.click();
    const manager = page.getByRole("dialog", { name: "Character schedule manager", exact: true });
    await expect(manager).toBeVisible();
    const search = manager.getByPlaceholder("Search characters", { exact: true });
    for (const name of [croppedName, zoomedName, plainName]) {
      await search.fill(name);
      await page.waitForTimeout(200);
      await sample(
        page,
        `schedule-manager-${name.includes("cropped") ? "crop" : name.includes("zoomed") ? "legacy" : "plain"}`,
        `[aria-label="Character schedule manager"]`,
      );
    }
    await manager.screenshot({ path: info.outputPath("schedule-manager.png"), animations: "disabled" });
    await page.keyboard.press("Escape");
    await expect(manager).toBeHidden();
    const focusReturned = await managerButton.evaluate((button) => button === document.activeElement);
    console.log(`AVATAR_EVIDENCE ${JSON.stringify({ project: info.project.name, label: "schedule-manager-escape", focusReturned })}`);

    await clickTopbarPanel(page, "characters", info.project.name.includes("mobile") ? "tap" : "click");
    await page.waitForTimeout(400);
    await sample(page, "character-library");
    await page.screenshot({ path: info.outputPath("character-library.png"), animations: "disabled" });

    await clickTopbarPanel(page, "lorebooks", info.project.name.includes("mobile") ? "tap" : "click");
    await page.waitForTimeout(400);
    await sample(page, "lorebooks-panel");
    await page.screenshot({ path: info.outputPath("lorebooks-panel.png"), animations: "disabled" });

    await page.evaluate(async ({ kind, id }) => {
      const module = (await import("/src/stores/ui.store.ts" as string)) as {
        useUIStore: { getState(): { openModal(type: string, props?: Record<string, unknown>): void } };
      };
      module.useUIStore.getState().openModal("about-me-viewer", { kind, id });
    }, { kind: "persona", id: seeded.personaId });
    await page.waitForTimeout(400);
    await sample(page, "about-me");
    await page.screenshot({ path: info.outputPath("about-me.png"), animations: "disabled" });
    await page.keyboard.press("Escape");

    // Persona picker rows, opened from Chat Settings as a user would.
    const settingsAgain = await openChatSettings(page);
    const personaSection = settingsAgain.locator('[data-chat-settings-section="roleplay-persona"]');
    await personaSection.scrollIntoViewIfNeeded();
    const personaHeader = personaSection.locator(":scope > .mari-drawer__header [data-drawer-toggle]");
    if ((await personaHeader.getAttribute("aria-expanded")) !== "true") await personaHeader.click();
    const choose = personaSection.getByRole("button", { name: /Choose\s+Persona/ });
    await choose.scrollIntoViewIfNeeded();
    await (info.project.name.includes("mobile") ? choose.tap() : choose.click());
    const picker = page.getByRole("dialog", { name: "Personas", exact: true });
    await expect(picker).toBeVisible();
    await page.waitForTimeout(400);
    await sample(page, "persona-picker", `[aria-label="Personas"]`);
    await picker.screenshot({ path: info.outputPath("persona-picker.png"), animations: "disabled" });
    if (info.project.name.includes("mobile")) {
      const row = picker.getByRole("button", { name: new RegExp(personaName) }).first();
      await row.tap();
      await expect(picker).toBeHidden();
      console.log(
        `AVATAR_EVIDENCE ${JSON.stringify({ project: info.project.name, label: "persona-picker-tap", closed: true })}`,
      );
    }
  } finally {
    if (seeded) {
      await request.delete(`/api/chats/${seeded.chatId}`);
      await request.delete(`/api/lorebooks/${seeded.bookId}`).catch(() => undefined);
      await request.delete(`/api/characters/personas/${seeded.personaId}`).catch(() => undefined);
      for (const id of seeded.characterIds) await request.delete(`/api/characters/${id}`);
    }
  }
});
