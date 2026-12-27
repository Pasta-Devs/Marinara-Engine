import { test, expect, type Page } from "@playwright/test";
import { createServer, type Server } from "node:http";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { multiplayerGuestDocument } from "../packages/server/src/services/multiplayer/guest-document";
import {
  MULTIPLAYER_GUEST_LABEL_KEYS,
  multiplayerGuestErrorLabelKey,
} from "../packages/client/src/features/multiplayer/multiplayer-guest-labels";
import {
  multiplayerErrorCodeSchema,
  type MultiplayerGuestState,
} from "../packages/shared/src/schemas/multiplayer.schema";

const root = fileURLToPath(new URL("../", import.meta.url));
const hostile =
  '<img src="https://evil.invalid/steal" onerror="window.pwned=1"><script>window.pwned=1</script><svg onload="parent.fetch(\'/api/secret\')"></svg><style>@import "https://evil.invalid/css";</style><iframe src="/api/secret"></iframe> javascript:alert(1) [download](data:text/html,evil)';
const initialState: MultiplayerGuestState = {
  phase: "connected",
  error: null,
  snapshot: {
    version: 1,
    roomId: "room_123456",
    selfId: "guest_123456",
    revision: 1,
    nextSequence: 0,
    name: "Room <img onerror=alert(1)>",
    mode: "roleplay",
    status: "active",
    generation: "idle",
    usage: { generations: 0, maxGenerations: 100, automaticReplies: true },
    players: [
      {
        id: "host_123456",
        displayName: "Host",
        personaName: "Host persona",
        isHost: true,
        connected: true,
        ready: false,
        joinsNextRound: false,
      },
      {
        id: "guest_123456",
        displayName: "Guest <script>",
        personaName: "Persona <svg>",
        isHost: false,
        connected: true,
        ready: false,
        joinsNextRound: false,
      },
    ],
    characters: [{ id: "ai_123456", name: "GM <img src=x>", role: "gm" }],
    messages: [
      {
        id: "message_123456",
        actorId: null,
        actorName: "AI <script>",
        kind: "assistant",
        text: hostile,
        reactions: [{ emoji: '<svg onload="alert(1)">', by: ["Host <script>"] }],
        createdAt: "2026-09-29T10:00:00.000Z",
      },
    ],
    round: null,
  },
};

let server: Server;
let origin = "";
let guestHtml = "";
let guestHeaders: Record<string, string> = {};
let parentBundle = "";
let privateRequests = 0;

test.beforeAll(async () => {
  const english = JSON.parse(await readFile(`${root}packages/client/src/localization/locales/en.json`, "utf8"));
  const labels = {
    ...Object.fromEntries(MULTIPLAYER_GUEST_LABEL_KEYS.map((key) => [key, english[`multiplayer.guest.${key}`]])),
    errors: Object.fromEntries(
      multiplayerErrorCodeSchema.options.map((key) => [key, english[multiplayerGuestErrorLabelKey(key)]]),
    ),
    modes: Object.fromEntries(
      ["conversation", "roleplay", "game"].map((key) => [key, english[`multiplayer.guest.modes.${key}`]]),
    ),
  };
  const document = multiplayerGuestDocument(
    {
      javascript: await readFile(`${root}packages/client/dist/multiplayer/guest.js`, "utf8"),
      css: await readFile(`${root}packages/client/dist/multiplayer/guest.css`, "utf8"),
    },
    "local-trusted-build-nonce-123456",
  );
  guestHtml = document.html;
  guestHeaders = document.headers;
  const bundle = await build({
    stdin: {
      sourcefile: "multiplayer-isolation-fixture.tsx",
      resolveDir: `${root}packages/client`,
      loader: "tsx",
      contents: `
        import React from 'react';
        import {createRoot} from 'react-dom/client';
        import {MultiplayerGuestFrame} from './src/features/multiplayer/MultiplayerGuestFrame';
        import {connectMultiplayerGuestFrame} from './src/features/multiplayer/multiplayer-guest-channel';
        const root=createRoot(document.getElementById('root'));
        let state=${JSON.stringify(initialState)};
        const labels=${JSON.stringify(labels)};
        const theme={mode:matchMedia('(prefers-color-scheme: light)').matches?'light':'dark',accent:'#c084fc'};
        window.proof={actions:[],errors:0,accept:true,holdActions:false,releases:[],setState(next){state=next;render()},labels};
        function render(){root.render(<MultiplayerGuestFrame state={state} labels={labels} theme={theme} title="Shared room" onAction={async action=>{window.proof.actions.push(action);if(window.proof.holdActions)await new Promise(resolve=>window.proof.releases.push(resolve));return window.proof.accept}} onProtocolError={()=>window.proof.errors++}/>)}
        if(location.search==='?manual'){
          const frame=document.createElement('iframe');frame.title='Shared room';frame.sandbox='allow-scripts';frame.src='/api/multiplayer/guest-view';
          document.getElementById('root').append(frame);
          window.proof.connectManual=()=>connectMultiplayerGuestFrame(frame,{initial:{state,labels,theme},onAction:async action=>{window.proof.actions.push(action);return true},onError:()=>window.proof.errors++});
        }else render();
      `,
    },
    bundle: true,
    format: "iife",
    target: "es2020",
    write: false,
    define: { "process.env.NODE_ENV": '"production"' },
  });
  parentBundle = bundle.outputFiles[0]!.text;
  server = createServer((req, res) => {
    if (req.url === "/api/secret") privateRequests += 1;
    if (req.url === "/api/multiplayer/guest-view") {
      res.writeHead(200, guestHeaders).end(guestHtml);
    } else if (req.url === "/fixture.js") {
      res.writeHead(200, { "Content-Type": "text/javascript" }).end(parentBundle);
    } else if (req.url === "/" || req.url === "/?manual") {
      res
        .writeHead(200, { "Content-Type": "text/html" })
        .end(
          '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body,#root{margin:0;width:100%;height:100%}iframe{width:100%;height:100%;border:0}</style><div id="root"></div><script src="/fixture.js"></script>',
        );
    } else {
      res.writeHead(404).end();
    }
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Missing isolation fixture address");
  origin = `http://127.0.0.1:${address.port}`;
});

test.afterAll(async () => {
  server?.closeAllConnections();
  await new Promise<void>((resolve) => server?.close(() => resolve()));
});

async function openGuest(page: Page) {
  await page.addInitScript(() => {
    const scope = window as unknown as Record<string, any>;
    scope.proofPorts = [];
    const NativeChannel = MessageChannel;
    scope.MessageChannel = class extends NativeChannel {
      constructor() {
        super();
        scope.proofPorts.push(this.port1);
      }
    };
    window.addEventListener("message", (event) => {
      if (event.ports.length && event.source === parent) scope.receivedProofPort = event.ports[0];
    });
    if (window === parent) {
      localStorage.setItem("marinara_admin_secret", "private-test-secret");
      document.cookie = "admin=private-test-cookie; SameSite=Strict";
      scope.MarinaraAndroidNative = {
        saveFile: () => {
          scope.nativeCalls = (scope.nativeCalls ?? 0) + 1;
        },
      };
    }
  });
  await page.goto(origin);
  const guest = page.frameLocator('iframe[title="Shared room"]');
  await expect(guest.getByText(hostile, { exact: true })).toBeVisible();
  return guest;
}

for (const [mode, color] of [
  ["dark", "rgb(18, 17, 20)"],
  ["light", "rgb(250, 248, 255)"],
] as const) {
  test(`the isolated guest uses the bundled ${mode} editor background`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: mode });
    const guest = await openGuest(page);
    await page.addStyleTag({ content: ":root { --marinara-editor-bg: #263445; }" });
    const room = guest.locator("[data-multiplayer-guest]");
    await expect(room).toHaveCSS("background-color", color);
    await expect(room.locator("header[data-chat-window-top-obstacle]")).toHaveCSS("background-color", color);
  });
}

test("production guest renders hostile data as inert text with no capabilities or network", async ({ page }) => {
  const requests: string[] = [];
  let downloads = 0;
  let popups = 0;
  page.on("request", (request) => requests.push(request.url()));
  page.on("download", () => downloads++);
  page.on("popup", () => popups++);
  const guest = await openGuest(page);
  await expect(guest.locator("img,iframe,style:not([nonce]),a,video,audio,object,embed")).toHaveCount(0);
  const guestFrame = page.frames().find((frame) => frame.url().endsWith("/api/multiplayer/guest-view"))!;
  const boundary = await guestFrame.evaluate(() => {
    const denied = (fn: () => unknown) => {
      try {
        fn();
        return false;
      } catch {
        return true;
      }
    };
    return {
      parent: denied(() => parent.document.body),
      storage: denied(() => localStorage.getItem("marinara_admin_secret")),
      cookie: denied(() => document.cookie),
      native: "MarinaraAndroidNative" in window,
      executed: "pwned" in window,
    };
  });
  expect(boundary).toEqual({ parent: true, storage: true, cookie: true, native: false, executed: false });
  await guest.getByRole("button", { name: /players/i }).click();
  await expect(guest.getByText("Guest <script>", { exact: false })).toBeVisible();
  await expect(guest.getByText("GM <img src=x>", { exact: true })).toBeVisible();
  await guest.getByRole("button", { name: /close players/i }).click();
  expect(
    requests.filter(
      (url) => ![`${origin}/`, `${origin}/fixture.js`, `${origin}/api/multiplayer/guest-view`].includes(url),
    ),
  ).toEqual([]);
  expect(downloads).toBe(0);
  expect(popups).toBe(0);
  expect(await page.evaluate(() => (window as any).nativeCalls ?? 0)).toBe(0);
});

