import { expect, test, type APIRequestContext, type Page, type TestInfo } from "@playwright/test";
import { parseRulesetDefinition, type MultiplayerHostState } from "@marinara-engine/shared";
import { readFileSync } from "node:fs";
import { openGame } from "./game-ruleset-fight-fixture.js";
import { openChatTool } from "./chat-settings-tools.js";
import { chooseCharacter } from "./character-picker.js";
import { prepareViteFixtureDependencies } from "./vite-fixture-dependencies";
import { seedUIState } from "./ui-state-fixture";

// Use the real controls and app theme with a deterministic local API. No peer,
// provider, native device, or existing Engine data is needed for these UI proofs.
async function mountControls(
  page: Page,
  info: TestInfo,
  surface:
    | "settings"
    | "gates"
    | "players"
    | "host"
    | "host-scene"
    | "host-sheets"
    | "guest"
    | "lobby"
    | "game-setup"
    | "participant-host"
    | "participant-guest",
) {
  const theme = info.project.name === "desktop-chromium" ? "light" : "dark";
  await seedUIState(page, { hasCompletedOnboarding: true, theme });
  await page.route("**/multiplayer-controls-fixture", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: `<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"><script type="module">
        import RefreshRuntime from '/@react-refresh';
        RefreshRuntime.injectIntoGlobalHook(window);
        window.$RefreshReg$ = () => {};
        window.$RefreshSig$ = () => type => type;
        window.__vite_plugin_react_preamble_installed__ = true;
        import '/src/styles/globals.css';
      </script></head><body><main id="fixture"></main></body></html>`,
    }),
  );
  await page.goto("/multiplayer-controls-fixture");
  await prepareViteFixtureDependencies(page);
  await page.evaluate(
    async ({ surface, theme }) => {
      const url = window.__viteFixtureDependencyUrl;
      const { default: React } = await import(url("react"));
      Object.assign(window, { __multiplayerFixtureReact: React });
      const { default: ReactDOM } = await import(url("react-dom_client"));
      const { QueryClient, QueryClientProvider, useQueryClient } = await import(url("@tanstack_react-query"));
      const entry = await (await fetch("/src/main.tsx")).text();
      const localizationUrl = entry.match(/"([^"\n]*\/localization\/i18n\.ts[^"\n]*)"/)?.[1];
      if (!localizationUrl) throw new Error("Missing localization entry");
      const { initializeLocalization, i18n } = await import(localizationUrl);
      await initializeLocalization("en");
      if (!i18n.exists("multiplayer.title")) throw new Error("Multiplayer catalog did not load");
      document.documentElement.dataset.theme = theme;
      const root = document.getElementById("fixture")!;
      root.style.cssText = "max-width:580px;margin:0 auto;padding:16px;color:var(--foreground)";
      document.body.style.background = "var(--background)";
      let controls;
      if (surface === "gates") {
        const { useMultiplayerStatus, useMultiplayerHost, useMultiplayerGuest, useMultiplayerMutation } = await import(
          "/src/hooks/use-multiplayer.ts" as string
        );
        const { MultiplayerSettings } = await import("/src/features/multiplayer/MultiplayerSettings.tsx" as string);
        function GateProbe() {
          const status = useMultiplayerStatus();
          const host = useMultiplayerHost();
          const guest = useMultiplayerGuest();
          return React.createElement(
            "output",
            {
              "data-testid": "multiplayer-gate",
              "data-host": host.data?.chatId ?? "none",
              "data-guest": guest.data?.localChatId ?? "none",
            },
            status.data ? (status.data.available && status.data.enabled ? "on" : "off") : "loading",
          );
        }
        function GateControls() {
          const [revision, setRevision] = React.useState(0);
          const queryClient = useQueryClient();
          const host = useMultiplayerMutation("/multiplayer/host");
          const join = useMultiplayerMutation("/multiplayer/join");
          return React.createElement(
            React.Fragment,
            null,
            React.createElement("button", { onClick: () => setRevision(revision + 1) }, "Remount controls"),
            React.createElement(
              "button",
              { onClick: () => void queryClient.invalidateQueries() },
              "Invalidate app queries",
            ),
            React.createElement(
              "button",
              { disabled: host.isPending, onClick: () => host.mutate({}) },
              "Host fixture room",
            ),
            React.createElement(
              "button",
              { disabled: join.isPending, onClick: () => join.mutate({}) },
              "Join fixture room",
            ),
            React.createElement(GateProbe, { key: revision }),
            React.createElement(MultiplayerSettings, { key: `settings-${revision}` }),
          );
        }
        controls = React.createElement(GateControls);
      } else if (surface === "settings") {
        controls = React.createElement(
          (await import("/src/features/multiplayer/MultiplayerSettings.tsx" as string)).MultiplayerSettings,
        );
      } else if (surface === "players") {
        const { useCharacters } = await import("/src/hooks/use-characters.ts" as string);
        function LibraryProbe() {
          const { data = [] } = useCharacters();
          return React.createElement(
            "output",
            { hidden: true, "data-testid": "approved-library" },
            data.map((row: { id?: unknown }) => String(row.id)).join(","),
          );
        }
        controls = React.createElement(
          (await import("/src/features/multiplayer/MultiplayerHostControls.tsx" as string)).MultiplayerPlayersSection,
          {
            chatId: "shared_chat_123",
            forceOpen: true,
            gameStart: {
              type: "startGame",
              config: {
                genre: "mystery",
                partyCharacterIds: ["stale_party_123"],
                gmMode: "character",
                gmCharacterId: "stale_gm_123",
              },
              preferences: "A shared adventure",
            },
          },
        );
        controls = React.createElement(React.Fragment, null, controls, React.createElement(LibraryProbe));
      } else if (surface === "host-scene") {
        const { MultiplayerScenePanel } = await import("/src/features/multiplayer/MultiplayerScene.tsx" as string);
        const { MULTIPLAYER_GUEST_LABEL_KEYS } = await import(
          "/src/features/multiplayer/multiplayer-guest-labels.ts" as string
        );
        controls = React.createElement(MultiplayerScenePanel, {
          background: { available: false, data: null, select: () => {} },
          snapshot: {
            status: "active",
            selfId: "host_123456",
            players: [{ id: "host_123456", isHost: true }],
            scene: { current: null, guests: false },
          },
          labels: Object.fromEntries(
            MULTIPLAYER_GUEST_LABEL_KEYS.map((key: string) => [key, i18n.t(`multiplayer.guest.${key}`)]),
          ),
        });
      } else if (surface === "host-sheets") {
        const { useHostSheetWrites } = await import("/src/features/multiplayer/host-game-turn.ts" as string);
        const { GameSessionHistory } = await import("/src/components/game/GameSessionHistory.tsx" as string);
        const { GameCharacterSheet } = await import("/src/components/game/GameCharacterSheet.tsx" as string);
        const definition = await (await fetch("/fixture-ruleset")).json();
        function HostSheets() {
          const [revision, setRevision] = React.useState(1);
          const [showCard, setShowCard] = React.useState(false);
          const [live, setLive] = React.useState({});
          const { currentRead, writeSheet } = useHostSheetWrites(true);
          const gameCard = {
            class: "Scout " + revision,
            shortDescription: "",
            abilities: [],
            strengths: [],
            weaknesses: [],
            extra: {},
          };
          const sheetBase = { roomId: "room_123456", expected: { gameCharacterCards: [gameCard] } };
          React.useEffect(() => {
            const poll = () => setRevision((value: number) => value + 1);
            root.addEventListener("guest-edit", poll);
            return () => root.removeEventListener("guest-edit", poll);
          }, []);
          const save = async (value: unknown, base: typeof sheetBase) => {
            root.dataset.attempt = JSON.stringify({ value, base, revision });
            if (JSON.stringify(base) !== JSON.stringify(sheetBase)) throw new Error("The party changed");
            setShowCard(true);
          };
          const onLiveChange = (next: unknown) => {
            // Return the snapshot that was in flight before Spend only after the POST settles.
            root.addEventListener(
              "finish-old-read",
              () => {
                if (currentRead()) setLive(live);
                root.dataset.oldRead = currentRead() ? "accepted" : "discarded";
              },
              { once: true },
            );
            return writeSheet(async () => {
              await new Promise<void>((resolve, reject) =>
                root.addEventListener(
                  "live-saved",
                  (event) => {
                    if ((event as CustomEvent).detail === "failed") reject(new Error("Save refused"));
                    else resolve();
                  },
                  { once: true },
                ),
              );
              setLive(next);
            });
          };
          const onRest =
            revision < 4
              ? undefined
              : async () => {
                  await onLiveChange({});
                  return "Server rest saved";
                };
          return React.createElement(
            "div",
            { "data-testid": "host-editor", "data-revision": revision },
            showCard
              ? React.createElement(GameCharacterSheet, {
                  sheetBase,
                  card: { title: "Rowan", gameCard },
                  onClose: () => {},
                  onSave: save,
                  ruleset: { status: "ok", definition, live, onLiveChange, onRest, onEnvelopeSave: save },
                })
              : React.createElement(GameSessionHistory, {
                  sheetBase,
                  summaries: [],
                  currentSessionNumber: 1,
                  currentSecrets: {
                    characterCards: [gameCard],
                    worldOverview: "",
                    storyArc: "",
                    plotTwists: [],
                    partyArcs: [],
                    maps: [],
                    npcs: [],
                  },
                  onClose: () => {},
                  onSaveCurrentSecrets: save,
                }),
          );
        }
        controls = React.createElement(HostSheets);
      } else if (surface === "game-setup") {
        controls = React.createElement(
          (await import("/src/features/multiplayer/PreparedMultiplayerGameSetup.tsx" as string))
            .PreparedMultiplayerGameSetup,
          {
            chat: { id: "shared_chat_123", mode: "game", metadata: {} },
            players: [],
            onPrepared: () => {},
            onCancel: () => {},
          },
        );
      } else if (surface === "participant-host" || surface === "participant-guest") {
        const { snapshot } = await (await fetch("/api/multiplayer/host")).json();
        const { MultiplayerParticipantControls } = await import(
          "/src/features/multiplayer/MultiplayerParticipantControls.tsx" as string
        );
        controls = React.createElement(MultiplayerParticipantControls, {
          snapshot,
          host: surface === "participant-host",
          onAction: async (action: unknown) => {
            await fetch("/api/multiplayer/guest/action", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(action),
            });
            return true;
          },
        });
      } else {
        const chat =
          surface === "lobby"
            ? await (await fetch("/api/chats/shared_chat_123")).json()
            : {
                id: "stopped_room_chat",
                name: "Stopped session",
                mode: "roleplay",
                metadata: { multiplayer: { role: surface, roomId: "stopped_room", status: "disconnected" } },
              };
        const componentUrl = "/src/features/multiplayer/MultiplayerChat.tsx";
        const { MultiplayerChat } = await import(componentUrl);
        const componentSource = await (await fetch(componentUrl)).text();
        const storeUrl = componentSource.match(/"([^"\n]*\/stores\/chat\.store\.ts[^"\n]*)"/)?.[1];
        if (!storeUrl) throw new Error("Missing chat store entry");
        const { useChatStore } = await import(storeUrl);
        useChatStore.setState({ activeChatId: chat.id });
        root.dataset.activeChat = chat.id;
        useChatStore.subscribe((state: { activeChatId: string | null }) => {
          root.dataset.activeChat = state.activeChatId ?? "none";
        });
        controls = React.createElement(MultiplayerChat, { chat });
      }
      ReactDOM.createRoot(root).render(
        React.createElement(
          QueryClientProvider,
          { client: new QueryClient({ defaultOptions: { queries: { retry: false } } }) },
          controls,
        ),
      );
    },
    { surface, theme },
  );
}

