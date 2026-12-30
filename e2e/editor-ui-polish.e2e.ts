import { expect, test, type APIRequestContext, type Locator, type Page } from "@playwright/test";
import { waitForPickerWindow } from "./character-picker.js";
import { openEditorSection } from "./editor-sections.js";
import { prepareApp } from "./ui-state-fixture.js";
import { chooseFiles } from "./file-chooser.js";

const ACCENT = "#36cdde";
type Kind = "character" | "persona" | "lorebook" | "preset" | "connection" | "agent" | "regex";
const paths: Record<Kind, string> = {
  character: "/api/characters",
  persona: "/api/characters/personas",
  lorebook: "/api/lorebooks",
  preset: "/api/prompts",
  connection: "/api/connections",
  agent: "/api/agents",
  regex: "/api/regex-scripts",
};

async function prepare(page: Page) {
  await page.route("**/api/access/status", (route) =>
    route.fulfill({
      json: {
        loopbackOnly: true,
        host: "127.0.0.1",
        phoneOrigins: [],
        docker: false,
        basicAuth: false,
        adminSecret: false,
        allowlist: false,
        passwordlessPeers: [],
        loginKeepsOpen: [],
        viaProxy: false,
      },
    }),
  );
  await prepareApp(page, { ui: { appAccentPulseMode: false, appAccentColor: ACCENT, theme: "dark" } });
  await page.goto("/");
  await expect(page.locator('[data-component="AppShell"]')).toBeVisible();
}

async function open(page: Page, kind: Kind, id: string) {
  await page.evaluate(
    async ({ kind, id }) => {
      const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
      const state = useUIStore.getState();
      if (kind === "character") state.openCharacterDetail(id);
      else if (kind === "persona") state.openPersonaDetail(id);
      else if (kind === "lorebook") state.openLorebookDetail(id);
      else if (kind === "preset") state.openPresetDetail(id);
      else if (kind === "connection") state.openConnectionDetail(id);
      else if (kind === "regex") state.openRegexDetail(id);
      else state.openAgentDetail(id);
    },
    { kind, id },
  );
  const editor = page.locator(".mari-editor-shell").filter({ visible: true });
  await expect(editor).toHaveCount(1);
  return editor;
}

async function create(request: APIRequestContext, kind: Kind, data: Record<string, unknown>) {
  const response = await request.post(paths[kind], { data });
  expect(response.ok(), await response.text()).toBeTruthy();
  return ((await response.json()) as { id: string }).id;
}

async function expectAccent(button: Locator, token = "--marinara-editor-accent") {
  await expect(button).toBeVisible();
  const colors = await button.evaluate((element, name) => {
    const expected = document.createElement("span");
    expected.style.color = `var(${name})`;
    element.append(expected);
    const result = { actual: getComputedStyle(element).color, expected: getComputedStyle(expected).color };
    expected.remove();
    return result;
  }, token);
  expect(colors.actual).toBe(colors.expected);
}

async function expectAccentBorder(container: Locator) {
  const colors = await container.evaluate((element) => {
    const expected = document.createElement("span");
    expected.style.borderColor = "color-mix(in oklab, var(--marinara-chat-chrome-accent) 40%, transparent)";
    element.append(expected);
    const result = {
      actual: getComputedStyle(element).borderBottomColor,
      expected: getComputedStyle(expected).borderBottomColor,
    };
    expected.remove();
    return result;
  });
  expect(colors.actual).toBe(colors.expected);
}