test("closing the tab is no fault, so the player keeps their seat", async ({ page }) => {
  // The frame's own unload read as a protocol fault, and the guest left the room.
  await openGuest(page);
  const guestFrame = page.frames().find((frame) => frame.url().endsWith("/api/multiplayer/guest-view"))!;
  await guestFrame.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pagehide")));
  await new Promise((resolve) => setTimeout(resolve, 300));
  expect(await page.evaluate(() => (window as any).proof.errors)).toBe(0);
});

test("actions stay typed and rejected sends preserve the draft", async ({ page }) => {
  const guest = await openGuest(page);
  await page.evaluate(() => {
    (window as any).proof.accept = false;
  });
  await guest.getByRole("textbox").fill("My character waits.");
  await guest.getByRole("button", { name: /^send$/i }).click();
  await expect(guest.getByRole("textbox")).toHaveValue("My character waits.");
  await expect.poll(() => page.evaluate(() => (window as any).proof.actions.length)).toBe(1);
  expect(await page.evaluate(() => (window as any).proof.actions[0].type)).toBe("message");
  await guest.getByRole("button", { name: /^send$/i }).click();
  await expect.poll(() => page.evaluate(() => (window as any).proof.actions.length)).toBe(2);
  const retries = await page.evaluate(() => (window as any).proof.actions);
  expect(retries[1]).toEqual(retries[0]);
  await page.evaluate((state) => {
    (window as any).proof.setState({ ...state, phase: "reconnecting", error: "disconnected" });
  }, initialState);
  await expect(guest.getByRole("textbox")).toHaveValue("My character waits.");
  await expect(guest.getByRole("button", { name: /^send$/i })).toBeDisabled();
  await page.evaluate((state) => {
    (window as any).proof.setState({
      ...state,
      error: "stale-action",
      snapshot: { ...state.snapshot, revision: 2, nextSequence: 7 },
    });
    (window as any).proof.accept = true;
  }, initialState);
  await expect(guest.getByRole("button", { name: /^send$/i })).toBeEnabled();
  await guest.getByRole("button", { name: /^send$/i }).click();
  await expect(guest.getByRole("textbox")).toHaveValue("");
  const accepted = await page.evaluate(() => (window as any).proof.actions[2]);
  expect(accepted.operationId).not.toBe(retries[0].operationId);
  expect(accepted.sequence).toBe(7);
  await guest.getByRole("button", { name: /leave/i }).click();
  await expect.poll(() => page.evaluate(() => (window as any).proof.actions.at(-1).type)).toBe("leave");
});

test("Game HUD stays inert and choices only extend the player's draft", async ({ page }) => {
  const guest = await openGuest(page);
  const requests: string[] = [];
  page.on("request", (request) => requests.push(request.url()));
  const malicious = '<img src="https://evil.invalid/game" onerror="parent.fetch(\'/api/secret\')">';
  const state: MultiplayerGuestState = {
    ...initialState,
    snapshot: {
      ...initialState.snapshot!,
      mode: "game",
      revision: 2,
      players: initialState.snapshot!.players.map((player) => ({
        ...player,
        personaChangeRejected: player.id === initialState.snapshot!.selfId,
      })),
      messages: [
        ...initialState.snapshot!.messages,
        {
          id: "event_123456",
          actorId: null,
          actorName: "Host",
          kind: "event",
          text: "Untrusted fallback text",
          createdAt: "2026-09-29T10:00:01.000Z",
          event: { type: "host-pass", targetName: '<img src=x onerror="alert(1)">' },
        },
      ],
      round: {
        id: "round_123456",
        number: 1,
        phase: "collecting",
        requiredParticipantIds: ["host_123456", "guest_123456"],
        submittedParticipantIds: [],
        ownSubmission: null,
      },
      game: {
        state: "exploration",
        location: malicious,
        weather: '<svg onload="alert(1)">',
        time: "javascript:alert(1)",
        choices: [malicious],
        rolls: [{ label: "<script>alert(1)</script>", total: 12 }],
        trackers: [
          {
            ownerId: "guest_123456",
            name: "Scout",
            values: [{ label: "Health", value: '<iframe src="/api/secret">' }],
          },
        ],
        ownRolls: [],
        bag: [],
      },
    },
  };
  await page.evaluate((value) => (window as any).proof.setState(value), state);
  await expect(
    guest.getByText(
      "This character name is already in use. Choose a different name so messages and commands reach the right player.",
      { exact: true },
    ),
  ).toBeVisible();
  await expect(
    guest.getByText('The host recorded a pass. · <img src=x onerror="alert(1)">', { exact: true }),
  ).toBeVisible();
  await expect(guest.getByText("Untrusted fallback text", { exact: true })).toHaveCount(0);
  await guest.locator("summary").filter({ hasText: "Game status" }).click();
  await guest.getByRole("textbox").fill("My existing action.");
  await guest.getByRole("button", { name: `Add to your draft: ${malicious}`, exact: true }).click();
  await expect(guest.getByRole("textbox")).toHaveValue(`My existing action.\n${malicious}`);
  expect(await page.evaluate(() => (window as any).proof.actions)).toEqual([]);
  await expect(guest.locator("img,iframe,style:not([nonce]),a,svg[onload],script:not([nonce])")).toHaveCount(0);
  expect(requests).toEqual([]);
  await page.setViewportSize({ width: 390, height: 360 });
  await guest.getByRole("textbox").scrollIntoViewIfNeeded();
  await expect(guest.getByRole("textbox")).toBeInViewport();
  await guest.getByRole("button", { name: "Submit action", exact: true }).scrollIntoViewIfNeeded();
  await expect(guest.getByRole("button", { name: "Submit action", exact: true })).toBeInViewport();
  await guest.getByRole("button", { name: "Pass", exact: true }).scrollIntoViewIfNeeded();
  await expect(guest.getByRole("button", { name: "Pass", exact: true })).toBeInViewport();
  await expect(guest.getByRole("button", { name: "Leave", exact: true })).toBeInViewport();
  await page.evaluate(
    (value) =>
      (window as any).proof.setState({
        ...value,
        snapshot: { ...value.snapshot, revision: 3, mode: "roleplay", game: null, round: null, generation: "running" },
      }),
    state,
  );
  await expect(guest.getByRole("button", { name: /^send$/i })).toBeDisabled();
  await expect(guest.getByRole("textbox")).toHaveValue(`My existing action.\n${malicious}`);
});

test("larger human and AI rosters scroll without displacing guest actions", async ({ page }, info) => {
  const guest = await openGuest(page);
  const state: MultiplayerGuestState = {
    ...initialState,
    snapshot: {
      ...initialState.snapshot!,
      revision: 2,
      players: [
        ...initialState.snapshot!.players,
        ...Array.from({ length: 4 }, (_, index) => ({
          id: `player_00${index}`,
          displayName: `Player ${index + 3}`,
          personaName: `Adventurer ${index + 3}`,
          isHost: false,
          connected: true,
          ready: false,
          joinsNextRound: false,
        })),
      ],
      characters: Array.from({ length: 10 }, (_, index) => ({
        id: `character_00${index}`,
        name: `Companion ${index + 1}`,
        role: index === 0 ? "gm" : "character",
      })),
    },
  };
  await page.evaluate((value) => (window as any).proof.setState(value), state);
  await guest.getByRole("textbox").fill("My draft survives reviewing the whole party.");
  await guest.getByRole("button", { name: /players/i }).click();
  const players = guest.getByRole("region", { name: "Players", exact: true });
  await expect(players.locator("li")).toHaveCount(16);
  const lastPlayer = guest.getByText("Player 6", { exact: true });
  await lastPlayer.scrollIntoViewIfNeeded();
  await expect(lastPlayer).toBeInViewport();
  const lastCharacter = guest.getByText("Companion 10", { exact: true });
  await lastCharacter.scrollIntoViewIfNeeded();
  await expect(lastCharacter).toBeInViewport();
  await expect(guest.getByRole("button", { name: "Leave", exact: true })).toBeInViewport();
  await expect(guest.getByRole("textbox")).toBeInViewport();
  const frame = page.frames().find((item) => item.url().endsWith("/api/multiplayer/guest-view"))!;
  expect(await frame.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: info.outputPath("multiplayer-guest-large-roster.png") });
  await guest.getByRole("button", { name: "Close Players", exact: true }).click();
  await expect(guest.getByRole("textbox")).toHaveValue("My draft survives reviewing the whole party.");
  const gameState: MultiplayerGuestState = {
    ...state,
    snapshot: {
      ...state.snapshot!,
      revision: 3,
      mode: "game",
      players: [
        ...state.snapshot!.players,
        ...Array.from({ length: 24 }, (_, index) => ({
          id: `more_player_${index}`,
          displayName: `Adventurer ${index + 7} ${"from the distant northern harbor ".repeat(2)}`.slice(0, 80),
          personaName: `Persona ${index + 7}`,
          isHost: false,
          connected: true,
          ready: false,
          joinsNextRound: false,
        })),
      ],
      round: {
        id: "round_123456",
        number: 1,
        phase: "collecting",
        requiredParticipantIds: [],
        submittedParticipantIds: [],
        ownSubmission: null,
      },
    },
  };
  gameState.snapshot!.round!.requiredParticipantIds = gameState.snapshot!.players.map((player) => player.id);
  await page.evaluate((value) => (window as any).proof.setState(value), gameState);
  await expect(guest.getByRole("button", { name: "Submit action", exact: true })).toBeInViewport();
  await expect(guest.getByRole("button", { name: "Pass", exact: true })).toBeInViewport();
  await guest.getByRole("button", { name: "Players", exact: true }).click();
  await expect(players.locator("li")).toHaveCount(40);
  await lastCharacter.scrollIntoViewIfNeeded();
  await expect(lastCharacter).toBeInViewport();
  await expect(guest.getByRole("textbox")).toBeInViewport();
  await expect(guest.getByRole("button", { name: "Leave", exact: true })).toBeInViewport();
  await page.screenshot({ path: info.outputPath("multiplayer-guest-large-game-roster.png") });
  expect(await page.evaluate(() => (window as any).proof.actions.length)).toBe(0);
  expect(await page.evaluate(() => (window as any).proof.errors)).toBe(0);
});

