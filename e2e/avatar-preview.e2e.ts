import { clickTopbarPanel } from "./topbar-navigation.js";
import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { openEditorSection } from "./editor-sections.js";
import { seedUIState } from "./ui-state-fixture.js";
import { prepareViteFixtureDependencies } from "./vite-fixture-dependencies.js";
import { chooseFiles } from "./file-chooser.js";

test("leaving an avatar preview while its image loads prevents a stale apply @desktop-only", async ({ page }) => {
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=",
    "base64",
  );
  const imageUrl = "/api/characters/avatar-owner/gallery/file/avatar.png";
  const editedImageUrl = "/api/characters/avatar-owner/gallery/file/edited-avatar.png";
  let releaseBlob!: () => void;
  let markRequested!: () => void;
  const heldBlob = new Promise<void>((resolve) => {
    releaseBlob = resolve;
  });
  const requestedBlob = new Promise<void>((resolve) => {
    markRequested = resolve;
  });
  await page.route(`**${imageUrl}`, (route) => route.fulfill({ contentType: "image/png", body: png }));
  await page.route(`**${editedImageUrl}`, async (route) => {
    if (route.request().resourceType() === "fetch") {
      markRequested();
      await heldBlob;
    }
    await route.fulfill({ contentType: "image/png", body: png });
  });
  await page.route("**/api/connections", (route) =>
    route.fulfill({
      json: [
        {
          id: "avatar-nai-e2e",
          name: "NovelAI test",
          provider: "image_generation",
          imageService: "novelai",
          baseUrl: "https://image.novelai.net",
          model: "nai-diffusion-5-full",
          defaultForAgents: true,
        },
      ],
    }),
  );
  await page.route("**/api/characters/avatar-owner/gallery/avatar-image/regenerate", (route) =>
    route.fulfill({
      json: {
        id: "edited-avatar-image",
        filePath: "characters/avatar-owner/edited-avatar.png",
        url: editedImageUrl,
        prompt: "Edited avatar",
        provider: "novelai",
        model: "nai-diffusion-5-full",
        width: 1,
        height: 1,
        createdAt: "",
        generation: null,
      },
    }),
  );
  await seedUIState(page, { hasCompletedOnboarding: true, sidebarOpen: false, rightPanelOpen: false });
  await page.goto("/");
  await prepareViteFixtureDependencies(page);
  await page.evaluate(async (url) => {
    const runtime = window as typeof window & {
      __avatarApplyCalls?: number;
      __avatarCloseCalls?: number;
      __avatarApplySettled?: boolean;
      __unmountAvatarEditFixture?: () => void;
    };
    const dependency = window.__viteFixtureDependencyUrl;
    const { default: React } = await import(dependency("react"));
    const { default: ReactDOM } = await import(dependency("react-dom_client"));
    const { QueryClient, QueryClientProvider, MutationCache } = await import(dependency("@tanstack_react-query"));
    const { EntityAvatarLightbox } = await import("/src/components/ui/EntityAvatarLightbox.tsx" as string);
    runtime.__avatarApplyCalls = 0;
    runtime.__avatarCloseCalls = 0;
    runtime.__avatarApplySettled = false;
    const mount = document.createElement("div");
    document.body.append(mount);
    const root = ReactDOM.createRoot(mount);
    runtime.__unmountAvatarEditFixture = () => {
      root.unmount();
      mount.remove();
    };
    root.render(
      React.createElement(
        QueryClientProvider,
        {
          client: new QueryClient({
            defaultOptions: { queries: { retry: false } },
            mutationCache: new MutationCache({
              onSettled: () => {
                runtime.__avatarApplySettled = true;
              },
            }),
          }),
        },
        React.createElement(EntityAvatarLightbox, {
          owner: { kind: "character", id: "avatar-owner" },
          image: {
            id: "avatar-image",
            filePath: "characters/avatar-owner/avatar.png",
            url,
            prompt: "Original avatar",
            provider: "",
            model: "",
            width: 1,
            height: 1,
            createdAt: "",
            generation: null,
          },
          onUseAvatar: async () => {
            runtime.__avatarApplyCalls! += 1;
          },
          onClose: () => {
            runtime.__avatarCloseCalls! += 1;
          },
        }),
      ),
    );
  }, imageUrl);
  try {
    const viewer = page.getByRole("dialog", { name: "Image preview", exact: true });
    await expect(viewer.getByRole("button", { name: "Use as avatar", exact: true })).toHaveCount(0);
    await viewer.getByRole("button", { name: "Regenerate image", exact: true }).click();
    await expect(viewer.getByRole("textbox", { name: "Prompt", exact: true })).toHaveValue("Original avatar");
    await viewer.getByRole("button", { name: "Edit image", exact: true }).click();
    await viewer.getByRole("button", { name: "Apply edit", exact: true }).click();
    await expect(viewer.getByRole("textbox", { name: "Prompt", exact: true })).toHaveValue("Edited avatar");
    await page.evaluate(() => {
      (window as typeof window & { __avatarApplySettled?: boolean }).__avatarApplySettled = false;
    });
    await viewer.getByRole("button", { name: "Use as avatar", exact: true }).click();
    await requestedBlob;
    await page.evaluate(() => {
      (window as typeof window & { __unmountAvatarEditFixture: () => void }).__unmountAvatarEditFixture();
    });
    releaseBlob();
    await expect
      .poll(() =>
        page.evaluate(() => (window as typeof window & { __avatarApplySettled?: boolean }).__avatarApplySettled),
      )
      .toBe(true);
    expect(
      await page.evaluate(() => {
        const runtime = window as typeof window & { __avatarApplyCalls?: number; __avatarCloseCalls?: number };
        return { applied: runtime.__avatarApplyCalls, closed: runtime.__avatarCloseCalls };
      }),
    ).toEqual({ applied: 0, closed: 0 });
  } finally {
    releaseBlob();
  }
});

