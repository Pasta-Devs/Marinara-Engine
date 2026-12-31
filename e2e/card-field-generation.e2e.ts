import {
  expect,
  test,
  type APIRequestContext,
  type Locator,
  type Page,
  type Request,
  type Route,
  type TestInfo,
} from "@playwright/test";
import { readFileSync } from "node:fs";
import { isolateSyncedUISettings, seedUIState } from "./ui-state-fixture.js";
import { clickTopbarPanel } from "./topbar-navigation.js";
import { openCardPreview } from "./library-preview.js";

// This suite exercises the real editor, requests, and save/reopen lifecycle. Only the paid generation
// response is replaced. Provider prompts and connection selection have server regression coverage.
const FIELDS = [
  ["description", "Description"],
  ["personality", "Personality"],
  ["backstory", "Backstory"],
  ["appearance", "Appearance"],
  ["scenario", "Scenario"],
  ["mes_example", "Example dialogue"],
  ["summary", "Summary"],
] as const;
type Field = (typeof FIELDS)[number][0];
type Owner = "character" | "persona";
type Draft = { name: string } & Record<Field, string>;
type GenerationRequest = { field: Field; card: Draft; debugMode?: boolean };
const HINT = "Anything prewritten here will be used as a base for the AI generation with the wand button above.";

function endpoint(owner: Owner, id?: string) {
  return `/api/characters${owner === "persona" ? "/personas" : ""}${id ? `/${id}` : ""}`;
}

async function createEntity(request: APIRequestContext, owner: Owner, name: string) {
  const response = await request.post(endpoint(owner), {
    data: owner === "character" ? { data: { name } } : { name },
  });
  expect(response.ok(), await response.text()).toBeTruthy();
  return ((await response.json()) as { id: string }).id;
}

async function storedDraft(request: APIRequestContext, owner: Owner, id: string): Promise<Draft> {
  const response = await request.get(endpoint(owner, id));
  expect(response.ok(), await response.text()).toBeTruthy();
  const entity = (await response.json()) as Record<string, unknown>;
  const data =
    owner === "persona"
      ? entity
      : typeof entity.data === "string"
        ? (JSON.parse(entity.data) as Record<string, unknown>)
        : (entity.data as Record<string, unknown>);
  const extensions = (data.extensions ?? {}) as Record<string, unknown>;
  const result = { name: String(data.name ?? "") } as Draft;
  for (const [field] of FIELDS) {
    result[field] = String(
      owner === "character" && (field === "backstory" || field === "appearance")
        ? (extensions[field] ?? "")
        : (data[field] ?? ""),
    );
  }
  return result;
}

async function prepare(page: Page) {
  await prepareApp(page, { ui: { appAccentPulseMode: false } });
  await page.goto("/");
}

async function openCard(page: Page, owner: Owner, id: string) {
  const saved = await storedDraft(page.request, owner, id);
  await page.evaluate(
    async ({ owner, id }) => {
      const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
      if (owner === "character") useUIStore.getState().openCharacterDetail(id);
      else useUIStore.getState().openPersonaDetail(id);
    },
    { owner, id },
  );
  const editor = page.locator(".mari-editor-shell");
  await expect(
    editor.getByPlaceholder(owner === "character" ? "Character name" : "Persona name", { exact: true }).first(),
  ).toHaveValue(saved.name);
  const compact = editor.getByRole("button", { name: "Editor sections", exact: true });
  const navigation = editor.getByRole("navigation", { name: "Editor sections", exact: true });
  await expect.poll(async () => (await compact.isVisible()) || (await navigation.isVisible())).toBe(true);
  if (await compact.isVisible()) {
    await compact.click();
    await editor
      .getByRole("menu", { name: "Editor sections", exact: true })
      .getByRole("menuitemradio", { name: "Card", exact: true })
      .click();
  } else await navigation.getByRole("button", { name: "Card", exact: true }).click();
  await expect(fieldInput(editor, "Description")).toBeVisible();
  return editor;
}