test("all six editors share the dark sidebar surface and preserve theme overrides", async ({ page, request }, info) => {
  const entries: [Kind, string][] = [];
  try {
    entries.push(["character", await create(request, "character", { data: { name: "Editor surface character" } })]);
    entries.push(["persona", await create(request, "persona", { name: "Editor surface persona" })]);
    entries.push(["lorebook", await create(request, "lorebook", { name: "Editor surface lorebook" })]);
    entries.push(["preset", await create(request, "preset", { name: "Editor surface preset" })]);
    entries.push([
      "connection",
      await create(request, "connection", {
        name: "Editor surface connection",
        provider: "openai",
        model: "gpt-4.1",
        apiKey: "fixture",
        baseUrl: "http://127.0.0.1:9/v1",
      }),
    ]);
    entries.push([
      "agent",
      await create(request, "agent", {
        name: "Editor surface agent",
        type: "editor-surface-fixture",
        phase: "pre_generation",
        promptTemplate: "Fixture.",
      }),
    ]);
    await prepare(page);
    for (const [kind, id] of entries) {
      const editor = await open(page, kind, id);
      await expect
        .poll(() =>
          editor.evaluate((element) => {
            const probe = document.createElement("span");
            probe.style.backgroundColor = "var(--sidebar)";
            element.append(probe);
            const matches = getComputedStyle(element).backgroundColor === getComputedStyle(probe).backgroundColor;
            probe.remove();
            return matches;
          }),
        )
        .toBe(true);
      // Sections and fields are mixed from the editor's grey shell, never from the navy app background: none of them
      // leans bluer than the shell itself (blue minus the larger of red and green, in sRGB 0-1).
      const leans = await editor.evaluate((element) => {
        const lean = (color: string) => {
          const [r, g, b] = color.match(/-?[\d.]+/g)!.map(Number);
          return (b! - Math.max(r!, g!)) * (color.startsWith("color(") ? 1 : 1 / 255);
        };
        const shell = lean(getComputedStyle(element).backgroundColor);
        // Accent-coloured controls (Save, the selected tab) follow the animated app accent, so they are left out.
        const neutral =
          ".mari-editor-panel, input:not([type='checkbox'], [type='radio'], [type='range'], [type='color']), textarea, " +
          ".mari-editor-action:not(.mari-editor-action--primary, .mari-editor-action--accent, [aria-selected='true'], [aria-pressed='true'])";
        const ranked = [...element.querySelectorAll(neutral)]
          .map((node) => ({
            lean: lean(getComputedStyle(node).backgroundColor),
            name: `${node.tagName}.${node.className}`,
          }))
          .sort((a, b) => b.lean - a.lean);
        return { shell, worst: ranked[0]?.lean ?? shell, name: ranked[0]?.name ?? "" };
      });
      expect(leans.worst, `${kind}: ${leans.name.slice(0, 120)} leans bluer than the shell`).toBeLessThanOrEqual(
        leans.shell + 0.004,
      );
      await editor.screenshot({ path: info.outputPath(`${kind}-dark.png`), animations: "disabled" });
    }
    const editor = await open(page, "character", entries[0]![1]);
    for (const [theme, visualTheme] of [
      ["light", "default"],
      ["dark", "sillytavern"],
    ] as const) {
      await page.evaluate(
        async ({ theme, visualTheme }) => {
          const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
          useUIStore.getState().setTheme(theme);
          useUIStore.getState().setVisualTheme(visualTheme);
        },
        { theme, visualTheme },
      );
      await expect
        .poll(() =>
          editor.evaluate((element) => {
            const probe = document.createElement("span");
            probe.style.backgroundColor = "var(--background)";
            element.append(probe);
            const same = getComputedStyle(element).backgroundColor === getComputedStyle(probe).backgroundColor;
            probe.remove();
            return same;
          }),
        )
        .toBe(true);
      await editor.screenshot({
        path: info.outputPath(`character-${theme}-${visualTheme}.png`),
        animations: "disabled",
      });
    }
    await page.evaluate(async () => {
      const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
      useUIStore.getState().setVisualTheme("default");
      const style = document.createElement("style");
      style.textContent = ":root { --marinara-editor-bg: rgb(40, 50, 60); }";
      document.head.append(style);
    });
    await expect(editor).toHaveCSS("background-color", "rgb(40, 50, 60)");
  } finally {
    for (const [kind, id] of entries.reverse()) await request.delete(`${paths[kind]}/${id}`).catch(() => undefined);
  }
});

