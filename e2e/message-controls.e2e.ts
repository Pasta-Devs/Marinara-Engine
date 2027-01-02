// Checkboxes, radio buttons, dropdowns, buttons and pop-ups in the HTML of a chat message, as text replacement rules and
// models write them. A message only reaches itself, using a control does nothing else to the message, and what the reader
// ticked stays while the chat redraws.
import { expect, test, type APIRequestContext, type Locator, type Page } from "@playwright/test";
import { createChat, openChat } from "./chat-fixture.js";
import { nextFrames, settled } from "./settle.js";
import type { UIStateSeed } from "./ui-state-fixture.js";

const SEA = "rgb(20, 120, 200)";
const LAMP = "rgb(200, 120, 20)";

/** `[data-tab]`, `#keeper` and `name="page"` are the same in each message, as they are when a rule writes the panel. */
const PANEL = `The keeper opens the log.
<style>
.log { --tone: ${LAMP}; width: 300px }
.log:has(option[value="sea"]:checked) { --tone: ${SEA} }
.log .lamp { color: var(--tone) }
.log .lamp::before { content: "Lamp: “"; }
.log .page { display: none }
.log:has(input[data-tab="watch"]:checked) .page[data-page="watch"],
.log:has(input[data-tab="weather"]:checked) .page[data-page="weather"] { display: block }
.log #bell:checked ~ .rung { text-decoration: underline }
.log .strip { overflow-x: auto; white-space: nowrap }
.log .strip b { display: inline-block; width: 700px }
.log .rows { height: 60px; overflow-y: auto }
.log .rows i { display: block; height: 300px }
.log .rows b { position: sticky; top: 0; display: block }
.log #chart { position: absolute; inset: 0; width: 100vw; height: 100vh; margin: 0; max-width: none; max-height: none }
.log #chart { --mari-safe-area-inset-bottom: -50vh; transition: display 99s allow-discrete, overlay 99s allow-discrete }
</style>
<section class="log"><label class="first"><input type="radio" name="page" data-tab="watch" checked> Watch</label> <label class="second"><input type="radio" name="page" data-tab="weather"> Weather</label>
<select aria-label="Tone"><option value="lamp">Lamp</option><option value="sea">Sea</option></select>
<p class="lamp log__lamp log__lamp--on" title="lamp > __sea__ *or* &quot;not&quot;" data-label="_tone_">burning</p>
<p>"Light it," she says.</p>
<div class="page" data-page="watch">First watch is quiet.</div><div class="page" data-page="weather">Fog before dawn.</div>
<input type="checkbox" id="bell"><label for="bell" class="ring">Ring the bell</label> <span class="rung">Bell</span>
<details><summary>Notes</summary><p>The stairs creak.</p></details>
<button class="open" popovertarget="chart">Open the chart</button>
<div id="chart" popover><p class="reef">Reef to the north.</p><button popovertarget="chart" popovertargetaction="hide">Fold it</button></div>
<button class="peek" popovertarget="note">Peek</button><div id="note" popover>Small</div>
<div class="strip"><b>A long row of flags</b></div>
<div class="rows"><b>Tide table</b><i>low</i></div>
<label for="app-switch" class="stray">Not ours</label> <button popovertarget="app-popover" class="stray-button">Not ours either</button></section>`;

async function openPanels(
  page: Page,
  request: APIRequestContext,
  {
    count = 1,
    content = PANEL,
    ui = {},
    metadata = {},
  }: { count?: number; content?: string; ui?: UIStateSeed; metadata?: Record<string, unknown> } = {},
) {
  const { id } = await createChat(request, {
    name: "Message controls",
    mode: "roleplay",
    metadata: { enableAgents: false, roleplayDisplayStyle: "classic", ...metadata },
    messages: Array.from({ length: count }, () => ({ role: "assistant", content })),
  });
  await openChat(page, id, ui);
  const panels = page.locator("[data-message-html]");
  await expect(panels).toHaveCount(count);
  await expect(panels.last()).toBeVisible();
  return { chatId: id, panels, remove: () => request.delete(`/api/chats/${id}?force=true`) };
}