for (const owner of ["character", "persona"] as const) {
  test(`${owner} avatar preparation and previews expire when leaving the owner @desktop-only`, async ({
    page,
    request,
  }) => {
    const collection = owner === "persona" ? "/api/characters/personas" : "/api/characters";
    const ids: string[] = [];
    const names = [`Avatar session A ${owner}`, `Avatar session B ${owner}`];
    const png = readFileSync(new URL("../packages/client/public/sprites/mari/safari/pose-greet.webp", import.meta.url));
    let releasePreparation!: () => void;
    const heldPreparation = new Promise<void>((resolve) => {
      releasePreparation = resolve;
    });
    let markPreparationRequested!: () => void;
    const preparationRequested = new Promise<void>((resolve) => {
      markPreparationRequested = resolve;
    });
    try {
      for (const name of names) {
        const created = await request.post(collection, { data: owner === "character" ? { data: { name } } : { name } });
        expect(created.ok(), await created.text()).toBeTruthy();
        const { id } = (await created.json()) as { id: string };
        ids.push(id);
        const uploaded = await request.post(`${collection}/${id}/gallery/upload`, {
          multipart: { file: { name: "avatar.webp", mimeType: "image/webp", buffer: png } },
        });
        expect(uploaded.ok()).toBeTruthy();
        const image = (await uploaded.json()) as { id: string };
        expect((await request.post(`${collection}/${id}/gallery/${image.id}/avatar`)).ok()).toBeTruthy();
      }
      const preparedImage = {
        id: "prepared-session-avatar",
        filePath: "avatar.webp",
        url: "/avatar-session-fixture.webp",
        prompt: "Prepared avatar",
        provider: "",
        model: "",
        width: 1,
        height: 1,
        createdAt: "",
        generation: null,
      };
      await page.route("**/avatar-session-fixture.webp", (route) =>
        route.fulfill({ contentType: "image/webp", body: png }),
      );
      let preparations = 0;
      await page.route(`**${collection}/${ids[0]}/avatar/edit-source`, async (route) => {
        preparations += 1;
        if (preparations === 1) {
          markPreparationRequested();
          await heldPreparation;
        }
        await route.fulfill({ json: preparedImage });
      });
      await page.route("**/api/app-settings/ui", (route) => route.fulfill({ json: { value: "" } }));
      await seedUIState(page, { hasCompletedOnboarding: true, sidebarOpen: false, rightPanelOpen: false });
      await page.addInitScript(
        (version) => localStorage.setItem("marinara:whats-new:seen-version", version),
        JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version,
      );
      await page.goto("/");
      const editor = page.locator(".mari-editor-shell");
      const openOwner = async (index: number) => {
        await page.evaluate(
          async ({ owner, id }) => {
            const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
            if (owner === "persona") useUIStore.getState().openPersonaDetail(id, { initialTab: "metadata" });
            else useUIStore.getState().openCharacterDetail(id, { initialTab: "metadata" });
          },
          { owner, id: ids[index]! },
        );
        await expect
          .poll(() =>
            editor
              .locator("input")
              .evaluateAll(
                (inputs, name) => inputs.some((input) => (input as HTMLInputElement).value === name),
                names[index],
              ),
          )
          .toBe(true);
      };
      const edit = editor.getByRole("button", { name: "Edit avatar", exact: true });
      const viewer = page.getByRole("dialog", { name: "Image preview", exact: true });
      await openOwner(0);
      await edit.click();
      await preparationRequested;
      await openOwner(1);
      await openOwner(0);
      releasePreparation();
      await expect
        .poll(() =>
          page.evaluate(async () => {
            const { queryClient } = await import("/src/lib/query-client.ts" as string);
            return queryClient.isMutating();
          }),
        )
        .toBe(0);
      await expect(edit).toBeEnabled();
      await expect(viewer).toHaveCount(0);

      // A fresh preparation still opens, but an already open preview must not reappear on returning to A.
      await edit.click();
      await expect(viewer).toBeVisible();
      await openOwner(1);
      await expect(viewer).toHaveCount(0);
      await openOwner(0);
      await expect(viewer).toHaveCount(0);
      await edit.click();
      await expect(viewer).toBeVisible();
      await viewer.getByRole("button", { name: "Close image", exact: true }).click();
    } finally {
      releasePreparation();
      for (const id of ids) await request.delete(`${collection}/${id}`);
    }
  });
}

