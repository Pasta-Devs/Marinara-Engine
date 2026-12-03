import { expect, test, type Locator, type Page, type TestInfo } from "@playwright/test";
import { readFileSync, writeFileSync } from "node:fs";
import { isolateSyncedUISettings, seedUIState } from "./ui-state-fixture.js";

const version = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;

async function viewport(page: Page, height: number, offsetTop = 0) {
  await page.evaluate(
    ({ height, offsetTop }) => {
      const visual = window.visualViewport!;
      for (const [key, value] of Object.entries({ height, offsetTop, pageTop: offsetTop })) {
        Object.defineProperty(visual, key, { configurable: true, get: () => value });
      }
      visual.dispatchEvent(new Event("resize"));
    },
    { height, offsetTop },
  );
}

async function visibleLine(field: Locator) {
  return field.evaluate((element: HTMLTextAreaElement) => {
    const box = element.getBoundingClientRect();
    const css = getComputedStyle(element);
    const top = window.visualViewport!.offsetTop;
    const bottom = top + window.visualViewport!.height;
    const lineTop = box.top + parseFloat(css.paddingTop);
    const lineBottom = lineTop + parseFloat(css.lineHeight);
    return {
      lineTop,
      lineBottom,
      top,
      bottom,
      readable:
        box.height - parseFloat(css.paddingTop) - parseFloat(css.paddingBottom) >= parseFloat(css.lineHeight) &&
        lineTop >= top &&
        lineBottom <= bottom &&
        document.elementFromPoint(box.left + 12, (lineTop + lineBottom) / 2) === element,
    };
  });
}

/** Open the app, a phone turned sideways, and wait until a keyboard can be told apart from the screen. */
async function openApp(page: Page, info: TestInfo, theme: "dark" | "light") {
  const mobile = info.project.name.includes("mobile");
  await page.setViewportSize(mobile ? { width: 844, height: 390 } : { width: 1440, height: 900 });
  await isolateSyncedUISettings(page);
  await seedUIState(page, {
    theme,
    hasCompletedOnboarding: true,
    sidebarOpen: false,
    rightPanelOpen: false,
    achievementsEnabled: false,
  });
  await page.addInitScript((v) => localStorage.setItem("marinara:whats-new:seen-version", v), version);
  await page.addInitScript(() => {
    const note = () => ((window as typeof window & { __orientationAt?: number }).__orientationAt = performance.now());
    window.addEventListener("orientationchange", note);
    screen.orientation?.addEventListener("change", note);
  });
  await page.goto("/");
  if (mobile) {
    // The keyboard is emulated once AppShell measures the viewport (it sets --mari-visual-viewport-height), and
    // after its re-baselines 80 and 320 ms past an orientation event, including the device's initial rotation,
    // which a slow runner can deliver well after load. A keyboard opened before then is taken for the screen.
    if (info.project.name === "mobile-webkit") {
      await expect(page.locator("html")).toHaveAttribute("data-mari-camera-side", "left");
    }
    await expect
      .poll(() =>
        page.evaluate(() => {
          const at = (window as typeof window & { __orientationAt?: number }).__orientationAt;
          const measured = document.documentElement.style.getPropertyValue("--mari-visual-viewport-height") !== "";
          return measured && (at === undefined || performance.now() - at > 320);
        }),
      )
      .toBe(true);
  }
  return mobile;
}