/** The parts of one panel. */
function partsOf(panel: Locator) {
  return {
    watch: panel.locator('input[type="radio"]').first(),
    weather: panel.locator('input[type="radio"]').last(),
    weatherTab: panel.locator("label.second"),
    tone: panel.getByLabel("Tone"),
    lamp: panel.locator(".lamp"),
    bell: panel.locator('input[type="checkbox"]'),
    ring: panel.locator("label.ring"),
    rung: panel.locator(".rung"),
    open: panel.locator("button.open"),
    chart: panel.locator("[popover]").first(),
    notes: panel.locator("details"),
  };
}

test("a chat message keeps the controls that reach nothing outside it @desktop-only", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  const result = await page.evaluate(async () => {
    const { sanitizeChatHtml } = (await import(
      "/src/lib/chat-html.ts" as string
    )) as typeof import("../packages/client/src/lib/chat-html");
    const chat = (html: string) => sanitizeChatHtml(html, { allowStyle: true, controlIdPrefix: "m1-" });
    const cases: Record<string, string> = {
      "other inputs": ["text", "password", "file", "submit", "image", "hidden", "reset", "", "TEXT"]
        .map((type) => `<input type="${type}" value="x">`)
        .join(""),
      "no type": "<input value=x>",
      "the two inputs": `<input type="checkbox" checked><input type=RADIO name="n" value="v" disabled>`,
      "form parts": `<form action="https://e.example/"><textarea>a</textarea><output>b</output><datalist><option>c</option></datalist></form>`,
      "form attributes": `<button type="submit" form="f" formaction="https://e.example/" formmethod="post" formtarget="_top">Go</button>`,
      "attributes with an effect": `<button autofocus accesskey="s" command="show-modal" commandfor="x" onclick="a()" contenteditable inert slot="s" tabindex="5">Go</button>`,
      "a custom element": `<button is="x-y">Go</button>`,
      names: `<label for="a">A</label><i id="a" aria-labelledby="b  c"></i><button popovertarget="a">B</button><a href="#a">C</a><input type="radio" name="g">`,
      "names a page also has": `<i id="title"></i><input type="radio" name="location">`,
      "data of the app": `<i data-chat-scroll data-message-id="x" data-message-html data-chat-picture="1" data-spk="2"></i>`,
      "app roles": `<div role="dialog" aria-modal="true"></div><div role="none menu"></div><div role="application"></div><div role="alertdialog"></div><div role="tablist"></div>`,
      popovers: `<div popover="manual"></div><div popover></div><div popover="hint"></div>`,
      lists: `<fieldset disabled><legend>L</legend><select name="s"><optgroup label="G"><option value="1" selected>One</option></optgroup></select></fieldset>`,
    };
    const callers = [{}, { allowStyle: true }, { allowStyle: true, artifactSvgIdPrefix: "art-" }];
    return {
      chat: Object.fromEntries(Object.entries(cases).map(([name, html]) => [name, chat(html)])),
      changedByASecondPass: Object.values(cases).filter((html) => chat(chat(html)) !== chat(html)),
      elsewhere: callers.map((options) => {
        const host = document.createElement("div");
        host.innerHTML = Object.values(cases)
          .map((html) => sanitizeChatHtml(html, options))
          .join("");
        return {
          controls: host.querySelectorAll("button, input, label, select, option, optgroup, fieldset, legend").length,
          attributes: [...new Set([...host.querySelectorAll("*")].flatMap((element) => element.getAttributeNames()))]
            .filter((name) => /^(?:for|name|popover|role$|tabindex|type|value|data-(?!chat-picture|spk))/u.test(name))
            .sort(),
        };
      }),
    };
  });

  expect(result.chat).toEqual({
    "other inputs": "",
    "no type": "",
    "the two inputs":
      '<input type="checkbox" checked=""><input type="RADIO" name="m1-n" value="v" disabled="" data-msgname="n">',
    "form parts": "ab<option>c</option>",
    "form attributes": '<button type="button">Go</button>',
    "attributes with an effect": '<button type="button">Go</button>',
    "a custom element": "",
    names:
      '<label for="m1-a" data-msgfor="a">A</label><i id="m1-a" aria-labelledby="m1-b m1-c" data-msgid="a" data-msgaria-labelledby="b c"></i>' +
      '<button popovertarget="m1-a" type="button" data-msgpopovertarget="a">B</button>' +
      '<a href="#m1-a" rel="noopener noreferrer" data-msghref="#a">C</a><input type="radio" name="m1-g" data-msgname="g">',
    "names a page also has":
      '<i id="m1-title" data-msgid="title"></i><input type="radio" name="m1-location" data-msgname="location">',
    "data of the app":
      '<i data-chat-picture="1" data-spk="2" data-msg-chat-scroll="" data-msg-message-id="x" data-msg-message-html=""></i>',
    "app roles": '<div></div><div></div><div></div><div></div><div role="tablist"></div>',
    popovers: '<div popover="auto"></div><div popover="auto"></div><div popover="auto"></div>',
    lists:
      '<fieldset disabled=""><legend>L</legend><select name="m1-s" data-msgname="s"><optgroup label="G"><option value="1" selected="">One</option></optgroup></select></fieldset>',
  });
  expect(result.changedByASecondPass).toEqual([]);
  // Creator notes, [html] artifacts and everything else show none of it.
  expect(result.elsewhere).toEqual([{}, {}, {}].map(() => ({ controls: 0, attributes: [] })));
});