async function noHorizontalOverflow(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
}

test("host video preview rejects a non-blob URL without requesting it", async ({ page }, info) => {
  await mountControls(page, info, "host-scene");
  await page.getByRole("button", { name: "Shared scene" }).click();
  let requests = 0;
  await page.route("**/unexpected-scene.mp4", (route) => {
    requests++;
    return route.abort();
  });
  await page.evaluate(() => {
    URL.createObjectURL = () => {
      document.body.dataset.previewAttempt = "yes";
      return location.origin + "/unexpected-scene.mp4";
    };
  });
  await page.getByLabel("Choose a scene file").setInputFiles({
    name: "scene.mp4",
    mimeType: "video/mp4",
    buffer: readFileSync(new URL("../packages/client/public/tutorials/chat-layout.mp4", import.meta.url)),
  });
  await expect(page.getByRole("alert")).toContainText("Couldn’t open this preview", { timeout: 3000 });
  await expect(page.locator("body")).toHaveAttribute("data-preview-attempt", "yes");
  expect(requests).toBe(0);
});

test("host sheet drafts keep their original roster across guest edits and wait for pending spends", async ({
  page,
}, info) => {
  const parsed = parseRulesetDefinition(
    JSON.parse(readFileSync(new URL("../docs/examples/rulesets/gravewatch.json", import.meta.url), "utf8")),
  );
  if (!parsed.ok) throw new Error(parsed.issues.join("; "));
  await page.route("**/fixture-ruleset", (route) => route.fulfill({ json: parsed.definition }));
  await mountControls(page, info, "host-sheets");
  const root = page.locator("#fixture");
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const poll = async (revision: number) => {
    await root.dispatchEvent("guest-edit");
    await expect(page.getByTestId("host-editor")).toHaveAttribute("data-revision", String(revision));
  };
  const attempt = async () => JSON.parse((await root.getAttribute("data-attempt")) ?? "null");
  const base = (revision: number) => ({
    roomId: "room_123456",
    expected: { gameCharacterCards: [{ class: "Scout " + revision }] },
  });
  await button("Show Spoilers").click();
  await button("Edit Spoilers").click();
  await page.getByLabel("World Overview").fill("Host draft");
  await poll(2);
  await button("Hide Spoilers").click();
  await button("Show Spoilers").click();
  await button("Save Spoilers").click();
  await expect.poll(attempt).toMatchObject({
    revision: 2,
    base: base(1),
    value: { worldOverview: "Host draft", characterCards: [{ class: "Scout 1" }] },
  });
  await button("Cancel").click();
  await button("Edit Spoilers").click();
  await button("Save Spoilers").click();
  await expect.poll(attempt).toMatchObject({ base: base(2), value: { characterCards: [{ class: "Scout 2" }] } });

  await button("Edit card").click();
  await page.getByPlaceholder("Class or role").fill("Host class");
  await poll(3);
  await button("Save sheet").click();
  await expect.poll(attempt).toMatchObject({ revision: 3, base: base(2), value: { class: "Host class" } });
  await button("Cancel").click();
  const spend = button("Take one from Resolve for Rowan");
  const pool = page.getByLabel("Resolve for Rowan", { exact: true });
  const initial = Number(await pool.inputValue());
  for (const spent of [1, 2]) {
    await spend.click();
    await expect(spend).toBeDisabled();
    await expect(pool).toBeDisabled();
    await root.dispatchEvent("live-saved");
    await expect(pool).toHaveValue(String(initial - spent));
    await root.dispatchEvent("finish-old-read");
    await expect(root).toHaveAttribute("data-old-read", "discarded");
    await expect(pool).toHaveValue(String(initial - spent));
  }
  const rest = button("Stand down from the vigil for Rowan");
  const notice = rest.locator("../..").getByRole("status");
  await rest.click();
  await expect(rest).toBeDisabled();
  await expect(notice).toHaveCount(0);
  await root.evaluate((el) => el.dispatchEvent(new CustomEvent("live-saved", { detail: "failed" })));
  await expect(rest).toBeEnabled();
  await expect(notice).toHaveCount(0);
  await expect(pool).toHaveValue(String(initial - 2));
  await rest.click();
  await root.dispatchEvent("live-saved");
  await expect(pool).toHaveValue(String(initial));
  await expect(notice).toBeVisible();
  await button("Edit ruleset sheet").click();
  await poll(4);
  await button("Save sheet").click();
  await expect.poll(attempt).toMatchObject({ revision: 4, base: base(3) });
  await button("Cancel").click();
  await spend.click();
  await root.dispatchEvent("live-saved");
  await expect(pool).toHaveValue(String(initial - 1));
  await rest.click();
  await expect(spend).toBeDisabled();
  await expect(pool).toBeDisabled();
  await root.dispatchEvent("live-saved");
  await expect(notice).toHaveText("Server rest saved");
  await expect(pool).toHaveValue(String(initial));
  await expect(spend).toBeEnabled();
});

test("multiplayer requires separate consent and reviews only selected persona text before joining", async ({
  page,
}, info) => {
  let enabled = false;
  const writes: Array<{ path: string; body: unknown }> = [];
  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (request.method() !== "GET") writes.push({ path, body: request.postDataJSON() });
    if (path === "/api/multiplayer/status")
      return route.fulfill({ json: { available: true, enabled, hosting: false, joined: false, tlsAvailable: true } });
    if (path === "/api/multiplayer/settings") {
      enabled = request.postDataJSON().enabled;
      return route.fulfill({ json: { available: true, enabled, hosting: false, joined: false, tlsAvailable: true } });
    }
    if (path === "/api/multiplayer/preview" && request.postDataJSON().inviteCode === "expired-code")
      return route.fulfill({ status: 400, json: { error: "expired-invite" } });
    if (path === "/api/multiplayer/preview")
      return route.fulfill({
        json: {
          name: "Moonlit Harbor <img src=x>",
          mode: request.postDataJSON().inviteCode === "game-fixture-code" ? "game" : "roleplay",
          fingerprint: "a".repeat(64),
          expiresAt: new Date(Date.now() + 60_000).toISOString(),
        },
      });
    // The persona list is the persona library's card list (#10015).
    if (path === "/api/characters" && new URL(request.url()).searchParams.get("library") === "persona")
      return route.fulfill({
        json: {
          items: [
            {
              id: "persona_123",
              data: JSON.stringify({
                name: "Mira",
                description: "An astronomer.",
                creator_notes: "PRIVATE",
                extensions: {},
              }),
              comment: "",
              avatarPath: "/secret.png",
              library: "persona",
              createdAt: "2026-01-01T00:00:00.000Z",
              updatedAt: "2026-01-01T00:00:00.000Z",
            },
          ],
          limit: 100,
          offset: 0,
          hasMore: false,
        },
      });
    if (path === "/api/multiplayer/join")
      return route.fulfill({
        json: { localChatId: "guest_chat_123", state: { phase: "awaiting-approval", snapshot: null, error: null } },
      });
    return route.fulfill({ json: path === "/api/app-settings/ui" ? { value: "" } : [] });
  });
  await mountControls(page, info, "settings");
  const enable = page.getByRole("switch", { name: "Enable multiplayer", exact: true });
  await expect(enable).toBeDisabled();
  await expect(page.getByRole("button", { name: "Join session", exact: true })).toHaveCount(0);
  await page.getByRole("checkbox", { name: "I understand the risks and want to enable optional multiplayer." }).check();
  await enable.click();
  await expect(page.getByRole("switch", { name: "Disable multiplayer and disconnect" })).toHaveAttribute(
    "aria-checked",
    "true",
  );
  expect(writes[0]).toEqual({ path: "/api/multiplayer/settings", body: { enabled: true, consent: true } });
  const create = page.getByRole("button", { name: "Create shared session", exact: true });
  await create.focus();
  await page.keyboard.press("Enter");
  const modePicker = page.getByRole("dialog", { name: "Create shared session", exact: true });
  await expect(modePicker).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(modePicker).toHaveCount(0);
  await expect(create).toBeFocused();
  await page.getByText("The host sees your IP address and shared content", { exact: false }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: info.outputPath("multiplayer-settings-warning.png") });
  await page.getByRole("button", { name: "Join session", exact: true }).click();
  const invite = page.getByLabel("Invite code", { exact: true });
  const reviewInvite = page.getByRole("button", { name: "Review invitation" });
  await invite.fill("expired-code");
  await reviewInvite.click();
  await expect(page.getByRole("alert")).toContainText("This invitation has expired");
  await invite.fill("  expired-code\n");
  await reviewInvite.click();
  await expect
    .poll(() => writes.filter((item) => item.path === "/api/multiplayer/preview"))
    .toEqual([
      { path: "/api/multiplayer/preview", body: { inviteCode: "expired-code" } },
      { path: "/api/multiplayer/preview", body: { inviteCode: "expired-code" } },
    ]);
  await expect(page.getByRole("alert")).toContainText("This invitation has expired");
  await invite.fill("game-fixture-code");
  await reviewInvite.click();
  await expect(page.getByText("Moonlit Harbor <img src=x>", { exact: false })).toBeVisible();
  await expect(page.locator("#fixture img")).toHaveCount(0);
  await page.getByLabel("Room password (at least 12 characters)").fill("separate-password");
  await page.getByLabel("Your display name").fill("Mari");
  await chooseCharacter(page, page.getByLabel("Choose your persona"), "Personas", "Mira");
  await expect(page.getByLabel("Description to share")).toHaveValue("An astronomer.");
  const concept = page.getByLabel("Character concept for the Game Master");
  await concept.fill("A private Game draft");
  await invite.fill("fixture-code");
  await reviewInvite.click();
  await expect(
    page.getByText("Shares only the name and description shown here. Review them before continuing.", {
      exact: true,
    }),
  ).toBeVisible();
  await expect(concept).toHaveCount(0);
  const join = page.getByRole("button", { name: "Request to join" });
  await expect(join).toBeDisabled();
  const password = page.getByLabel("Room password (at least 12 characters)");
  await expect(password).toHaveValue("");
  await page
    .getByLabel("I verified the host and agree to share only the display name and persona text shown above.")
    .check();
  await password.fill("short       ");
  await expect(join).toBeDisabled();
  await password.fill("separate-password");
  await noHorizontalOverflow(page);
  await page.screenshot({ path: info.outputPath("multiplayer-settings-join.png") });
  await join.click();
  await expect
    .poll(() => writes.find((item) => item.path === "/api/multiplayer/join"))
    .toEqual({
      path: "/api/multiplayer/join",
      body: {
        inviteCode: "fixture-code",
        password: "separate-password",
        displayName: "Mari",
        persona: { name: "Mira", description: "An astronomer." },
        consent: true,
      },
    });
  await page.getByRole("switch", { name: "Disable multiplayer and disconnect", exact: true }).click();
  await expect(
    page.getByRole("checkbox", { name: "I understand the risks and want to enable optional multiplayer." }),
  ).not.toBeChecked();
  await expect(page.getByRole("switch", { name: "Enable multiplayer", exact: true })).toBeDisabled();
});