for (const kind of ["character", "persona"] as const) {
  test(`${kind} editor uses compact avatar words, accent actions, and centered alternative status`, async ({
    page,
    request,
  }, info) => {
    const fields = {
      name: `Polished ${kind}`,
      tags: ["fixture"],
      description: "First revision.",
      summary: "Fixture summary.",
      mes_example: "Example dialogue.",
    };
    const id = await create(
      request,
      kind,
      kind === "character"
        ? { data: { ...fields, first_mes: "First greeting.", alternate_greetings: ["Alternative greeting."] } }
        : fields,
    );
    try {
      const update = await request.patch(`${paths[kind]}/${id}`, {
        data:
          kind === "character" ? { data: { description: "Second revision." } } : { description: "Second revision." },
      });
      expect(update.ok(), await update.text()).toBeTruthy();
      const image = await request.post(`${paths[kind]}/${id}/avatar`, {
        data: {
          avatar:
            "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a2ioAAAAASUVORK5CYII=",
        },
      });
      expect(image.ok(), await image.text()).toBeTruthy();
      await prepare(page);
      const editor = await open(page, kind, id);
      // Basics shows the picture band: one word and one icon on each button, all of one size, in even rows.
      const actions = editor.locator('[data-editor-section="metadata"] .mari-editor-band-actions').getByRole("button");
      const buttons = actions.filter({ has: page.locator("svg + span") });
      await expect(buttons).toHaveText(["Upload", "Generate", "Crop", "Edit", "Gallery", "Remove"]);
      const boxes = await buttons.evaluateAll((elements) =>
        elements.map((element) => {
          const { top, width, height } = element.getBoundingClientRect();
          const label = element.querySelector("span")!;
          return {
            top,
            width,
            height,
            icons: element.querySelectorAll("svg").length,
            cut: label.scrollWidth > label.clientWidth,
            color: getComputedStyle(element).color,
          };
        }),
      );
      for (const box of boxes) {
        expect(box.width).toBeCloseTo(boxes[0]!.width, 0);
        expect(box.height).toBeCloseTo(boxes[0]!.height, 0);
        expect(box.icons).toBe(1);
        expect(box.cut).toBe(false);
      }
      const tops = boxes.map((box) => Math.round(box.top));
      expect(new Set(tops.slice(0, 3)).size, "three in the first row").toBe(1);
      expect(new Set(tops.slice(3)).size, "three in the second row").toBe(1);
      expect(tops[3]!).toBeGreaterThan(tops[0]!);
      // Remove looks like the others.
      expect(boxes[5]!.color).toBe(boxes[0]!.color);
      // The crop controls (Full image, Reset, Done) open with Crop.
      await editor.getByRole("button", { name: "Adjust crop", exact: true }).click();
      const full = editor.getByRole("button", { name: "Full image", exact: true });
      await full.scrollIntoViewIfNeeded();
      await expect(full).toBeVisible();
      await expect(full.locator("svg")).toHaveCount(0);
      const geometry = await full.evaluate((element) => {
        const range = document.createRange();
        range.selectNodeContents(element);
        const bounds = element.getBoundingClientRect();
        return { lines: range.getClientRects().length, left: bounds.left, right: bounds.right, viewport: innerWidth };
      });
      expect(geometry.lines).toBe(1);
      expect(geometry.left).toBeGreaterThanOrEqual(0);
      expect(geometry.right).toBeLessThanOrEqual(geometry.viewport);
      await page.screenshot({ path: info.outputPath(`${kind}-avatar.png`), animations: "disabled" });
      const tags = editor.getByRole("button", { name: "Remove all", exact: true });
      await tags.scrollIntoViewIfNeeded();
      await expect(tags).toBeVisible();
      // The version history sits in Card details.
      await openEditorSection(page, "Card details");
      const deleteVersion = editor.getByRole("button", { name: "Delete this saved version", exact: true }).first();
      await deleteVersion.scrollIntoViewIfNeeded();
      await expectAccent(deleteVersion);
      await openEditorSection(page, "Personality & story");
      const description = editor.locator(`#${kind}-card-description`);
      await description.getByRole("button", { name: "Add alternative field", exact: true }).click();
      const status = description.locator("summary").filter({ hasText: "Active in 0 chats" });
      await expect(status).toBeVisible();
      const centers = await status.evaluate((element) => {
        const outer = element.getBoundingClientRect();
        const text = element.querySelector("span")!.getBoundingClientRect();
        return { outer: outer.y + outer.height / 2, text: text.y + text.height / 2 };
      });
      expect(Math.abs(centers.outer - centers.text)).toBeLessThanOrEqual(1);
      await page.screenshot({ path: info.outputPath(`${kind}-alternative.png`), animations: "disabled" });
      if (kind === "character") {
        await openEditorSection(page, "Greetings & dialogue");
        const add = editor.getByRole("button", { name: "Add alternate greeting", exact: true });
        await add.scrollIntoViewIfNeeded();
        await expect(add).toHaveClass(/mari-editor-action/u);
        const deleteGreeting = editor.getByRole("button", { name: "Remove alternate greeting 1", exact: true });
        await deleteGreeting.scrollIntoViewIfNeeded();
        await expect(deleteGreeting).toBeVisible();
        // The greeting trash is a plain editor action, like the alternative fields' trash (1f618db2bb).
        await expect(deleteGreeting).toHaveClass(/mari-editor-action/u);
        await expect(deleteGreeting).not.toHaveClass(/mari-editor-action--accent/u);
        await page.screenshot({ path: info.outputPath("character-greetings.png"), animations: "disabled" });
      }
    } finally {
      await request.delete(`${paths[kind]}/${id}`).catch(() => undefined);
    }
  });
}