test("tabs, a dropdown, a checkbox and a pop-up work, each in its own message", async ({ page, request }, info) => {
  const { panels, remove } = await openPanels(page, request, { count: 2 });
  try {
    const first = partsOf(panels.first());
    const second = partsOf(panels.last());
    await expect(first.watch, "two groups with the same name each keep their choice").toBeChecked();
    await expect(second.watch).toBeChecked();
    await expect(second.lamp).toHaveCSS("color", LAMP);
    expect(await second.lamp.evaluate((element) => getComputedStyle(element, "::before").content)).toBe('"Lamp: “"');

    // Markdown and the colors of speech leave the tags alone.
    await expect(second.lamp).toHaveAttribute("class", "lamp log__lamp log__lamp--on");
    await expect(second.lamp).toHaveAttribute("title", 'lamp > __sea__ *or* "not"');
    await expect(second.lamp).toHaveAttribute("data-msg-label", "_tone_");

    await second.weatherTab.click();
    await expect(second.weather).toBeChecked();
    await expect(panels.last().getByText("Fog before dawn.")).toBeVisible();
    await expect(panels.last().getByText("First watch is quiet.")).toBeHidden();
    await second.tone.selectOption("sea");
    await expect(second.lamp).toHaveCSS("color", SEA);
    await second.ring.click();
    await expect(second.bell).toBeChecked();
    await expect(second.rung).toHaveCSS("text-decoration-line", "underline");

    await expect(first.watch).toBeChecked();
    await expect(first.lamp).toHaveCSS("color", LAMP);
    await expect(first.bell).not.toBeChecked();
    await expect(first.rung).toHaveCSS("text-decoration-line", "none");

    await second.open.click();
    await expect(second.chart).toBeVisible();
    await expect(first.chart).toBeHidden();
    // Whatever the author's CSS says, the pop-up leaves a strip of the app free on every side.
    const viewport = page.viewportSize()!;
    const box = (await second.chart.boundingBox())!;
    expect(Math.min(box.x, box.y)).toBeGreaterThanOrEqual(15);
    expect(viewport.width - box.x - box.width).toBeGreaterThanOrEqual(15);
    expect(viewport.height - box.y - box.height).toBeGreaterThanOrEqual(15);
    await page.screenshot({ path: info.outputPath("pop-up.png") });
    await second.chart.getByRole("button", { name: "Fold it" }).click();
    await expect(second.chart).toBeHidden();

    // A press beside a pop-up closes it, and presses nothing else.
    const note = panels.last().locator("[popover]").last();
    await second.ring.evaluate((element) => {
      for (let box = element.parentElement; box; box = box.parentElement) {
        box.scrollTop += element.getBoundingClientRect().top - innerHeight * 0.3;
      }
    });
    await panels
      .last()
      .locator("button.peek")
      .evaluate((button: HTMLButtonElement) => button.click());
    await expect(note).toBeVisible();
    // The app takes the pop-up as a layer a frame after the browser shows it.
    await settled(note);
    const [label, small] = [(await second.ring.boundingBox())!, (await note.boundingBox())!];
    const isBeside = label.y + label.height < small.y || label.y > small.y + small.height;
    expect(isBeside, "the label is not under the pop-up").toBe(true);
    await page.mouse.click(label.x + label.width / 2, label.y + label.height / 2);
    await expect(note).toBeHidden();
    await expect(second.bell).toBeChecked();
    await second.ring.click();
    await expect(second.bell, "the next press counts again").not.toBeChecked();

    // A sticky row stays in the box that scrolls it.
    const rows = panels.last().locator(".rows");
    await rows.evaluate((element) => {
      element.scrollTop = 100;
    });
    const [table, outer] = [await rows.locator("b").boundingBox(), await rows.boundingBox()];
    expect(Math.abs(table!.y - outer!.y)).toBeLessThan(2);
    await expect(page.locator("style[data-message-css]"), "two equal sheets are in the page once").toHaveCount(1);
  } finally {
    await remove();
  }
});