test("hosting explains how to set up room HTTPS and catches invalid addresses before starting", async ({
  page,
}, info) => {
  let tlsAvailable = false;
  let reviewGm = false;
  let gmReads = 0;
  let deletedReads = 0;
  const starts: string[] = [];
  const npcReads: string[] = [];
  await page.route("**/api/**", (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (/^\/api\/characters\/(?:party-)?npc:/.test(decodeURIComponent(path))) npcReads.push(path);
    if (path === "/api/multiplayer/status")
      return route.fulfill({ json: { available: true, enabled: true, hosting: false, joined: false, tlsAvailable } });
    if (path === "/api/chats/shared_chat_123")
      return route.fulfill({
        json: {
          id: "shared_chat_123",
          name: "Moonlit Harbor",
          mode: tlsAvailable ? "game" : "roleplay",
          characterIds: reviewGm ? ["deleted"] : [],
          metadata: {
            multiplayerSetup: true,
            multiplayerSetupComplete: true,
            ...(tlsAvailable
              ? {
                  gameSetupConfig: {
                    partyCharacterIds: ["npc:harbor-guide", "party-npc:pilot"],
                    gmMode: reviewGm ? "character" : "standalone",
                    gmCharacterId: "gm",
                  },
                }
              : {}),
          },
        },
      });
    if (path === "/api/characters/deleted") {
      deletedReads++;
      return route.fulfill({ status: 404, json: { error: "Character not found" } });
    }
    if (path === "/api/characters/gm") {
      if (++gmReads === 1) return route.fulfill({ status: 503, json: { error: "Card unavailable" } });
      return route.fulfill({ json: { id: "gm", data: { name: "Harbor Master", description: "Knows the harbor." } } });
    }
    if (path === "/api/multiplayer/host") {
      starts.push(request.postDataJSON().publicOrigin);
      return route.fulfill({ status: 400, json: { error: "identity-conflict" } });
    }
    if (path === "/api/characters")
      return route.fulfill({ json: { items: [], limit: 100, offset: 0, hasMore: false } });
    return route.fulfill({ json: [] });
  });
  await mountControls(page, info, "lobby");
  const start = page.getByRole("button", { name: "Start hosting" });
  await expect(start).toBeDisabled();
  await page.getByText("How to host with HTTPS or Tailscale").click();
  await expect(page.getByText("MULTIPLAYER_SSL_CERT=", { exact: false })).toBeVisible();
  const steps = page.getByText("After you start hosting", { exact: false });
  await steps.scrollIntoViewIfNeeded();
  await expect(steps).toBeInViewport();
  await noHorizontalOverflow(page);
  await page.screenshot({ path: info.outputPath("multiplayer-room-https.png"), scale: "css" });
  tlsAvailable = true;
  await mountControls(page, info, "lobby");
  await expect(page.getByText("The Game Master narrates for the party.", { exact: false })).toBeVisible();
  expect(npcReads).toEqual([]);
  reviewGm = true;
  await mountControls(page, info, "lobby");
  await expect(page.getByRole("alert")).toContainText("Could not load the selected character details.");
  const address = page.getByLabel("Your multiplayer HTTPS address");
  const password = page.getByLabel("Room password (at least 12 characters)");
  await page.getByLabel("Your display name").fill("Mari");
  await page.getByLabel("Character name", { exact: true }).fill("Mira");
  await page.getByLabel("I reviewed the shared setup", { exact: false }).check();
  await password.fill("a room password");
  await address.fill("https://room.example.org:7861");
  await expect(start).toBeDisabled();
  await page.getByRole("button", { name: "Retry loading character details" }).click();
  await page.locator("summary", { hasText: "Harbor Master" }).click();
  await expect(page.getByText("Knows the harbor.")).toBeVisible();
  await expect(page.getByText("Character unavailable · AI", { exact: true })).toBeVisible();
  expect(deletedReads).toBe(1);
  await expect(page.getByRole("alert")).toHaveCount(0);
  expect(npcReads).toEqual([]);
  expect(gmReads).toBe(2);
  await expect(start).toBeEnabled();
  for (const invalid of [
    "http://room.example.org:7861",
    "https://room.example.org:7861/admin",
    "https://room.example.org:0",
  ]) {
    await address.fill(invalid);
    await expect(address).toHaveAttribute("aria-invalid", "true");
    await expect(start).toBeDisabled();
  }
  await address.fill("https://room.example.org:7861");
  await password.fill("short       ");
  await expect(start).toBeDisabled();
  await password.fill("a room password");
  await start.click();
  await expect(page.getByRole("alert")).toContainText("This character name is already in use");
  expect(starts).toEqual(["https://room.example.org:7861"]);
  await noHorizontalOverflow(page);
});

test("multiplayer stays inaccessible without the environment gate and native guests stay disabled", async ({
  page,
}, info) => {
  let available = false;
  await page.route("**/api/**", (route) =>
    route.fulfill({
      json:
        new URL(route.request().url()).pathname === "/api/multiplayer/status"
          ? { available, enabled: true, hosting: false, joined: false, tlsAvailable: true }
          : [],
    }),
  );
  await mountControls(page, info, "settings");
  await expect(page.getByText(/^Everyone uses their own Marinara\./)).toBeVisible();
  await expect(page.getByText(/Multiplayer is experimental|work in progress|\bWIP\b/iu)).toHaveCount(0);
  await expect(page.getByText("Set MULTIPLAYER_ENABLED=true", { exact: false })).toBeVisible();
  await expect(page.getByRole("button", { name: "Join session", exact: true })).toHaveCount(0);
  available = true;
  await page.addInitScript(() => Object.assign(window, { MarinaraAndroidNative: {} }));
  await mountControls(page, info, "settings");
  await expect(page.getByRole("button", { name: "Join session", exact: true })).toBeDisabled();
  await expect(page.getByText("The native Android app cannot join yet.", { exact: false })).toBeVisible();
});

for (const disabledGate of ["environment", "settings"] as const) {
  test(`disabled multiplayer ${disabledGate} gate performs no background or remount checks`, async ({ page }, info) => {
    const requests: string[] = [];
    await page.clock.install();
    await page.route("**/api/**", (route) => {
      const path = new URL(route.request().url()).pathname;
      requests.push(path);
      return route.fulfill({
        json:
          path === "/api/multiplayer/status"
            ? {
                available: disabledGate !== "environment",
                enabled: disabledGate !== "settings",
                hosting: true,
                joined: true,
                tlsAvailable: true,
              }
            : [],
      });
    });
    await mountControls(page, info, "gates");
    await expect(page.getByTestId("multiplayer-gate")).toHaveText("off");
    await page.clock.fastForward(60_000);
    await page.getByRole("button", { name: "Remount controls", exact: true }).click();
    await page.getByRole("button", { name: "Invalidate app queries", exact: true }).click();
    await page.evaluate(() => {
      window.dispatchEvent(new Event("focus"));
      window.dispatchEvent(new Event("online"));
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await page.clock.fastForward(60_000);
    expect(requests.filter((path) => path.startsWith("/api/multiplayer/"))).toEqual(["/api/multiplayer/status"]);
    await page.getByRole("button", { name: "Refresh multiplayer availability", exact: true }).click();
    await expect.poll(() => requests.filter((path) => path === "/api/multiplayer/status").length).toBe(2);
    expect(requests.filter((path) => path === "/api/multiplayer/host" || path === "/api/multiplayer/guest")).toEqual(
      [],
    );
  });
}

for (const action of ["host", "join"] as const) {
  for (const followUpFails of [false, true]) {
    test(`explicit multiplayer ${action} starts its session ${followUpFails ? "when the follow-up status read fails" : "after refreshing the static gate"}`, async ({
      page,
    }, info) => {
      let active = false;
      const requests: string[] = [];
      const role = action === "host" ? "host" : "guest";
      const session =
        action === "host"
          ? { chatId: "shared_chat_123" }
          : { localChatId: "shared_chat_123", state: { phase: "connected" } };
      await page.clock.install();
      await page.route("**/api/**", (route) => {
        const request = route.request();
        const path = new URL(request.url()).pathname;
        requests.push(`${request.method()} ${path}`);
        if (path === `/api/multiplayer/${action}` && request.method() === "POST") {
          active = true;
          return route.fulfill({ json: session });
        }
        if (path === "/api/multiplayer/status") {
          if (active && followUpFails) return route.fulfill({ status: 503, json: { error: "unavailable" } });
          return route.fulfill({
            json: {
              available: true,
              enabled: true,
              hosting: active && action === "host",
              joined: active && action === "join",
              tlsAvailable: true,
            },
          });
        }
        if (path === `/api/multiplayer/${role}`) {
          // The successful write must keep the room usable even before its next poll recovers.
          if (followUpFails && requests.filter((request) => request === `GET ${path}`).length === 1)
            return route.fulfill({ status: 503, json: { error: "unavailable" } });
          return route.fulfill({ json: session });
        }
        return route.fulfill({ json: [] });
      });
      await mountControls(page, info, "gates");
      await expect(page.getByTestId("multiplayer-gate")).toHaveText("on");
      expect(requests.filter((request) => request.startsWith("GET /api/multiplayer/"))).toEqual([
        "GET /api/multiplayer/status",
      ]);
      await page.getByRole("button", { name: action === "host" ? "Host fixture room" : "Join fixture room" }).click();
      await expect.poll(() => requests.filter((request) => request === `GET /api/multiplayer/${role}`).length).toBe(1);
      await expect(page.getByTestId("multiplayer-gate")).toHaveAttribute(`data-${role}`, "shared_chat_123");
      expect(requests.filter((request) => request === "GET /api/multiplayer/status")).toHaveLength(2);
      await page.clock.fastForward(2_000);
      await expect.poll(() => requests.filter((request) => request === `GET /api/multiplayer/${role}`).length).toBe(2);
      expect(requests.filter((request) => request === "GET /api/multiplayer/status")).toHaveLength(2);
    });
  }

  test(`a delayed multiplayer ${action} result cannot reopen a disabled feature`, async ({ page }, info) => {
    let enabled = true;
    const requests: string[] = [];
    let releaseResponse!: () => void;
    const heldResponse = new Promise<void>((resolve) => {
      releaseResponse = resolve;
    });
    const status = () => ({ available: true, enabled, hosting: false, joined: false, tlsAvailable: true });
    await page.clock.install();
    await page.route("**/api/**", async (route) => {
      const request = route.request();
      const path = new URL(request.url()).pathname;
      requests.push(`${request.method()} ${path}`);
      if (path === `/api/multiplayer/${action}` && request.method() === "POST") {
        await heldResponse;
        return route.fulfill({
          json:
            action === "host"
              ? { chatId: "shared_chat_123" }
              : { localChatId: "shared_chat_123", state: { phase: "connected" } },
        });
      }
      if (path === "/api/multiplayer/status") return route.fulfill({ json: status() });
      if (path === "/api/multiplayer/settings") {
        enabled = request.postDataJSON().enabled;
        return route.fulfill({ json: status() });
      }
      return route.fulfill({ json: [] });
    });
    await mountControls(page, info, "gates");
    await expect(page.getByTestId("multiplayer-gate")).toHaveText("on");
    const actionButton = page.getByRole("button", {
      name: action === "host" ? "Host fixture room" : "Join fixture room",
    });
    await actionButton.click();
    await expect(actionButton).toBeDisabled();
    await page.getByRole("switch", { name: "Disable multiplayer and disconnect", exact: true }).click();
    await expect(page.getByTestId("multiplayer-gate")).toHaveText("off");
    const afterDisable = requests.filter((request) => request.includes("/api/multiplayer/")).length;
    releaseResponse();
    await expect(actionButton).toBeEnabled();
    await page.getByRole("button", { name: "Invalidate app queries", exact: true }).click();
    await page.clock.fastForward(60_000);
    await expect(page.getByTestId("multiplayer-gate")).toHaveText("off");
    await expect(page.getByTestId("multiplayer-gate")).toHaveAttribute("data-host", "none");
    await expect(page.getByTestId("multiplayer-gate")).toHaveAttribute("data-guest", "none");
    expect(requests.filter((request) => request.includes("/api/multiplayer/")).length).toBe(afterDisable);
  });
}

test("disabling multiplayer stops active room polling in every open tab", async ({ page }, info) => {
  let enabled = true;
  const requests: string[] = [];
  await page.context().route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    requests.push(path);
    if (path === "/api/multiplayer/settings") {
      enabled = route.request().postDataJSON().enabled;
      return route.fulfill({ json: { available: true, enabled, hosting: false, joined: false, tlsAvailable: true } });
    }
    if (path === "/api/multiplayer/status")
      return route.fulfill({ json: { available: true, enabled, hosting: true, joined: true, tlsAvailable: true } });
    if (path === "/api/multiplayer/host") return route.fulfill({ json: { chatId: "shared_chat_123" } });
    if (path === "/api/multiplayer/guest") return route.fulfill({ json: { state: { phase: "connected" } } });
    return route.fulfill({ json: [] });
  });
  const other = await page.context().newPage();
  await page.clock.install();
  await other.clock.install();
  await mountControls(page, info, "gates");
  await mountControls(other, info, "gates");
  await expect(page.getByTestId("multiplayer-gate")).toHaveText("on");
  await expect(other.getByTestId("multiplayer-gate")).toHaveText("on");
  await expect.poll(() => requests.filter((path) => path === "/api/multiplayer/host").length).toBeGreaterThanOrEqual(2);
  await expect
    .poll(() => requests.filter((path) => path === "/api/multiplayer/guest").length)
    .toBeGreaterThanOrEqual(2);
  await page.getByRole("switch", { name: "Disable multiplayer and disconnect", exact: true }).click();
  await expect(page.getByTestId("multiplayer-gate")).toHaveText("off");
  await expect(other.getByTestId("multiplayer-gate")).toHaveText("off");
  const afterDisable = requests.length;
  await page.getByRole("button", { name: "Invalidate app queries", exact: true }).click();
  await other.getByRole("button", { name: "Invalidate app queries", exact: true }).click();
  await page.clock.fastForward(60_000);
  await other.clock.fastForward(60_000);
  expect(requests.length).toBe(afterDisable);
  await other.close();
});

