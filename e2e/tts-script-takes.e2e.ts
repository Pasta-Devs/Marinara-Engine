import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { prepareApp } from "./ui-state-fixture.js";

const silentAudio = Buffer.from(
  readFileSync(new URL("../packages/client/src/lib/silent-audio.ts", import.meta.url), "utf8").match(
    /data:audio\/wav;base64,([^"\s]+)/u,
  )![1]!,
  "base64",
);

const opening =
  "The night train shuddered once and went still, and rain ran down the glass in long crooked lines. ".repeat(3);
const narration = `${opening.trim()}\n\nSomewhere ahead, a door slid open, and nobody came through it.`;
const segments = [
  { kind: "narration", text: narration },
  { kind: "dialogue", speaker: "Ysolde", text: "That was not our stop." },
  { kind: "narration", text: "She lowers her voice." },
  { kind: "dialogue", speaker: "Suzu", text: "Then why is the conductor smiling?" },
];

/** A voice server that always answers, and an extractor that returns these lines. */
async function mockTTS(page: Page, request: APIRequestContext, lines: unknown[], onExtract?: () => void) {
  const config = await (await request.get("/api/tts/config")).json();
  await page.route("**/api/tts/config", (route) =>
    route.fulfill({
      json: {
        ...config,
        enabled: true,
        source: "openai",
        local: true,
        progressivePlayback: true,
        dialogueOnly: false,
        roleplaySpeakerExtractorEnabled: true,
      },
    }),
  );
  await page.route("**/api/tts/voices", (route) => route.fulfill({ json: { voices: ["alloy"], fromProvider: false } }));
  await page.route("**/api/tts/speak", (route) => route.fulfill({ contentType: "audio/wav", body: silentAudio }));
  await page.route("**/api/tts/roleplay-speaker-extractor", (route) => {
    onExtract?.();
    return route.fulfill({ json: { segments: lines } });
  });
}

async function openVoiceScript(page: Page) {
  await page
    .getByTitle(/^Voice controls/)
    .first()
    .click();
  await page.getByTitle("Voice script & takes").first().click();
  // The small menu must not stay on top of the window it opened.
  await expect(page.getByTitle("Clear cached voice")).toHaveCount(0);
}

test("The voice script shows each line once, with its clips, takes and own edit", async ({
  page,
  request,
}, testInfo) => {
  const character = await (await request.post("/api/characters", { data: { data: { name: "Ysolde" } } })).json();
  const chat = await (
    await request.post("/api/chats", {
      data: { name: "Night train", mode: "roleplay", characterIds: [character.id] },
    })
  ).json();
  try {
    await request.post(`/api/chats/${chat.id}/messages`, {
      data: {
        role: "assistant",
        characterId: character.id,
        content: `${narration}\n\n"That was not our stop." She lowers her voice. "Then why is the conductor smiling?"`,
      },
    });
    let extractions = 0;
    await mockTTS(page, request, segments, () => (extractions += 1));
    await prepareApp(page, { chatId: chat.id, ui: { roleplayDisplayStyle: "classic", trackerPanelEnabled: false } });
    page.setDefaultTimeout(8_000);
    await page.goto("/", { timeout: 40_000 });
    // Phones show a message's buttons after a tap on it, and a second tap hides them again.
    await page.getByText("a door slid open").first().click();
    const openScript = () => openVoiceScript(page);
    await expect(page.getByText("a door slid open").first()).toBeVisible({ timeout: 30_000 });
    await openScript();
    const script = page.locator('[data-component="TTSScriptModal"]');
    const shot = (name: string) => page.screenshot({ path: testInfo.outputPath(`${name}.png`) });

    // Without a script the real lines are there, and opening the window asks no model.
    await expect(script.getByText("Extract a script to edit")).toBeVisible();
    await expect(script.getByText("a door slid open")).toBeVisible();
    await expect(script.getByText("0 lines")).toHaveCount(0);
    expect(extractions).toBe(0);
    await shot("1-no-script");

    await script.getByRole("button", { name: "Extract script" }).click();
    await expect(script.getByText("4 lines")).toBeVisible();
    expect(extractions).toBe(1);
    const card = (text: string) => script.locator("div.space-y-2.rounded-xl").filter({ hasText: text });
    await expect(card("a door slid open")).toHaveCount(1);
    await expect(card("a door slid open").getByRole("button", { name: "Play", exact: true })).toHaveCount(2);
    await expect(card("conductor smiling")).toContainText("#4");

    await card("conductor smiling").getByRole("button", { name: "New take" }).click();
    await expect(card("conductor smiling")).toContainText("Take 2 / 2");
    await shot("2-script");

    // Saving one line leaves the takes of the others alone.
    const playSecond = card("That was not our stop.").getByRole("button", { name: "Play", exact: true });
    await playSecond.click();
    await expect(playSecond).toBeEnabled();
    await script.getByRole("button", { name: "Edit line 2" }).click();
    await script.getByLabel("Line 2 text").fill("[quietly] That was not our stop.");
    await shot("3-edit");
    for (const [theme, visualTheme] of [
      ["light", "default"],
      ["light", "sillytavern"],
      ["dark", "sillytavern"],
      ["dark", "default"],
    ] as const) {
      await page.evaluate(
        async ([theme, visualTheme]) => {
          const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
          useUIStore.getState().setTheme(theme);
          useUIStore.getState().setVisualTheme(visualTheme);
        },
        [theme, visualTheme] as const,
      );
      await shot(`3-edit-${theme}-${visualTheme}`);
    }
    await script.getByRole("button", { name: "Save", exact: true }).click();
    await expect(card("[quietly] That was not our stop.")).toHaveCount(1);
    // The clip made before the edit stays as an old take, and says what it reads.
    await expect(card("[quietly] That was not our stop.")).toContainText("Take 2 / 2");
    await script.getByRole("button", { name: "Previous take" }).first().click();
    await expect(script.getByText("Old text: That was not our stop.")).toBeVisible();
    await shot("5-old-take");
    await script.getByRole("button", { name: "Next take" }).first().click();
    await script.getByRole("button", { name: "Edit line 2" }).focus();
    await expect(script.getByRole("button", { name: "Edit line 2" })).toBeFocused();
    await expect(card("conductor smiling")).toContainText("Take 2 / 2");

    // Removing the long narration renumbers the lines; the take still follows its own line.
    await script.getByRole("button", { name: "Edit line 1" }).click();
    await script.getByRole("button", { name: "Remove line" }).click();
    await expect(script.getByText("3 lines")).toBeVisible();
    await expect(card("conductor smiling")).toContainText("#3");
    await expect(card("conductor smiling")).toContainText("Take 2 / 2");

    // Two lines can be open at once; saving one keeps the other's typing.
    await script.getByRole("button", { name: "Add line" }).click();
    await script.getByLabel("Line 4 text").fill("Hold the doors!");
    await script.getByRole("button", { name: "Edit line 2" }).click();
    await script.getByLabel("Line 2 text").fill("She leans closer.");
    await script.getByRole("button", { name: "Save", exact: true }).first().click();
    await expect(card("She leans closer.")).toHaveCount(1);
    await expect(script.getByLabel("Line 4 text")).toHaveValue("Hold the doors!");

    // Closing with an open edit asks first.
    await page.keyboard.press("Escape");
    const discard = page.getByRole("dialog", { name: "Discard your changes?" });
    await expect(discard).toBeVisible();
    await shot("4-discard");
    await discard.getByRole("button", { name: "Cancel" }).click();
    await expect(script.getByLabel("Line 4 text")).toHaveValue("Hold the doors!");
    await script.getByRole("button", { name: "Save", exact: true }).click();
    await expect(card("Hold the doors!")).toHaveCount(1);
    await expect(script.getByLabel("Line 4 text")).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(script).toHaveCount(0);

    await openScript();
    await expect(card("Hold the doors!")).toHaveCount(1);
    expect(extractions).toBe(1);

    // With nothing left to read, a typed line can still be played: Play message saves it first.
    for (let left = 4; left > 0; left -= 1) {
      await script.getByRole("button", { name: "Edit line 1" }).click();
      await script.getByRole("button", { name: "Remove line" }).click();
      await expect(script.getByRole("button", { name: /^Edit line/ })).toHaveCount(left - 1);
    }
    const play = script.getByRole("button", { name: "Play message" });
    await expect(play).toBeDisabled();
    await script.getByRole("button", { name: "Add line" }).click();
    await script.getByLabel("Line 1 speaker").fill("Suzu");
    await script.getByLabel("Line 1 text").fill("Is anyone there?");
    await play.click();
    await expect(card("Is anyone there?").getByRole("button", { name: "Edit line 1" })).toBeVisible();
  } finally {
    await request.delete(`/api/chats/${chat.id}`);
    await request.delete(`/api/characters/${character.id}`);
  }
});

test("The voice script of an older message changes the voice of the NPC in that scene", async ({
  page,
  request,
}, testInfo) => {
  const character = await (await request.post("/api/characters", { data: { data: { name: "Ysolde" } } })).json();
  const chat = await (
    await request.post("/api/chats", { data: { name: "Two gates", mode: "roleplay", characterIds: [character.id] } })
  ).json();
  const voiceOf = (id: string) => ({ ids: [id], name: "Guard", voice: { id, source: "picked-earlier" } });
  try {
    for (const content of [
      '"Halt," says the guard at the north gate.',
      '"Move along," says the guard at the south gate.',
    ])
      await request.post(`/api/chats/${chat.id}/messages`, {
        data: { role: "assistant", characterId: character.id, content },
      });
    const saved = await request.patch(`/api/chats/${chat.id}/metadata`, {
      data: { rpNpcVoices: [voiceOf("north"), voiceOf("south")] },
    });
    expect(saved.ok()).toBeTruthy();
    const state = await request.patch(`/api/chats/${chat.id}/game-state`, {
      data: { manual: true, presentCharacters: [{ characterId: "south", name: "Guard", emoji: "", mood: "" }] },
    });
    expect(state.ok()).toBeTruthy();
    await page.route("**/scene-characters?*", (route) =>
      route.fulfill({ json: [{ characterId: "north", name: "Guard" }] }),
    );
    await mockTTS(page, request, [
      { kind: "dialogue", speaker: "Guard", text: "Halt," },
      { kind: "narration", text: "says the guard at the north gate." },
    ]);
    await prepareApp(page, { chatId: chat.id, ui: { roleplayDisplayStyle: "classic", trackerPanelEnabled: false } });
    page.setDefaultTimeout(8_000);
    await page.goto("/", { timeout: 40_000 });
    await expect(page.getByText("north gate").first()).toBeVisible({ timeout: 30_000 });
    await page.getByText("north gate").first().click();
    await openVoiceScript(page);
    const script = page.locator('[data-component="TTSScriptModal"]');
    await script.getByRole("button", { name: "Extract script" }).click();
    await script.getByRole("button", { name: /^Voice: / }).click();
    await script.getByRole("button", { name: "Use automatic voice" }).click();
    await expect
      .poll(async () => {
        const { metadata } = await (await request.get(`/api/chats/${chat.id}`)).json();
        const { rpNpcVoices } = typeof metadata === "string" ? JSON.parse(metadata) : metadata;
        return rpNpcVoices.map(({ ids }: { ids: string[] }) => ids[0]);
      })
      .toEqual(["south"]);
    await page.screenshot({ path: testInfo.outputPath("older-message-voice.png") });
  } finally {
    await request.delete(`/api/chats/${chat.id}`);
    await request.delete(`/api/characters/${character.id}`);
  }
});