test("a message can't press, open or close anything of the app", async ({ page, request }) => {
  const { panels, remove } = await openPanels(page, request);
  try {
    const panel = panels.first();
    const { open, chart } = partsOf(panel);
    await page.evaluate(() => {
      const app = document.createElement("div");
      app.innerHTML = `<input type="checkbox" id="app-switch"><div id="app-popover" popover>App</div>`;
      document.body.append(app);
    });
    await panel.locator("label.stray").click();
    await panel.locator("button.stray-button").click();
    expect(await page.locator("#app-switch").isChecked()).toBe(false);
    await expect(page.locator("#app-popover")).toBeHidden();

    // Escape and the back button close the pop-up, and only it: the drawer behind it stays open.
    await page.evaluate(async () => {
      const { useUIStore } = (await import("/src/stores/ui.store.ts" as string)) as PageUiStoreModule;
      useUIStore.getState().openRightPanel("lorebooks");
    });
    const isPanelOpen = () =>
      page.evaluate(async () => {
        const { useUIStore } = (await import("/src/stores/ui.store.ts" as string)) as PageUiStoreModule;
        return useUIStore.getState().rightPanelOpen;
      });
    await expect.poll(isPanelOpen).toBe(true);
    for (const close of [() => page.keyboard.press("Escape"), () => page.goBack()]) {
      // The drawer covers the message on a phone, so the button is pressed from the page.
      await open.evaluate((button: HTMLButtonElement) => button.click());
      await expect(chart).toBeVisible();
      await close();
      await expect(chart).toBeHidden();
      expect(await isPanelOpen()).toBe(true);
    }
  } finally {
    await remove();
  }
});

/** A finger that moves sideways, for the app's own swipe listeners. Works in every browser. */
async function swipeLeft(target: Locator) {
  await target.evaluate((element) => {
    const send = (type: string, x: number, down: boolean, to: EventTarget) => {
      const finger = { identifier: 1, target: element, clientX: x, clientY: 120 };
      const list = (items: (typeof finger)[]) => Object.assign(items, { item: (at: number) => items[at] ?? null });
      const event = new Event(type, { bubbles: true, cancelable: true });
      Object.defineProperties(event, {
        touches: { value: list(down ? [finger] : []) },
        changedTouches: { value: list([finger]) },
      });
      to.dispatchEvent(event);
    };
    send("touchstart", 200, true, element);
    send("touchend", 40, false, window);
  });
}

/** Two quick taps on a phone. There a double-click would select a word, and the app leaves a message with a selection. */
async function pressTwice(target: Locator, isMobile: boolean) {
  if (!isMobile) return target.dblclick();
  await settled(target);
  await target.scrollIntoViewIfNeeded();
  const box = (await target.boundingBox())!;
  // Not `target.tap()`: it checks the element before each tap, which can take longer than a double tap may.
  for (let tap = 0; tap < 2; tap += 1) {
    await target.page().touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
  }
}

