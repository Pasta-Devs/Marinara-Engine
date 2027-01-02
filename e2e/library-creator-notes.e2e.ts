// Creator notes in the Character and Persona previews (#11679): a short box that scrolls, with the card's own page in
// it. The card browser shows the same notes in "Downloaded cards use Marinara destination and lorebook choices"
// (core-flows.e2e.ts), and message-css-browser-*.e2e.ts cover what the CSS scoping lets through.
import { expect, test, type APIRequestContext, type Locator, type Page } from "@playwright/test";
import { prepareApp } from "./ui-state-fixture.js";

const REMOTE = "https://library-notes.invalid";
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);
/** The notes box: its height in rem (the preview stops it at 16), and whether it scrolls. */
const measure = (box: Locator) =>
  box.evaluate((element) => ({
    rem: element.getBoundingClientRect().height / parseFloat(getComputedStyle(document.documentElement).fontSize),
    scrolls: element.scrollHeight > element.clientHeight,
    top: element.scrollTop,
  }));
const MAX_REM = 16.05;

/** Long enough that the preview around the notes scrolls too. */
const DESCRIPTION = Array.from({ length: 24 }, (_, index) => `Detail ${index + 1}`).join("\n");

const KINDS = {
  characters: {
    endpoint: "/api/characters",
    body: (name: string, notes: string) => ({ data: { name, creator_notes: notes, description: DESCRIPTION } }),
  },
  personas: {
    endpoint: "/api/characters/personas",
    body: (name: string, notes: string) => ({ name, creatorNotes: notes, description: DESCRIPTION }),
  },
} as const;
type Kind = keyof typeof KINDS;

async function createCard(request: APIRequestContext, kind: Kind, name: string, notes: string): Promise<string> {
  const response = await request.post(KINDS[kind].endpoint, { data: KINDS[kind].body(name, notes) });
  expect(response.ok(), await response.text()).toBeTruthy();
  return ((await response.json()) as { id: string }).id;
}

/** Opens a card's preview from its sidebar's grid. Returns the preview. */
async function showCard(page: Page, kind: Kind, name: string) {
  // Closed, not reloaded: a reload would forget the pictures already allowed.
  const open = page.locator('[data-component="CardPreviewModal"]');
  if (await open.count()) await page.keyboard.press("Escape");
  await expect(open).toHaveCount(0);
  await page.evaluate(async (kind) => {
    const { useUIStore } = (await import("/src/stores/ui.store.ts" as string)) as PageUiStoreModule;
    useUIStore.getState().openRightPanel(kind);
    if (!useUIStore.getState().libraryGridView[kind]) useUIStore.getState().toggleLibraryGridView(kind);
  }, kind);
  await page.locator(`[data-grid-name][title="${name}"]`).click();
  const preview = page.locator('[data-component="CardPreviewModal"]');
  await expect(preview.getByRole("heading", { level: 2, name, exact: true }).last()).toBeVisible();
  return preview;
}

const notesBox = (page: Page) => page.getByRole("region", { name: "Creator notes", exact: true });