for (const theme of ["dark", "light"] as const) {
  test(`expanded editor keeps its text and controls reachable above the keyboard (${theme})`, async ({
    page,
  }, info) => {
    const mobile = await openApp(page, info, theme);
    // Exercise the real shared component with a caller-supplied footer, as package prompt editors use it.
    await page.evaluate(async () => {
      const { ensureMarinaraHost } = await import("/src/lib/marinara-host.ts" as string);
      const { ExpandedTextarea } = await import("/src/components/ui/ExpandedTextarea.tsx" as string);
      const host = await ensureMarinaraHost();
      const React = host.modules.react;
      const container = document.createElement("div");
      document.body.append(container);
      function EditorFixture() {
        const [value, setValue] = React.useState("Keyboard text");
        const [open, setOpen] = React.useState(true);
        return React.createElement(ExpandedTextarea, {
          open,
          title: "Keyboard regression editor",
          value,
          onChange: setValue,
          onClose: () => setOpen(false),
          footer: React.createElement(
            "button",
            {
              type: "button",
              style: { minHeight: 40 },
              onClick: () => {
                container.dataset.saved = value;
                setOpen(false);
              },
            },
            "Save fixture",
          ),
        });
      }
      container.dataset.keyboardFixture = "";
      host.modules["react-dom/client"].createRoot(container).render(React.createElement(EditorFixture));
    });
    const editor = page.locator('[data-component="ExpandedTextarea"]');
    const field = editor.locator("textarea");
    await expect(field).toBeFocused();
    await field.evaluate((element: HTMLTextAreaElement) => element.setSelectionRange(0, 0));
    if (mobile) {
      await viewport(page, 390);
      await viewport(page, 140, 110);
      await expect(page.locator("html")).toHaveAttribute("data-mari-software-keyboard-open", "");
    }
    await expect.poll(() => visibleLine(field)).toMatchObject({ readable: true });
    await field.pressSequentially("Typed ");
    await expect(field).toHaveValue("Typed Keyboard text");
    await expect.poll(() => visibleLine(field)).toMatchObject({ readable: true });
    const proof = info.outputPath(`expanded-${theme}-geometry.json`);
    writeFileSync(proof, JSON.stringify(await visibleLine(field), null, 2));
    await info.attach("readable-first-line", { path: proof, contentType: "application/json" });
    await page.screenshot({ path: info.outputPath(`expanded-${theme}-typing.png`) });
    // Reaching the footer must not depend on dismissing the software keyboard.
    const save = editor.getByRole("button", { name: "Save fixture" });
    await save.scrollIntoViewIfNeeded();
    await expect
      .poll(() =>
        save.evaluate((button) => {
          const box = button.getBoundingClientRect();
          const vv = window.visualViewport!;
          return box.top >= vv.offsetTop && box.bottom <= vv.offsetTop + vv.height;
        }),
      )
      .toBe(true);
    // A phone taps the button in one gesture. A mouse press blurs the field first, the app then closes the keyboard
    // and the editor grows back, so the button has moved before the mouse is released.
    if (mobile) await save.tap();
    else await save.click();
    await expect(page.locator("[data-keyboard-fixture]")).toHaveAttribute("data-saved", "Typed Keyboard text");
    await expect(editor).toHaveCount(0);
  });
}