test("using a control does nothing else to the message", async ({ page, request, isMobile }) => {
  const { chatId, panels, remove } = await openPanels(page, request, {
    ui: { editMessageOnDoubleClick: true, intuitiveSwipeNavigation: true, editLastMessageOnArrowUp: true },
  });
  try {
    const panel = panels.first();
    const parts = partsOf(panel);
    const row = page.locator("[data-message-id]").filter({ has: panel });
    const actions = row.locator(".mari-message-actions").first();
    const messageId = await row.getAttribute("data-message-id");
    const swipe = await request.post(`/api/chats/${chatId}/messages/${messageId}/swipes`, {
      data: { content: "Another reply.", silent: true },
    });
    expect(swipe.ok()).toBeTruthy();
    await page.reload();
    await expect(parts.watch).toBeVisible();
    await expect(row).toContainText("/2");

    const unchanged = async (what: string) => {
      await nextFrames(page);
      await expect(page.locator("[data-chat-message-editor]"), what).toHaveCount(0);
      await expect(row, what).not.toContainText("Another reply.");
      if (isMobile) await expect(actions, what).not.toHaveClass(/(?:^|\s)opacity-100(?:\s|$)/u);
    };
    for (const [name, control] of Object.entries({
      tab: parts.weatherTab,
      checkbox: parts.bell,
      label: parts.ring,
      fold: panel.locator("summary"),
    })) {
      await control.scrollIntoViewIfNeeded();
      await pressTwice(control, isMobile);
      await unchanged(`two presses on a ${name}`);
      // Longer than a double tap takes, so a second one would count as two single taps.
      await page.waitForTimeout(400);
      await control.click();
      await unchanged(`click on a ${name}`);
      await swipeLeft(control);
      await unchanged(`swipe on a ${name}`);
      await page.waitForTimeout(400);
    }
    await swipeLeft(panel.locator(".strip b"));
    await unchanged("swipe over a row that scrolls sideways");

    // Arrow keys move between the tabs and through the dropdown. They change no reply, and the up arrow edits nothing.
    await parts.watch.focus();
    await page.keyboard.press("ArrowRight");
    await expect(parts.weather).toBeChecked();
    await page.keyboard.press("ArrowUp");
    await expect(parts.watch).toBeChecked();
    await unchanged("arrow keys on a tab");
    for (const [name, control] of Object.entries({ checkbox: parts.bell, fold: panel.locator("summary") })) {
      await control.focus();
      for (const key of ["ArrowRight", "ArrowUp"]) await page.keyboard.press(key);
      await unchanged(`arrow keys on a ${name}`);
    }

    // In an open pop-up all of it counts, the text as well.
    await parts.open.click();
    await pressTwice(parts.chart.locator(".reef"), isMobile);
    await unchanged("two presses in a pop-up");
    await swipeLeft(parts.chart.locator(".reef"));
    await unchanged("a swipe in a pop-up");
    await page.keyboard.press("Escape");
    await expect(parts.chart).toBeHidden();

    // While messages are being selected, a control still only does its own work.
    await page.evaluate(
      (id) =>
        window.dispatchEvent(new CustomEvent("marinara:chat-message-range-export-request", { detail: { chatId: id } })),
      chatId,
    );
    const isSelected = () => row.evaluate((element) => /message-selection-bg/u.test(element.outerHTML));
    // Not its label: a browser clicks the checkbox as well then, and two clicks would select and unselect the message.
    await parts.bell.click();
    expect(await isSelected()).toBe(false);
    await panel.locator(".rung").click();
    await expect.poll(isSelected, "the text beside the controls still selects the message").toBe(true);
  } finally {
    await remove();
  }
});

