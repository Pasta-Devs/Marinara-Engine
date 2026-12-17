import { expect, test, type Page } from "@playwright/test";
import { createServer, type ServerResponse } from "node:http";
import { supportedCapabilityApi } from "../packages/shared/src/schemas/capability-package.schema.js";
import {
  engineStorageWrites,
  installPackageClient,
  packageClientPath,
  preparePackagePage,
  recordStorageWrites,
  waitForPackageClient,
} from "./host-package-fixture.js";
import { seedUIState } from "./ui-state-fixture.js";

const PACKAGE_ID = "e2e-host-namespace-package";

interface ChatSeen {
  activeChatId: string | null;
  isStreaming: boolean;
  streamingChatId: string | null;
}

/**
 * A package client built against the host namespace. At import it keeps what it found, and it follows the Engine's
 * live chat store the way a game board or Calls does, reading only.
 */
const NAMESPACE_CLIENT = `
const host = globalThis.__MARINARA_HOST__;
globalThis.__e2eHostAtImport = host ?? null;
const seen = (globalThis.__e2eChatSeen = []);
const chat = host?.stores?.chat;
if (chat) {
  const note = (state) => {
    const next = { activeChatId: state.activeChatId, isStreaming: state.isStreaming, streamingChatId: state.streamingChatId };
    const last = seen[seen.length - 1];
    if (!last || Object.keys(next).some((key) => last[key] !== next[key])) seen.push(next);
  };
  note(chat.getState());
  chat.subscribe(note);
}`;

function chatSeen(page: Page) {
  return page.evaluate(() => (globalThis as { __e2eChatSeen?: ChatSeen[] }).__e2eChatSeen ?? []);
}

async function openPackagePage(page: Page, state: Parameters<typeof seedUIState>[1] = {}) {
  await preparePackagePage(page);
  await seedUIState(page, { hasCompletedOnboarding: true, ...state });
  await recordStorageWrites(page);
  await installPackageClient(page, PACKAGE_ID, NAMESPACE_CLIENT);
}