// The editor shows one section at a time: the section that holds each card field (the persona calls the dialogue one "Dialogue").
async function showField(page: Page, owner: Owner, field: Field) {
  // Most fields share a section, so only change section when this one is out of sight.
  const label = FIELDS.find(([key]) => key === field)![1];
  if (await fieldInput(page.locator(".mari-editor-shell"), label).isVisible()) return;
  if (field === "appearance") await openEditorSection(page, "Appearance");
  else if (field === "mes_example") await showGreetings(page, owner);
  else if (field === "summary") await openEditorSection(page, "Card details");
  else await openEditorSection(page, "Personality & story");
}
// First message and the alternate greetings sit in the same section as Example dialogue.
async function showGreetings(page: Page, owner: Owner) {
  await openEditorSection(page, owner === "character" ? "Greetings & dialogue" : "Dialogue");
}

function fieldInput(editor: Locator, label: string) {
  return editor.getByRole("textbox", { name: label, exact: true });
}

function wand(editor: Locator, label: string) {
  return editor.getByRole("button", { name: `Generate ${label}`, exact: true });
}

/** The Undo of the newest wand message. */
function undo(page: Page) {
  return page.getByRole("button", { name: "Undo", exact: true }).first();
}

function generatedText(field: Field) {
  const prose = Array.from({ length: 115 }, (_, index) => `detail${index + 1}`).join(" ");
  return field === "mes_example"
    ? `<START>\n{{user}}: ${prose}\n{{char}}: I understand.`
    : `Generated ${field}. ${prose}`;
}

async function expectDraft(editor: Locator, draft: Draft) {
  for (const [field, label] of FIELDS) await expect(fieldInput(editor, label)).toHaveValue(draft[field]);
}

async function capture(page: Page, info: TestInfo, name: string) {
  // Scrolling can move a help icon under the pointer. Clear transient help before visual proof.
  await page.mouse.move(0, 0);
  const openHelp = page.getByRole("button", { name: /^Show help/ }).and(page.locator('[aria-expanded="true"]'));
  if (await openHelp.count()) await page.keyboard.press("Escape");
  await expect(openHelp).toHaveCount(0);
  const path = info.outputPath(`${name}.png`);
  await page.screenshot({ path });
  await info.attach(name, { path, contentType: "image/png" });
}