test("strict channel rejects forged actions, unknown fields and oversized host messages", async ({ page }) => {
  await openGuest(page);
  const frame = page.frames().find((item) => item.url().endsWith("/api/multiplayer/guest-view"))!;
  await frame.evaluate(() => {
    (window as any).receivedProofPort.postMessage(
      JSON.stringify({
        type: "action",
        id: "forged_123456",
        action: { type: "download", operationId: "forged_123456", url: "/api/secret" },
      }),
    );
  });
  await expect.poll(() => page.evaluate(() => (window as any).proof.errors)).toBe(1);
  expect(await page.evaluate(() => (window as any).proof.actions)).toEqual([]);
  await page.reload();
  await expect(page.frameLocator("iframe").getByText(hostile, { exact: true })).toBeVisible();
  await page.evaluate(() => {
    (window as any).proofPorts.at(-1).postMessage("x".repeat(300_000));
  });
  await expect.poll(() => page.evaluate(() => (window as any).proof.errors)).toBe(1);
  await page.reload();
  await expect(page.frameLocator("iframe").getByText(hostile, { exact: true })).toBeVisible();
  await page.evaluate(() => {
    (window as any).proofPorts
      .at(-1)
      .postMessage(JSON.stringify({ type: "result", id: "result_123456", accepted: true, nativeAction: "saveFile" }));
  });
  await expect.poll(() => page.evaluate(() => (window as any).proof.errors)).toBe(1);
});

test("a full action queue rejects new work without losing the channel or active replay protection", async ({
  page,
}) => {
  const guest = await openGuest(page);
  const frame = page.frames().find((item) => item.url().endsWith("/api/multiplayer/guest-view"))!;
  await page.evaluate(() => {
    (window as any).proof.holdActions = true;
  });
  await frame.evaluate(() => {
    (window as any).channelResults = [];
    (window as any).receivedProofPort.addEventListener("message", (event: MessageEvent) => {
      const message = JSON.parse(event.data);
      if (message.type === "result") (window as any).channelResults.push(message);
    });
  });
  const postActions = (ids: string[]) =>
    frame.evaluate((values) => {
      for (const id of values)
        (window as any).receivedProofPort.postMessage(
          JSON.stringify({
            type: "action",
            id,
            action: { type: "message", operationId: `operation_${id}`, sequence: 0, text: "A bounded action." },
          }),
        );
    }, ids);
  await postActions(["held_0001", "held_0002", "held_0003", "held_0004", "busy_0005"]);
  await expect.poll(() => page.evaluate(() => (window as any).proof.actions.length)).toBe(4);
  await expect
    .poll(() => frame.evaluate(() => (window as any).channelResults))
    .toEqual([{ type: "result", id: "busy_0005", accepted: false }]);
  expect(await page.evaluate(() => (window as any).proof.errors)).toBe(0);
  await page.evaluate(
    (state) =>
      (window as any).proof.setState({
        ...state,
        snapshot: { ...state.snapshot, revision: 2, name: "The channel stays connected" },
      }),
    initialState,
  );
  await expect(guest.getByRole("heading", { name: "The channel stays connected" })).toBeVisible();
  await page.evaluate(() => {
    (window as any).proof.holdActions = false;
    for (const release of (window as any).proof.releases) release();
  });
  await expect
    .poll(() => frame.evaluate(() => (window as any).channelResults.filter((item: any) => item.accepted).length))
    .toBe(4);
  await postActions(["after_0006"]);
  await expect.poll(() => page.evaluate(() => (window as any).proof.actions.length)).toBe(5);
  expect(await page.evaluate(() => (window as any).proof.errors)).toBe(0);
  await postActions(["busy_0005"]);
  await expect.poll(() => page.evaluate(() => (window as any).proof.errors)).toBe(1);
  expect(await page.evaluate(() => (window as any).proof.actions.length)).toBe(5);

  await page.reload();
  await expect(guest.getByText(hostile, { exact: true })).toBeVisible();
  await page.evaluate(() => {
    (window as any).proof.holdActions = true;
  });
  const reloaded = page.frames().find((item) => item.url().endsWith("/api/multiplayer/guest-view"))!;
  await reloaded.evaluate(() => {
    for (let index = 0; index < 70; index++)
      (window as any).receivedProofPort.postMessage(
        JSON.stringify({
          type: "action",
          id: `capacity_${index}`,
          action: { type: "message", operationId: `operation_${index}`, sequence: 0, text: "Hold or reject." },
        }),
      );
    // The active ID has left the 64-entry recent cache; it is still forbidden.
    (window as any).receivedProofPort.postMessage(
      JSON.stringify({
        type: "action",
        id: "capacity_0",
        action: { type: "message", operationId: "new_operation", sequence: 0, text: "Cannot alias a pending action." },
      }),
    );
  });
  await expect.poll(() => page.evaluate(() => (window as any).proof.errors)).toBe(1);
  expect(await page.evaluate(() => (window as any).proof.actions.length)).toBe(4);
});

test("LAN HTTP contexts without randomUUID retain cryptographic bootstrap and usable actions", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(crypto, "randomUUID", { configurable: true, value: undefined });
    const nativeRandom = crypto.getRandomValues.bind(crypto);
    Object.defineProperty(crypto, "getRandomValues", {
      configurable: true,
      value: (values: Uint8Array<ArrayBuffer>) => {
        (window as any).cryptographicIdCalls = ((window as any).cryptographicIdCalls ?? 0) + 1;
        return nativeRandom(values);
      },
    });
  });
  const guest = await openGuest(page);
  expect(await page.evaluate(() => (window as any).cryptographicIdCalls)).toBeGreaterThan(0);
  await guest.getByRole("textbox").fill("An action from a local HTTP connection.");
  await guest.getByRole("button", { name: /^send$/i }).click();
  await expect.poll(() => page.evaluate(() => (window as any).proof.actions.length)).toBe(1);
  expect(await page.evaluate(() => (window as any).proof.actions[0].operationId)).toMatch(/^[A-Za-z0-9_-]{8,64}$/u);
  await expect(guest.getByRole("textbox")).toHaveValue("");
  await guest.getByRole("button", { name: "Leave", exact: true }).click();
  await expect.poll(() => page.evaluate(() => (window as any).proof.actions.length)).toBe(2);
  expect(await page.evaluate(() => (window as any).proof.errors)).toBe(0);
});

test("an oversized UTF-8 draft stays editable without closing the channel", async ({ page }) => {
  const guest = await openGuest(page);
  const draft = "界".repeat(8_000);
  await guest.getByRole("textbox").fill(draft);
  await guest.getByRole("button", { name: /^send$/i }).click();
  await expect(guest.getByRole("button", { name: /^send$/i })).toBeEnabled();
  await expect(guest.getByRole("textbox")).toHaveValue(draft);
  expect(await page.evaluate(() => (window as any).proof.errors)).toBe(0);
  expect(await page.evaluate(() => (window as any).proof.actions.length)).toBe(0);
  await guest.getByRole("textbox").fill("A shorter draft.");
  await guest.getByRole("button", { name: /^send$/i }).click();
  await expect.poll(() => page.evaluate(() => (window as any).proof.actions.length)).toBe(1);
  await expect(guest.getByRole("textbox")).toHaveValue("");
  expect(await page.evaluate(() => (window as any).proof.errors)).toBe(0);
});

test("reconnect without a snapshot cannot erase room identity or revision binding", async ({ page }) => {
  for (const snapshot of [
    { ...initialState.snapshot!, roomId: "different_room" },
    { ...initialState.snapshot!, selfId: "different_self" },
    { ...initialState.snapshot!, revision: 0 },
  ]) {
    await openGuest(page);
    await page.evaluate(() =>
      (window as any).proof.setState({ phase: "reconnecting", snapshot: null, error: "disconnected" }),
    );
    await expect(page.frameLocator("iframe").getByText(hostile, { exact: true })).toHaveCount(0);
    await page.evaluate((state) => (window as any).proof.setState(state), { ...initialState, snapshot });
    await expect.poll(() => page.evaluate(() => (window as any).proof.errors)).toBe(1);
    expect(await page.evaluate(() => (window as any).proof.actions)).toEqual([]);
  }
});