test.describe("The host namespace agent packages use", () => {
  test.beforeEach(({}, testInfo) => {
    test.skip(!testInfo.project.name.includes("desktop"), "One browser proves the shared client namespace.");
  });

  test("keeps the installed-package Zod 3 API while Engine validators use native Zod 4", async ({ page }) => {
    await openPackagePage(page);
    await page.goto("/");
    await waitForPackageClient(page);
    const legacy = await page.evaluate(() => {
      // Probe the runtime ABI rather than assuming the Engine's compile-time Zod version.
      const z = (globalThis as any).__MARINARA_HOST__.modules.zod.z;
      const invalid = z.string().safeParse(1);
      return {
        record: z.record(z.number()).parse({ gold: 3 }),
        sparse: z
          .object({ name: z.string().default("fallback") })
          .partial()
          .parse({}),
        deepPartial: typeof z.object({ nested: z.object({ value: z.string() }) }).deepPartial,
        errorAlias: invalid.error.errors === invalid.error.issues,
      };
    });
    expect(legacy).toEqual({ record: { gold: 3 }, sparse: {}, deepPartial: "function", errorAlias: true });
  });

  test("is complete, live and read-only before a package client loads", async ({ page }) => {
    await openPackagePage(page);
    await page.goto("/");
    await waitForPackageClient(page);

    const found = await page.evaluate(async () => {
      type HostNamespace = {
        version: number;
        capabilityApi: { major: number; minor: number };
        stores: Record<string, unknown>;
        services: {
          tts: Record<string, unknown>;
          dialogs: Record<string, unknown>;
          audio: Record<string, unknown>;
          imageDownloads: Record<string, unknown>;
        };
        modules: Record<string, Record<string, unknown>>;
        queryClient: { getQueryCache(): { getAll(): unknown[] } };
        components: { Modal: unknown };
        data: { emojiCatalog: Record<string, unknown> };
        api: Record<string, unknown> & { api: Record<string, unknown> };
      };
      const load = <T>(path: string) => import(path as string) as Promise<T>;
      const host = (globalThis as { __MARINARA_HOST__?: HostNamespace }).__MARINARA_HOST__!;
      const [ui, chat, agent, sidecar, dialog, gallery, encounter, gameState, backfill] = await Promise.all(
        [
          "ui.store.ts",
          "chat.store.ts",
          "agent.store.ts",
          "sidecar.store.ts",
          "dialog.store.ts",
          "gallery.store.ts",
          "encounter.store.ts",
          "game-state.store.ts",
          "backfill.store.ts",
        ].map((file) => load<Record<string, unknown>>(`/src/stores/${file}`)),
      );
      const [queryClientModule, tts, dialogs, api, emojiCatalog, modal, audio, imageDownloads] = await Promise.all([
        load<{ queryClient: unknown }>("/src/lib/query-client.ts"),
        load<Record<string, unknown>>("/src/lib/tts-service.ts"),
        load<Record<string, unknown>>("/src/lib/app-dialogs.ts"),
        load<Record<string, unknown>>("/src/lib/api-client.ts"),
        load<Record<string, unknown>>("/src/lib/emoji-catalog.generated.ts"),
        load<{ Modal: unknown }>("/src/components/ui/Modal.tsx"),
        load<Record<string, unknown>>("/src/lib/audio-service.ts"),
        load<Record<string, unknown>>("/src/lib/file-download.ts"),
      ]);
      const descriptor = Object.getOwnPropertyDescriptor(globalThis, "__MARINARA_HOST__");
      try {
        (globalThis as { __MARINARA_HOST__?: unknown }).__MARINARA_HOST__ = { version: 2 };
      } catch {
        // A non-writable property throws here in strict code; either way it must keep the Engine's namespace.
      }
      const sample = (specifier: string, name: string) => typeof host.modules[specifier]?.[name];
      // Same names, and every value the Engine's own except the one the namespace wraps.
      const sameExcept = (copy: Record<string, unknown>, source: Record<string, unknown>, wrapped: string) =>
        Object.keys(copy).sort().join() === Object.keys(source).sort().join() &&
        Object.keys(source).every((name) => name === wrapped || copy[name] === source[name]);
      const engineApi = api.api as Record<string, unknown>;
      return {
        definedAtImport: (globalThis as { __e2eHostAtImport?: unknown }).__e2eHostAtImport === host,
        version: host.version,
        capabilityApi: { ...host.capabilityApi },
        members: Object.keys(host),
        storeNames: Object.keys(host.stores),
        moduleSpecifiers: Object.keys(host.modules),
        liveStores: {
          ui: host.stores.ui === ui!.useUIStore,
          chat: host.stores.chat === chat!.useChatStore,
          agent: host.stores.agent === agent!.useAgentStore,
          sidecar: host.stores.sidecar === sidecar!.useSidecarStore,
          dialog: host.stores.dialog === dialog!.useDialogStore,
          gallery: host.stores.gallery === gallery!.useGalleryStore,
          encounter: host.stores.encounter === encounter!.useEncounterStore,
          gameState: host.stores.gameState === gameState!.useGameStateStore,
          backfill: host.stores.backfill === backfill!.useRollingBackfillStore,
        },
        hostModules: {
          tts: host.services.tts.ttsService === tts.ttsService,
          dialogs: host.services.dialogs.showConfirmDialog === dialogs.showConfirmDialog,
          audio:
            host.services.audio.createPlayer === audio.createPlayer &&
            host.services.audio.selectDefaultMusic === audio.selectDefaultMusic,
          imageDownloads:
            Object.keys(host.services.imageDownloads).length === 4 &&
            ["downloadUrlToDevice", "prepareImageSave", "savePreparedImageToDevice", "shouldUseIosImageShare"].every(
              (name) => host.services.imageDownloads[name] === imageDownloads[name],
            ),
          // `api.post` also refreshes a chat's messages after a turn-game move or resign saves a result.
          api:
            sameExcept(host.api, api, "api") &&
            sameExcept(host.api.api, engineApi, "post") &&
            typeof host.api.api.post === "function" &&
            host.api.api.post !== engineApi.post,
          emojiCatalog: host.data.emojiCatalog.EMOJI_CATEGORIES === emojiCatalog.EMOJI_CATEGORIES,
          Modal: host.components.Modal === modal.Modal,
        },
        appQueryClient:
          host.queryClient === queryClientModule.queryClient && host.queryClient.getQueryCache().getAll().length > 0,
        samples: {
          react: sample("react", "useState"),
          "react/jsx-runtime": sample("react/jsx-runtime", "jsx"),
          "react-dom": sample("react-dom", "createPortal"),
          "react-dom/client": sample("react-dom/client", "createRoot"),
          "@tanstack/react-query": sample("@tanstack/react-query", "QueryClientProvider"),
          zustand: sample("zustand", "create"),
          "zustand/middleware": sample("zustand/middleware", "persist"),
          sonner: sample("sonner", "toast"),
          zod: sample("zod", "z"),
          i18next: sample("i18next", "createInstance"),
          "react-i18next": sample("react-i18next", "I18nextProvider"),
          "framer-motion": sample("framer-motion", "motion"),
          "motion/react": sample("motion/react", "useScopeMotion"),
          "tailwind-merge": sample("tailwind-merge", "twMerge"),
          clsx: sample("clsx", "clsx"),
        },
        property: { writable: descriptor?.writable, configurable: descriptor?.configurable },
        unchanged: (globalThis as { __MARINARA_HOST__?: unknown }).__MARINARA_HOST__ === host,
        frozen: [
          host,
          host.stores,
          host.services,
          host.services.imageDownloads,
          host.modules,
          host.components,
          host.data,
          host.api,
          host.api.api,
        ].every(Object.isFrozen),
      };
    });

    expect(found).toEqual({
      definedAtImport: true,
      version: 1,
      capabilityApi: { ...supportedCapabilityApi },
      members: [
        "version",
        "capabilityApi",
        "stores",
        "services",
        "modules",
        "queryClient",
        "components",
        "data",
        "api",
      ],
      storeNames: ["ui", "chat", "agent", "sidecar", "dialog", "gallery", "encounter", "gameState", "backfill"],
      moduleSpecifiers: [
        "react",
        "react/jsx-runtime",
        "react-dom",
        "react-dom/client",
        "@tanstack/react-query",
        "zustand",
        "zustand/middleware",
        "sonner",
        "zod",
        "i18next",
        "react-i18next",
        "framer-motion",
        "motion/react",
        "tailwind-merge",
        "clsx",
      ],
      liveStores: {
        ui: true,
        chat: true,
        agent: true,
        sidecar: true,
        dialog: true,
        gallery: true,
        encounter: true,
        gameState: true,
        backfill: true,
      },
      hostModules: {
        tts: true,
        dialogs: true,
        audio: true,
        imageDownloads: true,
        api: true,
        emojiCatalog: true,
        Modal: true,
      },
      appQueryClient: true,
      samples: {
        react: "function",
        "react/jsx-runtime": "function",
        "react-dom": "function",
        "react-dom/client": "function",
        "@tanstack/react-query": "function",
        zustand: "function",
        "zustand/middleware": "function",
        sonner: "function",
        zod: "object",
        i18next: "function",
        "react-i18next": "function",
        "framer-motion": "function",
        "motion/react": "function",
        "tailwind-merge": "function",
        clsx: "function",
      },
      property: { writable: false, configurable: false },
      unchanged: true,
      frozen: true,
    });
  });

  test("a page element with the namespace's id does not stand in for it", async ({ page }) => {
    await openPackagePage(page);
    // Chat and card HTML keep ids, and the browser exposes an element's id on window.
    await page.route("/", async (route) => {
      const response = await route.fetch();
      const body = (await response.text()).replace("<body>", '<body><div id="__MARINARA_HOST__"></div>');
      await route.fulfill({ response, body });
    });
    await page.goto("/");
    await waitForPackageClient(page);
    const found = await page.evaluate(() => ({
      version: (globalThis as { __e2eHostAtImport?: { version?: number } | null }).__e2eHostAtImport?.version ?? null,
      element: !!document.getElementById("__MARINARA_HOST__"),
    }));
    expect(found).toEqual({ version: 1, element: true });
  });

  test("a package fetches the shared audio manifest and keeps fitting stock music", async ({ page }) => {
    await openPackagePage(page);
    const tag = "music:dialogue:slice_of_life:calm:town";
    const entry = {
      tag,
      category: "music",
      subcategory: "dialogue",
      name: "town",
      path: "music/town.mp3",
      ext: ".mp3",
    };
    const manifest = { scannedAt: "fixture", count: 1, assets: { [tag]: entry }, byCategory: { music: [entry] } };
    let fetched = 0;
    await page.route("**/api/game-assets/manifest", async (route) => {
      fetched++;
      await route.fulfill({ json: manifest });
    });
    await page.goto("/");
    await waitForPackageClient(page);
    const result = await page.evaluate(async () => {
      const host = (
        globalThis as {
          __MARINARA_HOST__?: {
            services: {
              audio: typeof import("../packages/client/src/lib/audio-service");
            };
          };
        }
      ).__MARINARA_HOST__!;
      const audio = host.services.audio;
      const manifest = await audio.getAssetManifest();
      const tag = audio.selectDefaultMusic("home", manifest);
      const player = audio.createPlayer();
      player.setVolumes({ music: 0.2, sfx: 0.3 });
      player.setMuted(true);
      player.dispose();
      player.dispose();
      return { manifest, tag, stable: audio.selectDefaultMusic("home", manifest, { currentTag: tag }) };
    });
    expect(fetched).toBeGreaterThan(0);
    expect(result).toEqual({ manifest, tag, stable: tag });
  });

  test("a package reading the chat store follows the open chat and the reply stream", async ({ page, request }) => {
    test.setTimeout(120_000);
    const suffix = Date.now().toString(36);
    const heldReplies = new Set<ServerResponse>();
    const providerServer = createServer((incoming, response) => {
      incoming.resume();
      incoming.on("end", () => {
        if (incoming.method !== "POST" || incoming.url !== "/v1/chat/completions") {
          response.writeHead(404, { "content-type": "application/json" });
          response.end(JSON.stringify({ error: "Unexpected host-namespace provider request" }));
          return;
        }
        response.writeHead(200, {
          "content-type": "text/event-stream",
          connection: "close",
          "cache-control": "no-cache",
        });
        response.write(
          `data: ${JSON.stringify({ choices: [{ index: 0, delta: { content: "Still replying" }, finish_reason: null }] })}\n\n`,
        );
        // The reply streams until the test lets it finish.
        heldReplies.add(response);
      });
    });
    await new Promise<void>((resolve) => providerServer.listen(0, "127.0.0.1", resolve));
    const finishReplies = () => {
      for (const response of heldReplies) {
        response.end(
          [
            `data: ${JSON.stringify({ choices: [{ index: 0, delta: { content: "." }, finish_reason: "stop" }] })}`,
            "data: [DONE]",
            "",
          ].join("\n\n"),
        );
      }
      heldReplies.clear();
    };

    const chatIds: string[] = [];
    let characterId = "";
    let connectionId = "";
    try {
      const address = providerServer.address();
      if (!address || typeof address === "string") throw new Error("The host-namespace provider did not bind");
      const connection = await request.post("/api/connections", {
        data: {
          name: `Host Namespace Provider ${suffix}`,
          provider: "custom",
          baseUrl: `http://127.0.0.1:${address.port}/v1`,
          apiKey: "e2e-host-namespace",
          model: "host-namespace-model",
          maxContext: 32_768,
        },
      });
      expect(connection.ok(), await connection.text()).toBeTruthy();
      connectionId = ((await connection.json()) as { id: string }).id;
      const character = await request.post("/api/characters", {
        data: { data: { name: `Namespace Reader ${suffix}`, description: "Answers in one line." } },
      });
      expect(character.ok(), await character.text()).toBeTruthy();
      characterId = ((await character.json()) as { id: string }).id;
      for (const name of ["First", "Second"]) {
        const created = await request.post("/api/chats", {
          data: {
            name: `${name} namespace chat ${suffix}`,
            mode: "conversation",
            characterIds: [characterId],
            connectionId,
          },
        });
        expect(created.ok(), await created.text()).toBeTruthy();
        const chatId = ((await created.json()) as { id: string }).id;
        chatIds.push(chatId);
        const metadata = await request.patch(`/api/chats/${chatId}/metadata`, {
          data: { conversationSetupComplete: true, enableAgents: false },
        });
        expect(metadata.ok(), await metadata.text()).toBeTruthy();
      }
      const [firstChatId, secondChatId] = chatIds as [string, string];

      await openPackagePage(page, {
        sidebarOpen: true,
        chatHelpSeenModes: ["roleplay", "conversation", "game"],
        chatSettingsMoveTipDismissed: true,
      });
      await page.addInitScript((chatId) => localStorage.setItem("marinara-active-chat-id", chatId), firstChatId);
      await page.goto("/");
      await waitForPackageClient(page);
      await expect.poll(async () => (await chatSeen(page)).at(-1)?.activeChatId).toBe(firstChatId);

      // The user opens the other chat from the sidebar; the package sees it without a reload.
      const sidebar = page.locator('[data-component="ChatSidebar"]');
      await sidebar.locator('[data-tour="chat-mode-conversation"]').click();
      await sidebar.locator(`[data-chat-id="${secondChatId}"]`).click();
      await expect.poll(async () => (await chatSeen(page)).at(-1)?.activeChatId).toBe(secondChatId);

      await page.locator('textarea[placeholder*="/ for commands"]').fill("Are you there?");
      await page.getByRole("button", { name: "Send", exact: true }).click();
      await expect
        .poll(async () => (await chatSeen(page)).at(-1))
        .toEqual({ activeChatId: secondChatId, isStreaming: true, streamingChatId: secondChatId });
      await expect.poll(() => heldReplies.size).toBe(1);
      finishReplies();
      await expect.poll(async () => (await chatSeen(page)).at(-1)?.isStreaming).toBe(false);
      await expect(page.getByText("Still replying.")).toBeVisible();

      const writes = await engineStorageWrites(page);
      // The Engine itself saved the open chat; the check below would see a package that wrote it.
      expect(
        writes.some(
          (write) => write.key === "marinara-active-chat-id" && write.caller.includes("/src/stores/chat.store.ts"),
        ),
      ).toBe(true);
      expect(writes.filter((write) => write.caller.includes(packageClientPath(PACKAGE_ID)))).toEqual([]);
    } finally {
      finishReplies();
      await Promise.allSettled(chatIds.map((chatId) => request.delete(`/api/chats/${chatId}`)));
      if (characterId) await request.delete(`/api/characters/${characterId}`).catch(() => undefined);
      if (connectionId) await request.delete(`/api/connections/${connectionId}`).catch(() => undefined);
      await new Promise<void>((resolve) => providerServer.close(() => resolve()));
    }
  });

  test("an app dialog a package opens shows above the package's own overlay", async ({ page }) => {
    await openPackagePage(page);
    await page.goto("/");
    await waitForPackageClient(page);
    // A package screen on its own layer, as World Maps (10020) and Slurp sheets (10000-10001) use.
    await page.evaluate(() => {
      const overlay = document.createElement("div");
      overlay.dataset.testid = "e2e-package-overlay";
      overlay.style.cssText = "position: fixed; inset: 0; z-index: 10020; background: rgb(0 0 0 / 0.4);";
      document.body.append(overlay);
      const host = (
        globalThis as {
          __MARINARA_HOST__?: {
            services: { dialogs: { showConfirmDialog(options: { title: string; message: string }): Promise<boolean> } };
          };
        }
      ).__MARINARA_HOST__!;
      void host.services.dialogs
        .showConfirmDialog({ title: "Package question", message: "Keep this package's change?" })
        .then((answer) => Object.assign(globalThis, { __e2eDialogAnswer: answer }));
    });

    const dialog = page.getByRole("dialog", { name: "Package question" });
    await expect(dialog).toBeVisible();
    await expect.poll(() => dialog.evaluate((element) => element.contains(document.activeElement))).toBe(true);
    expect(
      await dialog.evaluate((element) => {
        const confirm = [...element.querySelectorAll("button")].find(
          (button) => button.textContent?.trim() === "Confirm",
        );
        const box = confirm!.getBoundingClientRect();
        return element.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2));
      }),
    ).toBe(true);
    // Playwright's click also fails when the overlay would take the press.
    await dialog.getByRole("button", { name: "Confirm", exact: true }).click();
    await expect
      .poll(() => page.evaluate(() => (globalThis as { __e2eDialogAnswer?: boolean }).__e2eDialogAnswer))
      .toBe(true);
  });
});