for (const owner of ["character", "persona"] as const) {
  test(`${owner} Card generation keeps edits to reference fields while applying its target @desktop-only`, async ({
    page,
    request,
  }, info) => {
    const id = await createEntity(request, owner, `Reference ${owner} ${info.testId}`);
    let release!: () => void;
    let arrived!: () => void;
    const held = new Promise<void>((resolve) => (release = resolve));
    const started = new Promise<void>((resolve) => (arrived = resolve));
    await page.route(`**${endpoint(owner, id)}/card-field/generate`, async (route) => {
      arrived();
      await held;
      await route.fulfill({ json: { text: generatedText("description") } });
    });
    try {
      await prepare(page);
      const editor = await openCard(page, owner, id);
      await fieldInput(editor, "Description").fill("An unchanged description seed.");
      await wand(editor, "Description").click();
      await started;
      await fieldInput(editor, "Personality").fill("New reference details written while waiting.");
      release();
      await expect(fieldInput(editor, "Description")).toHaveValue(generatedText("description"));
      await expect(fieldInput(editor, "Personality")).toHaveValue("New reference details written while waiting.");

      // Undo puts the seed back and leaves the other field's edit alone.
      await undo(page).click();
      await expect(fieldInput(editor, "Description")).toHaveValue("An unchanged description seed.");
      await expect(fieldInput(editor, "Personality")).toHaveValue("New reference details written while waiting.");
      await expect(undo(page)).toHaveCount(0);

      // A field that was empty is empty again.
      await fieldInput(editor, "Description").fill("");
      await wand(editor, "Description").click();
      await expect(fieldInput(editor, "Description")).toHaveValue(generatedText("description"));
      await undo(page).click();
      await expect(fieldInput(editor, "Description")).toHaveValue("");
      await expect(undo(page)).toHaveCount(0);

      // A text changed since is never overwritten.
      await wand(editor, "Description").click();
      await expect(fieldInput(editor, "Description")).toHaveValue(generatedText("description"));
      await fieldInput(editor, "Description").fill("My own words after the wand.");
      await undo(page).click();
      await expect(
        page.getByText("Nothing was undone: the text has changed since, or the card is closed.", { exact: true }),
      ).toBeVisible();
      await expect(fieldInput(editor, "Description")).toHaveValue("My own words after the wand.");
    } finally {
      release();
      await request.delete(endpoint(owner, id));
    }
  });

  test(`${owner} Card wands use unsaved seeds and references, update one draft field, and persist on Save`, async ({
    page,
    request,
  }, info) => {
    // Since the one-section editor (#10218) this walks the sections; on a phone, four of those switches wait for
    // the previous wand's 10s toast to leave the section switcher. That is ~80s on a usual CI runner.
    test.setTimeout(120_000);
    const id = await createEntity(request, owner, `Wand ${owner} ${info.testId}`);
    const sent: GenerationRequest[] = [];
    await page.route(`**${endpoint(owner, id)}/card-field/generate`, async (route) => {
      const body = route.request().postDataJSON() as GenerationRequest;
      sent.push(body);
      await route.fulfill({ json: { text: generatedText(body.field) } });
    });
    try {
      await prepare(page);
      const editor = await openCard(page, owner, id);
      const saved = await storedDraft(request, owner, id);
      const draft: Draft = { ...saved };
      draft.name = `${saved.name} unsaved name`;
      await editor
        .getByPlaceholder(owner === "character" ? "Character name" : "Persona name", { exact: true })
        .first()
        .fill(draft.name);
      for (const [field, label] of FIELDS) {
        const input = fieldInput(editor, label);
        // Summary is written from the card, not from the text in its field.
        const hinted = expect(input);
        await (field === "summary" ? hinted.not : hinted).toHaveAttribute(
          "placeholder",
          new RegExp(HINT.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")),
        );
        const button = wand(editor, label);
        await button.scrollIntoViewIfNeeded();
        await expect(button).toBeVisible();
        await expect(button).toHaveAttribute(
          "title",
          field === "summary" ? /one or two sentences/ : new RegExp(`Write ${label} from what the field already says`),
        );
        await expect(button).toHaveText("");
        await expect(button.locator("svg")).toHaveCount(1);
        const box = (await button.boundingBox())!;
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize()!.width + 1);
        draft[field] = `${label}: smart, scientist, handsome; keep this unsaved seed.`;
        await input.fill(draft[field]);
      }

      for (const theme of ["dark", "light"] as const) {
        await page.evaluate(async (theme) => {
          const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
          useUIStore.getState().setTheme(theme);
        }, theme);
        await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
        await showField(page, owner, "description");
        await wand(editor, "Description").scrollIntoViewIfNeeded();
        await capture(page, info, `${owner}-card-wands-${theme}`);
        await wand(editor, "Example dialogue").scrollIntoViewIfNeeded();
        await capture(page, info, `${owner}-dialogue-wand-${theme}`);
      }

      for (const [field, label] of FIELDS) {
        const expectedRequest = { ...draft };
        await wand(editor, label).click();
        await expect(fieldInput(editor, label)).toHaveValue(generatedText(field));
        expect(sent.at(-1)).toMatchObject({ field, card: expectedRequest });
        draft[field] = generatedText(field);
        await expectDraft(editor, draft);
        // Calling a wand never writes the saved character/persona, even after seven successful responses.
        expect(await storedDraft(request, owner, id)).toEqual(saved);
      }
      expect(sent).toHaveLength(7);
      expect(draft.summary.length).toBeGreaterThan(500);
      await editor.getByRole("button", { name: "Save", exact: true }).click();
      await expect.poll(() => storedDraft(request, owner, id)).toEqual(draft);
      await page.reload();
      await expectDraft(await openCard(page, owner, id), draft);
    } finally {
      await request.delete(endpoint(owner, id));
    }
  });

  test(`${owner} Card generation preserves failures, later typing, and a newly opened card @desktop-only`, async ({
    page,
    request,
  }, info) => {
    const id = await createEntity(request, owner, `Protected ${owner} ${info.testId}`);
    const otherId = await createEntity(request, owner, `Other ${owner} ${info.testId}`);
    let nextRequest!: (route: Route) => Promise<void>;
    let releasePending: (() => void) | undefined;
    await page.route(`**${endpoint(owner, id)}/card-field/generate`, (route) => nextRequest(route));
    try {
      await prepare(page);
      const editor = await openCard(page, owner, id);
      const appearance = fieldInput(editor, "Appearance");
      await appearance.fill("Keep my original appearance.");
      nextRequest = (route) => route.fulfill({ status: 503, json: { error: "Fixture generation unavailable" } });
      await wand(editor, "Appearance").click();
      await expect(page.getByText("Fixture generation unavailable", { exact: true })).toBeVisible();
      await expect(appearance).toHaveValue("Keep my original appearance.");
      await expect(wand(editor, "Appearance")).toBeEnabled();

      let release!: () => void;
      let arrived!: () => void;
      let held = new Promise<void>((resolve) => (release = resolve));
      releasePending = release;
      let started = new Promise<void>((resolve) => (arrived = resolve));
      let generationRequest!: Request;
      nextRequest = async (route) => {
        generationRequest = route.request();
        arrived();
        await held;
        await route.fulfill({ json: { text: generatedText("appearance") } });
      };
      await wand(editor, "Appearance").click();
      await started;
      await appearance.fill("Newer handwritten appearance while AI was working.");
      release();
      await expect(wand(editor, "Appearance")).toBeEnabled();
      await expect(appearance).toHaveValue("Newer handwritten appearance while AI was working.");

      held = new Promise<void>((resolve) => (release = resolve));
      releasePending = release;
      started = new Promise<void>((resolve) => (arrived = resolve));
      await wand(editor, "Appearance").click();
      await started;
      // Cancelling the old request on navigation is as safe as discarding its late result.
      const responseFinished = generationRequest.response();
      const other = await openCard(page, owner, otherId);
      release();
      await (await responseFinished)?.finished();
      await expect(fieldInput(other, "Appearance")).toHaveValue("");
      await expect(other.getByRole("button", { name: "Save", exact: true })).toBeDisabled();
      // Existing editor navigation saves the latest author-written draft before leaving.
      // The late generation must never replace it with the AI response.
      expect((await storedDraft(request, owner, id)).appearance).toBe(
        "Newer handwritten appearance while AI was working.",
      );
      expect((await storedDraft(request, owner, otherId)).appearance).toBe("");
    } finally {
      releasePending?.();
      await Promise.all([request.delete(endpoint(owner, id)), request.delete(endpoint(owner, otherId))]);
    }
  });
}

