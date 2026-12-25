import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { acquireMariThreadLock, releaseMariThreadLock } from "./mari-thread-lock.js";
import { isolateSyncedUISettings, seedUIState } from "./ui-state-fixture.js";

const APP_VERSION = (
  JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { version: string }
).version;

/** A package install that waits on the user's answer, as her status poll reports it. */
const waitingInstall = (id: string) => ({
  kind: "dependency_install",
  id,
  sessionId: "e2e",
  packageName: "nanoid",
  version: "5.1.11",
  target: "server",
  dependencyType: "dependency",
  integrity: "sha512-e2e",
  tarballUrl: "https://registry.npmjs.org/nanoid/-/nanoid-5.1.11.tgz",
  directDependencies: [],
  reason: "Generate stable local IDs.",
  requestedAt: new Date().toISOString(),
  expiresAt: new Date(Date.now() + 600_000).toISOString(),
});

/**
 * A long Professor Mari chat opened slowly: every 2 Hz accent tick restarted the color fades of each
 * copy / edit / delete button in her transcript (~600 transitions per tick), and every older turn was
 * styled and laid out even off screen. With the RGB accent on, her idle transcript now starts no
 * transitions on those buttons, and older turns off screen are skipped by the browser.
 *
 * #9340: typing in her composer re-rendered the whole transcript on every keystroke, and each turn with a
 * change receipt re-parsed its reply and put new copy buttons on its code blocks. Typing now leaves the
 * transcript alone.
 *
 * #10139: her window still stuttered on a phone. Each turn ran its own one-minute clock; the Copy strips of the
 * code blocks were fitted one block at a time, a style and layout pass each; every status poll re-rendered every
 * row; and each keystroke still re-rendered the step lists of every turn through her window's presence context.
 */
test.beforeEach(async ({ request }) => {
  await acquireMariThreadLock();
  const existing = (await (await request.get("/api/chats/internal/professor-mari/chats")).json()) as Array<{
    id: string;
  }>;
  await Promise.all(
    existing.map((chat) =>
      request.delete(`/api/chats/internal/professor-mari/chats/${chat.id}`).catch(() => undefined),
    ),
  );
});

test.afterEach(() => {
  releaseMariThreadLock();
});

