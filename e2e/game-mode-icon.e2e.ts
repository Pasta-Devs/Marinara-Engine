import { expect, test, type APIRequestContext } from "@playwright/test";
import { readFileSync } from "node:fs";
import { openEditorSection } from "./editor-sections.js";
import { isolateSyncedUISettings, prepareApp } from "./ui-state-fixture.js";
import { prepareViteFixtureDependencies } from "./vite-fixture-dependencies.js";
import { chooseFiles } from "./file-chooser.js";

// The Game Mode Icon on the character and persona Stats tabs: what a card's fight token
// shows. The avatar by default, a gallery picture, or the initials.
const pixel = readFileSync(new URL("../packages/client/public/icon-512.png", import.meta.url));
const avatar = `data:image/png;base64,${pixel.toString("base64")}`;

function decoded(value: unknown): Record<string, unknown> {
  return (typeof value === "string" ? JSON.parse(value) : value) as Record<string, unknown>;
}

async function characterIcon(request: APIRequestContext, id: string): Promise<unknown> {
  const data = decoded((await (await request.get(`/api/characters/${id}`)).json()).data);
  return (data.extensions as Record<string, unknown>).combatIcon ?? null;
}

test("A character picks its Game Mode Icon: initials, then an uploaded picture", async ({ page, request }) => {
  const name = `Icon ${Date.now().toString(36)} Knight`;
  const created = await request.post("/api/characters", { data: { data: { name } } });
  expect(created.ok()).toBeTruthy();
  const character = (await created.json()) as { id: string };
  try {
    expect(
      (await request.post(`/api/characters/${character.id}/avatar`, { data: { avatar, filename: "a.png" } })).ok(),
    ).toBeTruthy();
    await prepareApp(page);
    await page.goto("/");
    await expect(page.getByRole("main", { name: "Main content" })).toBeVisible();
    await page.evaluate(async (id) => {
      const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
      useUIStore.getState().openCharacterDetail(id);
    }, character.id);
    const editor = page.locator(".mari-editor-shell");
    await openEditorSection(page, "Game stats");
    const section = editor.getByTestId("game-mode-icon");
    await section.scrollIntoViewIfNeeded();
    const token = section.getByRole("img", { name: `${name}'s combat token` });
    // No choice yet: the avatar.
    await expect(section.getByRole("radio", { name: "Avatar", exact: true })).toBeChecked();
    await expect(token.locator("img")).toHaveAttribute("src", /\/api\/avatars\/file\//);

    await section.getByRole("radio", { name: "Initials", exact: true }).click();
    await expect(token.locator("img")).toHaveCount(0);
    await expect(token).toHaveText("IK");
    await editor.getByRole("button", { name: "Save", exact: true }).click();
    await expect.poll(() => characterIcon(request, character.id)).toEqual({ source: "initials" });

    await section.getByRole("radio", { name: "Custom image", exact: true }).click();
    const upload = page.waitForResponse(
      (response) =>
        response.url().endsWith(`/api/characters/${character.id}/gallery/upload`) &&
        response.request().method() === "POST",
    );
    await chooseFiles(section.getByRole("button", { name: "Upload an image", exact: true }), {
      name: "token.png",
      mimeType: "image/png",
      buffer: pixel,
    });
    const image = (await (await upload).json()) as { id: string; url: string };
    await expect(section.getByRole("option", { name: "Use this picture" })).toHaveAttribute("aria-selected", "true");
    await expect(token.locator("img")).toHaveAttribute("src", image.url);
    await editor.getByRole("button", { name: "Save", exact: true }).click();
    await expect
      .poll(() => characterIcon(request, character.id))
      .toEqual({ source: "image", imageId: image.id, url: image.url });

    // Back to the avatar clears the choice from the card.
    await section.getByRole("radio", { name: "Avatar", exact: true }).click();
    await editor.getByRole("button", { name: "Save", exact: true }).click();
    await expect.poll(() => characterIcon(request, character.id)).toBeNull();
  } finally {
    await request.delete(`/api/characters/${character.id}`);
  }
});

test("A persona keeps its Game Mode Icon in its stats", async ({ page, request }) => {
  const name = `Icon Wanderer ${Date.now().toString(36)}`;
  const created = await request.post("/api/characters/personas", { data: { name } });
  expect(created.ok()).toBeTruthy();
  const persona = (await created.json()) as { id: string };
  try {
    await prepareApp(page);
    await page.goto("/");
    await expect(page.getByRole("main", { name: "Main content" })).toBeVisible();
    await page.evaluate(async (id) => {
      const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
      useUIStore.getState().openPersonaDetail(id);
    }, persona.id);
    const editor = page.locator(".mari-editor-shell");
    await openEditorSection(page, "Game stats");
    const section = editor.getByTestId("game-mode-icon");
    await section.scrollIntoViewIfNeeded();
    await expect(section.getByText("There is no avatar yet, so the token shows the initials.")).toBeVisible();
    await section.getByRole("radio", { name: "Initials", exact: true }).click();
    await editor.getByRole("button", { name: "Save", exact: true }).click();
    await expect
      .poll(async () =>
        decoded((await (await request.get(`/api/characters/personas/${persona.id}`)).json()).personaStats),
      )
      .toMatchObject({ combatIcon: { source: "initials" } });
  } finally {
    await request.delete(`/api/characters/personas/${persona.id}`);
  }
});

test("the card gallery shows the upload limit alongside the failed image count", async ({ page, request }) => {
  const created = await request.post("/api/characters", { data: { data: { name: "Gallery owner" } } });
  const { id } = await created.json();
  try {
    await prepareApp(page);
    await page.goto("/");
    await expect(page.getByRole("main", { name: "Main content" })).toBeVisible();
    await page.evaluate(async (id) => {
      const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
      useUIStore.getState().openCharacterDetail(id, { initialTab: "gallery" });
    }, id);
    const error = "File exceeds the 250 MiB upload limit.";
    await page.route(
      `**/api/characters/${id}/gallery/upload`,
      (route) => route.fulfill({ status: 413, json: { error } }),
      { times: 1 },
    );
    const large = { name: "large.png", mimeType: "image/png", buffer: pixel };
    const upload = page.getByRole("button", { name: "Upload Character Images" });
    await chooseFiles(upload, [{ ...large, name: "small.png" }, large]);
    const notice = page.locator("[data-sonner-toast]").filter({ hasText: "One image failed to upload." });
    await expect(notice.getByText(error, { exact: true })).toBeVisible();
    expect(await (await request.get(`/api/characters/${id}/gallery`)).json()).toHaveLength(1);
  } finally {
    await request.delete(`/api/characters/${id}`);
  }
});

test("Gallery uploads refuse a file that is not the image it claims @desktop-only", async ({ request }) => {
  const character = (await (
    await request.post("/api/characters", { data: { data: { name: "Fake picture owner" } } })
  ).json()) as { id: string };
  const persona = (await (
    await request.post("/api/characters/personas", { data: { name: "Fake picture persona" } })
  ).json()) as { id: string };
  try {
    const fake = { name: "token.png", mimeType: "image/png", buffer: Buffer.from("<html>not a picture</html>") };
    for (const url of [
      `/api/characters/${character.id}/gallery/upload`,
      `/api/characters/personas/${persona.id}/gallery/upload`,
    ]) {
      const response = await request.post(url, { multipart: { file: fake } });
      expect(response.status(), url).toBe(400);
    }
    expect(await (await request.get(`/api/characters/${character.id}/gallery`)).json()).toEqual([]);
    expect(await (await request.get(`/api/characters/personas/${persona.id}/gallery`)).json()).toEqual([]);
  } finally {
    await request.delete(`/api/characters/${character.id}`);
    await request.delete(`/api/characters/personas/${persona.id}`);
  }
});

test("A party token draws the card's Game Mode Icon over its avatar", async ({ page }) => {
  await isolateSyncedUISettings(page);
  await page.goto("/");
  const sprites = await page.evaluate(async () => {
    const module = (await import("/src/components/game/GameSurface.tsx" as string)) as unknown as {
      generatedPartyMemberToCombatant(
        member: Record<string, unknown>,
        index: number,
        avatarCandidates: unknown[],
        fallbackLevel: number,
      ): { sprite?: string };
    };
    const member = { name: "Mika", hp: 10, maxHp: 10, attacks: [], statuses: [] };
    const candidate = (combatIcon: unknown) => [
      { id: "c1", name: "Mika", avatarUrl: "/api/avatars/file/mika.png", combatIcon },
    ];
    return {
      avatar: module.generatedPartyMemberToCombatant(member, 0, candidate(undefined), 1).sprite ?? null,
      initials: module.generatedPartyMemberToCombatant(member, 0, candidate({ source: "initials" }), 1).sprite ?? null,
      image:
        module.generatedPartyMemberToCombatant(
          member,
          0,
          candidate({ source: "image", imageId: "i1", url: "/api/characters/c1/gallery/file/i1.png" }),
          1,
        ).sprite ?? null,
      offsite:
        module.generatedPartyMemberToCombatant(
          member,
          0,
          candidate({ source: "image", imageId: "i1", url: "https://example.com/i1.png" }),
          1,
        ).sprite ?? null,
    };
  });
  expect(sprites).toEqual({
    avatar: "/api/avatars/file/mika.png",
    initials: null,
    image: "/api/characters/c1/gallery/file/i1.png",
    offsite: "/api/avatars/file/mika.png",
  });
});

test("A token whose picture no longer loads shows its fallback instead of a broken image", async ({ page }) => {
  await isolateSyncedUISettings(page);
  await page.goto("/");
  await prepareViteFixtureDependencies(page);
  await page.evaluate(async () => {
    const { TokenPicture } = await import("/src/components/game/TokenPicture.tsx" as string);
    const dependencyUrl = window.__viteFixtureDependencyUrl;
    const { default: React } = await import(dependencyUrl("react"));
    const { default: ReactDOM } = await import(dependencyUrl("react-dom_client"));
    const container = document.createElement("div");
    container.id = "token-fixture";
    document.body.append(container);
    ReactDOM.createRoot(container).render(
      React.createElement(TokenPicture, {
        src: "/api/characters/missing/gallery/file/deleted.png",
        alt: "Mika",
        fallback: React.createElement("span", { "data-testid": "token-fallback" }, "MI"),
      }),
    );
  });
  const token = page.locator("#token-fixture");
  await expect(token.getByTestId("token-fallback")).toHaveText("MI");
  await expect(token.locator("img")).toHaveCount(0);
});