test("sheet uploads persist on refresh without saving unrelated card drafts", async ({ page, request }) => {
  await page.route("**/api/app-settings/ui", (route) =>
    route.fulfill({ json: route.request().method() === "GET" ? { value: null } : { success: true } }),
  );
  await seedUIState(page, { hasCompletedOnboarding: true, sidebarOpen: false, rightPanelOpen: false });
  await page.addInitScript(
    (version: string) => localStorage.setItem("marinara:whats-new:seen-version", version),
    JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version,
  );
  const name = "Immediate sheet save";
  const response = await request.post("/api/characters", {
    data: { data: { name, description: "Saved description", extensions: { talkativeness: 0.25, fav: true } } },
  });
  expect(response.ok(), await response.text()).toBeTruthy();
  const character = (await response.json()) as { id: string };
  const path = `/api/characters/${character.id}`;
  const file = {
    name: "sheet.webp",
    mimeType: "image/webp",
    buffer: readFileSync(new URL("../packages/client/public/sprites/mari/safari/pose-greet.webp", import.meta.url)),
  };
  const saved = async () => JSON.parse((await (await request.get(path)).json()).data);
  const editor = page.locator(".mari-editor-shell");
  const section = editor
    .getByRole("heading", { name: "Character sheet", exact: true })
    .locator("xpath=ancestor::section[1]");
  const save = editor.locator(".mari-editor-action--save");
  const title = editor.locator(".mari-editor-title-input");
  const dialogs: string[] = [];
  const patches: Array<{ data: Record<string, unknown> }> = [];
  page.on("dialog", (dialog) => {
    dialogs.push(dialog.type());
    void dialog.accept();
  });
  page.on("request", (request) => {
    if (request.method() === "PATCH" && new URL(request.url()).pathname === path) patches.push(request.postDataJSON());
  });
  const open = async () => {
    await page.evaluate(async (id) => {
      const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
      useUIStore.getState().openCharacterDetail(id, { initialTab: "character-sheet" });
    }, character.id);
    await expect(section).toBeVisible();
    await section.getByRole("button", { name: "Manage", exact: true }).click();
  };
  try {
    await page.goto("/");
    await open();
    await chooseFiles(section.getByRole("button", { name: "Upload character sheet", exact: true }), file);
    await expect.poll(async () => (await saved()).extensions.characterSheetImageId).toEqual(expect.any(String));
    const firstId = (await saved()).extensions.characterSheetImageId;
    await expect(section.getByAltText(`${name} character sheet`, { exact: true })).toBeVisible();
    await expect(save).toBeDisabled();
    await page.reload();
    expect(dialogs).toEqual([]);
    await open();
    await expect(section.getByAltText(`${name} character sheet`, { exact: true })).toBeVisible();
    expect((await saved()).extensions.characterSheetImageId).toBe(firstId);
    const reference = section.getByRole("switch", { name: "Use as reference for illustrations" });
    await expect(reference).toBeEnabled();
    await reference.locator("..").click();
    await expect.poll(async () => (await saved()).extensions.useCharacterSheetAsReference).toBe(true);
    await expect(save).toBeDisabled();

    await title.fill(`${name} draft`);
    await chooseFiles(section.getByRole("button", { name: "Replace character sheet", exact: true }), {
      ...file,
      name: "replacement.webp",
    });
    await expect.poll(async () => (await saved()).extensions.characterSheetImageId).not.toBe(firstId);
    await expect(title).toHaveValue(`${name} draft`);
    expect((await saved()).name).toBe(name);
    expect((await saved()).extensions).toMatchObject({ talkativeness: 0.25, fav: true });
    await expect(save).toBeEnabled();
    expect(patches).toHaveLength(3);
    for (const patch of patches) expect(Object.keys(patch.data)).toEqual(["extensions"]);
    expect(
      await page.evaluate(() => {
        const event = new Event("beforeunload", { cancelable: true });
        window.dispatchEvent(event);
        return event.defaultPrevented;
      }),
    ).toBe(true);

    await page.route(`**${path}`, async (route) => {
      if (route.request().method() === "PATCH")
        await route.fulfill({ status: 500, json: { error: "Sheet save rejected" } });
      else await route.continue();
    });
    await reference.locator("..").click();
    await expect(page.getByText("Sheet save rejected", { exact: true })).toBeVisible();
    await expect(reference).toBeChecked();
    expect((await saved()).extensions.useCharacterSheetAsReference).toBe(true);
    await expect(title).toHaveValue(`${name} draft`);
    await page.unroute(`**${path}`);

    await save.click();
    await expect(save).toBeDisabled();
    await expect.poll(async () => (await saved()).name).toBe(`${name} draft`);
    await section.getByRole("button", { name: "Remove character sheet", exact: true }).click();
    await expect.poll(async () => (await saved()).extensions.characterSheetImageId).toBeNull();
    expect((await saved()).extensions.useCharacterSheetAsReference).toBe(false);
    await expect(save).toBeDisabled();
    await page.reload();
    expect(dialogs).toEqual([]);
    await open();
    await expect(section.getByRole("button", { name: "Open full image", exact: true })).toHaveCount(0);
  } finally {
    await page.unroute(`**${path}`);
    await request.delete(path);
  }
});