test("character first and alternate greeting wands use their own seeds and save only their target @desktop-only", async ({
  page,
  request,
}, info) => {
  const id = await createEntity(request, "character", `Greeting ${info.testId}`);
  const initial = { first_mes: "Saved opening", alternate_greetings: ["Saved alternate"] };
  const response = await request.patch(endpoint("character", id), { data: { data: initial } });
  expect(response.ok(), await response.text()).toBeTruthy();
  const sent: Array<{ field: string; card: Draft & { first_mes: string }; otherGreetings?: string[] }> = [];
  const generated = `The laboratory door opens. ${generatedText("description")}`;
  await page.route(`**${endpoint("character", id)}/card-field/generate`, async (route) => {
    sent.push(route.request().postDataJSON());
    await route.fulfill({ json: { text: generated } });
  });
  const readGreetings = async () => {
    const saved = await request.get(endpoint("character", id));
    expect(saved.ok(), await saved.text()).toBeTruthy();
    const entity = await saved.json();
    const data = typeof entity.data === "string" ? JSON.parse(entity.data) : entity.data;
    return { first_mes: data.first_mes, alternate_greetings: data.alternate_greetings };
  };
  try {
    await prepare(page);
    const editor = await openCard(page, "character", id);
    const first = fieldInput(editor, "First Message");
    const alternate = fieldInput(editor, "Alternate Greeting #1");
    await fieldInput(editor, "Description").fill("A masked scientist in a quiet laboratory.");
    await first.fill("Welcome {{user}}; keep the handwritten opening direction.");
    await alternate.fill("An alarm interrupts the experiment; keep this alternate direction.");
    for (const label of ["First message", "Alternate greeting #1"]) {
      const button = wand(editor, label);
      await button.scrollIntoViewIfNeeded();
      await expect(button).toBeVisible();
      await expect(button).toHaveText("");
      await expect(button.locator("svg")).toHaveCount(1);
      await expect(button).toHaveAttribute("title", /from what the field already says/);
      await expect(fieldInput(editor, label)).toHaveAttribute("placeholder", new RegExp(HINT));
    }
    await wand(editor, "First message").click();
    await expect(first).toHaveValue(generated);
    expect(sent.at(-1)).toMatchObject({
      field: "first_mes",
      card: {
        first_mes: "Welcome {{user}}; keep the handwritten opening direction.",
        description: "A masked scientist in a quiet laboratory.",
      },
    });
    await expect(alternate).toHaveValue("An alarm interrupts the experiment; keep this alternate direction.");
    await wand(editor, "Alternate greeting #1").click();
    await expect(alternate).toHaveValue(generated);
    expect(sent.at(-1)).toMatchObject({
      field: "first_mes",
      card: {
        first_mes: "An alarm interrupts the experiment; keep this alternate direction.",
        description: "A masked scientist in a quiet laboratory.",
      },
    });
    expect(sent.at(-1)).not.toHaveProperty("otherGreetings");
    // An empty alternate has nothing to go by, so its wand sees the greetings it has to differ from.
    await alternate.fill("");
    await wand(editor, "Alternate greeting #1").click();
    await expect(alternate).toHaveValue(generated);
    expect(sent.at(-1)).toMatchObject({ card: { first_mes: "" }, otherGreetings: [generated] });
    await expect(first).toHaveValue(generated);
    expect(await readGreetings()).toEqual(initial);
    await editor.getByRole("button", { name: "Save", exact: true }).click();
    await expect.poll(readGreetings).toEqual({ first_mes: generated, alternate_greetings: [generated] });
    await page.reload();
    const reopened = await openCard(page, "character", id);
    await expect(fieldInput(reopened, "First message")).toHaveValue(generated);
    await expect(fieldInput(reopened, "Alternate greeting #1")).toHaveValue(generated);
  } finally {
    await request.delete(endpoint("character", id));
  }
});