test("persona avatar removal preserves unsaved fields and survives reload @desktop-only", async ({
  page,
  request,
}, info) => {
  const id = await create(request, "persona", { name: "Removable persona", description: "Saved description" });
  try {
    const uploaded = await request.post(`${paths.persona}/${id}/avatar`, {
      data: {
        avatar:
          "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a2ioAAAAASUVORK5CYII=",
      },
    });
    expect(uploaded.ok(), await uploaded.text()).toBeTruthy();
    await prepare(page);
    const editor = await open(page, "persona", id);
    const name = editor.locator(".mari-editor-title-input");
    const removeButton = (scope: Locator) =>
      scope.locator(".mari-editor-band-actions").getByRole("button", { name: /^Remov/u });
    const remove = removeButton(editor);
    let releaseSave = () => {};
    const pendingSave = new Promise<void>((resolve) => {
      releaseSave = resolve;
    });
    // Persona saves go through the card door (#10015), like character saves.
    const saveUrl = `**${paths.character}/${id}`;
    await page.route(saveUrl, async (route) => {
      if (route.request().method() === "PATCH") await pendingSave;
      await route.continue();
    });
    try {
      await name.fill("Saved persona name");
      await editor.getByRole("button", { name: "Save", exact: true }).click();
      await expect(remove).toBeDisabled();
      await expect(remove).toHaveText("Remove");
    } finally {
      releaseSave();
      await page.unroute(saveUrl);
    }
    await expect(remove).toBeEnabled();
    await name.fill("Unsaved persona name");
    await remove.click();
    const dialog = page.getByRole("dialog").filter({ hasText: "Remove the avatar from" });
    await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(remove).toBeVisible();
    await expect(name).toHaveValue("Unsaved persona name");
    await remove.click();
    await dialog.getByRole("button", { name: "Remove", exact: true }).click();
    await expect(remove).toHaveCount(0);
    await expect(name).toHaveValue("Unsaved persona name");
    let persisted = await (await request.get(`${paths.persona}/${id}`)).json();
    expect(persisted.avatarPath).toBeNull();
    expect(persisted.avatarCrop).toBeNull();
    expect(persisted.name).toBe("Saved persona name");
    await page.screenshot({ path: info.outputPath("persona-avatar-removed-dark.png"), animations: "disabled" });
    await page.evaluate(async () => {
      const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
      useUIStore.getState().setTheme("light");
    });
    await page.screenshot({ path: info.outputPath("persona-avatar-removed-light.png"), animations: "disabled" });
    await editor.getByRole("button", { name: "Save", exact: true }).click();
    await expect
      .poll(async () => (await (await request.get(`${paths.persona}/${id}`)).json()).name)
      .toBe("Unsaved persona name");
    await page.reload();
    const reloaded = await open(page, "persona", id);
    await expect(removeButton(reloaded)).toHaveCount(0);
    persisted = await (await request.get(`${paths.persona}/${id}`)).json();
    expect(persisted.avatarPath).toBeNull();
  } finally {
    await request.delete(`${paths.persona}/${id}`).catch(() => undefined);
  }
});