test("applied character sheets use the avatar Full image presentation", async ({ page, request }, testInfo) => {
  await page.route("**/api/app-settings/ui", (route) =>
    route.fulfill({ json: route.request().method() === "GET" ? { value: null } : { success: true } }),
  );
  await seedUIState(page, { hasCompletedOnboarding: true, sidebarOpen: false, rightPanelOpen: false });
  await page.addInitScript(
    (version: string) => localStorage.setItem("marinara:whats-new:seen-version", version),
    JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version,
  );
  const avatarPath = "/api/avatars/file/full-image-presentation.png";
  const characterResponse = await request.post("/api/characters", {
    data: { avatarPath, data: { name: "Full image presentation" } },
  });
  expect(characterResponse.ok(), await characterResponse.text()).toBeTruthy();
  const character = (await characterResponse.json()) as { id: string; data: string };
  try {
    const upload = await request.post(`/api/characters/${character.id}/gallery/upload`, {
      multipart: {
        file: {
          name: "sheet.webp",
          mimeType: "image/webp",
          buffer: readFileSync(
            new URL("../packages/client/public/sprites/mari/safari/pose-greet.webp", import.meta.url),
          ),
        },
      },
    });
    expect(upload.ok(), await upload.text()).toBeTruthy();
    const sheet = (await upload.json()) as { id: string; url: string };
    const update = await request.patch(`/api/characters/${character.id}`, {
      data: { data: { ...JSON.parse(character.data), extensions: { characterSheetImageId: sheet.id } } },
    });
    expect(update.ok(), await update.text()).toBeTruthy();
    for (const url of [avatarPath, sheet.url]) {
      await page.route(`**${url}`, (route) =>
        route.fulfill({
          contentType: "image/svg+xml",
          body: '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1800"><rect width="1200" height="1800" fill="#526679"/><rect x="8" y="8" width="1184" height="1784" fill="none" stroke="#efdecc" stroke-width="16"/><circle cx="600" cy="900" r="400" fill="#b5c9c4"/></svg>',
        }),
      );
    }
    await page.goto("/");
    await page.evaluate(async (id) => {
      const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
      useUIStore.getState().openCharacterDetail(id);
    }, character.id);
    const editor = page.locator(".mari-editor-shell");
    // The crop controls (Full image) open from the picture band's "Adjust crop".
    await editor.getByRole("button", { name: "Adjust crop", exact: true }).click();
    await editor.getByRole("button", { name: "Full image", exact: true }).click();
    const preview = page.getByRole("dialog", { name: "Image preview", exact: true });
    await expect(preview).toBeVisible();
    await expect
      .poll(() => preview.locator("img").evaluate((image: HTMLImageElement) => image.naturalHeight))
      .toBe(1800);
    const avatarBounds = await preview.locator("img").boundingBox();
    expect(avatarBounds).not.toBeNull();
    const viewport = page.viewportSize()!;
    expect(avatarBounds!.height).toBeCloseTo(Math.min(viewport.height * 0.85, viewport.width * 0.9 * 1.5), 0);
    await page.keyboard.press("Escape");
    await openEditorSection(page, "Images");
    await editor.getByRole("button", { name: "Open full image", exact: true }).click();
    await expect(preview).toBeVisible();
    await expect
      .poll(() => preview.locator("img").evaluate((image: HTMLImageElement) => image.naturalHeight))
      .toBe(1800);
    expect(await preview.locator("img").boundingBox()).toEqual(avatarBounds);
    // The shared viewer sits on Modal, but its panel must stay bare: no fill, border or shadow.
    const chrome = await preview.locator(".mari-modal-panel").evaluate((el) => {
      const style = getComputedStyle(el);
      return { background: style.backgroundColor, border: style.borderTopWidth, shadow: style.boxShadow };
    });
    expect(chrome).toEqual({ background: "rgba(0, 0, 0, 0)", border: "0px", shadow: "none" });
    await expect(preview.getByRole("heading")).toHaveCount(0);
    await page.screenshot({ path: testInfo.outputPath("sheet-full-image.png"), animations: "disabled" });
    await preview.getByRole("button", { name: "Close image", exact: true }).click();
    await expect(preview).toBeHidden();
  } finally {
    await request.delete(`/api/characters/${character.id}`);
  }
});