test("a sibling cannot bootstrap the guest and a completed handshake cannot be replaced", async ({ page }) => {
  await page.goto(`${origin}/?manual`);
  await expect(page.locator('iframe[title="Shared room"]')).toBeVisible();
  const frame = page.frames().find((item) => item.url().endsWith("/api/multiplayer/guest-view"))!;
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        const sibling = document.createElement("iframe");
        sibling.sandbox.add("allow-scripts");
        sibling.srcdoc = `<script>const c=new MessageChannel();parent.frames[0].postMessage({channel:'marinara-multiplayer-guest-v1',token:'forged_123456'},'*',[c.port2]);parent.postMessage('sibling-sent','*');<\/script>`;
        const done = (event: MessageEvent) => {
          if (event.source === sibling.contentWindow && event.data === "sibling-sent") {
            window.removeEventListener("message", done);
            resolve();
          }
        };
        window.addEventListener("message", done);
        document.body.append(sibling);
      }),
  );
  await expect(frame.locator("#multiplayer-root")).toBeEmpty();
  await page.evaluate(() => (window as any).proof.connectManual());
  await expect(frame.getByText(hostile, { exact: true })).toBeVisible();
  await page.evaluate(() => {
    const replacement = new MessageChannel();
    replacement.port1.onmessage = () => {
      (window as any).replacementAccepted = true;
    };
    document
      .querySelector("iframe")!
      .contentWindow!.postMessage({ channel: "marinara-multiplayer-guest-v1", token: "replacement_123456" }, "*", [
        replacement.port2,
      ]);
  });
  await frame.getByRole("textbox").fill("The original channel stays active.");
  await frame.getByRole("button", { name: /^send$/i }).click();
  await expect.poll(() => page.evaluate(() => (window as any).proof.actions.length)).toBe(1);
  expect(await page.evaluate(() => (window as any).replacementAccepted ?? false)).toBe(false);
});

test("guest CSP denies even direct network attempts", async ({ page }) => {
  await openGuest(page);
  const frame = page.frames().find((item) => item.url().endsWith("/api/multiplayer/guest-view"))!;
  const before = privateRequests;
  const results = await frame.evaluate(async (url) => {
    const fetchDenied = await fetch(url, { credentials: "include" }).then(
      () => false,
      () => true,
    );
    const imageDenied = await new Promise<boolean>((resolve) => {
      const image = new Image();
      image.onload = () => resolve(false);
      image.onerror = () => resolve(true);
      image.src = url;
      document.body.append(image);
    });
    return { fetchDenied, imageDenied };
  }, `${origin}/api/secret`);
  expect(results).toEqual({ fetchDenied: true, imageDenied: true });
  expect(privateRequests).toBe(before);
});

test("direct guest navigation stays opaque and cannot bootstrap itself", async ({ page }) => {
  await page.goto(`${origin}/api/multiplayer/guest-view`);
  expect(
    await page.evaluate(() => {
      try {
        localStorage.setItem("escape", "1");
        return false;
      } catch {
        return true;
      }
    }),
  ).toBe(true);
  await expect(page.locator("#multiplayer-root")).toBeEmpty();
});

test("only the real host's messages carry the Host badge, whatever the persona name", async ({ page }) => {
  const guest = await openGuest(page);
  await page.evaluate((state) => {
    const snapshot = state.snapshot!;
    (window as any).proof.setState({
      ...state,
      snapshot: {
        ...snapshot,
        revision: 2,
        players: [
          ...snapshot.players,
          {
            id: "other_123456",
            displayName: "Other",
            personaName: "Mari",
            isHost: false,
            connected: true,
            ready: false,
            joinsNextRound: false,
          },
        ],
        messages: [
          {
            id: "message_host_1",
            actorId: "host_123456",
            actorName: "Mari",
            kind: "user",
            text: "Sent by the host.",
            createdAt: "2026-09-29T10:01:00.000Z",
          },
          {
            id: "message_other_1",
            actorId: "other_123456",
            actorName: "Mari",
            kind: "user",
            text: "Sent by a look-alike.",
            createdAt: "2026-09-29T10:02:00.000Z",
          },
        ],
      },
    });
  }, initialState);
  const fromHost = guest.locator("article").filter({ hasText: "Sent by the host." });
  await expect(fromHost.getByText("Host", { exact: true })).toBeVisible();
  const lookalike = guest.locator("article").filter({ hasText: "Sent by a look-alike." });
  await expect(lookalike).toBeVisible();
  await expect(lookalike.getByText("Host", { exact: true })).toHaveCount(0);
});

test("party map and local challenges only send a result on explicit submission", async ({ page }, info) => {
  const guest = await openGuest(page);
  const state: MultiplayerGuestState = {
    ...initialState,
    snapshot: {
      ...initialState.snapshot!,
      revision: 2,
      name: "The lantern keepers",
      mode: "game",
      round: {
        id: "round_123456",
        number: 3,
        phase: "collecting",
        requiredParticipantIds: ["host_123456", "guest_123456"],
        submittedParticipantIds: [],
        ownSubmission: null,
      },
      messages: [],
      game: {
        state: "exploration",
        location: "Dock",
        weather: null,
        time: null,
        choices: [],
        rolls: [],
        ownRolls: [],
        trackers: [],
        bag: [],
        adventure: {
          date: null,
          temperature: null,
          places: ["Dock", "Tower"],
          quests: [],
          map: {
            type: "node",
            points: [
              { x: 10, y: 15, label: "Dock", emoji: "⚓" },
              { x: 90, y: 85, label: "Tower", emoji: "" },
            ],
            party: 0,
            edges: [[0, 1]],
          },
          qte: { actions: ["Jump", "Dodge"], timer: 10 },
        },
      },
    },
  };
  const push = () => page.evaluate((value) => (window as any).proof.setState(value), state);
  const actions = () => page.evaluate(() => (window as any).proof.actions);
  const button = (name: string) => guest.getByRole("button", { name, exact: true });
  const submit = button("Submit result as my action");
  await push();
  const status = guest.locator("summary").filter({ hasText: "Game status" });
  await status.click();
  await expect(button("Dock")).toBeDisabled();
  await expect(button("Tower")).toHaveCSS("width", "40px");
  await button("Tower").click();
  await expect(guest.getByRole("textbox")).toHaveValue("Travel to Tower.");
  await page.screenshot({ path: info.outputPath("guest-map.png") });
  await status.click();
  await expect(button("Start timer · 10 s")).toBeDisabled();
  await guest.getByRole("textbox").fill("");
  await button("Start timer · 10 s").click();
  await button("Jump").click();
  await button("Players").click();
  await expect(submit).toBeHidden();
  await button("Close Players").click();
  await expect(guest.getByText("Player-reported result · Jump · +5")).toBeVisible();
  expect(await actions()).toHaveLength(0);
  await submit.click();
  await expect.poll(actions).toHaveLength(1);
  expect((await actions())[0]).toMatchObject({
    type: "submit-action",
    roundId: "round_123456",
    submissionRevision: 0,
    text: 'Player-reported result · Jump · +5 [qte_result: status="success" modifier="+5"]',
  });

  const snapshot = state.snapshot!;
  snapshot.round!.id = "round_123457";
  snapshot.revision++;
  snapshot.nextSequence++;
  snapshot.game!.adventure!.qte!.timer = 1;
  await push();
  await button("Start timer · 1 s").click();
  snapshot.revision++;
  await push();
  await expect(guest.getByText("Player-reported result · Time ran out · −5")).toBeVisible();
  expect(await actions()).toHaveLength(1);

  snapshot.round!.id = "round_123458";
  snapshot.revision++;
  delete snapshot.game!.adventure!.qte;
  snapshot.game!.bag.push({
    name: "Chalk",
    quantity: 1,
    equipped: false,
    control: { version: "c".repeat(43), actions: [], gear: false, on: false, bound: false },
  });
  await push();
  await expect(submit).toHaveCount(0);
  await guest.locator("summary").filter({ hasText: "Party minigames" }).click();
  await button("Match the runes").click();
  await button("Tile 1").click();
  await button("Tile 2").click();
  await button("Character").click();
  await expect(guest.getByText("Attempts · 1")).toBeHidden();
  await button("Character").click();
  await expect(guest.getByText("Attempts · 1")).toBeVisible();
  await expect(guest.getByRole("button", { name: /^Tile 1 ·/ })).toHaveAttribute("aria-pressed", "true");
  await page.screenshot({ path: info.outputPath("guest-runes.png") });
  await button("Pick the lock").click();
  await button("Start").click();
  const stop = button("Stop the pin");
  await stop.click();
  await button("Players").click();
  await expect(stop).toBeHidden();
  await button("Close Players").click();
  await expect(guest.getByText(/\d\/3 · Attempts · 1/)).toBeVisible();
  for (let i = 1; i < 5 && (await stop.isVisible()); i++) await stop.click();
  const lockResult =
    /^Player-reported result · (?:Lock opened in [3-5] tries|The lock is still closed after five tries)\./;
  const reported = guest.getByText(lockResult);
  await expect(reported).toBeVisible();
  expect(await actions()).toHaveLength(1);
  await submit.click();
  await expect.poll(actions).toHaveLength(2);
  expect((await actions())[1]).toMatchObject({
    type: "submit-action",
    roundId: "round_123458",
    sequence: 1,
    text: expect.stringMatching(lockResult),
  });
  expect(await page.evaluate(() => (window as any).proof.errors)).toBe(0);
});