test("persona avatar removal progress belongs to the active editor session", async ({ page, request }) => {
  const ids: string[] = [];
  let releaseUpload = () => {};
  const pendingUpload = new Promise<void>((resolve) => {
    releaseUpload = resolve;
  });
  let releaseRemoval = () => {};
  const pendingRemoval = new Promise<void>((resolve) => {
    releaseRemoval = resolve;
  });
  try {
    for (const name of ["Removal owner", "Next persona"]) {
      const id = await create(request, "persona", { name });
      ids.push(id);
      const uploaded = await request.post(`${paths.persona}/${id}/avatar`, {
        data: {
          avatar:
            "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a2ioAAAAASUVORK5CYII=",
        },
      });
      expect(uploaded.ok(), await uploaded.text()).toBeTruthy();
    }
    const owner = ids[0]!;
    const next = ids[1]!;
    await prepare(page);
    // Load the next persona's card once, so the forced switch below renders its editor in the first frame instead
    // of the loading view (personas read their card per id since #10015).
    await open(page, "persona", next);
    const editor = await open(page, "persona", owner);
    await expect(editor.locator(".mari-editor-title-input")).toHaveValue("Removal owner");
    await page.route(`**${paths.persona}/${owner}/avatar`, async (route) => {
      if (route.request().method() === "DELETE") await pendingRemoval;
      await route.continue();
    });
    const remove = editor.locator(".mari-editor-band-actions").getByRole("button", { name: /^Remov/u });
    await remove.click();
    await waitForPickerWindow(page.getByRole("dialog").filter({ hasText: "Remove the avatar from" }));
    await page
      .getByRole("dialog")
      .filter({ hasText: "Remove the avatar from" })
      .getByRole("button", { name: "Remove", exact: true })
      .click();
    await expect(remove).toHaveAccessibleName(/Removing/u);
    await expect(remove).toBeDisabled();
    // The one fieldset holds the whole picture band, Go to Gallery included.
    const replace = editor
      .locator('[data-editor-section="metadata"] fieldset')
      .getByRole("button", { name: "Upload avatar", exact: true });
    await expect(replace).toBeDisabled();
    await expect(replace).toHaveAttribute("aria-busy", "false");
    // Normal navigation waits for the mutation. Force the parent selection to
    // exercise the editor's separate forced-teardown/session-isolation contract.
    await open(page, "persona", next);
    await expect(editor.locator(".mari-editor-title-input")).toHaveValue("Removal owner");
    const firstFrame = await page.evaluate(async (id) => {
      const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
      useUIStore.setState({ personaDetailId: id });
      return new Promise<{ disabled: boolean[]; removeLabel: string | null | undefined }>((resolve) => {
        requestAnimationFrame(() => {
          const fields = document.querySelectorAll<HTMLFieldSetElement>('[data-editor-section="metadata"] fieldset');
          resolve({
            disabled: [...fields].map((field) => field.disabled),
            removeLabel: document.querySelector('.mari-editor-band-actions button[aria-label^="Remov"]')?.ariaLabel,
          });
        });
      });
    }, next);
    expect(firstFrame.disabled).toEqual([false]);
    expect(firstFrame.removeLabel).toBe("Remove avatar");
    const nextEditor = await open(page, "persona", next);
    await expect(nextEditor.locator(".mari-editor-title-input")).toHaveValue("Next persona");
    const nextRemove = nextEditor.locator(".mari-editor-band-actions").getByRole("button", { name: /^Remov/u });
    await expect(nextRemove).toHaveAccessibleName("Remove avatar");
    await expect(nextRemove).toBeEnabled();
    const nextAvatarFieldsets = nextEditor.locator('[data-editor-section="metadata"] fieldset');
    await expect(nextAvatarFieldsets).toHaveCount(1);
    await expect(nextAvatarFieldsets.nth(0)).toBeEnabled();
    await nextRemove.click();
    const nextConfirmation = page.getByRole("dialog").filter({ hasText: "Remove the avatar from" });
    await waitForPickerWindow(nextConfirmation);
    await nextConfirmation.getByRole("button", { name: "Cancel", exact: true }).click();
    releaseRemoval();
    await expect
      .poll(async () => (await (await request.get(`${paths.persona}/${owner}`)).json()).avatarPath)
      .toBeNull();
    await expect(nextRemove).toHaveAccessibleName("Remove avatar");
    await expect(nextRemove).toBeEnabled();
    expect((await (await request.get(`${paths.persona}/${next}`)).json()).avatarPath).toBeTruthy();
    await page.route(`**${paths.persona}/${next}/avatar`, async (route) => {
      if (route.request().method() === "POST") await pendingUpload;
      await route.continue();
    });
    const nextReplace = nextEditor
      .locator('[data-editor-section="metadata"] fieldset')
      .getByRole("button", { name: /^Upload(ing)? avatar/u });
    await chooseFiles(nextReplace, {
      name: "replacement.png",
      mimeType: "image/png",
      buffer: Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a2ioAAAAASUVORK5CYII=",
        "base64",
      ),
    });
    await expect(nextReplace).toHaveAccessibleName("Uploading avatar…");
    await expect(nextReplace).toBeDisabled();
    await expect(nextReplace).toHaveAttribute("aria-busy", "true");
    await expect(nextRemove).toHaveAccessibleName("Remove avatar");
    await expect(nextRemove).toBeDisabled();
    releaseUpload();
    await expect(nextReplace).toHaveAccessibleName("Upload avatar");
    await expect(nextReplace).toBeEnabled();
    await expect(nextRemove).toBeEnabled();
  } finally {
    releaseUpload();
    releaseRemoval();
    for (const id of ids) await request.delete(`${paths.persona}/${id}`).catch(() => undefined);
  }
});

test("character picture band is locked while its avatar uploads, as for personas", async ({ page, request }) => {
  let releaseUpload = () => {};
  const pendingUpload = new Promise<void>((resolve) => {
    releaseUpload = resolve;
  });
  const id = await create(request, "character", { data: { name: "Upload lock" } });
  try {
    await prepare(page);
    const editor = await open(page, "character", id);
    await expect(editor.locator(".mari-editor-title-input")).toHaveValue("Upload lock");
    await page.route(`**${paths.character}/${id}/avatar`, async (route) => {
      if (route.request().method() === "POST") await pendingUpload;
      await route.continue();
    });
    const band = editor.locator('[data-editor-section="metadata"] fieldset');
    await expect(band).toHaveCount(1);
    // A fieldset is not a form control to Playwright, so its own disabled state is read from the DOM.
    const bandDisabled = () => band.evaluate((element) => (element as HTMLFieldSetElement).disabled);
    expect(await bandDisabled()).toBe(false);
    // Without a picture there are three buttons, in one row.
    const buttons = band.locator(".mari-editor-band-actions button").filter({ has: page.locator("svg + span") });
    await expect(buttons).toHaveText(["Upload", "Generate", "Gallery"]);
    const tops = await buttons.evaluateAll((all) => all.map((one) => Math.round(one.getBoundingClientRect().top)));
    expect(new Set(tops).size).toBe(1);
    await chooseFiles(band.getByRole("button", { name: "Upload avatar", exact: true }), {
      name: "avatar.png",
      mimeType: "image/png",
      buffer: Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a2ioAAAAASUVORK5CYII=",
        "base64",
      ),
    });
    await expect(band.getByRole("button", { name: /^Upload(ing)? avatar/u })).toHaveAccessibleName("Uploading avatar…");
    await expect.poll(bandDisabled).toBe(true);
    releaseUpload();
    await expect(band.getByRole("button", { name: /^Upload(ing)? avatar/u })).toHaveAccessibleName("Upload avatar");
    await expect.poll(bandDisabled).toBe(false);
  } finally {
    releaseUpload();
    await request.delete(`${paths.character}/${id}`).catch(() => undefined);
  }
});