test("a disabled room response stops both polling loops until an explicit refresh", async ({ page }, info) => {
  let disabled = false;
  const requests: string[] = [];
  await page.clock.install();
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    requests.push(path);
    if (path === "/api/multiplayer/status")
      return route.fulfill({
        json: { available: true, enabled: true, hosting: true, joined: true, tlsAvailable: true },
      });
    if (path === "/api/multiplayer/host" || path === "/api/multiplayer/guest") {
      if (disabled) return route.fulfill({ status: 404, json: { error: "disabled" } });
      return route.fulfill({
        json: path.endsWith("/host") ? { chatId: "shared_chat_123" } : { state: { phase: "connected" } },
      });
    }
    return route.fulfill({ json: [] });
  });
  await mountControls(page, info, "gates");
  await expect(page.getByTestId("multiplayer-gate")).toHaveText("on");
  await expect.poll(() => requests.filter((path) => path === "/api/multiplayer/guest").length).toBe(1);
  disabled = true;
  await page.clock.fastForward(2_000);
  await expect(page.getByTestId("multiplayer-gate")).toHaveText("off");
  const afterDisable = requests.length;
  await page.clock.fastForward(60_000);
  await page.getByRole("button", { name: "Remount controls", exact: true }).click();
  await page.getByRole("button", { name: "Invalidate app queries", exact: true }).click();
  await page.clock.fastForward(60_000);
  expect(requests.length).toBe(afterDisable);
});

test("Players reuses chat settings for invitations, approval, AI proposals and game readiness", async ({
  page,
}, info) => {
  const actions: Array<Record<string, unknown>> = [];
  const host: MultiplayerHostState = {
    chatId: "shared_chat_123",
    snapshot: {
      version: 1,
      roomId: "room_123456",
      revision: 1,
      selfId: "host_123456",
      nextSequence: 0,
      name: "Moonlit Harbor",
      mode: "game",
      status: "lobby",
      generation: "idle",
      usage: { generations: 0, maxGenerations: 100, automaticReplies: true },
      players: [
        {
          id: "host_123456",
          displayName: "Mari",
          personaName: "Mira",
          isHost: true,
          connected: true,
          ready: false,
          joinsNextRound: false,
        },
        {
          id: "guest_123456",
          displayName: "Ari",
          personaName: null,
          isHost: false,
          connected: true,
          ready: false,
          joinsNextRound: false,
        },
      ],
      characters: [{ id: "gm_12345678", name: "Professor", role: "gm" }],
      messages: [],
      round: null,
    },
    pendingRequests: [
      {
        id: "request_123",
        displayName: "Rose",
        persona: {
          name: "Lily",
          description: "A curious traveler.",
          concept: "Seeking the lost charts.",
          classic: { tree: "blade", strong: ["speed", "magic"], weak: "luck" },
        },
      },
    ],
    proposals: [
      {
        id: "proposal_123",
        participantId: "guest_123456",
        displayName: "Ari",
        character: { name: "Guide", description: "Knows the harbor.", role: "character" },
      },
    ],
    invite: {
      code: "fixture-invitation-code",
      expiresAt: new Date(Date.now() + 600_000).toISOString(),
      fingerprint: "a".repeat(64),
    },
  };
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/multiplayer/status")
      return route.fulfill({
        json: { available: true, enabled: true, hosting: true, joined: false, tlsAvailable: true },
      });
    if (path === "/api/multiplayer/host/actions") {
      const action = route.request().postDataJSON();
      actions.push(action);
      if (action.type === "approve") {
        host.pendingRequests = [];
        host.snapshot.players[1]!.personaName = "Rowan";
      }
      if (action.type === "proposal-approve") {
        host.proposals = [];
        host.snapshot.characters.push({ id: "approved_ai_123", name: "Guide", role: "character" });
      }
      if (action.type === "remove-character")
        host.snapshot.characters = host.snapshot.characters.filter((character) => character.id !== action.characterId);
      return route.fulfill({ json: {} });
    }
    // The character list answers in pages (#9114).
    const characters = { items: host.snapshot.characters, limit: 100, offset: 0, hasMore: false };
    return route.fulfill({
      json: path === "/api/multiplayer/host" ? host : path === "/api/characters" ? characters : [],
    });
  });
  await mountControls(page, info, "players");
  await expect(page.getByTestId("approved-library")).toHaveText("gm_12345678");
  await expect(page.getByRole("button", { name: "Start game", exact: true })).toBeDisabled();
  await expect(page.getByText("Rose · Lily", { exact: true })).toBeVisible();
  await expect(page.getByText("Seeking the lost charts.", { exact: true })).toBeVisible();
  await expect(page.getByText("Tree · Blade", { exact: true })).toBeVisible();
  await expect(page.getByText("Strong in · Speed, Magic", { exact: true })).toBeVisible();
  await expect(page.getByText("Weak in · Luck", { exact: true })).toBeVisible();
  await expect(page.getByText("a".repeat(64), { exact: true })).toBeVisible();
  await noHorizontalOverflow(page);
  await page.screenshot({ path: info.outputPath("multiplayer-players-top.png") });
  const stop = page.getByRole("button", { name: "Stop hosting", exact: true });
  await stop.scrollIntoViewIfNeeded();
  await expect(stop).toBeInViewport();
  await expect(page.getByLabel("Maximum AI generations this session")).toBeInViewport();
  expect((await stop.boundingBox())!.height).toBeGreaterThanOrEqual(40);
  await page.screenshot({ path: info.outputPath("multiplayer-players-bottom.png") });
  await page.getByLabel("Maximum AI generations this session").fill("25");
  await page.getByLabel("Automatic AI replies").uncheck();
  await page.getByRole("button", { name: "Approve", exact: true }).click();
  await expect(page.getByRole("button", { name: "Start game", exact: true })).toBeEnabled();
  await expect(page.getByLabel("Maximum AI generations this session")).toHaveValue("25");
  await expect(page.getByLabel("Automatic AI replies")).not.toBeChecked();
  host.snapshot.usage = { ...host.snapshot.usage, automaticReplies: true, maxGenerations: 50 };
  await expect(page.getByLabel("Maximum AI generations this session")).toHaveValue("50");
  await expect(page.getByLabel("Automatic AI replies")).toBeChecked();
  await page.getByRole("button", { name: "Approve and save to host library", exact: true }).click();
  await expect(page.getByTestId("approved-library")).toHaveText("gm_12345678,approved_ai_123");
  await page.getByLabel("Maximum AI generations this session").fill("25");
  await page.getByLabel("Automatic AI replies").uncheck();
  await page.getByRole("button", { name: "Save response controls", exact: true }).click();
  await expect
    .poll(() => actions)
    .toEqual([
      { type: "approve", requestId: "request_123" },
      { type: "proposal-approve", proposalId: "proposal_123" },
      { type: "configure", automaticReplies: false, maxGenerations: 25 },
    ]);
  await page.getByRole("button", { name: "Revoke invitation", exact: true }).click();
  await expect.poll(() => actions.at(-1)).toEqual({ type: "revoke-invite" });
  await page.getByRole("button", { name: "Start game", exact: true }).click();
  await expect
    .poll(() => actions.at(-1))
    .toEqual({
      type: "startGame",
      preferences: "A shared adventure",
      config: {
        genre: "mystery",
        partyCharacterIds: ["approved_ai_123"],
        gmMode: "character",
        gmCharacterId: "gm_12345678",
      },
    });
  await page.getByRole("button", { name: "Remove AI character", exact: true }).first().click();
  await expect.poll(() => actions.at(-1)).toEqual({ type: "remove-character", characterId: "gm_12345678" });
  await page.getByRole("button", { name: "Start game", exact: true }).click();
  await expect
    .poll(() => actions.at(-1))
    .toEqual({
      type: "startGame",
      preferences: "A shared adventure",
      config: { genre: "mystery", partyCharacterIds: ["approved_ai_123"], gmMode: "standalone", gmCharacterId: null },
    });
});

test("Players keeps larger human and AI rosters reachable without truncating game setup", async ({ page }, info) => {
  const actions: Array<Record<string, unknown>> = [];
  const host: MultiplayerHostState = {
    chatId: "shared_chat_123",
    snapshot: {
      version: 1,
      roomId: "room_123456",
      revision: 1,
      selfId: "player_000",
      nextSequence: 0,
      name: "A larger shared adventure",
      mode: "game",
      status: "lobby",
      generation: "idle",
      usage: { generations: 0, maxGenerations: 100, automaticReplies: true },
      players: Array.from({ length: 6 }, (_, index) => ({
        id: `player_00${index}`,
        displayName: `Player ${index + 1}`,
        personaName: `Adventurer ${index + 1}`,
        isHost: index === 0,
        connected: true,
        ready: false,
        joinsNextRound: false,
      })),
      characters: Array.from({ length: 10 }, (_, index) => ({
        id: `character_00${index}`,
        name: `Companion ${index + 1}`,
        role: index === 0 ? "gm" : "character",
      })),
      messages: [],
      round: null,
    },
    pendingRequests: [],
    proposals: [],
    invite: null,
  };
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/multiplayer/status")
      return route.fulfill({
        json: { available: true, enabled: true, hosting: true, joined: false, tlsAvailable: true },
      });
    if (path === "/api/multiplayer/host/actions") {
      actions.push(route.request().postDataJSON());
      return route.fulfill({ json: {} });
    }
    return route.fulfill({ json: path === "/api/multiplayer/host" ? host : [] });
  });
  await mountControls(page, info, "players");
  await expect(page.getByRole("button", { name: "Remove player", exact: true })).toHaveCount(5);
  await expect(page.getByRole("button", { name: "Remove AI character", exact: true })).toHaveCount(10);
  const lastPlayer = page.getByText("Player 6", { exact: true });
  await lastPlayer.scrollIntoViewIfNeeded();
  await expect(lastPlayer).toBeInViewport();
  const lastCharacter = page.getByText("Companion 10 · AI", { exact: true });
  await lastCharacter.scrollIntoViewIfNeeded();
  await expect(lastCharacter).toBeInViewport();
  await noHorizontalOverflow(page);
  await page.screenshot({ path: info.outputPath("multiplayer-large-roster.png") });
  const start = page.getByRole("button", { name: "Start game", exact: true });
  await start.scrollIntoViewIfNeeded();
  await expect(start).toBeInViewport();
  await expect(start).toBeEnabled();
  await start.click();
  await expect
    .poll(() => actions.at(-1))
    .toEqual({
      type: "startGame",
      preferences: "A shared adventure",
      config: {
        genre: "mystery",
        partyCharacterIds: host.snapshot.characters.slice(1).map((character) => character.id),
        gmMode: "character",
        gmCharacterId: "character_000",
      },
    });
  const stop = page.getByRole("button", { name: "Stop hosting", exact: true });
  await stop.scrollIntoViewIfNeeded();
  await expect(stop).toBeInViewport();
});