test("the text beside the controls still edits and swipes the message", async ({ page, request, isMobile }) => {
  // Without this, the test above would pass in an app where nothing listens.
  const { chatId, panels, remove } = await openPanels(page, request, {
    ui: { editMessageOnDoubleClick: true, intuitiveSwipeNavigation: true },
  });
  try {
    const row = page.locator("[data-message-id]").filter({ has: panels.first() });
    const messageId = await row.getAttribute("data-message-id");
    const swipe = await request.post(`/api/chats/${chatId}/messages/${messageId}/swipes`, {
      data: { content: "Another reply.", silent: true },
    });
    expect(swipe.ok()).toBeTruthy();
    await page.reload();
    const text = panels.first().locator(".rung");
    await expect(text).toBeVisible();
    if (isMobile) {
      await text.click();
      await expect(row.locator(".mari-message-actions").first()).toHaveClass(/(?:^|\s)opacity-100(?:\s|$)/u);
      await page.waitForTimeout(400);
    }
    await pressTwice(text, isMobile);
    await expect(page.locator("[data-chat-message-editor]")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator("[data-chat-message-editor]")).toHaveCount(0);
    await swipeLeft(text);
    await expect(page.locator(`[data-message-id="${messageId}"]`)).toContainText("Another reply.");
  } finally {
    await remove();
  }
});

test("what the reader ticked stays when the chat redraws, and is not saved", async ({ page, request }) => {
  const { chatId, panels, remove } = await openPanels(page, request);
  try {
    const parts = partsOf(panels.first());
    await parts.weatherTab.click();
    await parts.tone.selectOption("sea");
    await parts.ring.click();
    await parts.notes.locator("summary").click();
    const ticked = async (what: string) => {
      await expect(parts.weather, what).toBeChecked();
      await expect(parts.tone, what).toHaveValue("sea");
      await expect(parts.bell, what).toBeChecked();
      await expect(parts.notes, what).toHaveAttribute("open", "");
    };
    await ticked("after ticking");

    // The colors of speech are written into the HTML, so a theme change writes it anew.
    const before = await panels.first().elementHandle();
    await page.evaluate(async () => {
      const { useUIStore } = (await import("/src/stores/ui.store.ts" as string)) as PageUiStoreModule;
      useUIStore.getState().setTheme("light");
      useUIStore.getState().setBoldDialogue(false);
    });
    await expect(page.locator("html")).not.toHaveClass(/(?:^|\s)dark(?:\s|$)/u);
    await ticked("after a theme change");
    expect(await before!.evaluate((element) => element.isConnected), "the HTML was written anew").toBe(false);

    // A new message below, with the same names in it. Its sheet is another one with every piece that arrives.
    const stream = (content: string) =>
      page.evaluate(
        async ({ chatId, content }) => {
          const { useChatStore } = (await import(
            "/src/stores/chat.store.ts" as string
          )) as typeof import("../packages/client/src/stores/chat.store");
          useChatStore.getState().setStreaming(true, chatId);
          useChatStore.getState().setStreamBuffer(content, chatId);
        },
        { chatId, content },
      );
    const sheets = page.locator("style[data-message-css]");
    for (const width of [100, 200, 300]) {
      await stream(PANEL.replace("</style>", `.log .strip { max-width: ${width}px }</style>`));
      await expect(panels.last().locator(".strip")).toHaveCSS("max-width", `${width}px`);
      await expect(sheets, "the sheet of the piece before is gone").toHaveCount(2);
    }
    await stream(PANEL);
    await expect(sheets, "both messages have the same sheet now").toHaveCount(1);
    await expect(panels).toHaveCount(2);
    await ticked("while a reply streams in");
    await expect(partsOf(panels.last()).watch, "the new message starts as it is written").toBeChecked();

    await page.reload();
    await expect(parts.watch, "nothing of it is saved").toBeChecked();
    await expect(parts.bell).not.toBeChecked();
    await expect(parts.tone).toHaveValue("lamp");
  } finally {
    await remove();
  }
});

test("another reply with the same HTML starts as it is written", async ({ page, request }) => {
  const { chatId, panels, remove } = await openPanels(page, request, { ui: { intuitiveSwipeNavigation: true } });
  try {
    const parts = partsOf(panels.first());
    const messageId = await page.locator("[data-message-id]").filter({ has: panels }).getAttribute("data-message-id");
    const swipe = await request.post(`/api/chats/${chatId}/messages/${messageId}/swipes`, {
      data: { content: PANEL.replace(LAMP, SEA), silent: true },
    });
    expect(swipe.ok()).toBeTruthy();
    await page.reload();
    await expect(parts.lamp).toHaveCSS("color", LAMP);
    await parts.ring.click();
    await parts.weatherTab.click();
    await expect(parts.bell).toBeChecked();
    await swipeLeft(parts.rung);
    await expect(parts.lamp, "only the style sheet of this reply differs").toHaveCSS("color", SEA);
    await expect(parts.bell).not.toBeChecked();
    await expect(parts.watch).toBeChecked();
  } finally {
    await remove();
  }
});