test("a long Mari chat stays light under the RGB accent and while you type", async ({ page, request }, testInfo) => {
  test.skip(!testInfo.project.name.includes("desktop"), "The browser work is the same on mobile.");
  test.setTimeout(90_000);

  const restart = await request.post("/api/chats/internal/professor-mari/restart?name=Long%20thread");
  expect(restart.ok(), await restart.text()).toBeTruthy();
  const chatId = ((await restart.json()) as { id: string }).id;
  // A failed run in an earlier spec leaves the server's last error, which shows her "broken" in every chat and
  // keeps typing below from turning her to "composing". An earlier spec can also end while its run still goes on
  // (mari-composer-stack's live run line), and that run fails later, in the middle of this test. The thread lock keeps
  // every other Mari spec out, so a run still going is a leftover: stop it, clear the error, and let it end first.
  const reset = await request.post("/api/professor-mari/workspace/reset", { data: {} });
  expect(reset.ok(), await reset.text()).toBeTruthy();
  type Status = { latestRun?: { outcome: string } | null };
  const status = async () => (await (await request.get("/api/professor-mari/workspace/status")).json()) as Status;
  await expect.poll(async () => (await status()).latestRun?.outcome).not.toBe("running");
  try {
    const turns = 30;
    const t0 = Date.parse("2026-09-01T10:00:00Z");
    for (let i = 0; i < turns; i += 1) {
      const at = t0 + i * 60_000;
      // Every third turn changed a character and shows code, like most of her real work.
      const changed = i % 3 === 0;
      const text = changed ? `Done with step ${i}.\n\n\`\`\`json\n{ "step": ${i} }\n\`\`\`` : `Done with step ${i}.`;
      const user = await request.post(`/api/chats/${chatId}/messages`, {
        data: {
          role: "user",
          content: `Improve character ${i}.`,
          characterId: null,
          createdAt: new Date(at).toISOString(),
        },
      });
      expect(user.ok(), await user.text()).toBeTruthy();
      const reply = await request.post(`/api/chats/${chatId}/messages`, {
        data: {
          role: "assistant",
          content: text,
          characterId: "professor-mari",
          extra: {
            ...(changed
              ? {
                  mariWorkspaceActionResults: [
                    {
                      status: "updated",
                      resource: { kind: "character", id: `c${i}`, label: `Character ${i}` },
                      changedFields: ["description"],
                      summary: "Updated the description",
                      changes: [{ field: "description", kind: "text", before: "old", after: "new" }],
                    },
                  ],
                }
              : {}),
            // Two steps, as most of her turns have: her step lists are what re-rendered on each key (#10139).
            mariWorkspaceTimeline: [
              {
                type: "tool",
                tool: {
                  id: `t${i}`,
                  name: "app_data",
                  status: "done",
                  input: { action: "character.list" },
                  output: "ok",
                },
              },
              {
                type: "tool",
                tool: {
                  id: `t${i}b`,
                  name: "app_data",
                  status: "done",
                  input: { action: "character.get", id: `c${i}` },
                  output: "ok",
                },
              },
              { type: "text", content: text },
            ],
          },
          createdAt: new Date(at + 30_000).toISOString(),
        },
      });
      expect(reply.ok(), await reply.text()).toBeTruthy();
    }

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.addInitScript((v) => localStorage.setItem("marinara:whats-new:seen-version", v), APP_VERSION);
    await isolateSyncedUISettings(page);
    await seedUIState(page, {
      hasCompletedOnboarding: true,
      rightPanelOpen: false,
      sidebarOpen: false,
      appAccentRgbMode: true,
    });
    await page.addInitScript(() => {
      const counter = { actionTransitions: 0 };
      (window as unknown as { __mariTransitions: typeof counter }).__mariTransitions = counter;
      addEventListener(
        "transitionrun",
        (event) => {
          if ((event.target as Element).closest?.(".mari-message-action")) counter.actionTransitions += 1;
        },
        true,
      );

      // #10139: the one-minute intervals alive now.
      const setInterval = window.setInterval.bind(window);
      const clearInterval = window.clearInterval.bind(window);
      const minuteClocks = new Set<number>();
      window.setInterval = ((handler: TimerHandler, timeout?: number, ...args: unknown[]) => {
        const id = setInterval(handler, timeout, ...args);
        if (timeout === 60_000) minuteClocks.add(id);
        return id;
      }) as typeof window.setInterval;
      window.clearInterval = ((id?: number) => {
        if (id !== undefined) minuteClocks.delete(id);
        clearInterval(id);
      }) as typeof window.clearInterval;

      // #10139: each padding read of a code block ("r") and each write of a Copy strip's fit ("w"), in order.
      const fits: string[] = [];
      const getComputedStyle = window.getComputedStyle.bind(window);
      window.getComputedStyle = ((element: Element, pseudo?: string | null) => {
        if (element.matches?.("pre.mari-md-codeblock")) fits.push("r");
        return getComputedStyle(element, pseudo);
      }) as typeof window.getComputedStyle;
      const setProperty = CSSStyleDeclaration.prototype.setProperty;
      CSSStyleDeclaration.prototype.setProperty = function (this: CSSStyleDeclaration, name: string, ...rest) {
        if (name.startsWith("--code-copy-pad")) fits.push("w");
        return setProperty.call(this, name, ...rest);
      } as typeof setProperty;

      // #10139: components in her turns (the keyed wrapper of each, and the active turn) that rendered while
      // `counting` is on, the way React DevTools counts them: after a commit, a component fiber that is new to its
      // tree and has the PerformedWork flag (1).
      type Fiber = {
        type: unknown;
        key: string | null;
        memoizedProps?: Record<string, unknown> | null;
        flags: number;
        child: Fiber | null;
        sibling: Fiber | null;
      };
      const renders = { counting: false, transcript: 0 };
      const previousByRoot = new WeakMap<object, WeakSet<Fiber>>();
      Object.assign(window, {
        __mariMinuteClocks: () => minuteClocks.size,
        __mariFits: () => fits.join(""),
        __mariRenders: renders,
        __REACT_DEVTOOLS_GLOBAL_HOOK__: {
          renderers: new Map(),
          supportsFiber: true,
          inject: () => 1,
          onCommitFiberUnmount: () => {},
          onCommitFiberRoot: (_id: number, root: { current: Fiber }) => {
            const previous = previousByRoot.get(root) ?? new WeakSet<Fiber>();
            const seen = new WeakSet<Fiber>();
            // 0 outside her transcript, 1 inside it, 2 inside one of her turns.
            const pending: Array<[Fiber, number]> = [[root.current, 0]];
            while (pending.length > 0) {
              const [fiber, level] = pending.pop()!;
              const component = fiber.memoizedProps?.["data-component"];
              const host = typeof fiber.type === "string";
              const within =
                level === 0 && component === "HomeProfessorMariChat.Transcript"
                  ? 1
                  : level === 1 && host && (fiber.key !== null || component === "HomeProfessorMariChat.ActiveTurn")
                    ? 2
                    : level;
              if (
                within === 2 &&
                (typeof fiber.type === "function" || (typeof fiber.type === "object" && fiber.type))
              ) {
                seen.add(fiber);
                if (renders.counting && !previous.has(fiber) && (fiber.flags & 1) === 1) renders.transcript += 1;
              }
              if (fiber.child) pending.push([fiber.child, within]);
              if (fiber.sibling) pending.push([fiber.sibling, level]);
            }
            previousByRoot.set(root, seen);
          },
        },
      });
    });
    await page.goto("/");
    await page
      .locator("main")
      .first()
      .click({ position: { x: 5, y: 5 } });
    type Probe = {
      __mariMinuteClocks: () => number;
      __mariFits: () => string;
      __mariRenders: { counting: boolean; transcript: number };
    };
    // A presence clock (use-presence-clock) starts as Home mounts, so count from there.
    await expect(page.locator('[data-component="HomeBrowserHub"]').first()).toBeVisible();
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0))));
    const minuteClocksBefore = await page.evaluate(() => (window as unknown as Probe).__mariMinuteClocks());
    await page.keyboard.press("Control+j");
    const mariPane = page.locator('[data-component="GlobalOmnibar.Mari"]');
    await expect(mariPane.getByText(`Done with step ${turns - 1}.`).last()).toBeVisible({ timeout: 20_000 });
    // #10139: one clock ticks for the whole app; her turns, header and sprites start none of their own.
    expect(await page.evaluate(() => (window as unknown as Probe).__mariMinuteClocks())).toBe(minuteClocksBefore);

    // The accent pauses while you type in her composer; reading the chat (focus elsewhere) resumes it,
    // so the check below is not vacuous.
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await expect(page.locator("html")).toHaveAttribute("data-marinara-accent-animation", /.+/);
    await expect.poll(() => mariPane.locator(".mari-message-action").count()).toBeGreaterThan(20);

    // Older turns: the browser skips the ones off screen (the first one is far above the fold).
    const firstPastTurn = mariPane.locator(".mari-transcript-past-turn").first();
    expect(await firstPastTurn.evaluate((element) => getComputedStyle(element).contentVisibility)).toBe("auto");
    // checkVisibility reports a skipped subtree on the row's content, not on the row itself.
    await expect
      .poll(() =>
        firstPastTurn.evaluate((element) =>
          element.firstElementChild?.checkVisibility({ contentVisibilityAuto: true }),
        ),
      )
      .toBe(false);

    // Three accent ticks while she sits idle: no color fade restarts on her message buttons.
    await page.evaluate(() => {
      (window as unknown as { __mariTransitions: { actionTransitions: number } }).__mariTransitions.actionTransitions =
        0;
    });
    await page.waitForTimeout(1_600);
    expect(
      await page.evaluate(
        () =>
          (window as unknown as { __mariTransitions: { actionTransitions: number } }).__mariTransitions
            .actionTransitions,
      ),
    ).toBe(0);

    // #9340: twenty keystrokes in her composer put no new copy buttons on the transcript's code blocks (a turn
    // that re-renders replaces them) and change nothing else in it. The first one, outside the count, starts
    // her "composing" state.
    const transcript = mariPane.locator('[data-component="HomeProfessorMariChat.Transcript"]');
    await expect.poll(() => transcript.locator(".docs-copy-button").count()).toBeGreaterThan(5);
    // #10139: the Copy strips are fitted to their blocks' padding, every read before any write, so opening costs
    // one style and layout pass for all of them, not one per block ("rw" per block before). A block is fitted when
    // it is first laid out: the older turns, skipped until they near the view, when they get there (checked below).
    const fittedDocks = () =>
      transcript
        .locator(".docs-copy-dock")
        .evaluateAll(
          (docks) => docks.filter((dock) => /px$/.test(dock.style.getPropertyValue("--code-copy-pad"))).length,
        );
    await expect.poll(fittedDocks).toBeGreaterThan(0);
    expect(
      (await page.evaluate(() => (window as unknown as Probe).__mariFits())).split("wr").length - 1,
    ).toBeLessThanOrEqual(2);

    // #10139: a status poll that reads nothing new re-renders none of her turns. Showing the page polls at once.
    await page.evaluate(() => ((window as unknown as Probe).__mariRenders.counting = true));
    const polled = page.waitForResponse(
      (response) =>
        response.url().includes("/api/professor-mari/workspace/status?") && response.url().includes("chatId="),
    );
    await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await polled;
    await page.evaluate(() => new Promise((resolve) => setTimeout(() => requestAnimationFrame(resolve), 100)));
    expect(await page.evaluate(() => (window as unknown as Probe).__mariRenders.transcript)).toBe(0);
    // #10139: nor does focusing her composer, which re-renders the omnibar around her: a new close handler from it
    // reached every row.
    const composer = mariPane.locator("textarea:visible").first();
    await composer.click();
    await expect(composer).toBeFocused();
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    expect(await page.evaluate(() => (window as unknown as Probe).__mariRenders.transcript)).toBe(0);
    await page.evaluate(() => ((window as unknown as Probe).__mariRenders.counting = false));
    await page.keyboard.type("x");
    await expect(transcript).toHaveAttribute("data-mari-state", "composing");
    await page.evaluate(() =>
      Object.assign((window as unknown as Probe).__mariRenders, { counting: true, transcript: 0 }),
    );
    await transcript.evaluate((element) => {
      const record = { mutations: 0, copyButtons: 0 };
      (window as unknown as { __mariTyping: typeof record }).__mariTyping = record;
      new MutationObserver((list) => {
        for (const mutation of list) {
          record.mutations += 1;
          for (const node of [...mutation.addedNodes, ...mutation.removedNodes])
            if ((node as Element).classList?.contains("docs-copy-dock")) record.copyButtons += 1;
        }
      }).observe(element, { subtree: true, childList: true, attributes: true, characterData: true });
    });
    await page.keyboard.type("abcdefghijklmnopqrst", { delay: 20 });
    await expect(composer).toHaveValue("xabcdefghijklmnopqrst");
    // Two frames, so a late commit or resize would be counted.
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    expect(
      await page.evaluate(() => (window as unknown as { __mariTyping: Record<string, number> }).__mariTyping),
    ).toEqual({ mutations: 0, copyButtons: 0 });
    // #10139: nor do her turns render again (the step lists of every turn did, on each key).
    expect(await page.evaluate(() => (window as unknown as Probe).__mariRenders.transcript)).toBe(0);

    // #10139: the oldest code block is fitted once it is scrolled to.
    const oldestDock = transcript.locator(".docs-copy-dock").first();
    await oldestDock.evaluate((dock) => dock.parentElement!.scrollIntoView({ block: "center" }));
    await expect
      .poll(() => oldestDock.evaluate((dock) => dock.style.getPropertyValue("--code-copy-pad")))
      .toMatch(/px$/);

    // The render counts of 0 above measure something: a poll that does read news (a review) re-renders her turns.
    await page.route("**/api/professor-mari/workspace/status?*", async (route) => {
      const response = await route.fetch();
      await route.fulfill({
        response,
        json: { ...(await response.json()), pendingApprovals: [waitingInstall("e2e-news")] },
      });
    });
    await page.evaluate(() =>
      Object.assign((window as unknown as Probe).__mariRenders, { counting: true, transcript: 0 }),
    );
    await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await expect
      .poll(() => page.evaluate(() => (window as unknown as Probe).__mariRenders.transcript))
      .toBeGreaterThan(0);
  } finally {
    // Her window polls until the page closes: a poll answered then would fail the test from the route above.
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await request.delete(`/api/chats/internal/professor-mari/chats/${chatId}`).catch(() => undefined);
  }
});