test("About me and Behavior wands read each other and offer Undo @desktop-only", async ({ page, request }, info) => {
  const id = await createEntity(request, "character", `Profile ${info.testId}`);
  const response = await request.patch(endpoint("character", id), {
    data: {
      data: {
        mes_example: "{{char}}: Hm.",
        extensions: { convoDisplayName: "labrat", aboutMe: "Collects masks.", convoBehavior: null },
      },
    },
  });
  expect(response.ok(), await response.text()).toBeTruthy();
  const sent: Array<{ target: string; draft: Record<string, string> }> = [];
  await page.route(`**${endpoint("character", id)}/convo-profile/generate`, async (route) => {
    sent.push(route.request().postDataJSON());
    await route.fulfill({ json: { text: `Written ${sent.length}.` } });
  });
  try {
    await prepare(page);
    const editor = await openCard(page, "character", id);
    await openEditorSection(page, "Conversation");
    const texts = editor.locator('[data-component="ConvoProfileFields"] textarea');
    const profile = { mes_example: "{{char}}: Hm.", convoDisplayName: "labrat" };
    await editor.getByRole("button", { name: "Generate about me from this card", exact: true }).click();
    await expect(texts.first()).toHaveValue("Written 1.");
    expect(sent.at(-1)).toMatchObject({
      target: "aboutMe",
      draft: { ...profile, aboutMe: "Collects masks.", behavior: "" },
    });
    await undo(page).click();
    await expect(texts.first()).toHaveValue("Collects masks.");
    await expect(undo(page)).toHaveCount(0);
    await editor.getByRole("button", { name: "Generate Conversation behavior from this card", exact: true }).click();
    await expect(texts.last()).toHaveValue("Written 2.");
    expect(sent.at(-1)).toMatchObject({
      target: "behavior",
      draft: { ...profile, aboutMe: "Collects masks.", behavior: "" },
    });
    await undo(page).click();
    await expect(texts.last()).toHaveValue("");
    // Everything is as it was opened, so there is nothing to save.
    await expect(editor.getByRole("button", { name: "Save", exact: true })).toBeDisabled();
  } finally {
    await request.delete(endpoint("character", id));
  }
});