test("party progress, inventory and skills follow the room without submitting a turn", async ({ page }, info) => {
  await page.emulateMedia({ colorScheme: "dark" });
  const guest = await openGuest(page);
  const state: MultiplayerGuestState = {
    ...initialState,
    snapshot: {
      ...initialState.snapshot!,
      revision: 2,
      name: "The lantern keepers",
      mode: "game",
      players: initialState.snapshot!.players.map((player) => ({
        ...player,
        displayName: player.isHost ? "Mari" : "Alex",
        personaName: player.isHost ? "Luna" : "Rowan",
        ready: player.isHost,
      })),
      round: {
        id: "round_123456",
        number: 3,
        phase: "collecting",
        requiredParticipantIds: ["host_123456", "guest_123456"],
        submittedParticipantIds: ["host_123456"],
        ownSubmission: null,
      },
      messages: [
        {
          id: "message_234567",
          actorId: "host_123456",
          actorName: "Luna",
          kind: "user",
          text: "I raise the lantern and wave to the ferryman.",
          createdAt: "2026-09-29T10:00:00.000Z",
        },
        {
          id: "message_345678",
          actorId: null,
          actorName: "Game Master",
          kind: "narrator",
          text: "[Narrator][main]A bell rings across the water. You recognize the crest of the old guard.\n[Ferryman] [side] [smiling]: Welcome aboard.",
          createdAt: "2026-09-29T10:00:01.000Z",
        },
      ],
      game: {
        state: "exploration",
        location: "North dock",
        weather: "Mist",
        time: "06:30",
        choices: ["Signal the boat", "Hide behind the barrels"],
        rolls: [],
        ownRolls: [],
        trackers: [{ ownerId: "guest_123456", name: "Rowan", values: [{ label: "HP", value: "12 / 15" }] }],
        bag: [{ name: "Brass key", quantity: 2, equipped: false }],
        adventure: {
          date: "Monday",
          temperature: "10°C",
          places: ["Beacon Hill"],
          quests: [
            { name: "Find the ferryman", completed: false, objectives: [{ text: "Reach the docks", completed: true }] },
          ],
          sheet: { className: "Scout", level: 3, abilities: ["Eagle Eye"] },
        },
      },
    },
  };
  await page.evaluate((value) => (window as any).proof.setState(value), state);
  const party = guest.getByRole("list", { name: "Party" });
  await expect(party).toContainText("Luna");
  await expect(party).toContainText("Rowan");
  await expect(guest.getByText(/A bell rings across the water/)).toContainText("Ferryman: Welcome aboard.");
  await expect(guest.getByText(/\[Narrator\]/)).toHaveCount(0);
  const input = guest.getByRole("textbox");
  await expect(input).toBeInViewport();
  await page.screenshot({ path: info.outputPath("party-round.png") });
  await guest.getByRole("button", { name: "Add to your draft: Signal the boat" }).click();
  const status = guest.locator("summary").filter({ hasText: "Game status" });
  await status.click();
  await expect(guest.getByText("Rowan · Scout · Level 3")).toBeVisible();
  await expect(guest.getByRole("region", { name: "Party quests" })).toContainText("Reach the docks");
  for (const action of ["Use Eagle Eye.", "Use Brass key.", "Travel to Beacon Hill."]) {
    await guest.getByRole("button", { name: "Add to your draft: " + action }).click();
  }
  await expect(input).toHaveValue("Signal the boat\nUse Eagle Eye.\nUse Brass key.\nTravel to Beacon Hill.");
  await page.screenshot({ path: info.outputPath("party-status.png") });
  await status.click();
  await guest.getByRole("button", { name: "Roll dice" }).click();
  const die = guest.getByRole("button", { name: "d20", exact: true });
  await expect(die).toBeDisabled();
  await input.fill("");
  await die.click();
  await expect(input).toHaveValue("/roll 1d20");
  expect(await page.evaluate(() => (window as any).proof.actions)).toEqual([]);
  await guest.getByRole("button", { name: "Submit action" }).click();
  await expect
    .poll(() => page.evaluate(() => (window as any).proof.actions))
    .toMatchObject([{ type: "submit-action", roundId: "round_123456", text: "/roll 1d20", submissionRevision: 0 }]);
  await page.evaluate(
    (value) =>
      (window as any).proof.setState({
        ...value,
        snapshot: {
          ...value.snapshot,
          revision: 3,
          mode: "roleplay",
          game: null,
          round: null,
          suggestions: ["Question the guard", "/trigger"],
        },
      }),
    state,
  );
  await expect(guest.getByRole("button", { name: "Add to your draft: /trigger" })).toBeDisabled();
  await guest.getByRole("button", { name: "Add to your draft: Question the guard" }).click();
  await expect(input).toHaveValue("Question the guard");
  expect(await page.evaluate(() => (window as any).proof.actions.length)).toBe(1);
});

test("a guest advances their own build and chooses how to use gear", async ({ page }, info) => {
  const guest = await openGuest(page);
  const state = structuredClone(initialState);
  const snapshot = state.snapshot!;
  snapshot.mode = "game";
  snapshot.round = {
    id: "round_123456",
    number: 3,
    phase: "collecting",
    requiredParticipantIds: ["host_123456", "guest_123456"],
    submittedParticipantIds: [],
    ownSubmission: null,
  };
  snapshot.game = {
    state: "exploration",
    location: null,
    weather: null,
    time: null,
    choices: [],
    rolls: [],
    ownRolls: [],
    trackers: [],
    adventure: {
      date: null,
      temperature: null,
      places: [],
      quests: [],
      progression: {
        version: "p".repeat(43),
        level: 10,
        xp: 3,
        fields: [
          { kind: "class", value: 0, choices: ["Tracker", "Huntsmaster"] },
          { kind: "row", value: 0, choices: ["", "front", "back"] },
        ],
      },
    },
    bag: [
      {
        name: "Torch",
        quantity: 1,
        equipped: false,
        control: {
          version: "t".repeat(43),
          actions: ["use"],
          gear: true,
          bound: false,
          on: false,
          inspect: true,
          useOptions: [{ label: "" }, { label: "Signal · Long", more: 1, lasts: 2 }],
        },
      },
    ],
  };
  const push = async () => {
    snapshot.revision++;
    await page.evaluate((value) => (window as any).proof.setState(value), state);
  };
  const actions = () => page.evaluate(() => (window as any).proof.actions);
  const button = (name: string) => guest.getByRole("button", { name, exact: true });
  await push();
  await button("Character").click();
  await guest.locator("summary").filter({ hasText: "Character progression" }).click();
  await guest.getByRole("button", { name: /^Active class ·/ }).click();
  await button("Huntsmaster").click();
  await page.screenshot({ path: info.outputPath("guest-progression.png") });
  await button("Apply change").click();
  await expect.poll(actions).toHaveLength(1);
  expect((await actions())[0]).toMatchObject({
    type: "game-build",
    field: 0,
    value: 1,
    version: "p".repeat(43),
    sequence: 0,
  });
  snapshot.nextSequence++;
  snapshot.game.adventure!.progression = {
    version: "r".repeat(43),
    fields: [
      { kind: "ruleset", label: "Level", min: 1, max: 20, value: 1, integer: true },
      { kind: "ruleset", label: "Backstory", multiline: true, value: "One\nTwo", max: 80 },
      { kind: "ruleset", label: "Weight", min: 1, max: 20, value: 1 },
    ],
  };
  await push();
  const level = guest.getByRole("spinbutton", { name: "Level" });
  await level.fill("21");
  await expect(button("Apply change")).toBeDisabled();
  await level.fill("12.5");
  await expect(button("Apply change")).toBeDisabled();
  await level.fill("2");
  await button("Apply change").click();
  await expect.poll(actions).toHaveLength(2);
  expect((await actions())[1]).toMatchObject({
    type: "game-build",
    field: 0,
    value: 2,
    version: "r".repeat(43),
    sequence: 1,
  });
  snapshot.nextSequence++;
  const progression = snapshot.game.adventure!.progression;
  progression.version = "s".repeat(43);
  progression.fields[0]!.value = 2;
  await push();
  const chooseField = guest.getByRole("button", { name: /^Choose a field ·/ });
  await chooseField.click();
  await button("Weight").click();
  await guest.getByRole("spinbutton", { name: "Weight" }).fill("12.5");
  await expect(button("Apply change")).toBeEnabled();
  await chooseField.click();
  await button("Backstory").click();
  const backstory = guest.getByRole("textbox", { name: "Backstory" });
  await expect(backstory).toHaveValue("One\nTwo");
  await expect(backstory).toHaveAttribute("maxlength", "80");
  await backstory.fill("One\nTwo\nThree");
  await button("Apply change").click();
  await expect.poll(actions).toHaveLength(3);
  expect((await actions())[2]).toMatchObject({
    type: "game-build",
    field: 1,
    value: "One\nTwo\nThree",
    version: progression.version,
    sequence: 2,
  });
  snapshot.nextSequence++;
  progression.version = "u".repeat(43);
  progression.fields[1]!.value = "One\nTwo\nThree";
  await push();
  await button("Your bag").click();
  const torch = guest.locator("summary").filter({ hasText: "Torch" });
  await torch.click();
  await button("Draft an inspection").click();
  await expect(guest.getByRole("textbox")).toHaveValue("I inspect my Torch carefully before trusting it.");
  expect(await actions()).toHaveLength(3);
  await guest.getByRole("textbox").fill("");
  await button("Character").click();
  await torch.click();
  await guest.getByRole("button", { name: /^Choose a use ·/ }).click();
  await button("Signal · Long").click();
  snapshot.usage.generations = snapshot.usage.maxGenerations;
  await push();
  await expect(button("Use and submit turn")).toBeDisabled();
  snapshot.usage.generations = 0;
  await push();
  await button("Use and submit turn").click();
  await expect.poll(actions).toHaveLength(4);
  expect((await actions())[3]).toMatchObject({
    type: "game-item",
    sequence: 3,
    command: { op: "use", more: 1, lasts: 2 },
  });
  await expect(button("Pass")).toBeDisabled();
  expect(await page.evaluate(() => (window as any).proof.errors)).toBe(0);
});