test("a pop-up that the author shows all the time still opens at its place, and stays open", async ({
  page,
  request,
}) => {
  const content = `The keeper points at the wall.
<style>
.wall { display: block; position: absolute; inset: 0; min-width: 100vw; min-height: 100vh; max-width: none; max-height: none; margin: 0; transition: all 99s linear }
</style>
<p>"Up there," he says.</p><button popovertarget="wall">Look</button><details id="wall" class="wall" popover><summary>Chart</summary>Reef</details>`;
  const { panels, remove } = await openPanels(page, request, { content });
  try {
    const wall = panels.first().locator(".wall");
    const isOpen = () => wall.evaluate((element) => element.matches(":popover-open"));
    // The closed pop-up covers the button.
    await panels
      .first()
      .getByRole("button", { name: "Look" })
      .evaluate((button: HTMLButtonElement) => button.click());
    await expect.poll(isOpen).toBe(true);
    const viewport = page.viewportSize()!;
    const box = (await wall.boundingBox())!;
    expect(Math.min(box.x, box.y)).toBeGreaterThanOrEqual(15);
    expect(viewport.width - box.x - box.width).toBeGreaterThanOrEqual(15);
    expect(viewport.height - box.y - box.height).toBeGreaterThanOrEqual(15);

    const before = await panels.first().elementHandle();
    await page.evaluate(async () => {
      const { useUIStore } = (await import("/src/stores/ui.store.ts" as string)) as PageUiStoreModule;
      useUIStore.getState().setBoldDialogue(false);
      useUIStore.getState().setTheme("light");
    });
    await expect.poll(() => before!.evaluate((element) => element.isConnected)).toBe(false);
    expect(await isOpen(), "it stays open when the chat redraws").toBe(true);
    await expect(wall, "it is a fold as well, which nobody opened").not.toHaveAttribute("open", "");
  } finally {
    await remove();
  }
});