test("a change that waits on you is brought into view in a chat you switched to", async ({
  page,
  request,
}, testInfo) => {
  test.skip(!testInfo.project.name.includes("desktop"), "The status handling is the same on mobile.");
  test.setTimeout(120_000);
  // #10139: an idle status poll keeps the status object it has. The first poll after a chat switch must still give
  // the review list a new identity, or the switched-to chat's first waiting review is read as one it already had.
  const chats: string[] = [];
  try {
    for (const name of ["Other thread", "First thread"]) {
      const restart = await request.post(`/api/chats/internal/professor-mari/restart?name=${encodeURIComponent(name)}`);
      expect(restart.ok(), await restart.text()).toBeTruthy();
      const id = ((await restart.json()) as { id: string }).id;
      chats.push(id);
      for (const role of ["user", "assistant"] as const) {
        const message = await request.post(`/api/chats/${id}/messages`, {
          data: {
            role,
            content: role === "user" ? `Hello, ${name}.` : `Answer in ${name}.`,
            characterId: role === "assistant" ? "professor-mari" : null,
          },
        });
        expect(message.ok(), await message.text()).toBeTruthy();
      }
    }
    const otherId = chats[0];
    let pendingApprovals: unknown[] = [];
    let topBarApprovals: unknown[] | null = null;
    let latestRun: unknown = null;
    let topBarAnswers = Promise.resolve();
    await page.route("**/api/professor-mari/workspace/status*", async (route) => {
      const response = await route.fetch();
      // The top bar reads her status without a chat: whether she works, and what Search says waits on you.
      const topBar = !new URL(route.request().url()).search;
      if (topBar) await topBarAnswers;
      const approvals = topBar ? (topBarApprovals ?? pendingApprovals) : pendingApprovals;
      await route.fulfill({
        response,
        json: { ...(await response.json()), pendingApprovals: approvals, latestRun },
      });
    });

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.addInitScript((v) => localStorage.setItem("marinara:whats-new:seen-version", v), APP_VERSION);
    await isolateSyncedUISettings(page);
    await seedUIState(page, { hasCompletedOnboarding: true, rightPanelOpen: false, sidebarOpen: false });
    await page.goto("/");
    await page
      .locator("main")
      .first()
      .click({ position: { x: 5, y: 5 } });
    await page.keyboard.press("Control+j");
    const mariPane = page.locator('[data-component="GlobalOmnibar.Mari"]');
    await expect(mariPane.getByText("Answer in First thread.")).toBeVisible({ timeout: 20_000 });

    // The other chat has no reviews either, so its status equals the first chat's.
    const switched = page.waitForResponse(
      (response) =>
        response.url().includes("/api/professor-mari/workspace/status?") &&
        response.url().includes(`chatId=${otherId}`),
    );
    await page.locator('[data-component="GlobalOmnibar"]').getByRole("tab", { name: "Chats", exact: true }).click();
    await mariPane.locator(`[data-professor-mari-chat-id="${otherId}"] button`).first().click();
    await expect(mariPane.getByText("Answer in Other thread.")).toBeVisible();
    await switched;

    // A package install that waits on you arrives with a later poll: focus moves into its card.
    pendingApprovals = [waitingInstall("e2e-switch-review")];
    await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    const card = page.locator("#mari-workspace-review-e2e-switch-review");
    await expect(card).toBeVisible();
    const focusInCard = () => card.evaluate((element) => element.contains(document.activeElement));
    await expect.poll(focusInCard).toBe(true);

    // #11482: a card that arrives leaves the focus in her field (device-core.bed.ts). Opened by hand, from Search here,
    // it takes the focus, though her field got it as her window came back.
    await page.keyboard.press("Control+k");
    const omnibar = page.locator('[data-component="GlobalOmnibar"]');
    await omnibar.getByText("Professor Mari is waiting for your review.").click();
    await expect.poll(focusInCard).toBe(true);

    // The card asked for takes it, not a newer one. While she works her cards are hidden, so the one opened from
    // Changes is not there yet, and a newer one comes up with it when she is done, after the jump's three seconds too.
    // Asked for and gone by then (answered elsewhere): the newer one has its turn.
    const firstButton = (id: string) => page.locator(`#mari-workspace-review-${id}`).getByRole("button").first();
    for (const gone of [false, true]) {
      latestRun = { id: "e2e-run", chatId: otherId, startedAt: Date.now(), finishedAt: null, outcome: "running" };
      await expect(card).toBeHidden({ timeout: 20_000 });
      let endRun = () => {};
      topBarAnswers = new Promise((resolve) => (endRun = resolve));
      await page.waitForRequest((sent) => sent.url().endsWith("/api/professor-mari/workspace/status"));
      latestRun = null;
      await omnibar.getByRole("tab", { name: /^Changes/ }).click();
      await mariPane.getByRole("button", { name: "Answer in chat" }).last().click();
      const newer = gone ? "e2e-newest-review" : "e2e-newer-review";
      pendingApprovals = [...pendingApprovals.slice(gone ? 1 : 0), waitingInstall(newer)];
      await expect(async () => {
        const listed = page.waitForResponse(
          async (response) => response.url().includes("/workspace/status?") && (await response.text()).includes(newer),
          { timeout: 1_000 },
        );
        await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
        await listed;
      }).toPass({ timeout: 5_000 });
      if (!gone) await page.waitForTimeout(3_100);
      endRun();
      await expect(firstButton(newer)).toBeVisible();
      await expect(firstButton(gone ? newer : "e2e-switch-review")).toBeFocused();
      await expect(firstButton(gone ? newer : "e2e-switch-review")).toBeInViewport();
    }
    const composer = mariPane.locator(".mari-workspace-composer textarea").first();

    // Opened from Search before her window has the card: the first to come is the one asked for, unless you type first.
    // #11417: her window polls behind Search too, so it can have the card by then, for a moment or for longer than the
    // jump looks for one (3 s). The card opened still takes the focus, after her field got it with her window. Back by
    // the shortcut nobody opened a card: the jump reaches it, and her field keeps the focus.
    for (const { lateId, listedFor, back, typed } of [
      { lateId: "e2e-late" },
      { lateId: "e2e-listed", listedFor: 0 },
      { lateId: "e2e-listed-long", listedFor: 3_100 },
      { lateId: "e2e-listed-back", listedFor: 3_100, back: true },
      { lateId: "e2e-late-typing", typed: "a question" },
    ] as Array<{ lateId: string; listedFor?: number; back?: boolean; typed?: string }>) {
      const late = [waitingInstall(lateId)];
      pendingApprovals = [];
      topBarApprovals = late;
      await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
      await expect(mariPane.locator('[id^="mari-workspace-review-"]')).toHaveCount(0);
      await page.keyboard.press("Control+k");
      const waitingRow = omnibar.getByText("Professor Mari is waiting for your review.");
      await expect(waitingRow).toBeVisible();
      if (!typed) pendingApprovals = late;
      if (listedFor !== undefined) {
        const listed = page.waitForResponse(
          async (response) => response.url().includes("/workspace/status?") && (await response.text()).includes(lateId),
        );
        await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
        await listed;
        await page.waitForTimeout(listedFor);
      }
      if (back) {
        const reached = page.waitForFunction(
          (id) => !!document.querySelector(`#mari-workspace-review-${id}.mari-inline-review--jump`),
          lateId,
        );
        await page.keyboard.press("Control+j");
        await reached;
      } else await waitingRow.click();
      if (typed) await composer.fill(typed);
      pendingApprovals = late;
      const lateCard = page.locator(`#mari-workspace-review-${lateId}`);
      await expect(async () => {
        await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
        await expect(lateCard).toBeInViewport({ timeout: 1_000 });
      }).toPass({ timeout: 10_000 });
      if (typed) {
        await page.keyboard.type(" goes on");
        await expect(composer).toHaveValue(`${typed} goes on`);
      } else await expect(back ? composer : firstButton(lateId)).toBeFocused();
    }
  } finally {
    // As above: no poll's answer after the checks may fail the test.
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await Promise.all(
      chats.map((id) => request.delete(`/api/chats/internal/professor-mari/chats/${id}`).catch(() => undefined)),
    );
  }
});