test("library portraits keep their proportions in compact and full layouts", async ({ page, request }, testInfo) => {
  await page.route("**/api/app-settings/ui", (route) =>
    route.fulfill({ json: route.request().method() === "GET" ? { value: null } : { success: true } }),
  );
  await seedUIState(page, {
    hasCompletedOnboarding: true,
    sidebarOpen: false,
    rightPanelOpen: false,
  });
  await page.addInitScript(
    (version: string) => {
      localStorage.setItem("marinara:home:widget-visibility:v2", JSON.stringify(["character-library", "recent"]));
      localStorage.setItem("marinara:whats-new:seen-version", version);
    },
    JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version,
  );
  const avatarPath = "/api/avatars/file/portrait-proportions.png";
  // The trailing * also answers the thumbnail the grid tile asks for.
  await page.route(`**${avatarPath}*`, (route) =>
    route.fulfill({
      contentType: "image/svg+xml",
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="400" viewBox="0 0 240 400" preserveAspectRatio="none"><rect width="240" height="400" fill="#526679"/><circle cx="120" cy="100" r="70" fill="#e2b78b"/><path d="M40 400V250Q120 160 200 250V400" fill="#b5c9c4"/><path d="M0 200H240M120 0V400" stroke="#efdecc" stroke-width="2"/></svg>',
    }),
  );
  const response = await request.post("/api/characters", {
    data: {
      avatarPath,
      data: {
        name: "Portrait proportions",
        description: "A portrait with a circular face and a saved square crop.",
        extensions: { avatarCrop: { srcX: 0, srcY: 0, srcWidth: 1, srcHeight: 0.6 } },
      },
    },
  });
  expect(response.ok(), await response.text()).toBeTruthy();
  const character = (await response.json()) as { id: string };
  let chatId: string | undefined;
  try {
    const chatResponse = await request.post("/api/chats", {
      data: { name: "Portrait rendering", mode: "roleplay", characterIds: [character.id] },
    });
    expect(chatResponse.ok(), await chatResponse.text()).toBeTruthy();
    chatId = ((await chatResponse.json()) as { id: string }).id;
    await page.goto("/");
    for (const layout of ["compact", "full"]) {
      if (layout === "full") {
        await clickTopbarPanel(page, "characters");
        await page.locator('[data-library-view="grid"]').filter({ visible: true }).click();
      }
      // The Home widget's card first, then the sidebar's grid tile.
      const card = (
        layout === "compact"
          ? page.locator(`[data-card-library-card="${character.id}"]`)
          : page.locator('[data-touch-drag-card="character"]').filter({ hasText: "Portrait proportions" })
      )
        .filter({ visible: true })
        .first();
      const portrait = card.locator("img");
      await expect(portrait).toBeVisible();
      await card.scrollIntoViewIfNeeded();
      await expect.poll(() => portrait.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(240);
      const geometry = await portrait.evaluate((img: HTMLImageElement) => {
        const bounds = img.getBoundingClientRect();
        return {
          fit: getComputedStyle(img).objectFit,
          renderedRatio: bounds.width / bounds.height,
          sourceRatio: img.naturalWidth / img.naturalHeight,
        };
      });
      expect(
        geometry.fit !== "fill" || Math.abs(geometry.renderedRatio - geometry.sourceRatio) < 0.01,
        `${layout} portrait must use proportional fitting or an undistorted image box: ${JSON.stringify(geometry)}`,
      ).toBe(true);
      if (!testInfo.project.name.includes("mobile")) {
        const before = await portrait.boundingBox();
        await card.hover();
        await card.evaluate((element) =>
          Promise.allSettled(
            element
              .getAnimations({ subtree: true })
              .filter((animation) => animation instanceof CSSTransition)
              .map((animation) => animation.finished),
          ),
        );
        expect(await portrait.boundingBox(), "hover must not rescale or move the portrait").toEqual(before);
      }
      for (const theme of ["light", "dark"] as const) {
        await page.evaluate(async (theme) => {
          const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
          useUIStore.getState().setTheme(theme);
        }, theme);
        await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
        if (layout === "compact") {
          const surface = page.locator('[data-home-widget-id="character-library"] > :not([data-home-drag-handle])');
          await expect(surface).toHaveCSS("filter", "none");
          await expect(surface).toHaveCSS("transform", "none");
        }
        await page.screenshot({ path: testInfo.outputPath(`${layout}-${theme}.png`), animations: "disabled" });
      }
      if (layout === "compact") {
        const recent = page.locator("[data-recent-chat-index]").filter({ hasText: "Portrait rendering" });
        await expect(recent).toBeVisible();
        await recent.scrollIntoViewIfNeeded();
        const recentPortrait = recent.locator("img");
        const before = await recentPortrait.boundingBox();
        if (!testInfo.project.name.includes("mobile")) {
          await recent.hover();
          await expect(recent).toHaveCSS("translate", "none");
          await expect(page.locator('[data-home-widget-id="recent"] > :not([data-home-drag-handle])')).toHaveCSS(
            "filter",
            "none",
          );
          expect(await recentPortrait.boundingBox()).toEqual(before);
        }
      }
    }
  } finally {
    if (chatId) await request.delete(`/api/chats/${chatId}`);
    await request.delete(`/api/characters/${character.id}`);
  }
});

test("avatar crop handles stay whole and draggable on a square image", async ({ page, request }, testInfo) => {
  await page.route("**/api/app-settings/ui", (route) =>
    route.fulfill({ json: route.request().method() === "GET" ? { value: null } : { success: true } }),
  );
  await seedUIState(page, {
    hasCompletedOnboarding: true,
    sidebarOpen: false,
    rightPanelOpen: false,
  });
  await page.addInitScript(
    (version: string) => localStorage.setItem("marinara:whats-new:seen-version", version),
    JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version,
  );
  const avatarPath = "/api/avatars/file/square-crop-handles.png";
  await page.route(`**${avatarPath}`, (route) =>
    route.fulfill({
      contentType: "image/svg+xml",
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024"><rect width="1024" height="1024" fill="#526679"/><circle cx="512" cy="420" r="260" fill="#e2b78b"/></svg>',
    }),
  );
  const response = await request.post("/api/characters", {
    data: { avatarPath, data: { name: "Square crop handles" } },
  });
  expect(response.ok(), await response.text()).toBeTruthy();
  const character = (await response.json()) as { id: string };
  try {
    await page.goto("/");
    await page.evaluate(async (id) => {
      const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
      useUIStore.getState().openCharacterDetail(id);
    }, character.id);
    // "Adjust crop" turns the picture at the top into the crop tool; the page has no second one.
    const adjustCrop = page.getByRole("button", { name: "Adjust crop", exact: true });
    await adjustCrop.click();
    const portrait = page.locator(".mari-editor-band-portrait");
    const frame = page.locator("[data-avatar-crop-frame]");
    await expect(portrait.locator("[data-avatar-crop-frame]")).toBeVisible();
    await expect(frame).toHaveCount(1);
    await frame.evaluate((element) => element.scrollIntoView({ block: "center" }));

    // Initial section anchoring can finish after the crop frame appears in WebKit.
    await expect
      .poll(async () => {
        await frame.evaluate((element) => element.scrollIntoView({ block: "center" }));
        return frame.evaluate((element) => {
          const bounds = element.getBoundingClientRect();
          return bounds.top >= 0 && bounds.bottom <= window.innerHeight;
        });
      })
      .toBe(true);

    // A square image starts with the crop on every image edge, where the handles were cut to a sliver (#7323).
    for (const pos of ["tl", "tr", "bl", "br"] as const) {
      const handle = page.locator(`[data-avatar-crop-handle="${pos}"]`);
      const visible = await handle.evaluate((element) => {
        const bounds = element.getBoundingClientRect();
        const corners: [number, number][] = [
          [bounds.left + 1, bounds.top + 1],
          [bounds.right - 1, bounds.top + 1],
          [bounds.left + 1, bounds.bottom - 1],
          [bounds.right - 1, bounds.bottom - 1],
        ];
        return {
          size: Math.min(bounds.width, bounds.height),
          cornersOnTop: corners.map(([x, y]) => document.elementFromPoint(x, y) === element),
        };
      });
      expect(visible.size, `${pos} handle size`).toBeGreaterThanOrEqual(16);
      expect(visible.cornersOnTop, `${pos} handle must be whole and on top`).toEqual([true, true, true, true]);
    }

    // The handles' touch targets reach past the image; on a phone they must not make the editor scroll sideways.
    const sidewaysScroller = () =>
      frame.evaluate((element) => {
        for (let node = element.parentElement; node; node = node.parentElement) {
          const scrolls = /auto|scroll/.test(getComputedStyle(node).overflowX);
          if (scrolls && node.scrollWidth > node.clientWidth) {
            return `${node.className} ${node.scrollWidth}>${node.clientWidth}`;
          }
        }
        return null;
      });
    expect(await sidewaysScroller(), "the crop widget must not make the editor scroll sideways").toBeNull();

    // Linux WebKit's wider font metrics made the Convo Insertion select exceed the content width.
    // Keep that source of overflow covered on local browsers too, without clipping the crop handles.
    await page.addStyleTag({ content: ".mari-editor-content select { font-family: Verdana, sans-serif; }" });
    expect(await sidewaysScroller(), "wide dropdown options must not make the editor scroll sideways").toBeNull();
    // The changed font can reflow content and move the grip below the phone viewport.
    await frame.evaluate((element) => element.scrollIntoView({ block: "center" }));

    // Grab the outer edge of the bottom-right handle, the part that used to be clipped, and shrink the crop.
    const before = await frame.boundingBox();
    const grip = await page.locator('[data-avatar-crop-handle="br"]').boundingBox();
    expect(before && grip).toBeTruthy();
    await page.mouse.move(grip!.x + grip!.width - 2, grip!.y + grip!.height - 2);
    await page.mouse.down();
    await page.mouse.move(grip!.x - 80, grip!.y - 80, { steps: 8 });
    await page.mouse.up();
    await expect.poll(async () => (await frame.boundingBox())?.width ?? 0).toBeLessThan(before!.width - 60);
    await page.screenshot({ path: testInfo.outputPath("square-crop-handles.png"), animations: "disabled" });

    // Done: the same picture shows the crop, so it is drawn larger than its box by as much as the crop was shrunk.
    const kept = (await frame.boundingBox())!.width / before!.width;
    await page.getByRole("button", { name: "Done", exact: true }).click();
    await expect(frame).toHaveCount(0);
    await expect(adjustCrop).toBeFocused();
    const shown = await portrait.locator("img").evaluate((image: HTMLImageElement) => {
      const box = image.parentElement!;
      return { left: image.offsetLeft, top: image.offsetTop, scale: image.offsetWidth / box.clientWidth };
    });
    expect(shown.scale).toBeCloseTo(1 / kept, 1);
    expect([shown.left, shown.top], "the top left corner was not cropped away").toEqual([0, 0]);

    // The picture itself opens the tool too, all of it in view, also on a phone on its side. Escape finishes only the crop.
    if (testInfo.project.name.startsWith("mobile")) await page.setViewportSize({ width: 844, height: 390 });
    await portrait.click();
    const tool = page.getByRole("group", { name: "Avatar crop", exact: true });
    await expect(tool).toBeFocused();
    await expect(tool).toBeInViewport({ ratio: 1 });
    await page.keyboard.press("Escape");
    await expect(frame).toHaveCount(0);
    await expect(portrait).toBeVisible();
  } finally {
    await request.delete(`/api/characters/${character.id}`);
  }
});

test("a small avatar crop at the picture's edge can be moved and resized", async ({ page, request }) => {
  await page.route("**/api/app-settings/ui", (route) =>
    route.fulfill({ json: route.request().method() === "GET" ? { value: null } : { success: true } }),
  );
  await seedUIState(page, { hasCompletedOnboarding: true, sidebarOpen: false, rightPanelOpen: false });
  await page.addInitScript(
    (version: string) => localStorage.setItem("marinara:whats-new:seen-version", version),
    JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version,
  );
  const avatarPath = "/api/avatars/file/small-crop.png";
  await page.route(`**${avatarPath}`, (route) =>
    route.fulfill({
      contentType: "image/svg+xml",
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024"><rect width="1024" height="1024" fill="#526679"/></svg>',
    }),
  );
  const avatarCrop = { srcX: 0.94, srcY: 0.5, srcWidth: 0.04, srcHeight: 0.04 };
  const response = await request.post("/api/characters", {
    data: { avatarPath, data: { name: "Small crop", extensions: { avatarCrop } } },
  });
  expect(response.ok(), await response.text()).toBeTruthy();
  const character = (await response.json()) as { id: string };
  try {
    await page.goto("/");
    await page.evaluate(async (id) => {
      const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
      useUIStore.getState().openCharacterDetail(id);
    }, character.id);
    await page.getByRole("button", { name: "Adjust crop", exact: true }).click();
    const frame = page.locator("[data-avatar-crop-frame]");
    const picture = page.getByRole("group", { name: "Avatar crop", exact: true }).locator("img");
    await expect(frame).toBeVisible();

    // The crop as shares of the picture, so it reads the same at every size of the tool.
    const crop = async () => {
      const [square, image] = [(await frame.boundingBox())!, (await picture.boundingBox())!];
      return {
        left: (square.x - image.x) / image.width,
        top: (square.y - image.y) / image.height,
        right: (square.x + square.width - image.x) / image.width,
        size: square.width / image.width,
      };
    };
    const center = async () => {
      const square = (await frame.boundingBox())!;
      return { x: square.x + square.width / 2, y: square.y + square.height / 2 };
    };
    await expect.poll(async () => (await crop()).size).toBeCloseTo(0.04, 2);

    // Its corner cannot push it past the picture's edge, although there is less room than the usual smallest crop.
    const corner = (await frame.boundingBox())!;
    await page.mouse.move(corner.x + corner.width + 4, corner.y + corner.height + 4);
    await page.mouse.down();
    await page.mouse.move(corner.x + corner.width + 60, corner.y + corner.height + 60, { steps: 4 });
    await page.mouse.up();
    await expect.poll(async () => (await crop()).size).toBeCloseTo(0.06, 2);
    expect((await crop()).right).toBeLessThan(1.005);

    // Its middle moves it, and a tool that changes size during the drag keeps it on the picture.
    const from = await center();
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(from.x - 40, from.y, { steps: 4 });
    const moved = await crop();
    expect(moved.size).toBeCloseTo(0.06, 2);
    expect(moved.left).toBeLessThan(0.9);
    const viewport = page.viewportSize()!;
    await page.setViewportSize({ width: viewport.width, height: Math.round(viewport.height * 0.55) });
    await expect.poll(async () => (await crop()).left).toBeCloseTo(moved.left, 2);
    await page.mouse.move(from.x + 400, from.y, { steps: 4 });
    await page.mouse.up();
    const last = await crop();
    expect(last.size).toBeCloseTo(0.06, 2);
    expect(last.right).toBeLessThan(1.005);
  } finally {
    await request.delete(`/api/characters/${character.id}`);
  }
});