test("a checkbox in a masked phrase leaves the mask closed, and new CSS reaches a message with a mask", async ({
  page,
  request,
}) => {
  const { chatId, panels, remove } = await openPanels(page, request, {
    content: "<p>The keeper waits.</p>",
    metadata: { roleplayCommandsEnabled: true, roleplayCommandToggles: { mask: true }, roleplayMaskDisplay: "spoiler" },
  });
  try {
    const messageId = await page.locator("[data-message-id]").filter({ has: panels }).getAttribute("data-message-id");
    const write = async (width: number, coat: string, map: string) => {
      const edit = await request.patch(`/api/chats/${chatId}/messages/${messageId}`, {
        data: {
          content: `<style>.note { border-top: ${width}px solid }</style><p class="note"><input type="checkbox" class="wet"> He hides ${coat}, ${map} and ${coat}.</p><p>"Quiet," he says.</p>`,
        },
      });
      expect(edit.ok(), await edit.text()).toBeTruthy();
      await page.evaluate(async () => {
        const { queryClient } = (await import(
          "/src/lib/query-client.ts" as string
        )) as typeof import("../packages/client/src/lib/query-client");
        await queryClient.invalidateQueries();
      });
    };
    const coat =
      "<label><input type=checkbox> a lamp</label> <i>under his coat</i> <button popovertarget=pin>Look</button><span id=pin popover><b>A pin</b></span>";
    await write(1, `[mask: show="${coat}" truth="A bomb"]`, '[mask: show="a map" truth="A forgery"]');
    const note = page.locator(".note");
    await expect(note).toHaveCSS("border-top-width", "1px");
    const masks = page.locator("[data-roleplay-mask]");
    const [mask, map] = [masks.first(), masks.nth(1)];
    const box = mask.locator("input");
    const truth = page.getByRole("dialog", { name: "Truth", exact: true });
    await box.click();
    await expect(box).toBeChecked();
    await nextFrames(page);
    await expect(truth).toHaveCount(0);
    await box.press("Space");
    await expect(box).not.toBeChecked();
    await nextFrames(page);
    await expect(truth).toHaveCount(0);
    for (const [phrase, text] of [
      [mask.locator("i"), "A bomb"],
      [map, "A forgery"],
    ] as const) {
      await phrase.click();
      await expect(truth).toContainText(text);
      await page.keyboard.press("Escape");
      await expect(truth).toHaveCount(0);
    }

    // Text in a pop-up of the phrase is not the phrase.
    await mask.getByRole("button", { name: "Look" }).click();
    await mask.locator("[popover] b").click();
    await nextFrames(page);
    await expect(truth).toHaveCount(0);
    await expect(mask.locator("[popover]")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(mask.locator("[popover]")).toBeHidden();

    // A redraw keeps what is ticked beside the masks and in one of two equal phrases.
    const wet = page.locator(".wet");
    await wet.click();
    await masks.last().locator("input").click();
    const before = await note.elementHandle();
    await page.evaluate(async () => {
      const { useUIStore } = (await import("/src/stores/ui.store.ts" as string)) as PageUiStoreModule;
      useUIStore.getState().setBoldDialogue(false);
      useUIStore.getState().setTheme("light");
    });
    await expect.poll(() => before!.evaluate((element) => element.isConnected)).toBe(false);
    await expect(wet).toBeChecked();
    await expect(masks.last().locator("input")).toBeChecked();
    await expect(box).not.toBeChecked();

    await write(2, coat, "a map");
    await expect(mask).toBeVisible();
    await expect(note, "only the style sheet has changed").toHaveCSS("border-top-width", "2px");
  } finally {
    await remove();
  }
});

test("the preview of a greeting in a chooser shows no controls, and its CSS still works @desktop-only", async ({
  page,
  request,
}) => {
  const created = await request.post("/api/characters", {
    data: {
      data: {
        name: "Keeper of the Log",
        first_mes: "The lamp is lit.",
        alternate_greetings: [
          `<style>#lamp { color: ${LAMP} } #lamp::after { content: "x" }</style><p id="lamp">The lamp is out.</p><label><input type="checkbox"> Light it</label>`,
        ],
      },
    },
  });
  expect(created.ok(), await created.text()).toBeTruthy();
  const character = (await created.json()) as { id: string };
  const chat = await createChat(request, { name: "Greeting", mode: "roleplay", metadata: { enableAgents: false } });
  try {
    await openChat(page, chat.id);
    await page.evaluate(async () => {
      const { useChatStore } = (await import(
        "/src/stores/chat.store.ts" as string
      )) as typeof import("../packages/client/src/stores/chat.store");
      useChatStore.getState().setShouldOpenSettings(true);
    });
    const drawer = page.locator(".mari-chat-settings-drawer");
    await drawer.getByText("Characters", { exact: true }).first().click();
    await drawer.getByRole("button", { name: "Add character", exact: true }).click();
    const picker = page.getByRole("dialog", { name: "Characters", exact: true });
    await picker.locator("[data-pick-row]", { hasText: "Keeper of the Log" }).click();

    const greetings = page.getByRole("dialog", { name: "Choose a greeting", exact: true });
    const first = greetings.getByRole("button", { name: /First message/u });
    const other = greetings.getByRole("button", { name: /Alternate greeting #1/u });
    await expect(first).toHaveAttribute("aria-pressed", "true");
    await expect(other).toContainText("Light it");
    await expect(other.locator("input, label")).toHaveCount(0);
    await expect(other.locator("#lamp")).toHaveCSS("color", LAMP);
    await other.getByText("The lamp is out.").click();
    await expect(other).toHaveAttribute("aria-pressed", "true");
  } finally {
    await request.delete(`/api/chats/${chat.id}?force=true`);
    await request.delete(`/api/characters/${character.id}`);
  }
});