test("greeting image conversion reuses its saved mapping after reverting and saving @desktop-only", async ({
  page,
  request,
}) => {
  const url = "https://images.example/greeting.png";
  const file = "saved-greeting.png";
  const id = await create(request, "character", { data: { name: "Greeting toggle", first_mes: `![image](${url})` } });
  const requests: Array<{ bakedImages: Array<{ url: string; file: string }> }> = [];
  await page.route(`**/api/characters/${id}/gallery/bake`, async (route) => {
    requests.push(route.request().postDataJSON());
    await route.fulfill({ json: { results: [{ url, file }] } });
  });
  const readCard = async () => {
    const row = await (await request.get(`${paths.character}/${id}`)).json();
    return typeof row.data === "string" ? JSON.parse(row.data) : row.data;
  };
  try {
    await prepare(page);
    let editor = await open(page, "character", id);
    await openEditorSection(page, "Greetings & dialogue");
    await editor.getByRole("button", { name: "Save images locally", exact: true }).click();
    await expect(editor.getByRole("button", { name: "Restore web links", exact: true })).toBeVisible();
    await editor.getByRole("button", { name: "Save", exact: true }).click();
    await expect.poll(async () => (await readCard()).first_mes).toContain("card://self/gallery/");
    await editor.getByRole("button", { name: "Restore web links", exact: true }).click();
    await editor.getByRole("button", { name: "Save", exact: true }).click();
    await expect.poll(async () => (await readCard()).first_mes).toBe(`![image](${url})`);
    await page.reload();
    editor = await open(page, "character", id);
    await openEditorSection(page, "Greetings & dialogue");
    await expect(editor.getByRole("button", { name: "Restore web links", exact: true })).toHaveCount(0);
    await editor.getByRole("button", { name: "Save images locally", exact: true }).click();
    await expect.poll(() => requests.length).toBe(2);
    expect(requests[0]?.bakedImages).toEqual([]);
    expect(requests[1]?.bakedImages).toEqual([{ url, file }]);
    await editor.getByRole("button", { name: "Save", exact: true }).click();
    await expect.poll(async () => (await readCard()).extensions.bakedGreetingImages).toEqual([{ url, file }]);
  } finally {
    await request.delete(`${paths.character}/${id}`).catch(() => undefined);
  }
});