test("character greeting generation protects later typing and follows a reordered greeting without reviving deletion @desktop-only", async ({
  page,
  request,
}, info) => {
  const id = await createEntity(request, "character", `Protected greeting ${info.testId}`);
  const response = await request.patch(endpoint("character", id), {
    data: { data: { first_mes: "Opening seed", alternate_greetings: ["First alternate seed", "Second seed"] } },
  });
  expect(response.ok(), await response.text()).toBeTruthy();
  let releasePending: (() => void) | undefined;
  let nextRequest!: (route: Route) => Promise<void>;
  await page.route(`**${endpoint("character", id)}/card-field/generate`, (route) => nextRequest(route));
  const generated = `Generated opening. ${generatedText("description")}`;
  const hold = () => {
    let release!: () => void;
    let arrived!: () => void;
    let received!: Request;
    const held = new Promise<void>((resolve) => (release = resolve));
    const started = new Promise<void>((resolve) => (arrived = resolve));
    releasePending = release;
    nextRequest = async (route) => {
      received = route.request();
      arrived();
      await held;
      await route.fulfill({ json: { text: generated } });
    };
    return { started, release, request: () => received };
  };
  try {
    await prepare(page);
    const editor = await openCard(page, "character", id);
    let pending = hold();
    await wand(editor, "First message").click();
    await pending.started;
    await fieldInput(editor, "First message").fill("Newer handwritten opening.");
    pending.release();
    await expect(wand(editor, "First message")).toBeEnabled();
    await expect(fieldInput(editor, "First message")).toHaveValue("Newer handwritten opening.");

    pending = hold();
    await wand(editor, "Alternate greeting #1").click();
    await pending.started;
    await editor.getByRole("button", { name: "Move alternate greeting 1 down", exact: true }).click();
    await expect(fieldInput(editor, "Alternate greeting #2")).toHaveValue("First alternate seed");
    pending.release();
    await expect(fieldInput(editor, "Alternate greeting #2")).toHaveValue(generated);
    await expect(fieldInput(editor, "Alternate greeting #1")).toHaveValue("Second seed");

    pending = hold();
    await wand(editor, "Alternate greeting #2").click();
    await pending.started;
    const finished = pending.request().response();
    await editor.getByRole("button", { name: "Remove alternate greeting 2", exact: true }).click();
    pending.release();
    await (await finished)?.finished();
    await expect(fieldInput(editor, "Alternate greeting #2")).toHaveCount(0);
    await expect(fieldInput(editor, "Alternate greeting #1")).toHaveValue("Second seed");
    await expect(fieldInput(editor, "First message")).toHaveValue("Newer handwritten opening.");
  } finally {
    releasePending?.();
    await request.delete(endpoint("character", id));
  }
});