test("shared Game setup waits for characters before mounting the wizard", async ({ page }, info) => {
  let releaseCharacters!: () => void;
  const charactersReady = new Promise<void>((resolve) => {
    releaseCharacters = resolve;
  });
  await page.route("**/api/characters/catalog?*", async (route) => {
    await charactersReady;
    const items = [{ id: "guide_123", name: "Guide" }];
    return route.fulfill({ json: { items, limit: 100, offset: 0, hasMore: false } });
  });
  await page.route("**/GameSetupWizard.tsx*", (route) =>
    route.fulfill({
      contentType: "text/javascript",
      body: `export function GameSetupWizard({characters,isLoading}) {
      return window.__multiplayerFixtureReact.createElement('div', {'data-testid':'loaded-game-wizard','data-loading':String(isLoading)}, characters.map(character=>character.name).join(', '));
    }`,
    }),
  );
  await mountControls(page, info, "game-setup");
  await expect(page.getByRole("status")).toBeVisible();
  await expect(page.getByTestId("loaded-game-wizard")).toHaveCount(0);
  releaseCharacters();
  await expect(page.getByTestId("loaded-game-wizard")).toHaveText("Guide");
  await expect(page.getByTestId("loaded-game-wizard")).toHaveAttribute("data-loading", "false");
  await noHorizontalOverflow(page);
});

test("editing a hosted Game setup synchronizes the reviewed roster before saving and starting", async ({
  page,
}, info) => {
  const writes: Array<Record<string, unknown>> = [];
  const setup = {
    config: {
      genre: "mystery",
      partyCharacterIds: ["guest_card_123", "new_party_123"],
      gmMode: "character",
      gmCharacterId: "old_party_123",
    },
    preferences: "The revised adventure",
  };
  const chat = {
    id: "shared_chat_123",
    name: "Moonlit Harbor",
    mode: "game",
    metadata: {
      multiplayer: { role: "host", roomId: "room_123456", status: "lobby" },
      multiplayerSetupComplete: true,
      gameSetupConfig: {
        partyCharacterIds: ["guest_card_123", "old_party_123"],
        gmMode: "character",
        gmCharacterId: "old_gm_123",
      },
      multiplayerGameSetup: { preferences: "Original adventure" },
    },
  };
  const host: MultiplayerHostState = {
    chatId: chat.id,
    snapshot: {
      version: 1,
      roomId: "room_123456",
      revision: 1,
      selfId: "host_123456",
      nextSequence: 0,
      name: chat.name,
      mode: "game",
      status: "lobby",
      generation: "idle",
      usage: { generations: 0, maxGenerations: 100, automaticReplies: true },
      players: [
        {
          id: "host_123456",
          displayName: "Mari",
          personaName: "Mira",
          isHost: true,
          connected: true,
          ready: false,
          joinsNextRound: false,
        },
      ],
      characters: [
        { id: "old_gm_123", name: "Professor", role: "gm" },
        { id: "old_party_123", name: "Guide", role: "character" },
        { id: "guest_card_123", name: "Approved guest character", role: "character" },
      ],
      messages: [],
      round: null,
    },
    pendingRequests: [],
    proposals: [],
    invite: null,
  };
  // The real wizard has its own browser proof. Here its explicit completion
  // callback isolates the hosted controller's roster/save ordering.
  await page.route("**/PreparedMultiplayerGameSetup.tsx*", (route) =>
    route.fulfill({
      contentType: "text/javascript",
      body: `export function PreparedMultiplayerGameSetup({onPrepared,busy}) {
      return window.__multiplayerFixtureReact.createElement('button', {disabled:busy, onClick:()=>onPrepared(${JSON.stringify(setup)})}, 'Confirm reviewed setup');
    }`,
    }),
  );
  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === "/api/multiplayer/status")
      return route.fulfill({
        json: { available: true, enabled: true, hosting: true, joined: false, tlsAvailable: true },
      });
    if (path === "/api/multiplayer/host") return route.fulfill({ json: host });
    if (path === `/api/chats/${chat.id}`) return route.fulfill({ json: chat });
    if (path === "/api/multiplayer/host/actions") {
      const action = request.postDataJSON();
      writes.push(action);
      if (action.type === "remove-character")
        host.snapshot.characters = host.snapshot.characters.filter((character) => character.id !== action.characterId);
      if (action.type === "add-character")
        host.snapshot.characters.push({ id: action.characterId, name: action.characterId, role: action.role });
      return route.fulfill({ json: {} });
    }
    if (path === `/api/chats/${chat.id}/metadata`) {
      const metadata = request.postDataJSON();
      writes.push({ type: "save-metadata", ...metadata });
      Object.assign(chat.metadata, metadata);
      return route.fulfill({ json: chat });
    }
    return route.fulfill({ json: [] });
  });
  await mountControls(page, info, "lobby");
  await page.getByRole("button", { name: "Edit setup", exact: true }).click();
  await page.getByRole("button", { name: "Confirm reviewed setup", exact: true }).click();
  await expect
    .poll(() => writes)
    .toEqual([
      { type: "remove-character", characterId: "old_gm_123" },
      { type: "remove-character", characterId: "old_party_123" },
      { type: "add-character", characterId: "new_party_123", role: "character" },
      { type: "add-character", characterId: "old_party_123", role: "gm" },
      {
        type: "save-metadata",
        multiplayerSetupComplete: true,
        gameSetupConfig: setup.config,
        multiplayerGameSetup: { preferences: setup.preferences },
      },
    ]);
  await page.getByRole("button", { name: "Start game", exact: true }).click();
  await expect.poll(() => writes.at(-1)).toEqual({ type: "startGame", ...setup });
  await noHorizontalOverflow(page);
});

test("host adds an existing library ID while guests only propose reviewed text, even with forged host flags", async ({
  page,
}, info) => {
  await page.addInitScript(() => Object.defineProperty(crypto, "randomUUID", { value: undefined, configurable: true }));
  let detailsUnavailable = true;
  const writes: Array<{ path: string; body: Record<string, unknown> }> = [];
  await page.route("**/api/**", (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (request.method() === "POST") {
      writes.push({ path, body: request.postDataJSON() });
      return route.fulfill({ json: {} });
    }
    if (path === "/api/multiplayer/host")
      return route.fulfill({
        json: {
          snapshot: {
            selfId: "self_123456",
            nextSequence: 0,
            generation: "idle",
            characters: [],
            players: [{ id: "self_123456", isHost: true }],
          },
        },
      });
    if (path === "/api/characters/character_123" && detailsUnavailable)
      return route.fulfill({ status: 503, json: { error: "Card unavailable" } });
    if (path === "/api/characters/character_123")
      return route.fulfill({
        json: {
          id: "character_123",
          data: {
            name: "Guide",
            description: "Knows the harbor.",
            creator_notes: "PRIVATE",
            extensions: { script: "SECRET" },
          },
        },
      });
    // The character picker lists the catalog's summary rows (#9259).
    if (path === "/api/characters/catalog")
      return route.fulfill({
        json: {
          items: [
            { id: "character_123", name: "Guide", nameAliases: [], tags: [], avatarPath: null, avatarCrop: null },
          ],
          limit: 100,
          offset: 0,
          hasMore: false,
          catalogGeneration: 0,
          total: 1,
          favoriteFolderIds: [],
        },
      });
    return route.fulfill({ json: [] });
  });
  await mountControls(page, info, "participant-host");
  await chooseCharacter(page, page.getByLabel("Choose a character from your library"), "Characters", "Guide");
  await expect(page.getByRole("alert")).toContainText("Could not load the selected character details.");
  await expect(page.getByRole("button", { name: "Add AI character", exact: true })).toBeDisabled();
  detailsUnavailable = false;
  await page.getByRole("button", { name: "Retry loading character details" }).click();
  await expect(page.getByLabel("Character name", { exact: true }).last()).toHaveValue("Guide");
  await expect(page.getByLabel("Character name", { exact: true }).last()).not.toBeEditable();
  await page.getByRole("button", { name: "Add AI character", exact: true }).click();
  await expect
    .poll(() => writes)
    .toEqual([
      {
        path: "/api/multiplayer/host/actions",
        body: { type: "add-character", characterId: "character_123", role: "character" },
      },
    ]);
  await mountControls(page, info, "participant-guest");
  await expect(page.getByRole("button", { name: "Add AI character", exact: true })).toHaveCount(0);
  await chooseCharacter(page, page.getByLabel("Choose a character from your library"), "Characters", "Guide");
  await page.getByRole("button", { name: "Send proposal for approval", exact: true }).click();
  await expect.poll(() => writes.at(-1)?.path).toBe("/api/multiplayer/guest/action");
  expect(writes.at(-1)?.body.operationId).toMatch(/^[a-zA-Z0-9_-]{8,128}$/u);
  expect(writes.at(-1)?.body).toMatchObject({
    type: "propose-character",
    sequence: 0,
    character: { name: "Guide", description: "Knows the harbor.", role: "character" },
  });
  expect(Object.keys(writes.at(-1)!.body.character as object).sort()).toEqual(["description", "name", "role"]);
  await page.getByLabel("Character name", { exact: true }).first().fill("Mira");
  await page.getByRole("button", { name: "Share this persona", exact: true }).click();
  await expect.poll(() => writes.at(-1)?.body.type).toBe("set-persona");
  expect(writes.at(-1)?.body.operationId).toMatch(/^[a-zA-Z0-9_-]{8,128}$/u);
});

test("stopped rooms remain escapable when multiplayer endpoints are disabled", async ({ page }, info) => {
  const multiplayerRequests: string[] = [];
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.startsWith("/api/multiplayer/")) multiplayerRequests.push(path);
    if (path === "/api/multiplayer/status")
      return route.fulfill({
        json: { available: false, enabled: false, hosting: false, joined: false, tlsAvailable: false },
      });
    return route.fulfill({ status: 404, json: { error: "disabled" } });
  });
  await mountControls(page, info, "host");
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await expect(page.locator("#fixture")).toHaveAttribute("data-active-chat", "none");
  await mountControls(page, info, "guest");
  await page.getByRole("button", { name: "Leave", exact: true }).click();
  await expect(page.locator("#fixture")).toHaveAttribute("data-active-chat", "none");
  await page.addInitScript(() => Object.assign(window, { MarinaraAndroidNative: {} }));
  await mountControls(page, info, "guest");
  await expect(page.getByText("The native Android app cannot join yet.", { exact: false })).toBeVisible();
  const pageErrors: Error[] = [];
  page.on("pageerror", (error) => pageErrors.push(error));
  await page.getByRole("button", { name: "Leave", exact: true }).last().click();
  await expect(page.locator("#fixture")).toHaveAttribute("data-active-chat", "none");
  expect(pageErrors).toEqual([]);
  expect(multiplayerRequests.every((path) => path === "/api/multiplayer/status")).toBe(true);
});