test("legacy and opt-in Motion package roots retain separate working animation contexts", async ({ page }) => {
  await preparePackagePage(page);
  await seedUIState(page, { hasCompletedOnboarding: true });
  await installPackageClient(
    page,
    "e2e-versioned-motion",
    `
const host = globalThis.__MARINARA_HOST__;
const React = host.modules.react;
const h = React.createElement;
const modules = { legacy: host.modules["framer-motion"], modern: host.modules["motion/react"] };
globalThis.__motionSlotIdentity = {
  legacyOnly: typeof modules.legacy.observeTimeline === "function",
  modernOnly: typeof modules.modern.useScopeMotion === "function",
  noModernSubstitution: modules.legacy.useScopeMotion === undefined,
  distinctPresence: modules.legacy.PresenceContext !== modules.modern.PresenceContext,
  distinctConfig: modules.legacy.MotionConfigContext !== modules.modern.MotionConfigContext,
};
for (const [name, m] of Object.entries(modules)) {
  function Probe() {
    const config = React.useContext(m.MotionConfigContext);
    return h(m.motion.div, { "data-motion-probe": name, initial: {opacity:0}, animate:{opacity:1}, exit:{opacity:0}, transition:{duration:0.03} }, name + ":" + config.reducedMotion);
  }
  function Experience() {
    const [visible, setVisible] = React.useState(true);
    const [exits, setExits] = React.useState(0);
    const [dialog, setDialog] = React.useState(false);
    return h(m.MotionConfig, { reducedMotion: "always" },
      h("button", { "data-motion-toggle": name, onClick: () => setVisible(v => !v) }, name + " toggle"),
      h("button", { "data-motion-dialog": name, onClick: () => setDialog(true) }, name + " dialog"),
      h("output", { "data-motion-exits": name }, String(exits)),
      h(m.AnimatePresence, { onExitComplete: () => setExits(n => n+1) }, visible ? h(Probe, {key:"scene"}) : null),
      h(host.components.Modal, { open:dialog, onClose:()=>setDialog(false), title:name + " Motion dialog" }, dialog ? h(Probe) : null)
    );
  }
  customElements.define("e2e-motion-" + name, class extends HTMLElement {
    connectedCallback() { this.root = host.modules["react-dom/client"].createRoot(this); this.root.render(h(Experience)); }
    disconnectedCallback() { this.root.unmount(); }
  });
  const element = document.createElement("e2e-motion-" + name);
  Object.assign(element.style, {position:"fixed",bottom:name === "legacy" ? "100px" : "200px",left:"10px",zIndex:"9999",background:"var(--background)",color:"var(--foreground)",padding:"12px"});
  document.body.append(element);
}
`,
  );
  await page.goto("/");
  await waitForPackageClient(page);
  expect(await page.evaluate(() => (globalThis as { __motionSlotIdentity?: unknown }).__motionSlotIdentity)).toEqual({
    legacyOnly: true,
    modernOnly: true,
    noModernSubstitution: true,
    distinctPresence: true,
    distinctConfig: true,
  });
  for (const name of ["legacy", "modern"]) {
    const probe = page.locator(`[data-motion-probe="${name}"]`);
    await expect(probe).toHaveText(`${name}:always`);
    await page.locator(`[data-motion-toggle="${name}"]`).click();
    await expect(probe).toHaveCount(0);
    await expect(page.locator(`[data-motion-exits="${name}"]`)).toHaveText("1");
    await page.locator(`[data-motion-toggle="${name}"]`).click();
    await expect(probe).toHaveText(`${name}:always`);
    await page.locator(`[data-motion-dialog="${name}"]`).click();
    const dialog = page.getByRole("dialog", { name: `${name} Motion dialog` });
    await expect(dialog).toBeVisible();
    await expect(dialog.locator(`[data-motion-probe="${name}"]`)).toHaveText(`${name}:always`);
    // Escape from this fixture's own element counts as a browser extension's (a custom element under <body>),
    // so press it once the dialog has taken focus, as Modal does a frame after opening.
    await expect(dialog.getByRole("button", { name: `Close ${name} Motion dialog`, exact: true })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
  }
});

test("the host's underline Tabs scroll only their own row to the selected tab", async ({ page }) => {
  // A package sheet that scrolls, with its tab bar below the fold, as Slurp's profile bar sits under the banner on a
  // phone (Marinara-Agents#2740): bringing the selected tab into the row must not pull the sheet down to the bar.
  await preparePackagePage(page);
  await seedUIState(page, { hasCompletedOnboarding: true });
  await installPackageClient(
    page,
    "e2e-host-tabs",
    `
const host = globalThis.__MARINARA_HOST__;
const React = host.modules.react;
const h = React.createElement;
const items = Array.from({ length: 12 }, (_, index) => ({ id: "tab-" + index, label: "Section " + index }));
let root = null;
globalThis.__e2eMountTabs = (dir, scale) => {
  root?.unmount();
  document.querySelector("[data-testid=e2e-tabs-sheet]")?.remove();
  const sheet = document.createElement("div");
  sheet.dataset.testid = "e2e-tabs-sheet";
  sheet.dir = dir;
  sheet.style.cssText = "position:fixed;inset:0;z-index:9999;overflow-y:auto;background:var(--card)";
  document.body.append(sheet);
  function Sheet() {
    const [value, setValue] = React.useState(items[items.length - 1].id);
    globalThis.__e2eSelectTab = setValue;
    return h("div", null,
      h("div", { style: { height: "150vh" } }),
      h("div", { style: { width: "240px", transform: "scale(" + scale + ")" } },
        h(host.components.Tabs, { variant: "underline", label: "Profile sections", items, value, onChange: setValue })));
  }
  root = host.modules["react-dom/client"].createRoot(sheet);
  root.render(h(Sheet));
};`,
  );
  await page.goto("/");
  await waitForPackageClient(page);

  const sheet = page.getByTestId("e2e-tabs-sheet");
  const read = () =>
    sheet.evaluate((element) => {
      const row = element.querySelector<HTMLElement>('[role="tablist"]')!;
      const tab = row.querySelector<HTMLElement>('[aria-selected="true"]')!;
      const rowBox = row.getBoundingClientRect();
      const tabBox = tab.getBoundingClientRect();
      const wrapper = row.parentElement!.getBoundingClientRect();
      return {
        sheetTop: element.scrollTop,
        pageTop: document.scrollingElement?.scrollTop ?? 0,
        rowLeft: row.scrollLeft,
        tabInRow: tabBox.left >= rowBox.left - 1 && tabBox.right <= rowBox.right + 1,
        // The overflow arrows sit at the wrapper's left and right edges.
        arrows: [...row.parentElement!.children]
          .filter((child) => child.tagName === "BUTTON")
          .map((button) => (Math.abs(button.getBoundingClientRect().left - wrapper.left) < 1 ? "left" : "right")),
      };
    });

  // A desktop Modal panel enters at scale(0.97), which draws the row smaller than its own pixels: the tab must still
  // end fully inside the row.
  for (const [dir, scale] of [
    ["ltr", 1],
    ["rtl", 1],
    ["ltr", 0.97],
    ["rtl", 0.97],
  ] as const) {
    await test.step(`${dir} at scale ${scale}`, async () => {
      await page.evaluate(
        ([one, factor]) =>
          (globalThis as { __e2eMountTabs?: (dir: string, scale: number) => void }).__e2eMountTabs!(one, factor),
        [dir, scale] as const,
      );
      await expect(sheet.getByRole("tab", { name: "Section 11" })).toHaveAttribute("aria-selected", "true");
      // On mount the last tab, outside the row's visible part, comes into the row; the sheet and page stay at the top.
      await expect.poll(async () => (await read()).tabInRow).toBe(true);
      let state = await read();
      expect(state).toMatchObject({ sheetTop: 0, pageTop: 0 });
      expect(dir === "ltr" ? state.rowLeft > 0 : state.rowLeft < 0).toBe(true);
      // The arrows follow the new scroll. At the row's end only the arrow on its start side shows (the right one in a
      // right-to-left row, whose scrollLeft runs negative), and it scrolls the row 70% of its width (168px) back.
      // scrollLeft counts whole pixels, and the smooth scroll can stop one short of 168: desktop Chromium on Linux
      // stopped a right-to-left row at -167.
      const [startSide, endSide] = dir === "ltr" ? ["left", "right"] : ["right", "left"];
      await expect.poll(async () => (await read()).arrows).toEqual([startSide]);
      // A dispatched click, as a real one would first scroll the sheet to the arrow.
      await sheet.locator('button[aria-hidden="true"]').dispatchEvent("click");
      await expect
        .poll(async () => Math.abs((await read()).rowLeft))
        .toBeLessThanOrEqual(Math.abs(state.rowLeft) - 167);
      await expect.poll(async () => (await read()).arrows).toEqual(["left", "right"]);

      // A new value from outside the row brings its tab in the same way.
      await page.evaluate(() => (globalThis as { __e2eSelectTab?: (id: string) => void }).__e2eSelectTab!("tab-0"));
      await expect.poll(async () => Math.abs((await read()).rowLeft) < 1).toBe(true);
      state = await read();
      expect(state).toMatchObject({ sheetTop: 0, pageTop: 0, tabInRow: true });
      // At the start only the arrow on the end side shows, and it scrolls the row toward its end.
      await expect.poll(async () => (await read()).arrows).toEqual([endSide]);
      await sheet.locator('button[aria-hidden="true"]').dispatchEvent("click");
      await expect.poll(async () => Math.abs((await read()).rowLeft)).toBeGreaterThanOrEqual(167);
      await expect.poll(async () => (await read()).arrows).toEqual(["left", "right"]);
    });
  }
});