// A field taller than the room above the keyboard, such as a long chapter, keeps its caret line in view, and a
// line that already shows does not move. It used to jump to the field's first lines, far from the caret (#10114).
test("a tall field keeps its caret line above the keyboard, not its first lines (#10114)", async ({ page }, info) => {
  test.skip(!info.project.name.includes("mobile"), "Only phones have an on-screen keyboard.");
  await openApp(page, info, "dark");
  // A scroll area holding a tall contenteditable and a tall textarea of 80 lines, 24 px each, 8 px from their top.
  await page.evaluate(() => {
    const block = (css: string) => {
      const element = document.createElement("div");
      element.style.cssText = css;
      return element;
    };
    const lines = Array.from({ length: 80 }, (_, index) => `Line ${index + 1}`);
    const editable = block("font:16px/24px sans-serif;padding:8px");
    editable.contentEditable = "true";
    editable.dataset.tallField = "editable";
    for (const line of lines) editable.append(Object.assign(block("margin:0"), { textContent: line }));
    const textarea = document.createElement("textarea");
    textarea.dataset.tallField = "textarea";
    textarea.value = lines.join("\n");
    textarea.style.cssText = `display:block;box-sizing:border-box;width:100%;height:${80 * 24 + 16}px;padding:8px;border:0;margin:0;resize:none;overflow:hidden;font:16px/24px sans-serif;color:inherit;background:none`;
    const area = block("position:fixed;inset:0;z-index:2147483000;overflow-y:auto;background:#111;color:#eee");
    area.dataset.tallFieldArea = "";
    area.append(block("height:400px"), editable, block("height:400px"), textarea, block("height:400px"));
    document.body.append(area);
  });
  // The caret goes in line 70: that line's own block in the contenteditable, the textarea's 70th line.
  const measure = (kind: string) =>
    page.evaluate((kind) => {
      const area = document.querySelector<HTMLElement>("[data-tall-field-area]")!;
      const field = document.querySelector<HTMLElement>(`[data-tall-field="${kind}"]`)!;
      const box = field.getBoundingClientRect();
      const lineTop = field.children[69]?.getBoundingClientRect().top ?? box.top + 8 + 69 * 24 - field.scrollTop;
      const top = window.visualViewport!.offsetTop;
      return {
        scrollTop: area.scrollTop,
        fieldTop: box.top,
        lineTop,
        lineBottom: lineTop + 24,
        visibleTop: top,
        visibleBottom: top + window.visualViewport!.height,
      };
    }, kind);
  const html = page.locator("html");
  const frames = () =>
    page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  const proof: Record<string, unknown> = {};
  for (const kind of ["editable", "textarea"]) {
    // The caret line below the room the keyboard leaves, inside it, and above it (iOS pans the page up).
    for (const caretY of [300, 150, 40]) {
      await viewport(page, 390);
      await expect(html).not.toHaveAttribute("data-mari-software-keyboard-open");
      await page.evaluate(
        ({ kind, caretY }) => {
          const area = document.querySelector<HTMLElement>("[data-tall-field-area]")!;
          const field = document.querySelector<HTMLElement>(`[data-tall-field="${kind}"]`)!;
          const line = field.children[69];
          field.focus({ preventScroll: true });
          if (field instanceof HTMLTextAreaElement) {
            const caret = field.value.indexOf("Line 70") + 3;
            field.setSelectionRange(caret, caret);
          } else {
            getSelection()!.collapse(line!.firstChild, 3);
          }
          area.scrollTop +=
            (line?.getBoundingClientRect().top ?? field.getBoundingClientRect().top + 8 + 69 * 24) - caretY;
        },
        { kind, caretY },
      );
      await frames();
      const before = await measure(kind);
      expect(before.lineTop).toBeCloseTo(caretY, 0);
      await viewport(page, 140, 110);
      await expect(html).toHaveAttribute("data-mari-software-keyboard-open", "");
      // The page reveals the focused field over the two frames after the keyboard opens.
      await frames();
      const after = await measure(kind);
      proof[`${kind}, caret at ${caretY}`] = { before, after };
      const top = after.visibleTop + 8;
      const bottom = after.visibleBottom - 8;
      const needed = before.lineTop < top ? top - before.lineTop : Math.max(0, before.lineBottom - bottom);
      const where = `${kind}, caret line at ${caretY} px: ${JSON.stringify({ before, after })}`;
      expect(after.lineTop >= after.visibleTop && after.lineBottom <= after.visibleBottom, where).toBe(true);
      expect(after.fieldTop, `the first lines stay out of view, ${where}`).toBeLessThan(after.visibleTop);
      if (needed === 0) expect(after.scrollTop, `a caret line that shows stays put, ${where}`).toBe(before.scrollTop);
      // The hook reveals the caret's own box, which sits up to (24 px - the font's content height) / 2 inside its
      // line, plus rounding, so the amount depends on the runner's sans-serif font.
      else expect(Math.abs(Math.abs(after.scrollTop - before.scrollTop) - needed), where).toBeLessThanOrEqual(6);
    }
  }
  const file = info.outputPath("tall-field-caret.json");
  writeFileSync(file, JSON.stringify(proof, null, 2));
  await info.attach("tall-field-caret", { path: file, contentType: "application/json" });
});