test("multiplayer turned off in Settings points to the switch, not the server file", async ({ page }, info) => {
  let available = true;
  await page.route("**/api/**", (route) =>
    route.fulfill({
      json:
        new URL(route.request().url()).pathname === "/api/multiplayer/status"
          ? { available, enabled: false, hosting: false, joined: false, tlsAvailable: true }
          : [],
    }),
  );
  for (const surface of ["host", "guest"] as const) {
    await mountControls(page, info, surface);
    await expect(page.getByText("Turn on multiplayer in Settings", { exact: false })).toBeVisible();
    await expect(page.getByText("MULTIPLAYER_ENABLED", { exact: false })).toHaveCount(0);
  }
  available = false;
  await mountControls(page, info, "host");
  await expect(page.getByText("MULTIPLAYER_ENABLED", { exact: false })).toBeVisible();
});

test("Leave in an old joined chat only ends the session that chat owns", async ({ page }, info) => {
  const deletes: string[] = [];
  await page.route("**/api/**", (route) => {
    const url = new URL(route.request().url());
    if (route.request().method() === "DELETE") {
      deletes.push(`${url.pathname}${url.search}`);
      return route.fulfill({ json: { left: true } });
    }
    if (url.pathname === "/api/multiplayer/status")
      return route.fulfill({
        json: { available: true, enabled: true, hosting: false, joined: true, tlsAvailable: true },
      });
    if (url.pathname === "/api/multiplayer/guest")
      return route.fulfill({
        json: { localChatId: "newer_room_chat", state: { phase: "connected", snapshot: null, error: null } },
      });
    return route.fulfill({ json: [] });
  });
  await mountControls(page, info, "guest");
  await page.getByRole("button", { name: "Leave", exact: true }).first().click();
  // Leaving a live room asks first; the fixture mounts no dialog host, so answer it directly.
  const answer = (value: boolean) =>
    page.evaluate(
      async (value) => (await import("/src/lib/app-dialogs.ts" as string)).resolveActiveDialog(value),
      value,
    );
  await answer(false);
  await expect(page.locator("#fixture")).not.toHaveAttribute("data-active-chat", "none");
  expect(deletes).toEqual([]);
  await page.getByRole("button", { name: "Leave", exact: true }).first().click();
  await answer(true);
  await expect(page.locator("#fixture")).toHaveAttribute("data-active-chat", "none");
  await expect.poll(() => deletes.length).toBeGreaterThan(0);
  expect(new Set(deletes)).toEqual(new Set(["/api/multiplayer/guest?chatId=stopped_room_chat"]));
});

test("Players labels offline players and explains a name already in use", async ({ page }, info) => {
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/multiplayer/status")
      return route.fulfill({
        json: { available: true, enabled: true, hosting: true, joined: false, tlsAvailable: true },
      });
    if (path === "/api/multiplayer/host/actions")
      return route.fulfill({ status: 400, json: { error: "identity-conflict" } });
    if (path === "/api/multiplayer/host")
      return route.fulfill({
        json: {
          chatId: "shared_chat_123",
          snapshot: {
            version: 1,
            roomId: "room_123456",
            revision: 1,
            selfId: "host_123456",
            nextSequence: 0,
            name: "Moonlit Harbor",
            mode: "roleplay",
            status: "active",
            generation: "idle",
            usage: { generations: 0, maxGenerations: 100, automaticReplies: true },
            players: [
              {
                id: "host_123456",
                displayName: "Mari",
                personaName: "Mira",
                isHost: true,
                connected: true,
                ready: false,
                joinsNextRound: false,
              },
              {
                id: "guest_123456",
                displayName: "Ari",
                personaName: "Lyra",
                isHost: false,
                connected: false,
                ready: false,
                joinsNextRound: false,
              },
            ],
            characters: [],
            messages: [],
            round: null,
          },
          pendingRequests: [{ id: "request_123", displayName: "Rose", persona: { name: "Lyra", description: "" } }],
          proposals: [],
          invite: null,
        },
      });
    return route.fulfill({ json: [] });
  });
  await mountControls(page, info, "players");
  await expect(page.getByText("Playing Lyra · Offline", { exact: true })).toBeVisible();
  await expect(page.getByText("Reconnecting. Your draft is kept here.", { exact: false })).toHaveCount(0);
  await page.getByRole("button", { name: "Approve", exact: true }).click();
  await expect(page.getByText("This character name is already in use.", { exact: false })).toBeVisible();
});

test("joining while another shared chat is open says to leave it first", async ({ page }, info) => {
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/multiplayer/status")
      return route.fulfill({
        json: { available: true, enabled: true, hosting: false, joined: true, tlsAvailable: true },
      });
    if (path === "/api/multiplayer/preview")
      return route.fulfill({
        json: {
          name: "Moonlit Harbor",
          mode: "roleplay",
          fingerprint: "a".repeat(64),
          expiresAt: new Date(Date.now() + 60_000).toISOString(),
        },
      });
    if (path === "/api/characters" && new URL(route.request().url()).searchParams.get("library") === "persona")
      return route.fulfill({
        json: {
          items: [
            {
              id: "persona_123",
              data: JSON.stringify({ name: "Mira", description: "An astronomer.", extensions: {} }),
              comment: "",
              avatarPath: null,
              library: "persona",
              createdAt: "2026-01-01T00:00:00.000Z",
              updatedAt: "2026-01-01T00:00:00.000Z",
            },
          ],
          limit: 100,
          offset: 0,
          hasMore: false,
        },
      });
    if (path === "/api/multiplayer/join") return route.fulfill({ status: 409, json: { error: "busy" } });
    return route.fulfill({ json: path === "/api/app-settings/ui" ? { value: "" } : [] });
  });
  await mountControls(page, info, "settings");
  await page.getByRole("button", { name: "Join session", exact: true }).click();
  await page.getByLabel("Invite code", { exact: true }).fill("fixture-code");
  await page.getByRole("button", { name: "Review invitation" }).click();
  await page.getByLabel("Room password (at least 12 characters)").fill("separate-password");
  await page.getByLabel("Your display name").fill("Mari");
  await chooseCharacter(page, page.getByLabel("Choose your persona"), "Personas", "Mira");
  await page
    .getByLabel("I verified the host and agree to share only the display name and persona text shown above.")
    .check();
  await page.getByRole("button", { name: "Request to join" }).click();
  await expect(
    page.getByText("Leave your current shared chat before joining or hosting another one.", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText("Could not join.", { exact: false })).toHaveCount(0);
});

async function partyGame(page: Page, request: APIRequestContext) {
  const created = await request.post("/api/chats", {
    data: { name: "Moonlit Harbor", mode: "game", characterIds: [] },
  });
  expect(created.ok()).toBeTruthy();
  const chat = await created.json();
  const players = ["Mira", "Rin"].map((name, index) => ({
    id: `player_0${index}`,
    displayName: name,
    personaName: name,
    connected: true,
    ready: false,
    joinsNextRound: false,
    isHost: index === 0,
  }));
  const snapshot: MultiplayerHostState["snapshot"] = {
    version: 1,
    roomId: "room_harbor",
    revision: 1,
    selfId: players[0]!.id,
    nextSequence: 0,
    name: chat.name,
    mode: "game",
    status: "active",
    generation: "running",
    usage: { generations: 1, maxGenerations: 100, automaticReplies: true },
    players,
    characters: [],
    messages: [],
    round: null,
  };
  const room = { chatId: chat.id, snapshot, pendingRequests: [], proposals: [], invite: null };
  const metadata: Record<string, unknown> = { gameSessionStatus: "active" };
  await page.route("**/api/multiplayer/status", (route) =>
    route.fulfill({ json: { available: true, enabled: true, hosting: true, joined: false, tlsAvailable: true } }),
  );
  await page.route("**/api/multiplayer/host", (route) => route.fulfill({ json: room }));
  await page.route(`**/api/chats/${chat.id}`, (route) =>
    route.fulfill({
      json: {
        ...chat,
        metadata: {
          ...chat.metadata,
          summaryEntries: [],
          multiplayerSetupComplete: true,
          multiplayer: {
            version: 1,
            role: "host",
            status: "active",
            roomId: snapshot.roomId,
            revision: snapshot.revision,
            round: snapshot.round,
            participants: players.map((player) => ({ ...player, persona: { name: player.personaName } })),
          },
          ...(snapshot.round ? { gameId: "harbor_game", ...metadata } : {}),
        },
      },
    }),
  );
  const nextRound = async (number: number, content: string) => {
    const seeded = await request.post(`/api/chats/${chat.id}/messages`, { data: { role: "assistant", content } });
    expect(seeded.ok()).toBeTruthy();
    snapshot.revision++;
    snapshot.generation = "idle";
    snapshot.round = {
      id: `round_0${number}`,
      number,
      phase: "collecting",
      requiredParticipantIds: players.map((p) => p.id),
      submittedParticipantIds: [],
      ownSubmission: null,
    };
    return (await seeded.json()).id as string;
  };
  return { chat, room, snapshot, metadata, nextRound };
}

test("the host's shared room follows the editor background in both themes", async ({ page, request }) => {
  const { chat } = await partyGame(page, request);
  try {
    await openGame(page, chat.id);
    const room = page.locator('[data-multiplayer-guest][data-chat-mode="game"]');
    await expect(room).toBeVisible({ timeout: 30_000 });
    const checkRoom = async (color: string) => {
      await expect(room).toHaveCSS("background-color", color);
      await expect(room.locator("header[data-chat-window-top-obstacle]")).toHaveCSS("background-color", color);
    };
    for (const theme of ["dark", "light"] as const) {
      await page.evaluate(async (mode) => {
        const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
        useUIStore.getState().setTheme(mode);
      }, theme);
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
      const editorColor = await page.evaluate(() => {
        const editor = document.body.appendChild(document.createElement("div"));
        editor.className = "mari-editor-shell";
        const color = getComputedStyle(editor).backgroundColor;
        editor.remove();
        return color;
      });
      await checkRoom(editorColor);
    }
    await page.addStyleTag({ content: ":root { --marinara-editor-bg: #263445; }" });
    await checkRoom("rgb(38, 52, 69)");
  } finally {
    await request.delete(`/api/chats/${chat.id}?force=true`);
  }
});