test("a guest manages their own sheet and bag and spends a turn only on item use", async ({ page }, info) => {
  await page.emulateMedia({ colorScheme: "dark" });
  const guest = await openGuest(page);
  const sheet = {
    class: "Scout",
    shortDescription: "Looks after the lighthouse.",
    abilities: ["Lookout\nNight vision"],
    strengths: ["Patient"],
    weaknesses: ["Impulsive"],
  };
  const character = { version: "a".repeat(43), sheet };
  const state: MultiplayerGuestState = {
    ...initialState,
    snapshot: {
      ...initialState.snapshot!,
      mode: "game",
      name: "The lantern keepers",
      players: [
        ...initialState.snapshot!.players.map((p) => ({ ...p, personaName: p.isHost ? "Luna" : "Rowan" })),
        { ...initialState.snapshot!.players[1]!, id: "guest_waiting", personaName: "Kai", joinsNextRound: true },
      ],
      round: {
        id: "round_123456",
        number: 2,
        phase: "collecting",
        requiredParticipantIds: ["host_123456", "guest_123456"],
        submittedParticipantIds: [],
        ownSubmission: null,
      },
      game: {
        state: "exploration",
        location: "Harbor",
        weather: null,
        time: null,
        choices: [],
        rolls: [],
        ownRolls: [],
        trackers: [],
        adventure: { date: null, temperature: null, places: [], quests: [], character },
        bag: [
          {
            name: "Lantern",
            quantity: 1,
            equipped: false,
            control: {
              version: "g".repeat(43),
              gear: true,
              bound: false,
              on: false,
              actions: ["wear", "bind", "switch", "use"],
            },
          },
          {
            name: "Chalk",
            quantity: 3,
            equipped: false,
            control: {
              version: "c".repeat(43),
              gear: false,
              bound: false,
              on: false,
              actions: [],
            },
          },
        ],
      },
    },
  };
  const snapshot = state.snapshot!;
  const push = async () => {
    snapshot.revision++;
    await page.evaluate((value) => (window as any).proof.setState(value), state);
  };
  const actions = () => page.evaluate(() => (window as any).proof.actions);
  const button = (name: string) => guest.getByRole("button", { name, exact: true });
  await push();
  const characterButton = button("Character");
  await expect(characterButton).toBeVisible();
  await guest.getByRole("textbox").fill("I light the beacon.");
  await characterButton.click();
  const sheetBars = guest.getByRole("region", { name: "Character" }).locator(".sticky");
  await expect(sheetBars).toHaveCount(2);
  for (const bar of await sheetBars.all()) {
    await expect(bar).toHaveCSS("background-color", "rgb(18, 17, 20)");
  }
  const description = guest.getByLabel("Description");
  await description.fill("Keeps watch over the harbor.");
  await button("Add · Strengths").click();
  await expect(button("Save sheet")).toBeDisabled();
  await guest.getByLabel("Strengths 2", { exact: true }).fill("Resourceful");
  await characterButton.click();
  await expect(guest.getByRole("textbox")).toHaveValue("I light the beacon.");
  await characterButton.click();
  state.phase = "reconnecting";
  await push();
  await expect(description).toBeDisabled();
  state.phase = "connected";
  await push();
  await expect(description).toBeEnabled();
  await expect(description).toHaveValue("Keeps watch over the harbor.");
  await page.screenshot({ path: info.outputPath("guest-sheet.png") });
  await page.evaluate(() => {
    (window as any).proof.accept = false;
  });
  await button("Save sheet").click();
  await expect.poll(actions).toHaveLength(1);
  await expect(description).toHaveValue("Keeps watch over the harbor.");
  await page.evaluate(() => {
    (window as any).proof.accept = true;
  });
  await button("Save sheet").click();
  await expect.poll(actions).toHaveLength(2);
  const [first, retry] = await actions();
  expect(retry).toEqual(first);
  expect(first).toEqual({
    type: "edit-sheet",
    operationId: expect.any(String),
    roundId: snapshot.round!.id,
    version: character.version,
    sequence: 0,
    sheet: { ...sheet, shortDescription: "Keeps watch over the harbor.", strengths: ["Patient", "Resourceful"] },
  });
  await expect(guest.getByText("Waiting for the room to update…")).toBeVisible();
  snapshot.nextSequence++;
  character.version = "b".repeat(43);
  character.sheet = first.sheet;
  await push();
  await description.fill("Unfinished edit");
  character.version = "d".repeat(43);
  character.sheet.shortDescription = "Updated on the host";
  await push();
  await expect(guest.getByText(/Your sheet changed while you were editing/)).toBeVisible();
  await expect(button("Save sheet")).toBeDisabled();
  await expect(description).toHaveValue("Unfinished edit");
  await button("Discard edits").click();
  await expect(description).toHaveValue("Updated on the host");
  await button("Your bag").click();
  await guest.locator("summary").filter({ hasText: "Lantern" }).click();
  await expect(button("Give")).toHaveCount(0);
  await expect(button("Bind")).toBeEnabled();
  await expect(button("Use and submit turn")).toBeEnabled();
  await expect(button("Turn on")).toBeEnabled();
  await button("Equip").click();
  await expect.poll(actions).toHaveLength(3);
  expect((await actions())[2]).toEqual({
    type: "game-item",
    command: { op: "equip" },
    roundId: snapshot.round!.id,
    operationId: expect.any(String),
    version: "g".repeat(43),
    sequence: 1,
  });
  snapshot.nextSequence++;
  // An ordinary gift still reaches a seated player who has submitted a move.
  snapshot.round!.submittedParticipantIds = ["host_123456"];
  snapshot.game!.bag[0]!.equipped = true;
  snapshot.game!.bag[0]!.control!.version = "h".repeat(43);
  await push();
  await expect(guest.locator("summary").filter({ hasText: "Lantern worn" })).toBeVisible();
  await guest.locator("summary").filter({ hasText: "Chalk" }).click();
  const count = guest.getByRole("spinbutton", { name: "Quantity" });
  await count.fill("3");
  await expect(button("Split stack")).toBeDisabled();
  await count.fill("2");
  await expect(button("Split stack")).toBeEnabled();
  await button("Choose a player").click();
  const choose = guest.getByRole("group", { name: "Choose a player" });
  await expect(choose.getByRole("button")).toHaveText(["Luna"]);
  await choose.getByRole("button", { name: "Luna" }).click();
  await page.screenshot({ path: info.outputPath("guest-bag.png") });
  await button("Give").click();
  await expect.poll(actions).toHaveLength(4);
  expect((await actions())[3]).toEqual({
    type: "game-item",
    command: { op: "give", recipientId: "host_123456", count: 2 },
    roundId: snapshot.round!.id,
    version: "c".repeat(43),
    operationId: expect.any(String),
    sequence: 2,
  });
  snapshot.nextSequence++;
  snapshot.round!.ownSubmission = { revision: 0, pass: true, text: "" };
  await push();
  await expect(guest.getByText(/before you submit or pass/)).toBeVisible();
  await expect(count).toBeDisabled();
  await characterButton.click();
  await expect(guest.getByRole("textbox")).toHaveValue("I light the beacon.");
  await expect(guest.getByText("Pass submitted")).toBeVisible();
  // Using an item spends the turn, even if the room snapshot arrives after the receipt.
  snapshot.round = { ...snapshot.round!, number: 3, id: "round_123457", ownSubmission: null };
  await push();
  await expect(button("Pass")).toBeEnabled();
  await characterButton.click();
  await guest.locator("summary").filter({ hasText: "Lantern worn" }).click();
  await expect(guest.getByText(/spends the item or a charge immediately/)).toBeVisible();
  await page.evaluate(() => {
    (window as any).proof.accept = false;
  });
  await button("Use and submit turn").click();
  await expect.poll(actions).toHaveLength(5);
  await expect(button("Use and submit turn")).toBeEnabled();
  await page.evaluate(() => {
    (window as any).proof.accept = true;
  });
  await button("Use and submit turn").click();
  await expect.poll(actions).toHaveLength(6);
  const uses = (await actions()).slice(4);
  expect(uses[1]).toEqual(uses[0]);
  expect(uses[1]).toEqual({
    type: "game-item",
    command: { op: "use" },
    roundId: snapshot.round.id,
    version: "h".repeat(43),
    operationId: expect.any(String),
    sequence: 3,
  });
  await expect(button("Pass")).toBeDisabled();
  await expect(button("Submit action")).toBeDisabled();
  snapshot.nextSequence++;
  snapshot.round.ownSubmission = { revision: 0, pass: false, text: "Lit the lantern.", itemUsed: true };
  await push();
  await expect(guest.getByText(/Lit the lantern/)).toBeVisible();
  await expect(button("Edit action")).toHaveCount(0);
  await expect(guest.getByRole("textbox")).toHaveValue("I light the beacon.");
  expect(await page.evaluate(() => (window as any).proof.errors)).toBe(0);
});