test("the lorebook entry wand writes the content and missing keys into the draft and keeps newer edits", async ({
  page,
  request,
}, info) => {
  const created = await request.post("/api/lorebooks", { data: { name: `Wand ${info.testId}` } });
  expect(created.ok(), await created.text()).toBeTruthy();
  const book = (await created.json()) as { id: string };
  const entries = `/api/lorebooks/${book.id}/entries`;
  const addEntry = async (data: { name: string; keys?: string[]; content?: string; useRegex?: boolean }) => {
    const response = await request.post(entries, { data });
    expect(response.ok(), await response.text()).toBeTruthy();
    return ((await response.json()) as { id: string }).id;
  };
  const saved = async (id: string) => {
    const { content, keys } = await (await request.get(`${entries}/${id}`)).json();
    return { content, keys };
  };
  const newId = await addEntry({ name: "New entry" });
  const keyedId = await addEntry({ name: "Old harbor", keys: ["harbor"], content: "Foggy docks." });
  const slowId = await addEntry({ name: "Night market" });
  const patternId = await addEntry({ name: "Sector 7", useRegex: true });
  const sent: Array<{ entry: Record<string, unknown> }> = [];
  let answer: { content: string; keys?: string[] } = { content: "" };
  let held = Promise.resolve();
  await page.route(`**${entries}/*/generate`, async (route) => {
    sent.push(route.request().postDataJSON());
    await held;
    await route.fulfill({ json: answer });
  });
  const open = async (id: string) => {
    const row = page.locator(`[data-lorebook-entry-row-id="${id}"]`);
    await row.getByRole("button", { name: "Expand entry", exact: true }).click();
    const content = row.getByPlaceholder("The content that will be injected into the prompt", { exact: false });
    await expect(content).toBeVisible();
    return { row, content, button: wand(row, "Content") };
  };
  try {
    await prepare(page);
    await page.evaluate(async (id) => {
      const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
      useUIStore.getState().openLorebookDetail(id);
    }, book.id);
    await openEditorSection(page, "Entries");

    // "New entry" is no name: there is nothing to write from yet.
    let entry = await open(newId);
    await expect(entry.button).toBeDisabled();
    await expect(entry.button).toHaveAttribute("title", "Give the entry a name first.");
    await entry.row.getByPlaceholder("Untitled entry", { exact: true }).fill("Lamp tower");
    await expect(entry.button).toHaveAttribute("title", /suggest primary keys/);
    const box = (await entry.button.boundingBox())!;
    expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize()!.width);

    // No keys yet: the suggested ones go in with the content, split and limited, and autosave as typed text does.
    answer = {
      content: "The lamp tower stands over the drowned quarter.",
      keys: [" lamp tower ", "beacon, old light", "beacon", "", "k4", "k5", "k6", "k7", "k8", "k9"],
    };
    await entry.button.click();
    await expect(entry.content).toHaveValue(answer.content);
    expect(sent.at(-1)!.entry).toEqual({
      name: "Lamp tower",
      description: "",
      keys: [],
      secondaryKeys: [],
      content: "",
      constant: false,
    });
    await expect
      .poll(() => saved(newId))
      .toEqual({
        content: answer.content,
        keys: ["lamp tower", "beacon", "old light", "k4", "k5", "k6", "k7", "k8"],
      });
    await expect(entry.button).toHaveAttribute("title", /^Write this entry's content from its draft/);

    // Text typed while the wand works is kept.
    let release!: () => void;
    held = new Promise<void>((resolve) => (release = resolve));
    answer = { content: "A late answer." };
    await entry.button.click();
    await expect.poll(() => sent.length).toBe(2);
    await entry.content.fill("My own words.");
    release();
    await expect(page.getByText("The content changed while generation was running.", { exact: false })).toBeVisible();
    await expect(entry.content).toHaveValue("My own words.");

    // An entry with keys keeps them.
    entry = await open(keyedId);
    held = Promise.resolve();
    answer = { content: "The old harbor smells of tar.", keys: ["unwanted"] };
    await entry.button.click();
    await expect.poll(() => saved(keyedId)).toEqual({ content: answer.content, keys: ["harbor"] });
    expect(sent.at(-1)!.entry).toMatchObject({ name: "Old harbor", keys: ["harbor"], content: "Foggy docks." });

    // A key added while the wand works stays, without the suggested ones.
    entry = await open(slowId);
    held = new Promise<void>((resolve) => (release = resolve));
    answer = { content: "Stalls open at midnight.", keys: ["market"] };
    await entry.button.click();
    await expect.poll(() => sent.length).toBe(4);
    const keyInput = entry.row.getByPlaceholder("Type keywords separated by commas", { exact: false }).first();
    await keyInput.fill("midnight stalls");
    await keyInput.press("Enter");
    release();
    await expect.poll(() => saved(slowId)).toEqual({ content: answer.content, keys: ["midnight stalls"] });

    // Where the keys are read as patterns, a suggested word still stands for itself.
    entry = await open(patternId);
    held = Promise.resolve();
    answer = { content: "Nobody maps the seventh sector.", keys: ["Sector [7]"] };
    await entry.button.click();
    await expect.poll(() => saved(patternId)).toEqual({ content: answer.content, keys: ["Sector \\[7\\]"] });
  } finally {
    await request.delete(`/api/lorebooks/${book.id}`);
  }
});