test("a waiting change opened from Search takes the focus when her window had not listed it yet", async ({
  page,
  request,
}, testInfo) => {
  test.skip(!testInfo.project.name.includes("desktop"), "The status handling is the same on mobile.");
  test.setTimeout(120_000);
  // #11530: her window starts anew on a page load and each time Search closes, and the first list a chat loads was
  // read as history, so nothing asked for the card.
  const chats: string[] = [];
  try {
    for (const name of ["Other thread", "First thread"]) {
      const restart = await request.post(`/api/chats/internal/professor-mari/restart?name=${encodeURIComponent(name)}`);
      expect(restart.ok(), await restart.text()).toBeTruthy();
      const { id } = (await restart.json()) as { id: string };
      chats.push(id);
      for (const role of ["user", "assistant"] as const) {
        const message = await request.post(`/api/chats/${id}/messages`, {
          data: { role, content: `${role} in ${name}.`, characterId: role === "assistant" ? "professor-mari" : null },
        });
        expect(message.ok(), await message.text()).toBeTruthy();
      }
    }
    const [otherId, firstId] = chats;
    let waiting = [waitingInstall("e2e-first-open")];
    const elsewhere = [{ ...waitingInstall("e2e-elsewhere"), requestedAt: new Date(Date.now() + 1_000).toISOString() }];
    let listing = Promise.resolve();
    await page.route("**/api/professor-mari/workspace/status*", async (route) => {
      // Asked without a chat (the top bar, and her window until it knows its chat), the server lists every chat's.
      const chat = new URL(route.request().url()).searchParams.get("chatId");
      if (chat) await listing;
      const response = await route.fetch();
      const pendingApprovals = chat === firstId ? waiting : chat === otherId ? elsewhere : [...waiting, ...elsewhere];
      await route.fulfill({ response, json: { ...(await response.json()), pendingApprovals } });
    });
    let routing: Promise<unknown> = Promise.resolve();
    await page.route(/\/api\/chats\/internal\/professor-mari(\?|$)/, async (route) => {
      await routing;
      await route.continue();
    });

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.addInitScript((v) => localStorage.setItem("marinara:whats-new:seen-version", v), APP_VERSION);
    await isolateSyncedUISettings(page);
    await seedUIState(page, { hasCompletedOnboarding: true, rightPanelOpen: false, sidebarOpen: false });
    const omnibar = page.locator('[data-component="GlobalOmnibar"]');
    const composer = page.locator('[data-component="GlobalOmnibar.Mari"] .mari-workspace-composer textarea').first();
    const card = page.locator("#mari-workspace-review-e2e-first-open");
    const waitingRow = omnibar.getByText("Professor Mari is waiting for your review.");
    const close = async () => {
      await omnibar.getByRole("button", { name: "Close", exact: true }).first().click();
      await expect(omnibar).toHaveCount(0);
    };

    // A page load. The list of every chat comes first here, with a newer change of the other chat: not the one to
    // look for.
    await page.goto("/");
    await page
      .locator("main")
      .first()
      .click({ position: { x: 5, y: 5 } });
    await page.keyboard.press("Control+k");
    let chatKnown = () => {};
    routing = new Promise<void>((resolve) => (chatKnown = resolve));
    const everyChat = page.waitForResponse((response) => response.url().endsWith("/workspace/status"));
    await waitingRow.click();
    await everyChat;
    chatKnown();
    await expect(card.getByRole("button").first()).toBeFocused();
    await expect(card).toBeInViewport();

    // Closed and opened again, with her thread kept from before.
    await close();
    await page.keyboard.press("Control+k");
    await waitingRow.click();
    await expect(card.getByRole("button").first()).toBeFocused();

    // Nobody asked for the card: opened with the shortcut, her field keeps the focus.
    await close();
    await page.keyboard.press("Control+j");
    await expect(card).toBeVisible();
    await page.keyboard.type("not asked for", { delay: 40 });
    await expect(composer).toHaveValue("not asked for");

    // Asked for, but typing when the list comes: the field keeps it too.
    await close();
    let list = () => {};
    listing = new Promise((resolve) => (list = resolve));
    await page.keyboard.press("Control+k");
    await waitingRow.click();
    await composer.fill("a question");
    list();
    await expect(card).toBeVisible();
    await page.keyboard.type(" goes on", { delay: 40 });
    await expect(composer).toHaveValue("a question goes on");

    // Search spoke of the other chat's change, so this chat has none. Opened later, that chat has only history.
    waiting = [];
    await close();
    await page.keyboard.press("Control+k");
    await waitingRow.click();
    await expect(omnibar.getByText("assistant in First thread.")).toBeVisible();
    await page.waitForTimeout(3_100);
    await omnibar.getByRole("tab", { name: "Chats", exact: true }).click();
    await omnibar.locator(`[data-professor-mari-chat-id="${otherId}"] button`).first().click();
    const otherCard = page.locator("#mari-workspace-review-e2e-elsewhere");
    await expect(otherCard).toBeVisible();
    await page.waitForTimeout(500);
    await expect(otherCard.getByRole("button").first()).not.toBeFocused();
  } finally {
    // Her window polls until the page closes: a poll answered then would fail the test from the route above.
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await Promise.all(
      chats.map((id) => request.delete(`/api/chats/internal/professor-mari/chats/${id}`).catch(() => undefined)),
    );
  }
});