test("shared scene previews stay inside the sandbox and require a deliberate send", async ({ page }, info) => {
  const guest = await openGuest(page);
  const state = structuredClone(initialState);
  const snapshot = state.snapshot!;
  const push = async () => {
    snapshot.revision++;
    await page.evaluate((value) => (window as any).proof.setState(value), state);
  };
  const button = (name: string) => guest.getByRole("button", { name, exact: true });
  snapshot.mode = "game";
  snapshot.game = {
    state: "exploration",
    location: null,
    weather: null,
    time: null,
    choices: [],
    trackers: [],
    rolls: [],
    ownRolls: [],
    bag: [
      {
        name: "Chalk",
        quantity: 1,
        equipped: false,
        control: { version: "c".repeat(43), actions: [], gear: false, on: false, bound: false },
      },
    ],
  };
  snapshot.scene = { guests: false, current: null };
  await push();
  await expect(button("Shared scene")).toHaveCount(0);
  snapshot.scene.guests = true;
  await push();
  await button("Shared scene").click();
  const file = guest.getByLabel("Choose a scene file");
  const sample = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 224;
    canvas.height = 126;
    const context = canvas.getContext("2d")!;
    const sky = context.createLinearGradient(0, 0, 0, 126);
    sky.addColorStop(0, "#151840");
    sky.addColorStop(1, "#e75d57");
    context.fillStyle = sky;
    context.fillRect(0, 0, 224, 126);
    context.fillStyle = "#fde6a8";
    context.beginPath();
    context.arc(162, 58, 22, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = "#101226";
    context.beginPath();
    context.moveTo(0, 122);
    context.lineTo(0, 85);
    context.lineTo(52, 37);
    context.lineTo(112, 95);
    context.lineTo(137, 73);
    context.lineTo(195, 104);
    context.lineTo(224, 83);
    context.lineTo(224, 126);
    context.lineTo(0, 126);
    context.fill();
    return canvas.toDataURL("image/png").split(",")[1]!;
  });
  const requests: string[] = [];
  page.on("request", (request) => requests.push(request.url()));
  await file.setInputFiles({
    name: "private-original.png",
    mimeType: "image/png",
    buffer: Buffer.from(sample, "base64"),
  });
  const preview = guest.getByRole("img", { name: "Shared scene" });
  await expect(preview).toBeVisible();
  const background = guest.getByRole("checkbox", { name: "Use as room background", exact: true });
  const backdrop = guest.locator("[data-multiplayer-backdrop]");
  await expect(background).toHaveCount(0);
  await expect(backdrop).toHaveCount(0);
  await button("Character").click();
  await expect(preview).toBeHidden();
  await button("Character").click();
  await expect(preview).toBeVisible();
  await button("Players").click();
  await expect(preview).toBeHidden();
  await button("Close Players").click();
  await expect(preview).toBeVisible();
  expect(await page.evaluate(() => (window as any).proof.actions)).toHaveLength(0);
  await page.screenshot({ path: info.outputPath("guest-scene.png") });
  await button("Share with everyone").click();
  const actions = () => page.evaluate(() => (window as any).proof.actions);
  await expect.poll(actions).toHaveLength(1);
  const [action] = await actions();
  expect(action).toMatchObject({ type: "share-scene", replaces: null, media: { kind: "image" } });
  expect(Buffer.from(action.media.data, "base64")).toHaveLength(224 * 126 * 3);
  expect(JSON.stringify(action)).not.toContain("private-original");
  snapshot.nextSequence++;
  snapshot.scene = { guests: false, current: { id: "scene_photo", sender: snapshot.selfId, media: action.media } };
  await push();
  await expect(file).toHaveCount(0);
  await expect(button("Clear for everyone")).toBeVisible();
  // Sharing your own photo doesn't also choose it as your background.
  await expect(background).toBeVisible();
  await expect(background).not.toBeChecked();
  await expect(backdrop).toHaveCount(0);
  await background.check();
  await expect(backdrop).toBeVisible();
  await background.uncheck();
  await expect(backdrop).toHaveCount(0);
  await background.check();
  await expect(backdrop).toBeVisible();
  await button("Character").click();
  await expect(preview).toBeHidden();
  await expect(backdrop).toBeVisible();
  await page.screenshot({ path: info.outputPath("guest-room-background.png") });
  await button("Character").click();
  await expect(background).toBeChecked();
  snapshot.scene.current = {
    id: "scene_audio",
    sender: "host_123456",
    media: { kind: "sound", data: Buffer.alloc(80000, 128).toString("base64") },
  };
  await push();
  await expect(button("Clear for everyone")).toHaveCount(0);
  await expect(button("Play")).toBeVisible();
  await expect(background).toHaveCount(0);
  await expect(backdrop).toHaveCount(0);
  // Observe the real Web Audio source. The button alone can say Stop even if a render
  // closed the newly created context while resume() was pending.
  const body = guest.locator("body");
  await body.evaluate((element) => {
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      start.apply(this, args);
      const update = () => element.setAttribute("data-preview-audio", this.context.state);
      this.context.addEventListener("statechange", update);
      update();
    };
  });
  await button("Play").click();
  await expect(body).toHaveAttribute("data-preview-audio", "running", { timeout: 4000 });
  await button("Stop").click();
  await expect(button("Play")).toBeVisible();
  await expect(body).toHaveAttribute("data-preview-audio", "closed");
  await expect(guest.getByRole("alert")).toHaveCount(0);
  await expect(guest.locator("img,video,audio,object,embed")).toHaveCount(0);
  expect(await actions()).toHaveLength(1);
  expect(requests).toEqual([]);
});

test("a guest chooses a room background locally for one shared picture", async ({ page }) => {
  const guest = await openGuest(page);
  const requests: string[] = [];
  page.on("request", (request) => requests.push(request.url()));
  const state = structuredClone(initialState);
  const snapshot = state.snapshot!;
  const room = guest.locator("[data-multiplayer-guest]");
  const scene = room.getByRole("button", { name: /^Shared scene\b/u });
  const background = room.getByRole("checkbox", { name: "Use as room background", exact: true });
  const backdrop = room.locator("canvas[data-multiplayer-backdrop]");
  const show = async (current: NonNullable<typeof snapshot.scene>["current"]) => {
    snapshot.scene = { guests: false, current };
    // Wait for this snapshot to reach the sandbox before making any absence checks.
    snapshot.name = `Scene ${++snapshot.revision}`;
    await page.evaluate((value) => (window as any).proof.setState(value), state);
    await expect(room.getByRole("heading", { name: snapshot.name, exact: true })).toBeVisible();
  };
  const enable = async () => {
    await expect(backdrop).toHaveCount(0);
    if ((await scene.getAttribute("aria-expanded")) === "false") await scene.click();
    await expect(background).toBeVisible();
    await expect(background).not.toBeChecked();
    await background.check();
    await expect(backdrop).toBeVisible();
  };
  const photo = {
    id: "scene_photo",
    sender: "host_123456",
    media: { kind: "image" as const, data: Buffer.alloc(224 * 126 * 3, 83).toString("base64") },
  };
  await show(photo);
  await enable();
  await scene.click();
  await expect(scene).toHaveAttribute("aria-expanded", "false");
  await show(photo);
  await expect(backdrop).toBeVisible();
  await expect(backdrop).toHaveAttribute("aria-hidden", "true");
  await expect(backdrop).toHaveCSS("pointer-events", "none");
  expect(await backdrop.boundingBox()).toEqual(await room.boundingBox());
  await expect
    .poll(() =>
      backdrop.evaluate((canvas: HTMLCanvasElement) =>
        Array.from(canvas.getContext("2d")!.getImageData(0, 0, 1, 1).data),
      ),
    )
    .toEqual([83, 83, 83, 255]);

  photo.id = "scene_second";
  await show(photo);
  await enable();
  // Even the same sender reusing an id must not replace the picture behind the room without consent.
  photo.media.data = Buffer.alloc(224 * 126 * 3, 156).toString("base64");
  await show(photo);
  await enable();
  state.phase = "reconnecting";
  await show(photo);
  await expect(backdrop).toHaveCount(0);
  state.phase = "connected";
  await show(photo);
  await enable();
  await show({
    id: "scene_clip",
    sender: photo.sender,
    media: { kind: "clip", data: Buffer.alloc(72 * 40 * 3 * 9).toString("base64") },
  });
  await expect(room.getByRole("img", { name: "Shared scene" })).toBeVisible();
  await expect(background).toHaveCount(0);
  await expect(backdrop).toHaveCount(0);
  await show(photo);
  await enable();
  await show(null);
  await expect(backdrop).toHaveCount(0);
  await expect(scene).toHaveCount(0);
  await show(photo);
  await expect(backdrop).toHaveCount(0);
  await expect(room.locator("img,video,audio,object,embed")).toHaveCount(0);
  expect(await page.evaluate(() => (window as any).proof.actions)).toEqual([]);
  expect(await page.evaluate(() => (window as any).proof.errors)).toBe(0);
  expect(requests).toEqual([]);
});

