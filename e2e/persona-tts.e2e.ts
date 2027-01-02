import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { waitForPickerWindow } from "./character-picker.js";
import { prepareApp } from "./ui-state-fixture.js";
import { openJobSettings, ttsConfigCard } from "./connections-panel.js";

const silentAudio = Buffer.from(
  readFileSync(new URL("../packages/client/src/lib/silent-audio.ts", import.meta.url), "utf8").match(
    /data:audio\/wav;base64,([^"\s]+)/u,
  )![1]!,
  "base64",
);

declare global {
  interface Window {
    __personaGameVoiceAudios: HTMLMediaElement[];
  }
}

async function create(request: APIRequestContext, path: string, data: unknown) {
  const response = await request.post(`/api${path}`, { data });
  expect(response.ok(), await response.text()).toBeTruthy();
  return (await response.json()) as { id: string };
}

const preparePage = (page: Page, chatId?: string) =>
  prepareApp(page, {
    chatId,
    ui: {
      roleplayDisplayStyle: "classic",
      trackerPanelEnabled: false,
      appAccentPulseMode: false,
      enableStreaming: false,
    },
  });

test("personas share the existing voice selector and assignment shape @desktop-only", async ({
  page,
  request,
}, testInfo) => {
  const name = `Voice identity ${testInfo.project.name}`;
  const persona = await create(request, "/characters/personas", { name });
  const character = await create(request, "/characters", { data: { name } });
  const original = await (await request.get("/api/tts/config")).json();
  let config = { ...original, enabled: true, source: "openai", voiceMode: "per-character", voiceAssignments: [] };
  let refetchHeld: Promise<void> | undefined;
  try {
    await page.route("**/api/tts/config", async (route) => {
      if (route.request().method() === "PUT") config = { ...config, ...route.request().postDataJSON() };
      else await refetchHeld;
      await route.fulfill({ json: config });
    });
    await page.route("**/api/tts/voices", (route) =>
      route.fulfill({ json: { voices: ["alloy"], fromProvider: false } }),
    );
    await preparePage(page);
    await page.goto("/");
    // #8456 took the Text to Speech card out of the Connections panel; its settings open in the Add window.
    await openJobSettings(page, "voice");
    const card = ttsConfigCard(page);
    const addVoice = card.getByRole("button", { name: "Add voice", exact: true });
    await expect(addVoice).toBeVisible();
    // As on a slow runner, the row "Add voice" makes is saved before the persona is picked, and that save's
    // refetch answers only after the pick. It must not take the pick back.
    let releaseRefetch = () => {};
    refetchHeld = new Promise((resolve) => (releaseRefetch = resolve));
    const rowSaved = page.waitForRequest((r) => r.method() === "PUT" && r.url().endsWith("/api/tts/config"));
    await addVoice.click();
    await rowSaved;
    await card.getByRole("combobox", { name: "Select character or persona", exact: true }).click();
    const choices = page.getByRole("dialog", { name: "Select character or persona", exact: true });
    await expect(choices.locator(`[data-pick-row][title="${name}"]`)).toBeVisible();
    await choices.locator(`[data-pick-row][title="${name} (persona)"]`).click();
    releaseRefetch();
    const voice = card.getByTestId(`tts-custom-voice-input-character-${persona.id}`);
    await voice.getByRole("combobox").click();
    await page.getByPlaceholder(/Search or type a voice/).fill("persona-voice");
    await page.locator("[data-pick-row]").filter({ hasText: "persona-voice" }).click();
    await expect
      .poll(() => config.voiceAssignments)
      .toEqual([{ characterId: persona.id, characterName: name, voice: "persona-voice" }]);
    await page.reload();
    await openJobSettings(page, "voice");
    await expect(voice.getByRole("combobox")).toHaveAttribute("data-value", "persona-voice");
    for (const theme of ["dark", "light"] as const) {
      await page.evaluate(async (theme) => {
        const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
        useUIStore.getState().setTheme(theme);
      }, theme);
      await voice.scrollIntoViewIfNeeded();
      await expect(voice).toBeVisible();
      await page.screenshot({ path: testInfo.outputPath(`persona-voice-${theme}.png`) });
    }
  } finally {
    await request.delete(`/api/characters/personas/${persona.id}`);
    await request.delete(`/api/characters/${character.id}`);
  }
});

// People's own cloned and designed voices often have no gender label. They must be offered beside the labelled ones.
test("random NPCs can use voices with and without a gender label", async ({ page, request }) => {
  const original = await (await request.get("/api/tts/config")).json();
  let config = {
    ...original,
    enabled: true,
    source: "elevenlabs",
    connectionId: "",
    voice: "gone-voice",
    npcDefaultVoicesEnabled: false,
    npcDefaultMaleVoices: [] as string[],
    npcDefaultFemaleVoices: [] as string[],
  };
  const voiceOptions = [
    { id: "wizard", name: "My wizard", category: "cloned", labels: null },
    // His label counts, not the girl in his description.
    {
      id: "guard",
      name: "Guard",
      category: "professional",
      description: "Keeps a girl safe",
      labels: { gender: "male" },
    },
    { id: "robot", name: "Robot", category: "generated", labels: { gender: "neutral" } },
    { id: "queen", name: "Queen", category: "professional", labels: { gender: "female" } },
  ];
  await page.route("**/api/tts/config", async (route) => {
    if (route.request().method() === "PUT") config = { ...config, ...route.request().postDataJSON() };
    await route.fulfill({ json: config });
  });
  await page.route("**/api/tts/voices", (route) =>
    route.fulfill({
      json: { voices: voiceOptions.map(({ id }) => id), voiceOptions, fromProvider: true, source: "elevenlabs" },
    }),
  );
  await preparePage(page);
  await page.goto("/");
  await openJobSettings(page, "voice");
  const card = ttsConfigCard(page);
  const npcVoices = card.getByRole("checkbox", { name: "Choose voices for random NPCs", exact: true });
  const male = card.getByRole("group", { name: "Voices for male NPCs", exact: true });
  const female = card.getByRole("group", { name: "Voices for female NPCs", exact: true });
  const ticks = () => [config.npcDefaultVoicesEnabled, config.npcDefaultMaleVoices, config.npcDefaultFemaleVoices];

  // Only the voices of a known gender are ticked by themselves. The others come after them; the shared voice, which the
  // account no longer has, is not offered.
  await npcVoices.check();
  await expect.poll(ticks).toEqual([true, ["guard"], ["queen"]]);
  await expect(male.locator("label")).toHaveText(["Guard (guard)", "My wizard (wizard)", "Robot (robot)"]);
  await expect(female.locator("label")).toHaveText(["Queen (queen)", "My wizard (wizard)", "Robot (robot)"]);

  // The person's own choice, the same unlabelled voice in both lists, is saved and outlasts turning the switch off.
  await male.getByRole("checkbox", { name: "Guard (guard)" }).uncheck();
  await male.getByRole("checkbox", { name: "My wizard (wizard)" }).check();
  await female.getByRole("checkbox", { name: "Queen (queen)" }).uncheck();
  await female.getByRole("checkbox", { name: "My wizard (wizard)" }).check();
  await expect.poll(ticks).toEqual([true, ["wizard"], ["wizard"]]);
  await npcVoices.uncheck();
  await expect.poll(ticks).toEqual([false, ["wizard"], ["wizard"]]);
  await npcVoices.check();
  await expect.poll(ticks).toEqual([true, ["wizard"], ["wizard"]]);

  // Ticks saved earlier stay, for a voice of the other gender and for one the account no longer has, and can be removed.
  config = { ...config, npcDefaultMaleVoices: ["queen", "gone-npc"] };
  await page.reload();
  await openJobSettings(page, "voice");
  const gone = "gone-npc (saved; not in current voice list)";
  await expect(male.locator("label")).toHaveText([
    "Guard (guard)",
    "Queen (queen)",
    "My wizard (wizard)",
    "Robot (robot)",
    gone,
  ]);
  await expect(male.getByRole("checkbox", { name: "Queen (queen)" })).toBeChecked();
  // Its row goes with the tick, so there is no box left for uncheck() to confirm.
  await male.getByRole("checkbox", { name: gone }).click();
  await expect.poll(ticks).toEqual([true, ["queen"], ["wizard"]]);
  await expect(male.locator("label")).toHaveCount(4);
});

for (const mode of ["conversation", "roleplay", "game"] as const) {
  test(`${mode} reads newly sent persona messages once and respects narration gates`, async ({
    page,
    request,
  }, testInfo) => {
    test.setTimeout(90_000);
    const personaName = "Voice Persona";
    const characterName = "Voice Companion";
    const reply =
      mode === "game"
        ? `[${personaName}] [neutral]: "Generated persona line."\n[${characterName}] [neutral]: "Companion line."`
        : `<speaker="${personaName}">"Generated persona line."</speaker><speaker="${characterName}">"Companion line."</speaker>Silence returns.`;
    const provider = createServer(async (incoming, response) => {
      let body = "";
      for await (const chunk of incoming) body += String(chunk);
      if (!incoming.url?.endsWith("/chat/completions")) return void response.writeHead(404).end();
      if (JSON.parse(body).stream) {
        response.writeHead(200, { "content-type": "text/event-stream" });
        response.end(
          `data: ${JSON.stringify({ choices: [{ index: 0, delta: { content: reply } }] })}\n\ndata: ${JSON.stringify({ choices: [{ index: 0, delta: {}, finish_reason: "stop" }] })}\n\ndata: [DONE]\n\n`,
        );
      } else {
        response.writeHead(200, { "content-type": "application/json" });
        response.end(
          JSON.stringify({ choices: [{ message: { role: "assistant", content: reply }, finish_reason: "stop" }] }),
        );
      }
    });
    await new Promise<void>((resolve) => provider.listen(0, "127.0.0.1", resolve));
    const { port } = provider.address() as { port: number };
    const cleanup: string[] = [];
    try {
      const connection = await create(request, "/connections", {
        name: "Persona voice fixture",
        provider: "custom",
        model: "fixture",
        baseUrl: `http://127.0.0.1:${port}/v1`,
        apiKey: "fixture",
        treatAsLocalEndpoint: true,
      });
      cleanup.push(`/connections/${connection.id}`);
      const persona = await create(request, "/characters/personas", { name: personaName });
      const nextPersona = await create(request, "/characters/personas", { name: "Another Persona" });
      cleanup.push(`/characters/personas/${persona.id}`, `/characters/personas/${nextPersona.id}`);
      const character = await create(request, "/characters", { data: { name: characterName, first_mes: "" } });
      cleanup.push(`/characters/${character.id}`);
      const chat = await create(request, "/chats", {
        name: `Persona voice ${mode}`,
        mode,
        characterIds: [character.id],
        personaId: persona.id,
        connectionId: connection.id,
      });
      cleanup.unshift(`/chats/${chat.id}`);
      expect(
        (
          await request.patch(`/api/chats/${chat.id}/metadata`, {
            data: {
              enableAgents: false,
              enableTools: false,
              roleplayDisplayStyle: "classic",
              ...(mode === "game"
                ? {
                    gameId: chat.id,
                    gameSessionStatus: "active",
                    gameSessionNumber: 1,
                    gameIntroPresented: true,
                    gameImageAutoGenerationEnabled: false,
                  }
                : {}),
            },
          })
        ).ok(),
      ).toBeTruthy();
      const original = await (await request.get("/api/tts/config")).json();
      let enabledForMode = true;
      let assigned = true;
      let readsOwn = true;
      let cacheEpoch = 0;
      await page.route("**/api/tts/config", (route) =>
        route.fulfill({
          json: {
            ...original,
            enabled: true,
            source: "openai",
            connectionId: "",
            voiceMode: "per-character",
            model: `persona-tts-${chat.id}-${cacheEpoch}`,
            voice: "global-voice",
            narratorVoiceEnabled: true,
            narratorVoice: "narrator-voice",
            voiceAssignments: [
              ...(assigned ? [{ characterId: persona.id, characterName: personaName, voice: "persona-voice" }] : []),
              { characterId: nextPersona.id, characterName: "Another Persona", voice: "other-persona-voice" },
              { characterId: character.id, characterName, voice: "character-voice" },
            ],
            autoplayRP: mode === "roleplay" && enabledForMode,
            autoplayConvo: mode === "conversation" && enabledForMode,
            autoplayGame: mode === "game" && enabledForMode,
            autoplayPersona: readsOwn,
            dialogueOnly: false,
            progressivePlayback: false,
            roleplaySpeakerExtractorEnabled: false,
            dialoguePauseMs: 0,
          },
        }),
      );
      const spoken: Array<{ text: string; voice?: string; characterId?: string }> = [];
      await page.route("**/api/tts/speak", (route) => {
        spoken.push(route.request().postDataJSON());
        return route.fulfill({ contentType: "audio/wav", body: silentAudio });
      });
      await preparePage(page, chat.id);
      if (mode === "game") {
        await page.addInitScript(() => {
          window.__personaGameVoiceAudios = [];
          const play = HTMLMediaElement.prototype.play;
          HTMLMediaElement.prototype.play = function () {
            if (this.src.startsWith("blob:") && (new Error().stack ?? "").includes("GameNarration.tsx")) {
              window.__personaGameVoiceAudios.push(this);
            }
            return play.call(this);
          };
        });
      }
      await page.goto("/");
      const send = async (text: string) => {
        const input = page.locator("textarea[data-chat-composer]").filter({ visible: true });
        if (mode === "game") {
          // Finish reading the fixture's current GM segments before submitting another turn.
          await expect
            .poll(async () => {
              if (await input.isVisible()) return true;
              const next = page.getByRole("button", { name: "Next", exact: true });
              if (await next.isVisible()) await next.click();
              return false;
            })
            .toBe(true);
        }
        await expect(input).toBeEnabled();
        await input.fill(text);
        if (mode === "game") await page.getByRole("button", { name: "Send game turn", exact: true }).click();
        else await page.getByRole("button", { name: "Send", exact: true }).filter({ visible: true }).click();
        await expect
          .poll(async () => {
            const messages = await (await request.get(`/api/chats/${chat.id}/messages`)).json();
            return messages.some(
              (message: { role: string; content: string }) => message.role === "user" && message.content.includes(text),
            );
          })
          .toBe(true);
        await expect
          .poll(() =>
            page.evaluate(async () => {
              const { useChatStore } = await import("/src/stores/chat.store.ts" as string);
              return useChatStore.getState().isStreaming;
            }),
          )
          .toBe(false);
      };
      const ownLine = "My persona speaks this newly sent line.";
      await send(ownLine);
      await expect.poll(() => spoken.filter((row) => row.text.includes(ownLine))).toHaveLength(1);
      expect(spoken.find((row) => row.text.includes(ownLine))?.voice).toBe("persona-voice");
      if (mode === "roleplay") {
        await expect
          .poll(() =>
            spoken.some((row) => row.text.includes("Generated persona line.") && row.voice === "persona-voice"),
          )
          .toBe(true);
        await expect
          .poll(() => spoken.some((row) => row.text.includes("Companion line.") && row.voice === "character-voice"))
          .toBe(true);
      }
      if (mode === "game") {
        await expect.poll(() => page.evaluate(() => window.__personaGameVoiceAudios.at(-1)?.ended)).toBe(true);
        const gamePlays = await page.evaluate(() => window.__personaGameVoiceAudios.length);
        await page.evaluate(async () => {
          const { ttsService } = await import("/src/lib/tts-service.ts" as string);
          await ttsService.speak("A settings voice preview.", "persona-test-preview", { voice: "preview-voice" });
        });
        await expect.poll(() => spoken.some((row) => row.text === "A settings voice preview.")).toBe(true);
        // A fixed wait: the game voice must not play in this time.
        await page.waitForTimeout(250);
        expect(await page.evaluate(() => window.__personaGameVoiceAudios.length)).toBe(gamePlays);
        await send("*The battle is won.*\n\n[combat_result]\nAutomatic recap must stay unspoken.\n[/combat_result]");
        expect(spoken.some((row) => /battle is won|Automatic recap must stay unspoken/.test(row.text))).toBe(false);
      }
      enabledForMode = false;
      await page.reload();
      await send("Mode narration is disabled for this line.");
      expect(spoken.some((row) => row.text.includes("Mode narration is disabled"))).toBe(false);
      enabledForMode = true;
      assigned = false;
      await page.reload();
      await send("This persona has no assigned voice.");
      expect(spoken.some((row) => row.text.includes("This persona has no assigned voice"))).toBe(false);
      expect(spoken.filter((row) => row.text.includes(ownLine))).toHaveLength(1);

      // "My messages" off: the reply is still read, the message before it is not.
      assigned = true;
      readsOwn = false;
      cacheEpoch += 1;
      await page.reload();
      const before = spoken.length;
      await send("Only the reply to this is read.");
      // This fixture's Conversation reply is not read aloud with the switch on either.
      if (mode !== "conversation")
        await expect.poll(() => spoken.slice(before).some((row) => row.text.includes("Companion line."))).toBe(true);
      expect(spoken.some((row) => row.text.includes("Only the reply to this"))).toBe(false);
      readsOwn = true;

      if (mode === "roleplay") {
        const messages = await (await request.get(`/api/chats/${chat.id}/messages`)).json();
        const first = messages.find(
          (message: { role: string; content: string }) => message.role === "user" && message.content.includes(ownLine),
        );
        const extra = typeof first.extra === "string" ? JSON.parse(first.extra) : first.extra;
        expect(extra.personaSnapshot.personaId).toBe(persona.id);
        expect(
          (await request.patch(`/api/chats/${chat.id}`, { data: { personaId: nextPersona.id } })).ok(),
        ).toBeTruthy();
        assigned = true;
        cacheEpoch += 1;
        await page.reload();
        const row = page.locator(`[data-message-id="${first.id}"]`);
        await row.scrollIntoViewIfNeeded();
        if (testInfo.project.use.hasTouch) await row.getByText(ownLine, { exact: true }).tap();
        else await row.hover();
        await row.getByRole("button", { name: /^Voice controls/ }).click();
        await waitForPickerWindow(page.getByRole("dialog", { name: /^Voice controls/ }));
        await page
          .getByRole("dialog", { name: /^Voice controls/ })
          .getByRole("button", { name: "Speak", exact: true })
          .click();
        await expect.poll(() => spoken.filter((row) => row.text.includes(ownLine))).toHaveLength(2);
        expect(spoken.filter((row) => row.text.includes(ownLine)).at(-1)?.voice).toBe("persona-voice");
      }
    } finally {
      try {
        for (const path of cleanup) await request.delete(`/api${path}`);
      } finally {
        provider.closeAllConnections();
        await new Promise<void>((resolve) => provider.close(() => resolve()));
      }
    }
  });
}

async function checkGroupAutoplay(
  page: Page,
  request: APIRequestContext,
  action: "regenerate" | "continue" | "held" | "custom" | "successive",
) {
  const rewriting = action !== "regenerate" && action !== "continue";
  const a = await create(request, "/characters", { data: { name: "Aria", first_mes: "" } });
  const b = await create(request, "/characters", { data: { name: "Bram", first_mes: "" } });
  const chat = await create(request, "/chats", {
    name: "Voice queue",
    mode: "conversation",
    characterIds: [a.id, b.id],
  });
  let release!: () => void;
  const held = new Promise<void>((resolve) => (release = resolve));
  try {
    const original = await (await request.get("/api/tts/config")).json();
    await page.route("**/api/tts/config", (route) =>
      route.fulfill({
        json: {
          ...original,
          enabled: true,
          source: "openai",
          model: chat.id,
          voiceMode: "per-character",
          autoplayConvo: true,
          voiceAssignments: [
            { characterId: a.id, characterName: "Aria", voice: "aria-voice" },
            { characterId: b.id, characterName: "Bram", voice: "bram-voice" },
          ],
        },
      }),
    );
    const spoken: string[] = [];
    await page.route("**/api/tts/speak", async (route) => {
      const { voice, text } = route.request().postDataJSON();
      spoken.push(`${voice}: ${text}`);
      if (spoken.length === 1) await held;
      await route.fulfill({ contentType: "audio/wav", body: silentAudio });
    });
    const continued =
      action === "successive"
        ? await create(request, `/chats/${chat.id}/messages`, {
            role: "assistant",
            characterId: a.id,
            content: "The gate.",
          })
        : null;
    if (rewriting) {
      const connected = await request.patch(`/api/chats/${chat.id}`, { data: { connectionId: "group-rewrite" } });
      expect(connected.ok()).toBeTruthy();
    }
    await preparePage(page, chat.id);
    await page.goto("/");
    await expect(page.getByRole("button", { name: "Send", exact: true }).filter({ visible: true }).first()).toBeVisible(
      { timeout: 40000 },
    );
    await page.locator("textarea:visible").first().click();
    await expect
      .poll(() =>
        page.evaluate(async () => {
          const { queryClient } = await import("/src/lib/query-client.ts" as string);
          const { ttsKeys } = await import("/src/lib/query-keys.ts" as string);
          return queryClient.getQueryData(ttsKeys.config)?.enabled;
        }),
      )
      .toBe(true);
    if (rewriting) {
      release();
      const saved = {
        id: continued?.id ?? "aria-reply",
        chatId: chat.id,
        characterId: a.id,
        role: "assistant",
        content: "First draft.",
        activeSwipeIndex: 0,
        createdAt: new Date().toISOString(),
        extra: action === "held" ? { postProcessingPending: { agentType: "prose-guardian" } } : {},
      };
      const editedText = "The gate opens.";
      const edits = action === "successive" ? ["An intermediate draft.", editedText] : [editedText];
      const events = [
        { type: "group_turn", data: { characterId: a.id, characterName: "Aria", index: 0 } },
        { type: "token", data: saved.content },
        { type: "message_saved", data: saved },
        ...edits.map((text) => ({
          type: "text_rewrite",
          data: {
            messageId: saved.id,
            editedText: text,
            rewriteApplied: true,
            changes: [],
            ...(action === "held" ? { originalText: saved.content, agentType: "prose-guardian" } : {}),
          },
        })),
        { type: "assistant_message_ready", data: { ...saved, content: editedText, extra: {} } },
      ];
      // Keep the stream open. Another group turn or final cleanup would refresh the transcript and mask a stale take.
      const delayed =
        action === "custom" ? events.splice(events.findIndex((event) => event.type === "text_rewrite")) : [];
      await page.evaluate((events) => {
        const nativeFetch = window.fetch.bind(window);
        window.fetch = async (input, init) => {
          const url = input instanceof Request ? input.url : String(input);
          if (new URL(url, location.origin).pathname !== "/api/generate") return nativeFetch(input, init);
          return new Response(
            new ReadableStream({
              start(controller) {
                const send = (event: unknown) =>
                  controller.enqueue(new TextEncoder().encode(`data: ${JSON.stringify(event)}\n\n`));
                events.forEach(send);
                window.addEventListener("test-rewrite-event", (event) => send((event as CustomEvent).detail));
                window.addEventListener(
                  "finish-test-rewrite",
                  () => {
                    send({ type: "done", data: {} });
                    controller.close();
                  },
                  { once: true },
                );
              },
            }),
            { headers: { "content-type": "text/event-stream" } },
          );
        };
      }, events);
      if (continued) await expect(page.getByText("The gate.", { exact: true }).first()).toBeVisible();
      await page.locator("textarea[data-chat-composer]").fill(continued ? "/continue" : "Open the gate.");
      await page.getByRole("button", { name: "Send", exact: true }).filter({ visible: true }).first().click();
      if (action === "custom") {
        // A refresh begun on the draft must not roll back the completed edit before autoplay sees it.
        await expect(page.getByText(saved.content, { exact: true }).first()).toBeVisible();
        const emit = (detail: unknown) =>
          page.evaluate((detail) => window.dispatchEvent(new CustomEvent("test-rewrite-event", { detail })), detail);
        const transcript = (url: URL) => url.pathname === `/api/chats/${chat.id}/messages`;
        const started = page.waitForRequest((request) => transcript(new URL(request.url())));
        let releaseDraft!: () => void;
        const heldDraft = new Promise<void>((resolve) => (releaseDraft = resolve));
        await page.route(
          transcript,
          async (route) => {
            await heldDraft;
            await route.fulfill({ json: [saved] });
          },
          { times: 1 },
        );
        const refreshed = page.evaluate(async (id) => {
          const { queryClient } = await import("/src/lib/query-client.ts" as string);
          const { chatKeys } = await import("/src/lib/chat-keys.ts" as string);
          await queryClient.refetchQueries({ queryKey: chatKeys.messages(id), exact: true });
        }, chat.id);
        try {
          await started;
          await emit(delayed[0]);
          await expect(page.getByText(editedText, { exact: true }).first()).toBeVisible();
        } finally {
          releaseDraft();
          await refreshed;
        }
        await emit(delayed[1]);
      }
      await expect(page.getByText(editedText, { exact: true }).first()).toBeVisible();
      await expect.poll(() => spoken).toEqual([`aria-voice: ${editedText}`]);
      if (continued) {
        const updated = await request.patch(`/api/chats/${chat.id}/messages/${continued.id}`, {
          data: { content: editedText },
        });
        expect(updated.ok()).toBeTruthy();
        await page.evaluate(() => window.dispatchEvent(new Event("finish-test-rewrite")));
        await expect(
          page.getByRole("button", { name: "Send", exact: true }).filter({ visible: true }).first(),
        ).toBeVisible();
        // A saved /continue draft must not mask a later rewrite on the first refetch.
        await page.evaluate(async (chatId) => {
          const { queryClient } = await import("/src/lib/query-client.ts" as string);
          const { chatKeys } = await import("/src/lib/chat-keys.ts" as string);
          await queryClient.refetchQueries({ queryKey: chatKeys.messages(chatId), exact: true });
        }, chat.id);
        await expect(page.locator(`[data-message-id="${continued.id}"]`)).toContainText(editedText);
        expect(spoken).toEqual([`aria-voice: ${editedText}`]);
      }
      return;
    }
    const queue = (id: string, characterId: string, content: string) =>
      page.evaluate(
        async ({ chatId, message }) => {
          const { queryClient } = await import("/src/lib/query-client.ts" as string);
          const { chatKeys } = await import("/src/lib/chat-keys.ts" as string);
          const key = chatKeys.messages(chatId);
          const rows = queryClient.getQueryData(key)?.pages.flat() ?? [];
          const saved = { ...message, chatId, createdAt: new Date().toISOString(), activeSwipeIndex: 0, extra: {} };
          // The live generation saves each row before announcing it for autoplay.
          queryClient.setQueryData(key, { pages: [[...rows, saved]], pageParams: [undefined] });
          window.dispatchEvent(new CustomEvent("marinara:tts-autoplay-message-ready", { detail: { chatId, message } }));
        },
        { chatId: chat.id, message: { id, characterId, content, role: "assistant" } },
      );
    // Keep an earlier reading busy until the next generation starts.
    await queue("opening", a.id, "Listen.");
    await expect.poll(() => spoken).toEqual(["aria-voice: Listen."]);
    const first = await create(request, `/chats/${chat.id}/messages`, {
      role: "assistant",
      characterId: a.id,
      content: "First.",
    });
    const conflicting = await create(request, `/chats/${chat.id}/messages`, {
      role: "assistant",
      characterId: b.id,
      content: "Server text.",
    });
    await queue(first.id, a.id, "First.");
    // The queued take can match either a superseded local edit or the server text before an edit landed.
    await queue(conflicting.id, b.id, action === "regenerate" ? "Local edit." : "Server text.");
    await queue("deleting", b.id, "Pending deletion.");
    await queue("removed", a.id, "Deleted while waiting.");
    await queue("old-b", b.id, "Replacing this.");
    await page.evaluate(
      async ({ chatId, id, action, evicted, conflictId }) => {
        const { rememberRecentMessageContentEdit } = await import("/src/hooks/use-chats.ts" as string);
        rememberRecentMessageContentEdit(chatId, evicted, "First.", 0);
        rememberRecentMessageContentEdit(chatId, conflictId, "Local edit.", 0);
        const { queryClient } = await import("/src/lib/query-client.ts" as string);
        const { chatKeys } = await import("/src/lib/chat-keys.ts" as string);
        const key = chatKeys.messages(chatId);
        // Keep a pending delete in the raw cache while a different saved reply falls out of the window.
        const pending = queryClient.getMutationCache().build(queryClient, {
          mutationKey: ["chat-message-delete", chatId],
          mutationFn: () =>
            new Promise<void>((resolve) =>
              window.addEventListener("finish-test-delete", () => resolve(), { once: true }),
            ),
        });
        void pending.execute("deleting");
        const rows = queryClient
          .getQueryData(key)
          .pages.flat()
          .filter((row: { id: string }) => row.id !== "removed" && row.id !== evicted && row.id !== conflictId);
        queryClient.setQueryData(key, { pages: [rows], pageParams: [undefined] });
        const { useChatStore } = await import("/src/stores/chat.store.ts" as string);
        const state = useChatStore.getState();
        state.setAbortController(chatId, new AbortController(), "old-b");
        state.setRegenerateMessageId(action === "regenerate" ? "old-b" : null, chatId);
        state.setStreamingCharacterId(id);
        state.setStreaming(true, chatId);
        await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
      },
      { chatId: chat.id, id: b.id, action, evicted: first.id, conflictId: conflicting.id },
    );
    await queue("new-b", b.id, "Second.");
    const confirmation = page.waitForResponse(`**/api/chats/${chat.id}/messages/${conflicting.id}`);
    release();
    expect((await confirmation).ok()).toBeTruthy();
    await expect.poll(() => spoken).toEqual(["aria-voice: Listen.", "aria-voice: First.", "bram-voice: Second."]);
  } finally {
    release();
    await page
      .evaluate(
        (event) => window.dispatchEvent(new Event(event)),
        rewriting ? "finish-test-rewrite" : "finish-test-delete",
      )
      .catch(() => undefined);
    await request.delete(`/api/chats/${chat.id}`);
    for (const id of [a.id, b.id]) await request.delete(`/api/characters/${id}`);
  }
}

for (const action of ["regenerate", "continue"] as const) {
  test(`Conversation group autoplay skips deleted replies and the target of /${action} in order`, async ({
    page,
    request,
  }) => {
    await checkGroupAutoplay(page, request, action);
  });
}

for (const editor of ["held", "custom", "successive"] as const) {
  test(`Conversation group autoplay speaks only the final text before the next group turn (${editor})`, async ({
    page,
    request,
  }) => {
    await checkGroupAutoplay(page, request, editor);
  });
}