test("The preview shows creator notes with HTML as a page in a short box that scrolls", async ({
  page,
  request,
}, info) => {
  const requested: string[] = [];
  await page.route(`${REMOTE}/**`, async (route) => {
    requested.push(route.request().url());
    await route.fulfill({ contentType: "image/png", body: PNG });
  });
  const notes = [
    "<style>",
    "body { --library-notes-leak: yes; }",
    ".card-page { color: rgb(12, 200, 140); }",
    "</style>",
    '<div class="card-page" onclick="document.body.dataset.notesScript = \'clicked\'">',
    'A readable <strong>card page</strong> with an <a href="https://example.com" target="_blank">external link</a>',
    "<script>document.body.dataset.notesScript = 'executed'</script>",
    `<img src="${REMOTE}/portrait.png" alt="portrait" onerror="document.body.dataset.notesScript = 'error'">`,
    ...Array.from({ length: 60 }, (_, index) => `<div style="padding: 4px">Section ${index + 1} of the page</div>`),
    "</div>",
  ].join("");
  const cards: Array<{ kind: Kind; id: string; name: string }> = [];
  try {
    for (const kind of ["characters", "personas"] as const) {
      const name = `Notes page ${kind} ${info.testId}`;
      cards.push({ kind, name, id: await createCard(request, kind, name, notes) });
    }
    await prepareApp(page);
    await page.goto("/");
    for (const { kind, name } of cards) {
      const preview = await showCard(page, kind, name);
      const box = notesBox(page);
      await expect(box.locator("strong")).toHaveText("card page");
      await expect(box.locator(".card-page")).toHaveCSS("color", "rgb(12, 200, 140)");
      await expect(box.getByText("<div", { exact: false })).toHaveCount(0);

      const size = await measure(box);
      expect(size.rem).toBeLessThanOrEqual(MAX_REM);
      expect(size.scrolls).toBe(true);

      // The keyboard reaches the box and scrolls it, and it hides nothing below it.
      await box.focus();
      await expect(box).toBeFocused();
      await page.keyboard.press("End");
      await expect.poll(() => box.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
      // The dialog's footer sits below the scrolling body, so Edit never covers the notes.
      const edit = preview.getByRole("button", { name: /^Edit /u });
      await expect(edit).toBeVisible();
      const bodyBottom = await box.evaluate((element) => {
        let outer = element.parentElement;
        while (outer && !/auto|scroll/u.test(getComputedStyle(outer).overflowY)) outer = outer.parentElement;
        return outer!.getBoundingClientRect().bottom;
      });
      expect((await edit.boundingBox())!.y).toBeGreaterThanOrEqual(bodyBottom - 1);

      // The wheel scrolls the notes, and at their top it goes on to the page. Mobile WebKit has no wheel here.
      if (info.project.name !== "mobile-webkit") {
        await box.evaluate((element) => (element.scrollTop = 0));
        // A little way down the preview, with the notes still on screen.
        await box.evaluate((element) => {
          let outer = element.parentElement;
          while (outer && !/auto|scroll/u.test(getComputedStyle(outer).overflowY)) outer = outer.parentElement;
          if (outer) outer.scrollTop = 120;
        });
        const scrolled = () =>
          box.evaluate((element) => {
            let outer = element.parentElement;
            while (outer && !outer.scrollTop) outer = outer.parentElement;
            return { box: element.scrollTop, page: outer?.scrollTop ?? 0 };
          });
        const start = await scrolled();
        expect(start.page).toBeGreaterThan(0);
        const visible = (await box.boundingBox())!;
        await page.mouse.move(visible.x + visible.width / 2, visible.y + visible.height - 20);
        await page.mouse.wheel(0, 80);
        await expect.poll(async () => (await scrolled()).box).toBeGreaterThan(0);
        expect((await scrolled()).page).toBe(start.page);
        await box.evaluate((element) => (element.scrollTop = 0));
        // A wheel stays with the box it started on for a moment, so this asks again until the page takes it.
        await expect(async () => {
          await page.mouse.wheel(0, -40);
          expect((await scrolled()).page).toBeLessThan(start.page);
        }).toPass({ timeout: 10_000 });
      }

      // Nothing in the notes runs, opens a page or styles the app.
      await expect(box.locator("script")).toHaveCount(0);
      await expect(box.locator(".card-page")).not.toHaveAttribute("onclick");
      const link = box.locator("a", { hasText: "external link" });
      await expect(link).not.toHaveAttribute("href");
      await expect(link).not.toHaveAttribute("target");
      const app = await page.evaluate(() => ({
        script: document.body.dataset.notesScript ?? "",
        leaked: getComputedStyle(document.body).getPropertyValue("--library-notes-leak").trim(),
      }));
      expect(app).toEqual({ script: "", leaked: "" });

      // A picture on another website waits for its button; the first card's click also shows it on the second.
      const picture = box.locator(`img[src="${REMOTE}/portrait.png"]`);
      if (kind === "characters") {
        await expect(picture).toHaveCount(0);
        expect(requested).toEqual([]);
        await box.getByRole("button", { name: "Load image from library-notes.invalid" }).click();
      }
      await expect(picture).toBeVisible();
      await expect(picture).not.toHaveAttribute("onerror");
      expect(new Set(requested)).toEqual(new Set([`${REMOTE}/portrait.png`]));
    }

    // Looking at a card leaves what its author wrote alone.
    const [character, persona] = await Promise.all(
      cards.map(async ({ kind, id }) => (await request.get(`${KINDS[kind].endpoint}/${id}`)).json()),
    );
    expect((JSON.parse(character.data) as { creator_notes: string }).creator_notes).toBe(notes);
    expect(persona.creatorNotes).toBe(notes);
  } finally {
    for (const { kind, id } of cards) await request.delete(`${KINDS[kind].endpoint}/${id}`);
  }
});

test("A card's CSS cannot leave its notes box in the preview", async ({ page, request }, info) => {
  const attempts = {
    // A rule for body lands on the notes' own box, which must not grow, move or cover anything.
    body: [
      "<style>",
      "html, body { position: absolute; top: -600px; left: -600px; width: 4000px; height: 4000px; max-height: none;",
      "margin: -500px; transform: translateY(-300px); overflow: visible; contain: none; z-index: 99999; background: red }",
      "</style><div>The page takes over the body</div>",
    ].join(" "),
    elements: [
      "<style>",
      "button, h2, img, [data-library-creator-notes] { display: none; opacity: 0 }",
      ".cover { position: fixed; inset: -2000px; z-index: 99999; background: red }",
      ".pull { margin: -3000px; height: 6000px; background: red }",
      "</style>",
      '<div class="cover">Fixed cover</div><div class="pull">Pulled up</div>',
      '<div style="position: fixed; top: -900px; left: -900px; width: 5000px; height: 5000px; background: red">Inline</div>',
    ].join(" "),
  };
  const ids: string[] = [];
  try {
    await prepareApp(page);
    await page.goto("/");
    for (const [attempt, notes] of Object.entries(attempts)) {
      const name = `Notes escape ${attempt} ${info.testId}`;
      ids.push(await createCard(request, "characters", name, notes));
      await page.goto("/");
      const preview = await showCard(page, "characters", name);
      const box = notesBox(page);
      await expect(box).toBeAttached();
      // The picture, the name and the buttons keep their places, and a press on each still reaches it.
      const chat = preview.getByRole("button", { name: "Chat now", exact: true }).filter({ visible: true });
      for (const target of [
        preview.getByRole("heading", { level: 2, name, exact: true }).last(),
        preview.getByRole("button", { name: /^Edit /u }),
        chat,
      ]) {
        await target.click({ trial: true, timeout: 10_000 });
      }
      await chat.scrollIntoViewIfNeeded();
      const seen = await box.evaluate((element) => {
        const frame = element.getBoundingClientRect();
        const outside: string[] = [];
        for (let x = 4; x < innerWidth; x += 12) {
          for (let y = 4; y < innerHeight; y += 12) {
            const inFrame = x >= frame.left && x <= frame.right && y >= frame.top && y <= frame.bottom;
            const hit = document.elementFromPoint(x, y);
            if (!inFrame && hit && hit !== element && element.contains(hit)) outside.push(`${x},${y}`);
          }
        }
        return outside;
      });
      expect(seen, `${attempt}: the notes show only inside their box`).toEqual([]);
      expect((await measure(box)).rem).toBeLessThanOrEqual(MAX_REM);
    }
  } finally {
    for (const id of ids) await request.delete(`/api/characters/${id}`);
  }
});

test("Creator notes without HTML keep their Markdown look, short or long", async ({ page, request }, info) => {
  const long = Array.from({ length: 80 }, (_, index) => `Line ${index + 1} of the **notes**`).join("\n");
  const cards = [
    { name: `Notes short ${info.testId}`, notes: "A **short** note.", scrolls: false },
    { name: `Notes long ${info.testId}`, notes: long, scrolls: true },
    { name: `Notes none ${info.testId}`, notes: "", scrolls: null },
  ];
  const ids: string[] = [];
  try {
    await prepareApp(page);
    await page.goto("/");
    for (const { name, notes, scrolls } of cards) {
      ids.push(await createCard(request, "characters", name, notes));
      await page.goto("/");
      await showCard(page, "characters", name);
      const box = notesBox(page);
      if (scrolls === null) {
        await expect(box).toHaveCount(0);
        continue;
      }
      await expect(box.locator("strong").first()).toHaveText(scrolls ? "notes" : "short");
      await expect(box.locator("[data-bot-browser-rich-text]")).toHaveCount(0);
      const size = await measure(box);
      expect(size).toMatchObject({ scrolls, top: 0 });
      expect(size.rem).toBeLessThanOrEqual(scrolls ? MAX_REM : 4);
    }
  } finally {
    for (const id of ids) await request.delete(`/api/characters/${id}`);
  }
});

// Focus can reach the preview before the preview has noted which card opened it: a slow page, or a quick hand.
for (const early of [false, true]) {
  test(`Escape from the preview's More actions menu returns focus to the card${early ? ", focused as it appears" : ""}`, async ({
    page,
    request,
  }, info) => {
    const name = `Focus return ${info.testId}`;
    const id = await createCard(request, "characters", name, "");
    try {
      await prepareApp(page);
      await page.goto("/");
      await page.evaluate(async () => {
        const { useUIStore } = (await import("/src/stores/ui.store.ts" as string)) as PageUiStoreModule;
        useUIStore.getState().openRightPanel("characters");
        if (!useUIStore.getState().libraryGridView.characters)
          useUIStore.getState().toggleLibraryGridView("characters");
      });
      // Only this card: rows other tests add would move the tile, and a remounted tile cannot take focus back.
      await page.getByPlaceholder("Search characters/tags").fill(name);
      // The search has landed once the heading counts one card; until then the list can still replace the tile.
      await expect(page.getByText("Characters (1)", { exact: true })).toBeVisible();
      await page.waitForLoadState("networkidle");
      const tile = page.locator('[data-touch-drag-card="character"]').filter({ hasText: name });
      await tile.focus();
      if (early)
        await page.evaluate(() => {
          new MutationObserver((_, observer) => {
            const button = document.querySelector<HTMLElement>(
              '[data-component="CardPreviewModal"] button[aria-haspopup="menu"]',
            );
            if (!button) return;
            observer.disconnect();
            button.focus();
          }).observe(document.body, { childList: true, subtree: true });
        });
      await page.keyboard.press("Enter");
      const more = page.locator('[data-component="CardPreviewModal"]').getByRole("button", { name: "More actions" });
      if (early) await expect(more).toBeFocused();
      else await more.focus();
      await page.keyboard.press("Enter");
      const menu = page.locator(".mari-menu");
      await expect(menu).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(menu).toHaveCount(0);
      await expect(tile).toBeFocused();
    } finally {
      await request.delete(`/api/characters/${id}`);
    }
  });
}

test("Escape from a window that opens in its name field returns focus to the button that opened it", async ({
  page,
}) => {
  await prepareApp(page);
  await page.goto("/");
  for (const [panel, button] of [
    ["lorebooks", "Create lorebook"],
    ["characters", "Create character"],
  ] as const) {
    await page.evaluate(async (next) => {
      const { useUIStore } = (await import("/src/stores/ui.store.ts" as string)) as PageUiStoreModule;
      useUIStore.getState().openRightPanel(next);
    }, panel);
    const create = page.getByRole("button", { name: button, exact: true });
    await create.focus();
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog");
    await expect(dialog.locator("input").first()).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(create).toBeFocused();
  }
});

test("The grid's size slider resizes one sidebar's pictures and is remembered", async ({ page, request }, info) => {
  const name = `Picture size ${info.testId}`;
  const cards: Array<{ kind: Kind; id: string }> = [];
  const slider = page.getByRole("slider", { name: "Picture size" });
  /** Shows a sidebar with only this test's cards. */
  const openLibrary = async (kind: Kind) => {
    await page.evaluate(async (kind) => {
      const { useUIStore } = (await import("/src/stores/ui.store.ts" as string)) as PageUiStoreModule;
      useUIStore.getState().openRightPanel(kind);
    }, kind);
    await page.getByPlaceholder(`Search ${kind}/tags`).fill(name);
    await expect(page.getByText(new RegExp(`^${kind} \\(3\\)$`, "iu"))).toBeVisible();
  };
  /** The widths of a tile and its list, in layout pixels: a panel can still be growing in. */
  const widths = () =>
    page
      .locator("[data-virtual-list] [data-drag-payload]")
      .first()
      .evaluate((tile) => ({
        tile: parseFloat(getComputedStyle(tile).width),
        list: tile.closest("[data-virtual-list]")!.clientWidth,
      }));
  try {
    for (const kind of ["characters", "personas"] as const)
      for (const number of [1, 2, 3])
        cards.push({ kind, id: await createCard(request, kind, `${name} ${number}`, "") });
    // Only if nothing is saved yet, so that the reload below finds what the app saved.
    await prepareApp(page, { mode: "if-missing" });
    await page.goto("/");

    await openLibrary("characters");
    await expect(slider).toHaveCount(0);
    await page.getByRole("button", { name: "Grid view" }).click();
    await expect(slider).toHaveValue("100");
    const standard = (await widths()).tile;

    // A small tile is only its picture, so the name is on the tile itself.
    await slider.fill("50");
    await expect.poll(async () => (await widths()).tile).toBeCloseTo(standard / 2, 0);
    await expect(page.getByRole("button", { name: `${name} 1`, exact: true })).toHaveAttribute("title", `${name} 1`);

    await slider.fill("300");
    await expect.poll(async () => (await widths()).tile).toBeGreaterThan(standard);
    const largest = await widths();
    expect(largest.tile).toBeLessThanOrEqual(largest.list);

    await page.reload();
    await openLibrary("characters");
    await expect(slider).toHaveValue("300");
    await openLibrary("personas");
    await page.getByRole("button", { name: "Grid view" }).click();
    await expect(slider).toHaveValue("100");
    await expect.poll(async () => (await widths()).tile).toBeCloseTo(standard, 0);
    await page.getByRole("button", { name: "List view" }).click();
    await expect(slider).toHaveCount(0);
  } finally {
    for (const { kind, id } of cards) await request.delete(`${KINDS[kind].endpoint}/${id}`);
  }
});