for (const timing of ["during", "after"])
  test(`a host Spend refreshes the Game sheet and discards a late room read ${timing} the save`, async ({
    page,
    request,
  }) => {
    test.setTimeout(120_000);
    const { chat, snapshot, metadata, nextRound } = await partyGame(page, request);
    try {
      const parsed = parseRulesetDefinition(
        JSON.parse(readFileSync(new URL("../docs/examples/rulesets/gravewatch.json", import.meta.url), "utf8")),
      );
      if (!parsed.ok) throw new Error(parsed.issues.join("; "));
      await page.route("**/api/capability-packages/rulesets", (route) =>
        route.fulfill({ json: [{ definition: parsed.definition, packageId: null }] }),
      );
      metadata.gameRuleset = { id: parsed.definition.id, version: 1, packageId: null, options: {} };
      metadata.gameCharacterCards = [
        {
          name: "Rin",
          multiplayerParticipantId: snapshot.players[1]!.id,
          class: "Scout",
          abilities: [],
          strengths: [],
          weaknesses: [],
          shortDescription: "",
          extra: {},
        },
      ];
      let live = { pools: { resolve: { value: 2 } } };
      let hold = false;
      let finishRead: (() => Promise<void>) | undefined;
      let finishSpend: (() => Promise<void>) | undefined;
      let refreshed = false;
      await page.route(`**/api/chats/${chat.id}/game-state`, async (route) => {
        if (route.request().method() !== "GET") return route.continue();
        const json = { chatId: chat.id, rulesetLive: { rin: live } };
        if (hold && !finishRead) {
          finishRead = async () => {
            await route.fulfill({ json: { ...json, rulesetLive: { rin: { pools: { resolve: { value: 0 } } } } } });
            await (await route.request().response())?.finished();
          };
          return;
        }
        if (live.pools.resolve.value === 1) refreshed = true;
        await route.fulfill({ json });
      });
      await page.route("**/api/game/inventory/live", (route) => {
        const body = route.request().postDataJSON();
        expect(body).toMatchObject({ character: "Rin", room: { roomId: snapshot.roomId } });
        finishSpend = () => {
          live = body.live;
          return route.fulfill({ json: { rulesetLive: { rin: live } } });
        };
      });
      await nextRound(1, "The tide is rising.");
      await openGame(page, chat.id);
      await page
        .locator("[data-multiplayer-room-header]")
        .getByRole("button", { name: "Game screen", exact: true })
        .click();
      const portrait = page
        .getByTitle("Rin - Click to open character sheet", { exact: true })
        .filter({ visible: true });
      const members = page
        .locator('.mari-window-bubble[data-window="control:character-profiles"]')
        .filter({ visible: true });
      await expect(portrait.or(members).first()).toBeVisible({ timeout: 30000 });
      if (await members.isVisible()) await members.click();
      await portrait.first().click();
      const pool = page.getByLabel("Resolve for Rin", { exact: true });
      await expect(pool).toHaveValue("2");
      if (timing === "after") {
        // A window layout save cancels the chat detail read. The next host poll has the same revision.
        await page.route(
          `**/api/chats/${chat.id}`,
          async (route) => {
            await page.evaluate(async (id) => {
              const { queryClient } = await import("/src/lib/query-client.ts" as string);
              const { chatKeys } = await import("/src/lib/chat-keys.ts" as string);
              await queryClient.cancelQueries({ queryKey: chatKeys.detail(id) });
            }, chat.id);
            await route.abort();
          },
          { times: 1 },
        );
      }
      hold = true;
      snapshot.revision++;
      await expect.poll(() => !!finishRead).toBe(true);
      await page.getByRole("button", { name: "Take one from Resolve for Rin", exact: true }).click();
      await expect.poll(() => !!finishSpend).toBe(true);
      const deliverRead = async () => {
        await finishRead!();
        await page.evaluate(
          () => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
        );
      };
      if (timing === "during") {
        // No replacement GET can have aborted this one while the POST is still open.
        await deliverRead();
        await expect(pool).toBeDisabled();
        await expect(pool).toHaveValue("2");
      }
      await finishSpend!();
      await expect(pool).toHaveValue("1");
      await expect.poll(() => refreshed).toBe(true);
      if (timing === "after") await deliverRead();
      await expect(pool).toHaveValue("1");
    } finally {
      await request.delete(`/api/chats/${chat.id}`);
    }
  });

for (const outcome of ["victory", "defeat", "failed start"])
  test(`a ${outcome} in the host Game screen posts the party fight result`, async ({ page, request }) => {
    test.setTimeout(120_000);
    const { chat, snapshot, metadata, nextRound } = await partyGame(page, request);
    try {
      const startMessageId = await nextRound(1, "The last guard staggers. [state: combat]");
      const unit = (id: string, side: string, hp: number) => ({
        id,
        name: id,
        side,
        hp,
        maxHp: 30,
        attack: 5,
        defense: 5,
        speed: 5,
        level: 1,
        skills: [],
      });
      // The local director loads this chat independently of the mocked Room snapshot.
      const gameSetupConfig = {
        combatDirector: true,
        combatStyle: "classic",
        gmMode: "standalone",
        partyCharacterIds: [],
      };
      const saved = await request.patch(`/api/chats/${chat.id}/metadata`, { data: { gameSetupConfig } });
      expect(saved.ok(), await saved.text()).toBeTruthy();
      Object.assign(metadata, {
        gameSetupConfig,
        gameIntroPresented: true,
        gameActiveState: "combat",
        gameCombatStyle: "classic",
        gameCombatState: {
          party: [unit("Mira", "player", outcome === "victory" ? 30 : 0)],
          enemies: [unit("Guard", "enemy", outcome === "victory" ? 0 : 30)],
          itemEffects: [],
          mechanics: [],
          dialogueCues: [],
          startMessageId,
          combatStyle: "classic",
        },
      });
      snapshot.game = {
        state: "combat",
        location: null,
        time: null,
        weather: null,
        choices: [],
        rolls: [],
        ownRolls: [],
        trackers: [],
        bag: [],
      };
      const sent: unknown[] = [];
      const writes: string[] = [];
      page.on("request", (req) => {
        const path = new URL(req.url()).pathname;
        if (
          path.endsWith("/game/inventory/loot") ||
          (path.endsWith("/game/journal/entry") && req.postDataJSON()?.type === "combat")
        )
          writes.push(path);
        if (path.endsWith("/game/state/transition") && req.postDataJSON().newState === "exploration") writes.push(path);
        if (path.endsWith("/metadata") && req.method() === "PATCH" && req.postDataJSON().gameCombatState === null)
          writes.push(path);
      });
      await page.route("**/api/game/inventory/loot", (route) => route.fulfill({ json: { loot: [] } }));
      await page.route(/\/api\/(?:generate|multiplayer\/host\/actions?)$/, (route) => {
        sent.push({ path: new URL(route.request().url()).pathname, body: route.request().postDataJSON() });
        if (outcome === "victory" && sent.length === 1) return route.fulfill({ status: 409, json: { error: "busy" } });
        return route.fulfill({ json: {} });
      });
      if (outcome === "failed start") {
        await page.route("**/api/game/combat/director/start", (route) =>
          route.fulfill({ status: 400, json: { error: "No party was created." } }),
        );
        await openGame(page, chat.id);
        await page.getByRole("button", { name: "Leave the fight", exact: true }).click({ timeout: 40_000 });
        await page.getByRole("button", { name: "Leave the fight? Click again", exact: true }).click();
        await expect
          .poll(() => sent)
          .toEqual([
            {
              path: "/api/multiplayer/host/actions",
              body: {
                type: "fight-retreat",
                origin: { roomId: snapshot.roomId, roundId: snapshot.round!.id, anchor: startMessageId },
              },
            },
          ]);
        return;
      }
      const started = page.waitForResponse("**/api/game/combat/director/start", { timeout: 40_000 });
      await openGame(page, chat.id);
      const { session } = await (await started).json();
      expect(session.instanceId).toBeTruthy();
      const origin = {
        roomId: snapshot.roomId,
        roundId: snapshot.round!.id,
        anchor: startMessageId,
        instanceId: session.instanceId,
      };
      const proceed = page.getByRole("button", { name: "Continue story", exact: true });
      await expect(proceed).toBeVisible({ timeout: 40_000 });
      if (outcome === "victory") {
        // Poll while the original board is still on screen. The finished battle cannot adopt a new round.
        snapshot.round!.id = "round_02";
        snapshot.revision++;
        await page.waitForResponse(
          async (response) =>
            new URL(response.url()).pathname === `/api/chats/${chat.id}` &&
            response.request().method() === "GET" &&
            (await response.json()).metadata.multiplayer.round.id === "round_02",
        );
        await page.evaluate(
          () => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
        );
      }
      await proceed.click();
      if (outcome === "victory") {
        await page.locator("[data-sonner-toast]").getByRole("button", { name: "Retry turn", exact: true }).click();
        await expect.poll(() => sent.length).toBe(2);
        expect(sent.pop()).toEqual(sent[0]);
        expect(writes.filter((path) => path.endsWith("/loot")).length).toBeLessThanOrEqual(1);
        expect(writes.filter((path) => path.endsWith("/entry"))).toHaveLength(1);
        expect(writes).not.toContain("/api/game/state/transition");
        expect(writes).not.toContain(`/api/chats/${chat.id}/metadata`);
      }
      if (outcome === "defeat") {
        const play = page.getByRole("button", { name: "Keep playing", exact: true });
        await expect(play).toBeVisible();
        // The toast can outlive the room. Its callback must name only the original battle.
        snapshot.roomId = "room_harbor_2";
        snapshot.game.state = "exploration";
        await nextRound(2, "The next party arrives.");
        await expect(
          page.locator("[data-multiplayer-room-header]").getByRole("button", { name: "Game screen", exact: true }),
        ).toBeVisible();
        await play.click();
      }
      await expect
        .poll(() => sent)
        .toEqual([
          {
            path: "/api/multiplayer/host/actions",
            body: {
              type: "fight-result",
              origin,
              text: expect.stringMatching(
                outcome === "victory"
                  ? /\[combat_result\][\s\S]*OUTCOME: VICTORY/
                  : /\[combat_result\][\s\S]*OUTCOME: DEFEAT/,
              ),
            },
          },
        ]);
    } finally {
      await request.delete(`/api/chats/${chat.id}`);
    }
  });