test("the built-in preset opens in the editor and restores its defaults", async ({ page, request }, info) => {
  const presets = (await (await request.get("/api/prompts")).json()) as { id: string; systemKey?: string }[];
  const stock = presets.find((preset) => preset.systemKey === "marinara-universal-preset");
  expect(stock).toBeTruthy();
  const url = `/api/prompts/${stock!.id}`;
  try {
    const reset = await request.post(`${url}/restore-defaults`);
    expect(reset.ok(), await reset.text()).toBeTruthy();
    const bundled = (await reset.json()) as { description: string };
    const edit = await request.patch(url, { data: { description: "Edited built-in preset" } });
    expect(edit.ok(), await edit.text()).toBeTruthy();
    await prepare(page);
    const editor = await open(page, "preset", stock!.id);
    await openEditorSection(page, "Parameters");
    await expect(
      editor.getByText("The built-in preset leaves generation settings to each model and chat."),
    ).toBeVisible();
    // Since #10357 picking a section glides the form there, and a menu closes when the page behind it scrolls, so
    // the More menu opens once the form has stopped.
    const content = editor.locator(".mari-editor-content");
    let lastTop = -1;
    await expect
      .poll(async () => {
        const top = await content.evaluate((element) => element.scrollTop);
        const settled = top > 0 && top === lastTop;
        lastTop = top;
        return settled;
      })
      .toBe(true);
    // The editor's other actions sit in its More menu.
    const more = editor.locator("[data-card-editor-more]");
    const restore = page.getByRole("menuitem", { name: "Restore defaults", exact: true });
    await more.click();
    await expect(page.getByRole("menuitem", { name: "Export preset", exact: true })).toBeVisible();
    await expect(page.getByRole("menuitem", { name: "Delete preset", exact: true })).toHaveCount(0);
    await expect(restore).toBeVisible();
    await page.screenshot({ path: info.outputPath("built-in-preset-editor.png"), animations: "disabled" });
    await restore.click();
    const dialog = page.getByRole("dialog", { name: "Restore defaults", exact: true });
    await waitForPickerWindow(dialog);
    await dialog.getByRole("button", { name: "Restore defaults", exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await more.click();
    await expect(page.getByRole("menuitem", { name: "Export preset", exact: true })).toBeVisible();
    await expect(restore).toHaveCount(0);
    const restored = (await (await request.get(url)).json()) as { description: string };
    expect(restored.description).toBe(bundled.description);
  } finally {
    await request.post(`${url}/restore-defaults`);
  }
});

for (const peer of ["privateNetwork", "internet"] as const) {
  test(`${peer} access warning and settings follow the chosen accent`, async ({ page }, info) => {
    await prepare(page);
    await page.route("**/api/access/status", (route) =>
      route.fulfill({
        json: {
          loopbackOnly: false,
          host: "0.0.0.0",
          phoneOrigins: [],
          docker: false,
          basicAuth: false,
          adminSecret: false,
          allowlist: false,
          passwordlessPeers: [peer],
          loginKeepsOpen: [],
          viaProxy: false,
        },
      }),
    );
    await page.reload();
    const banner = page
      .locator("div.fixed.z-\\(--mari-layer-popup\\)")
      .filter({ has: page.getByText("Others can open Marinara without a password", { exact: true }) });
    await expect(banner).toBeVisible();
    const icon = banner.locator("svg").first();
    await expect(icon).toHaveCSS("color", "rgb(54, 205, 222)");
    const tint = banner.locator(".rounded-xl.border");
    await expectAccentBorder(tint);
    await page.screenshot({ path: info.outputPath(`access-${peer}-banner.png`), animations: "disabled" });
    await banner.getByRole("button", { name: "Review access", exact: true }).click();
    await banner.getByRole("button", { name: "Dismiss", exact: true }).click();
    const settings = page.locator("#settings-section-access-status");
    await expect(settings).toBeVisible();
    const warning = settings.locator(".rounded-lg.border").filter({ hasText: "can open Marinara" }).first();
    await expectAccentBorder(warning);
    await page.screenshot({ path: info.outputPath(`access-${peer}-settings.png`), animations: "disabled" });
  });
}

const FIELD_LOOK = [
  "fontFamily",
  "fontSize",
  "lineHeight",
  "borderTopLeftRadius",
  "borderTopWidth",
  "borderTopColor",
  "backgroundColor",
  "color",
] as const;

/**
 * The computed look of every visible field to write in under `scope`, as [label, look]. The editor's title is no such
 * field, and an input inside a box that carries the field class is skipped: the box has the look.
 */
const fieldLooks = (scope: Locator) =>
  scope.evaluate((root, names) => {
    const other =
      "[type='checkbox'], [type='radio'], [type='range'], [type='color'], [type='file'], .mari-editor-title-input, .mari-editor-subtitle-input";
    return [...root.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("input, textarea")]
      .filter(
        (field) =>
          !field.matches(other) &&
          field.getClientRects().length > 0 &&
          !field.parentElement!.closest(".mari-chrome-field, .mari-editor-field"),
      )
      .map((field): [string, Record<string, string>] => {
        const style = getComputedStyle(field);
        const look: Record<string, string> = Object.fromEntries(names.map((name) => [name, style[name]]));
        // A single line needs less room around it than a text of several.
        if (field.tagName === "TEXTAREA") look.padding = `${style.paddingTop} ${style.paddingLeft}`;
        return [field.getAttribute("aria-label") || field.placeholder || field.value, look];
      });
  }, FIELD_LOOK);

test("every field in the editors looks like First message", async ({ page, request }) => {
  const entries: [Kind, string][] = [];
  try {
    const character = await create(request, "character", {
      data: { name: "Field look character", mes_example: "<START>\n{{char}}: Hi.", alternate_greetings: ["Hello."] },
    });
    entries.push(["character", character]);
    const preset = await create(request, "preset", { name: "Field look preset" });
    entries.push(["preset", preset]);
    for (const [path, data] of [
      ["sections", { identifier: "field_look", name: "Field look section", content: "Hello.", role: "system" }],
      [
        "variables",
        { variableName: "genre", question: "Choose the genre", options: [{ id: "a", label: "Mystery", value: "a" }] },
      ],
    ] as const) {
      const response = await request.post(`${paths.preset}/${preset}/${path}`, { data });
      expect(response.ok(), await response.text()).toBeTruthy();
    }
    const lorebook = await create(request, "lorebook", { name: "Field look lorebook" });
    entries.push(["lorebook", lorebook]);
    const entry = await request.post(`${paths.lorebook}/${lorebook}/entries`, {
      data: { lorebookId: lorebook, name: "Field look entry", content: "Hello.", keys: ["hello"] },
    });
    expect(entry.ok(), await entry.text()).toBeTruthy();
    const agent = await create(request, "agent", {
      name: "Field look agent",
      type: "field-look-fixture",
      phase: "pre_generation",
      promptTemplate: "Fixture.",
    });
    entries.push(["agent", agent]);
    const regex = await create(request, "regex", {
      name: "Field look regex",
      findRegex: "foo",
      replaceString: "bar",
      placement: ["ai_output"],
    });
    entries.push(["regex", regex]);
    await prepare(page);

    let editor = await open(page, "character", character);
    await openEditorSection(page, "Greetings & dialogue");
    const firstMessage = editor.getByPlaceholder("What is the character's first message when a new chat starts?");
    await expect(firstMessage).toBeVisible();
    const model = (await fieldLooks(firstMessage.locator("xpath=..")))[0]![1];
    /** What makes the fields in `scope` look different from First message. Custom parameters are code (JSON). */
    const differences = async (scope: Locator) =>
      (await fieldLooks(scope)).flatMap(([label, look]) =>
        Object.entries(look)
          .filter(([name, value]) =>
            label === "Custom parameters" && name === "fontFamily"
              ? !value.startsWith("ui-monospace,")
              : value !== model[name],
          )
          .map(([name, value]) => `${label}: ${name} is ${value}, not ${model[name]}`),
      );
    /** Opens `section`, waits for one of its fields and compares every field in `scope` with First message. */
    const expectSameLook = async (section: string, field: Locator, scope = editor) => {
      await openEditorSection(page, section);
      await expect(field).toBeVisible();
      await expect.poll(() => differences(scope)).toEqual([]);
    };
    await expectSameLook(
      "Greetings & dialogue",
      editor.getByPlaceholder("〈START〉 {{user}}: Hello!", { exact: false }),
    );
    await expectSameLook("Basics", editor.getByPlaceholder("Your name", { exact: true }));

    editor = await open(page, "preset", preset);
    await openEditorSection(page, "Sections");
    const sections = editor.locator('[data-editor-section="sections"]');
    await sections.getByText("Field look section", { exact: true }).click();
    await sections.getByText("genre", { exact: true }).first().click();
    await expectSameLook("Sections", editor.getByPlaceholder("Prompt content… (supports", { exact: false }));
    await expectSameLook(
      "Prompts",
      editor.getByPlaceholder("Leave empty to use Marinara's built-in conversation prompt."),
    );

    editor = await open(page, "lorebook", lorebook);
    await expectSameLook(
      "Overview",
      editor.locator('[data-mari-field="description"] textarea'),
      editor.locator('[data-editor-section="overview"]'),
    );
    await openEditorSection(page, "Entries");
    await editor.getByRole("button", { name: "Expand entry", exact: true }).click();
    // The open entry's own fields; the row above them holds small cells.
    const entryFields = editor.locator("[data-lorebook-entry-row-id] > :last-child");
    await expectSameLook(
      "Entries",
      entryFields.getByPlaceholder("The content that will be injected", { exact: false }),
      entryFields,
    );

    editor = await open(page, "agent", agent);
    const prompt = editor.locator('[data-mari-field="promptTemplate"] textarea');
    await expectSameLook("Prompt", prompt);
    // A custom theme's editor text color reaches the fields.
    const theme = await page.addStyleTag({ content: ":root { --marinara-editor-text: rgb(1, 2, 3); }" });
    await expect(prompt).toHaveCSS("color", "rgb(1, 2, 3)");
    await theme.evaluate((style) => style.parentNode?.removeChild(style));

    // Regular expressions are code: only the font of their fields differs.
    editor = await open(page, "regex", regex);
    const pattern = editor.getByPlaceholder("e.g. \\*", { exact: false });
    await expect(pattern).toHaveValue("foo");
    const codeFont = await pattern.evaluate((field) => getComputedStyle(field).fontFamily);
    expect(codeFont).toMatch(/^ui-monospace,/u);
    for (const field of [pattern, editor.getByPlaceholder("Paste sample text to test", { exact: false })])
      await expect
        .poll(async () => (await differences(field.locator("xpath=.."))).map((line) => line.split(": ").pop()))
        .toEqual([`fontFamily is ${codeFont}, not ${model.fontFamily}`]);
    // A pattern that does not work has a red border, also while the cursor is in it.
    await pattern.fill("(");
    await expect(pattern).toBeFocused();
    await expect
      .poll(() =>
        pattern.evaluate((field) => {
          const red = document.createElement("span");
          red.style.color = "var(--destructive)";
          field.after(red);
          const matches = getComputedStyle(field).borderTopColor === getComputedStyle(red).color;
          red.remove();
          return matches;
        }),
      )
      .toBe(true);
  } finally {
    for (const [kind, id] of entries) await request.delete(`${paths[kind]}/${id}`);
  }
});