test("persona summary, creator notes and dialogue stay searchable in the panel and library @desktop-only", async ({
  page,
  request,
}, info) => {
  const token = `dialoguesearchonly${info.testId.replace(/[^a-z]/giu, "")}`;
  const summaryToken = `summarysearchonly${info.testId.replace(/[^a-z]/giu, "")}`;
  const creatorNotesToken = `creatornotessearchonly${info.testId.replace(/[^a-z]/giu, "")}`;
  const name = `Dialogue library ${info.testId}`;
  const tag = `dialogue-tag-${info.testId}`;
  const response = await request.post(endpoint("persona"), {
    data: {
      name,
      summary: summaryToken,
      creatorNotes: creatorNotesToken,
      mes_example: `{{user}}: ${token}`,
      tags: [tag],
    },
  });
  expect(response.ok(), await response.text()).toBeTruthy();
  const id = ((await response.json()) as { id: string }).id;
  try {
    await prepare(page);
    await clickTopbarPanel(page, "personas");
    const panelSearch = page.getByPlaceholder("Search personas/tags", { exact: true });
    for (const query of [summaryToken, token, creatorNotesToken]) {
      await panelSearch.fill(`missing${query}`);
      await expect(page.getByText(name, { exact: true })).toHaveCount(0);
      await panelSearch.fill(query);
      await expect(page.getByText(name, { exact: true })).toBeVisible();
    }
    await page.getByRole("button", { name: /^Tags/u }).click();
    await page.getByRole("button", { name: tag, exact: true }).click();
    await expect(page.getByText(name, { exact: true })).toBeVisible();
    await panelSearch.fill("");
    const preview = await openCardPreview(page, name);
    const heading = preview.getByRole("heading", { name: "Example dialogue", exact: true });
    await expect(heading).toBeVisible();
    await expect(heading.locator("..")).toContainText(token);
  } finally {
    await request.delete(endpoint("persona", id));
  }
});