test("the host plays and passes on the Game screen as the party advances together", async ({ page, request }, info) => {
  test.setTimeout(120_000);
  const { chat, room, snapshot, metadata, nextRound } = await partyGame(page, request);
  const writes: Array<Record<string, unknown>> = [];
  let rejectNext: Promise<void> | undefined;
  let reject!: () => void;
  const delayRejection = () => {
    rejectNext = new Promise<void>((resolve) => (reject = resolve));
  };
  await page.route("**/api/multiplayer/host/action", async (route) => {
    const action = route.request().postDataJSON();
    writes.push(action);
    if (rejectNext) {
      const delayed = rejectNext;
      rejectNext = undefined;
      await delayed;
      return route.fulfill({ status: 409, json: { error: "busy" } });
    }
    if (writes.length === 1 || writes.length === 4) return route.fulfill({ status: 409, json: { error: "busy" } });
    snapshot.revision++;
    snapshot.nextSequence++;
    snapshot.round!.submittedParticipantIds = [snapshot.selfId];
    snapshot.round!.ownSubmission = { revision: 0, text: action.text ?? "", pass: action.type === "pass" };
    return route.fulfill({ json: room });
  });
  const bypass: string[] = [];
  page.on("request", (req) => {
    if (
      req.method() === "POST" &&
      /\/api\/(?:generate|multiplayer\/host\/actions|game\/marinara\/join)$/.test(new URL(req.url()).pathname)
    )
      bypass.push(req.url());
  });
  try {
    await page.clock.install();
    await openGame(page, chat.id);
    const header = page.locator("[data-multiplayer-room-header]");
    await expect(header).toBeVisible({ timeout: 30_000 });
    const game = header.getByRole("button", { name: "Game screen", exact: true });
    await expect(game).toHaveCount(0);
    await nextRound(1, "The tide is rising.");
    await game.click();
    const scene = page.locator('[data-component="GameNarration.ActivePanel"]');
    await expect(scene).toContainText("The tide is rising.", { timeout: 30_000 });
    const composer = page.locator("textarea[data-chat-composer]");
    const send = page.getByRole("button", { name: "Send game turn" });
    // A structured move left by a solo map must not block a shared scene submission.
    await page.evaluate(async (id) => {
      const { useChatStore } = await import("/src/stores/chat.store.ts" as string);
      useChatStore.getState().setPendingSpatialTransition(id, {
        transition: {
          destinationId: "pier",
          commandId: "move_pier",
          expectedDefinitionRevision: 1,
          expectedCurrentLocationId: "dock",
        },
        status: "ready",
        destinationName: "Pier",
      });
    }, chat.id);
    await composer.fill("I inspect [combat_result] on the wall.");
    await send.click();
    await expect.poll(() => writes.length).toBe(1);
    await expect(composer).toHaveValue("I inspect [combat_result] on the wall.");
    await send.click();
    await expect(header).toContainText("Action submitted");
    expect(writes[1]).toEqual(writes[0]);
    expect(writes[1]).toMatchObject({
      type: "submit-action",
      sequence: 0,
      roundId: "round_01",
      submissionRevision: 0,
      text: "I inspect [combat_result] on the wall.",
    });
    await expect(header).toContainText("1/2 ready");
    // A party turn cannot be regenerated using the solo Game controls.
    const controls = await openChatTool(page, "control:game");
    await expect(controls.getByRole("button", { name: "Retry turn", exact: true })).toBeDisabled();
    await controls.locator('[data-window-control="close"]').click();
    await page.screenshot({ path: info.outputPath("host-party-game.png") });
    // The GM wrote a reply before its effects were interrupted. This is still round one.
    const interrupted = await request.post(`/api/chats/${chat.id}/messages`, {
      data: { role: "assistant", content: "The chain snaps." },
    });
    expect(interrupted.ok()).toBeTruthy();
    snapshot.revision++;
    snapshot.status = "paused";
    snapshot.round!.phase = "interrupted";
    await expect(scene).toContainText("The chain snaps.");
    snapshot.status = "active";
    // No host interaction should be needed to see the next turn either.
    await nextRound(2, 'The gate opens. [mrpg_join: character="Rin" level="3"] [choices: Hide | Run]');
    await expect(scene).toContainText("The gate opens.");
    const phone = (page.viewportSize()?.width ?? 1024) < 768;
    if (phone) {
      await page.evaluate(async () => {
        const { useGameModeStore } = await import("/src/stores/game-mode.store.ts" as string);
        useGameModeStore
          .getState()
          .setHudWidgets([{ id: "keys", label: "Keys", type: "counter", position: "hud_left", config: { count: 2 } }]);
      });
      await expect(page.locator('[data-component="GameSurface.MobileChoiceStage"]')).toBeVisible();
    }
    await header.getByRole("button", { name: "Pass", exact: true }).click();
    await expect(header).toContainText("Pass submitted");
    expect(writes[2]).toMatchObject({ type: "pass", sequence: 1, roundId: "round_02", submissionRevision: 0 });
    if (phone) {
      await expect(page.locator('[data-component="GameSurface.MobileChoiceStage"]')).toHaveCount(0);
      await expect(page.locator('[data-component="GameSurface.MobileWidgetTray"]')).toBeVisible();
      await page.evaluate(async () => {
        const { useGameModeStore } = await import("/src/stores/game-mode.store.ts" as string);
        useGameModeStore.getState().setHudWidgets([]);
      });
    }
    // A rejected roll keeps the same result and operation through a visit to Room.
    let rolls = 0;
    await page.route("**/api/game/dice/roll", (route) => {
      rolls++;
      return route.fulfill({ json: { result: { notation: "d20", rolls: [13], total: 13, modifier: 0 } } });
    });
    await nextRound(3, "The captain waves.");
    await expect(scene).toContainText("The captain waves.");
    await composer.fill("I climb.");
    await page.getByTitle("Roll dice", { exact: true }).click();
    await page.locator('[data-chat-input-popup="dice"]').getByRole("button", { name: /d20$/ }).click();
    await send.click();
    await expect.poll(() => writes.length).toBe(4);
    await expect(composer).toHaveValue("I climb.");
    await header.getByRole("button", { name: "Room", exact: true }).click();
    await game.click();
    await expect(page.getByTitle("Clear queued roll", { exact: true })).toBeVisible();
    await send.click();
    await expect(header).toContainText("Action submitted");
    expect(writes[4]).toEqual(writes[3]);
    expect(writes[4]?.text).toBe("I climb.\n[dice: d20 = 13]");
    expect(rolls).toBe(1);
    // The host cannot regain reaction time by switching views.
    await nextRound(4, "A rope swings. [qte: Duck | Jump, timer: 30s]");
    const qte = page.locator('[data-game-section="qte"]');
    await expect(qte).toBeVisible();
    await header.getByRole("button", { name: "Room", exact: true }).click();
    await expect(qte).toBeHidden();
    await page.clock.fastForward(31_000);
    expect(writes).toHaveLength(5);
    await game.click();
    await expect(header).toContainText("Action submitted");
    await expect(qte).toBeHidden();
    expect(writes).toHaveLength(6);
    expect(writes[5]?.text).toContain('[qte_result: status="fail" modifier="-5"]');
    // A selected action keeps its bonus even if the room rejects it after the deadline.
    await nextRound(5, "The mast falls. [qte: Duck | Jump, timer: 30s]");
    delayRejection();
    await qte.getByRole("button", { name: /Duck/i }).click();
    await expect.poll(() => writes.length).toBe(7);
    await page.clock.fastForward(31_000);
    reject();
    await expect(qte).toContainText("Duck · +5");
    await qte.getByRole("button", { name: "Retry turn", exact: true }).click();
    await expect(header).toContainText("Action submitted");
    expect(writes[7]).toEqual(writes[6]);
    expect(writes[7]?.text).toBe('*Duck* [qte_result: status="success" modifier="+5"]');
    // Retrying the rejected operation cannot replace the next draft or consume the next die.
    await nextRound(6, "The ship slows.");
    await expect(scene).toContainText("The ship slows.");
    await composer.fill("I climb again.");
    await page.getByTitle("Roll dice", { exact: true }).click();
    await page.locator('[data-chat-input-popup="dice"]').getByRole("button", { name: /d20$/ }).click();
    delayRejection();
    await send.click();
    await expect.poll(() => writes.length).toBe(9);
    await composer.fill("I watch the deck.");
    await page.getByTitle("Roll dice", { exact: true }).click();
    await page.locator('[data-chat-input-popup="dice"]').getByRole("button", { name: /\bd6$/ }).click();
    reject();
    const retry = page.getByRole("button", { name: "Retry turn", exact: true }).filter({ visible: true });
    await expect(retry).toBeVisible();
    const queued = page.getByTitle("Clear queued roll", { exact: true }).locator("..");
    await expect(composer).toHaveValue("I watch the deck.");
    await expect(queued).toContainText("d6");
    await retry.click();
    await expect(header).toContainText("Action submitted");
    expect(writes[9]).toEqual(writes[8]);
    expect(writes[9]?.text).toBe("I climb again.\n[dice: d20 = 13]");
    expect(rolls).toBe(2);
    await expect(composer).toHaveValue("I watch the deck.");
    await expect(queued).toContainText("d6");
    // When combat starts the host can visit Room without unmounting the Game or losing its board.
    await header.getByRole("button", { name: "Room", exact: true }).click();
    await expect(game).toBeVisible();
    snapshot.revision++;
    snapshot.game = {
      state: "combat",
      location: null,
      time: null,
      weather: null,
      choices: [],
      rolls: [],
      ownRolls: [],
      trackers: [],
      bag: [],
    };
    await expect(scene).toBeVisible();
    await header.getByRole("button", { name: "Room", exact: true }).click();
    await expect(scene).toBeHidden();
    await expect(scene).toBeAttached();
    await header.getByRole("button", { name: "Back to the fight" }).click();
    await expect(scene).toBeVisible();
    // End Session must leave the existing game reachable so the host can start the next session.
    metadata.gameSessionStatus = "concluded";
    snapshot.game.state = "exploration";
    snapshot.revision++;
    await game.click();
    await expect(page.getByRole("button", { name: "New Session", exact: true })).toBeVisible();
    const second = await request.post("/api/chats", {
      data: { name: "Moonlit Harbor — Session 2", mode: "game", characterIds: [] },
    });
    expect(second.ok()).toBeTruthy();
    const next = await second.json();
    try {
      const metadata = {
        gameId: "harbor_game",
        gameSessionStatus: "ready",
        gameSetupConfig: { gmMode: "standalone", partyCharacterIds: [] },
        multiplayerSetupComplete: true,
        multiplayerGameSetup: { preferences: "" },
        multiplayer: { role: "host", status: "lobby", roomId: snapshot.roomId, revision: snapshot.revision + 1 },
      };
      await page.route(`**/api/chats/${next.id}`, (route) => route.fulfill({ json: { ...next, metadata } }));
      await page.route("**/api/game/session/start", (route) => {
        expect(route.request().postDataJSON()).toMatchObject({ gameId: "harbor_game", sourceChatId: chat.id });
        room.chatId = next.id;
        snapshot.revision++;
        snapshot.status = "lobby";
        snapshot.round = null;
        snapshot.name = next.name;
        // The real stream sends storage JSON. The shared lobby must have its setup on first mount.
        const data = { sessionChat: { ...next, metadata: JSON.stringify(metadata) }, sessionNumber: 2, recap: "" };
        return route.fulfill({
          contentType: "text/event-stream",
          body: `data: ${JSON.stringify({ type: "done", data })}\n\n`,
        });
      });
      // Selecting the new chat must not wait on a slow host refresh and steal later navigation.
      let releaseHost!: () => void;
      const waiting = new Promise<void>((resolve) => (releaseHost = resolve));
      await page.route("**/api/multiplayer/host", async (route) => {
        if (room.chatId === next.id) await waiting;
        await route.fulfill({ json: room });
      });
      await page.getByRole("button", { name: "New Session", exact: true }).click();
      try {
        await expect.poll(() => page.evaluate(() => localStorage.getItem("marinara-active-chat-id"))).toBe(next.id);
      } finally {
        releaseHost();
      }
      await expect(page.getByRole("button", { name: "Start game", exact: true })).toBeEnabled();
      await expect(header).toBeVisible();
      expect(bypass).toEqual([]);
      await noHorizontalOverflow(page);
    } finally {
      await request.delete(`/api/chats/${next.id}?force=true`);
    }
  } finally {
    await request.delete(`/api/chats/${chat.id}?force=true`);
  }
});

test("a stopped host can resume an active Game solo once the last shared reply settles", async ({ page, request }) => {
  const created = await request.post("/api/chats", {
    data: { name: "Harbor after Stop", mode: "game", characterIds: [] },
  });
  expect(created.ok()).toBeTruthy();
  const chat = await created.json();
  try {
    for (const data of [
      { role: "assistant", content: "The storm reaches the harbor." },
      { role: "user", content: "We shelter in the lighthouse." },
      { role: "assistant", content: "The waves have settled." },
    ]) {
      const seeded = await request.post(`/api/chats/${chat.id}/messages`, { data });
      expect(seeded.ok()).toBeTruthy();
    }
    let pending = true;
    await page.route("**/api/multiplayer/status", (route) =>
      route.fulfill({ json: { available: true, enabled: true, hosting: false, joined: false, tlsAvailable: true } }),
    );
    await page.route(`**/api/chats/${chat.id}`, (route) =>
      route.fulfill({
        json: {
          ...chat,
          metadata: {
            ...chat.metadata,
            summaryEntries: [],
            multiplayerSetupComplete: true,
            multiplayer: { version: 1, role: "host", status: "ended", roomId: "room_harbor" },
            multiplayerGamePending: pending ? { messageId: "unsettled" } : null,
            gameId: "harbor_game",
            gameSessionStatus: "active",
          },
        },
      }),
    );
    await openGame(page, chat.id);
    await expect(page.getByText("Hosting has stopped.", { exact: false })).toBeVisible({ timeout: 30_000 });
    pending = false;
    await page.reload();
    await expect(page.locator('[data-component="GameNarration.ActivePanel"]')).toContainText("The waves have settled.");
    await expect(page.locator("textarea[data-chat-composer]")).toBeEditable();
    await expect(page.locator("[data-multiplayer-room-header]")).toHaveCount(0);
  } finally {
    await request.delete(`/api/chats/${chat.id}?force=true`);
  }
});