test("equipment offers ask the recipient before moving gear and can be withdrawn", async ({ page }) => {
  const guest = await openGuest(page);
  const state = structuredClone(initialState);
  const snapshot = state.snapshot!;
  const hostId = "host_123456";
  const roundId = "game_turn_123";
  snapshot.mode = "game";
  snapshot.game = {
    state: "exploration",
    location: null,
    weather: null,
    time: null,
    choices: [],
    trackers: [],
    rolls: [],
    ownRolls: [],
    bag: [
      {
        name: "Ring",
        quantity: 1,
        equipped: false,
        control: { version: "z".repeat(43), actions: [], gear: true, bound: false, on: false },
      },
    ],
  };
  snapshot.round = {
    id: roundId,
    number: 1,
    phase: "collecting",
    requiredParticipantIds: [snapshot.selfId, hostId],
    submittedParticipantIds: [],
    ownSubmission: null,
  };
  const push = async () => {
    snapshot.revision++;
    await page.evaluate((value) => (window as any).proof.setState(value), state);
  };
  const button = (name: string) => guest.getByRole("button", { name, exact: true });
  const actions = () => page.evaluate(() => (window as any).proof.actions);
  snapshot.round.submittedParticipantIds = [hostId];
  await push();
  await button("Character").click();
  await guest.locator("summary").filter({ hasText: "Ring" }).click();
  await expect(button("Offer")).toHaveCount(0);
  const secondId = "second_guest";
  snapshot.players.push({ ...snapshot.players[1]!, id: secondId, displayName: "Kai", personaName: "Kai" });
  snapshot.round.requiredParticipantIds.push(secondId);
  snapshot.round.submittedParticipantIds = [];
  await push();
  await button("Choose a player").click();
  await button("Kai").click();
  await expect(button("Offer")).toBeEnabled();
  // A poll invalidates the earlier selection without silently substituting someone else.
  snapshot.round.submittedParticipantIds = [secondId];
  await push();
  await expect(button("Offer")).toBeDisabled();
  await button("Choose a player").click();
  const choices = guest.getByRole("group", { name: "Choose a player" });
  await expect(choices.getByRole("button")).toHaveText(["Host persona"]);
  await button("Host persona").click();
  await button("Offer").click();
  await expect.poll(actions).toHaveLength(1);
  expect((await actions())[0]).toMatchObject({
    type: "gear-offer",
    recipientId: hostId,
    count: 1,
    version: "z".repeat(43),
    roundId,
  });
  const offer = { id: "give_123456", item: "Ring", count: 1, sender: snapshot.selfId, recipient: hostId };
  snapshot.round.offer = offer;
  snapshot.nextSequence++;
  await push();
  await expect(button("Accept gear")).toHaveCount(0);
  await button("Withdraw offer").click();
  await expect.poll(actions).toHaveLength(2);
  expect((await actions())[1]).toMatchObject({ type: "gear-response", offerId: offer.id, accept: false });
  snapshot.round.offer = { ...offer, id: "give_678901", recipient: snapshot.selfId, sender: hostId };
  snapshot.nextSequence++;
  await push();
  await expect(guest.getByText(/damage on contact/u)).toBeVisible();
  await expect(button("Withdraw offer")).toHaveCount(0);
  await button("Accept gear").click();
  await expect.poll(actions).toHaveLength(3);
  expect((await actions())[2]).toMatchObject({ type: "gear-response", offerId: "give_678901", accept: true });
});

test("guest fight chooses own Classic and Tactical turns and lays a ruleset wall", async ({ page }, info) => {
  const guest = await openGuest(page);
  const state: MultiplayerGuestState = {
    ...initialState,
    snapshot: {
      ...initialState.snapshot!,
      mode: "game",
      messages: [],
      fight: {
        style: "classic",
        anchor: "fight_123456",
        id: "combat_123456",
        instanceId: "instance_123456",
        revision: 1,
        round: 1,
        over: false,
        actorId: "player",
        waitingOn: null,
        grid: null,
        deploy: null,
        log: [],
        prompt: null,
        combatants: [
          {
            id: "player",
            name: "Corwin",
            mine: true,
            side: "party",
            controller: null,
            player: "Guest",
            health: { value: 8, max: 10 },
            conditions: [],
            down: false,
            defeated: false,
          },
          {
            id: "wolf",
            name: "Wolf",
            mine: false,
            side: "enemy",
            controller: null,
            player: null,
            health: { value: 4, max: 9 },
            conditions: [],
            down: false,
            defeated: false,
          },
        ],
        options: [
          {
            id: "1",
            action: "attack",
            label: "attack",
            count: 1,
            pick: "targets",
            targetIds: ["wolf"],
            cells: [],
            moves: false,
          },
        ],
      },
    },
  };
  const fight = state.snapshot!.fight!;
  const push = () => {
    state.snapshot!.revision++;
    return page.evaluate((value) => (window as any).proof.setState(value), state);
  };
  const actions = () => page.evaluate(() => (window as any).proof.actions);
  const button = (name: string) => guest.getByRole("button", { name, exact: true });
  await push();
  await button("Attack").click();
  await expect(guest.getByRole("button", { name: /Corwin/ })).toBeDisabled();
  await guest.getByRole("button", { name: /Wolf/ }).click();
  await expect.poll(actions).toHaveLength(1);
  expect((await actions())[0]).toMatchObject({
    type: "fight-command",
    fight: { revision: 1 },
    command: { type: "choose", candidateId: "1.0" },
  });
  fight.style = "tactical";
  fight.revision++;
  state.snapshot!.nextSequence++;
  fight.grid = {
    width: 3,
    height: 2,
    tiles: [
      ["plains", "plains", "plains"],
      ["plains", "plains", "plains"],
    ],
  };
  fight.options = [
    {
      id: "2",
      action: "move",
      label: "move",
      count: 0,
      pick: "cell",
      targetIds: [],
      cells: [
        { x: 0, y: 0 },
        { x: 1, y: 0 },
      ],
      moves: true,
    },
  ];
  await push();
  await button("Move").click();
  await expect(button("Square 3, 1")).toBeDisabled();
  await button("Square 2, 1").click();
  await expect.poll(actions).toHaveLength(2);
  expect((await actions())[1]).toMatchObject({
    type: "fight-command",
    fight: { revision: 2 },
    command: { type: "choose", candidateId: "2.1" },
  });
  fight.style = "ruleset";
  fight.revision++;
  state.snapshot!.nextSequence++;
  fight.options = [
    {
      id: "wall-fire",
      label: "Wall of Fire",
      count: 0,
      pick: "cell",
      targetIds: [],
      cells: [{ x: 0, y: 1 }],
      moves: false,
      wall: { sided: true, ring: true, ringOnly: false },
    },
  ];
  await push();
  await button("Wall of Fire").click();
  await button("Far side").click();
  await button("Square 1, 2").click();
  await expect(guest.getByText(/Pick a second square/)).toBeVisible();
  expect(await actions()).toHaveLength(2);
  await page.screenshot({ path: info.outputPath("guest-fight-wall.png") });
  await button("Square 3, 2").click();
  await expect.poll(actions).toHaveLength(3);
  expect((await actions())[2].command).toEqual({
    type: "ruleset",
    optionId: "wall-fire",
    targetIds: [],
    side: "far",
    at: { x: 0, y: 1 },
    toward: { x: 2, y: 1 },
  });
  fight.revision++;
  state.snapshot!.nextSequence++;
  await push();
  await button("Wall of Fire").click();
  await guest.getByRole("checkbox", { name: "Ring" }).check();
  await button("Square 1, 2").click();
  await expect.poll(actions).toHaveLength(4);
  expect((await actions())[3].command).toEqual({
    type: "ruleset",
    optionId: "wall-fire",
    targetIds: [],
    side: "near",
    at: { x: 0, y: 1 },
    ring: true,
  });
  fight.revision++;
  state.snapshot!.nextSequence++;
  fight.hands = [{ type: "draw", unitId: "player", item: 2, label: "Bow" }];
  await push();
  await button("Draw Bow").click();
  await expect.poll(actions).toHaveLength(5);
  expect((await actions())[4].command).toEqual({ type: "draw", unitId: "player", item: 2 });
  fight.revision++;
  state.snapshot!.nextSequence++;
  fight.hands = [{ type: "ammo", unitId: "player", weapon: 2, stack: 4, label: "Ice · Bow" }];
  await push();
  await button("Load Ice · Bow").click();
  await expect.poll(actions).toHaveLength(6);
  expect((await actions())[5].command).toEqual({ type: "ammo", unitId: "player", weapon: 2, stack: 4 });
});
