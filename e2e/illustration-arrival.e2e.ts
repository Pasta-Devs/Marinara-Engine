import { expect, test, type APIRequestContext, type Page, type TestInfo } from "@playwright/test";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { crc32 } from "node:zlib";
import { seedUIState } from "./ui-state-fixture.js";
import { openChatSettingsTool } from "./chat-settings-tools.js";

const version = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;
const requireServer = createRequire(new URL("../packages/server/package.json", import.meta.url));
const sharp = requireServer("sharp");

async function openChat(page: Page, chatId: string, showIllustratorReasonToasts?: boolean) {
  await page.route("**/api/app-settings/ui", (route) => route.fulfill({ json: { value: "" } }));
  await seedUIState(page, {
    hasCompletedOnboarding: true,
    rightPanelOpen: false,
    sidebarOpen: false,
    messagesPerPage: 20,
    enableStreaming: true,
    showIllustratorReasonToasts,
    streamingSpeed: 100,
    chatHelpSeenModes: ["conversation", "roleplay", "game"],
  });
  await page.addInitScript(
    ({ id, appVersion }) => {
      localStorage.setItem("marinara-active-chat-id", id);
      localStorage.setItem("marinara:whats-new:seen-version", appVersion);
    },
    { id: chatId, appVersion: version },
  );
  await page.goto("/");
}

async function saveIllustration(request: APIRequestContext, chatId: string, messageId: string, height = 1536) {
  // A normal GPT Image portrait is already 1024px wide; width-only resizing did
  // not reduce it. Large ancillary metadata also used to bypass previews entirely.
  const png = await sharp({
    create: { width: 1024, height, channels: 3, background: "#164e63" },
  })
    .png()
    .toBuffer();
  const metadata = Buffer.from(`Comment\0${"x".repeat(200_000)}`);
  const chunk = Buffer.alloc(metadata.length + 12);
  chunk.writeUInt32BE(metadata.length);
  chunk.write("tEXt", 4, "ascii");
  metadata.copy(chunk, 8);
  chunk.writeUInt32BE(crc32(chunk.subarray(4, -4)), chunk.length - 4);
  const original = Buffer.concat([png.subarray(0, 33), chunk, png.subarray(33)]);
  const upload = await request.post(`/api/gallery/${chatId}/upload`, {
    multipart: {
      prompt: "Synthetic arrival illustration",
      file: { name: "arrival.png", mimeType: "image/png", buffer: original },
    },
  });
  expect(upload.ok()).toBeTruthy();
  const image = (await upload.json()) as { id: string; url: string };
  const attached = await request.patch(`/api/chats/${chatId}/messages/${messageId}/extra`, {
    data: {
      attachments: [{ type: "image", url: image.url, filename: "Arrival illustration", galleryId: image.id }],
    },
  });
  expect(attached.ok()).toBeTruthy();
  return { ...image, original };
}

for (const mode of ["roleplay", "conversation"] as const) {
  for (const height of [1536, 4096]) {
    test(`${mode} mobile image previews bound 1024x${height} PNGs with large metadata; opening still uses the original`, async ({
      page,
      request,
    }, testInfo) => {
      const created = await request.post("/api/chats", {
        data: { name: "Illustration preview proof", mode, characterIds: [], connectionId: "synthetic" },
      });
      expect(created.ok()).toBeTruthy();
      const chat = (await created.json()) as { id: string };
      try {
        for (let index = 0; index < 19; index++) {
          const prior = await request.post(`/api/chats/${chat.id}/messages`, {
            data: { role: index % 2 ? "assistant" : "user", content: `Prior message ${index + 1}.` },
          });
          expect(prior.ok()).toBeTruthy();
        }
        const saved = await request.post(`/api/chats/${chat.id}/messages`, {
          data: { role: "assistant", content: "The illustration accompanies this reply." },
        });
        expect(saved.ok()).toBeTruthy();
        const message = (await saved.json()) as { id: string };
        const image = await saveIllustration(request, chat.id, message.id, height);
        const errors: string[] = [];
        page.on("pageerror", (error) => errors.push(error.message));
        const originalRequests: string[] = [];
        page.on("request", (req) => {
          if (req.url().endsWith(image.url)) originalRequests.push(req.url());
        });
        await openChat(page, chat.id);
        await expect(page.locator(".mari-rp-reduced-paint")).toHaveCount(0);
        const attachment = page.getByRole("img", { name: "Arrival illustration", exact: true });
        await expect(attachment).toBeVisible();
        const mobile = testInfo.project.name.includes("mobile");
        await expect
          .poll(() => attachment.evaluate((img: HTMLImageElement) => img.naturalWidth))
          .toBe(mobile ? Math.round((1024 * 1024) / height) : 1024);
        await expect
          .poll(() => attachment.evaluate((img: HTMLImageElement) => img.naturalHeight))
          .toBe(mobile ? 1024 : height);
        if (mobile) expect(originalRequests).toEqual([]);
        await testInfo.attach("chat-preview", {
          body: await page.screenshot({ path: testInfo.outputPath("chat-preview.png") }),
          contentType: "image/png",
        });

        const drawer = await openChatSettingsTool(page, "gallery");
        const tile = drawer.getByRole("img", { name: "Synthetic arrival illustration", exact: true });
        // The tile can sit below the fold of the Chat Settings sheet, where a lazy image waits to load.
        await tile.evaluate((img) => img.scrollIntoView({ block: "center" }));
        await expect(tile).toBeInViewport();
        await expect
          .poll(() => tile.evaluate((img: HTMLImageElement) => img.naturalWidth))
          .toBe(mobile ? Math.round((320 * 1024) / height) : 1024);
        await expect
          .poll(() => tile.evaluate((img: HTMLImageElement) => img.naturalHeight))
          .toBe(mobile ? 320 : height);
        if (mobile) expect(originalRequests).toEqual([]);
        await testInfo.attach("gallery-preview", {
          body: await page.screenshot({ path: testInfo.outputPath("gallery-preview.png") }),
          contentType: "image/png",
        });

        await drawer.getByRole("button", { name: "Open gallery image", exact: true }).click();
        const fullImage = page
          .getByRole("dialog", { name: "Image preview", exact: true })
          .getByRole("img", { name: "Synthetic arrival illustration" });
        await expect(fullImage).toBeVisible();
        await expect.poll(() => fullImage.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(1024);
        await expect.poll(() => fullImage.evaluate((img: HTMLImageElement) => img.naturalHeight)).toBe(height);
        const downloaded = await request.get(image.url);
        expect(await downloaded.body()).toEqual(image.original);
        expect(errors).toEqual([]);
      } finally {
        await request.delete(`/api/chats/${chat.id}`);
      }
    });
  }
}

async function verifyAutomaticIllustration(
  { page, request }: { page: Page; request: APIRequestContext },
  testInfo: TestInfo,
  showReasonToast?: boolean,
) {
  // Control only the provider SSE timing; persistence and image serving use the real server.
  await page.addInitScript(() => {
    const nativeFetch = window.fetch.bind(window);
    window.fetch = async (input, init) => {
      const url = input instanceof Request ? input.url : String(input);
      if (new URL(url, location.origin).pathname !== "/api/generate") return nativeFetch(input, init);
      return new Response(
        new ReadableStream<Uint8Array>({
          start(controller) {
            Object.assign(window, { illustrationStream: controller });
          },
        }),
        { headers: { "Content-Type": "text/event-stream" } },
      );
    };
  });
  const created = await request.post("/api/chats", {
    data: { name: "Automatic illustration tail", mode: "roleplay", characterIds: [], connectionId: "synthetic" },
  });
  expect(created.ok()).toBeTruthy();
  const chat = (await created.json()) as { id: string };
  const emit = (type: string, data: unknown) =>
    page.evaluate(
      (event) => {
        const controller = (window as unknown as { illustrationStream: ReadableStreamDefaultController })
          .illustrationStream;
        controller.enqueue(new TextEncoder().encode(`data: ${JSON.stringify(event)}\n\n`));
      },
      { type, data },
    );
  let otherChatId: string | undefined;
  const selectChat = (id: string) =>
    page.evaluate(async (chatId) => {
      const { useChatStore } = await import("/src/stores/chat.store.ts" as string);
      useChatStore.getState().setActiveChatId(chatId);
    }, id);
  try {
    await openChat(page, chat.id, showReasonToast);
    await page.locator("textarea.mari-chat-input-textarea").fill("Illustrate this reply.");
    await page.locator("button.mari-chat-send-btn").click();
    await expect.poll(() => page.evaluate(() => "illustrationStream" in window)).toBe(true);
    const saved = await request.post(`/api/chats/${chat.id}/messages`, {
      data: { role: "assistant", content: "A finished reply with an image on the way." },
    });
    expect(saved.ok()).toBeTruthy();
    const message = (await saved.json()) as { id: string; content: string };
    await emit("token", message.content);
    await emit("message_saved", message);
    await emit("assistant_message_ready", message);
    await emit("agent_start", { phase: "post_generation" });
    const reason = "The scene reveals the test kitchen.";
    await emit("illustration_queued", { messageId: message.id, reason });
    await emit("done", "");
    await expect(page.locator(`[data-message-id="${message.id}"]`)).toBeVisible();
    await expect(page.locator('[data-message-id="__streaming__"]')).toHaveCount(0);
    const reasonToast = page.getByText(reason, { exact: true });
    if (showReasonToast) {
      await expect(reasonToast).toBeVisible();
      await page.screenshot({ path: testInfo.outputPath("illustrator-reason-toast.png"), animations: "disabled" });
    } else {
      await expect(reasonToast).toHaveCount(0);
    }

    const backgroundReason = "Another illustration is queued in the original chat.";
    if (showReasonToast) {
      const otherChat = await request.post("/api/chats", {
        data: { name: "Other chat during illustration", mode: "roleplay", characterIds: [] },
      });
      expect(otherChat.ok()).toBeTruthy();
      const { id } = (await otherChat.json()) as { id: string };
      otherChatId = id;
      await selectChat(id);
      await expect(page.locator(`[data-message-id="${message.id}"]`)).toHaveCount(0);
      await page.evaluate((reason) => {
        const observation = new MutationObserver(() => {
          const notices = document.querySelectorAll("[data-sonner-toast]");
          if ([...notices].some((notice) => notice.textContent?.includes(reason))) {
            document.documentElement.dataset.backgroundIllustratorToast = "seen";
            observation.disconnect();
          }
        });
        observation.observe(document.body, { childList: true, subtree: true });
      }, backgroundReason);
      await emit("illustration_queued", { messageId: message.id, reason: backgroundReason });
    }

    const image = await saveIllustration(request, chat.id, message.id);
    await emit("illustration", { messageId: message.id, imageUrl: image.url, galleryId: image.id, reason });

    if (otherChatId) {
      await page.evaluate(
        () => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
      );
      await expect(page.locator("html[data-background-illustrator-toast]")).toHaveCount(0);
      await selectChat(chat.id);
    }

    // A slow background/agent tail still owns the SSE, but this image is durable.
    await expect(page.getByRole("img", { name: "Arrival illustration", exact: true })).toBeVisible();
    await expect
      .poll(() =>
        page
          .getByRole("img", { name: "Arrival illustration", exact: true })
          .evaluate((img: HTMLImageElement) => img.naturalHeight),
      )
      .toBe(testInfo.project.name.includes("mobile") ? 1024 : 1536);
    await testInfo.attach("automatic-arrival", {
      body: await page.screenshot({ path: testInfo.outputPath("automatic-arrival.png") }),
      contentType: "image/png",
    });
    await page.evaluate(() => {
      (window as unknown as { illustrationStream: ReadableStreamDefaultController }).illustrationStream.close();
    });
    await expect(page.getByRole("img", { name: "Arrival illustration", exact: true })).toBeVisible();
  } finally {
    if (otherChatId) await request.delete(`/api/chats/${otherChatId}`);
    await request.delete(`/api/chats/${chat.id}`);
  }
}

for (const showReasonToast of [undefined, true]) {
  test(`a saved automatic illustration arrives with reason toasts ${showReasonToast ? "on" : "off"}`, ({
    page,
    request,
  }, info) => verifyAutomaticIllustration({ page, request }, info, showReasonToast));
}

test("a background illustration handoff cannot overwrite the next generation's stream", async ({ page, request }) => {
  await page.addInitScript(() => {
    const streams: Array<{ controller: ReadableStreamDefaultController<Uint8Array> }> = [];
    Object.assign(window, { illustrationHandoffStreams: streams });
    const nativeFetch = window.fetch.bind(window);
    window.fetch = async (input, init) => {
      const url = input instanceof Request ? input.url : String(input);
      if (new URL(url, location.origin).pathname !== "/api/generate") return nativeFetch(input, init);
      return new Response(
        new ReadableStream<Uint8Array>({
          start(controller) {
            streams.push({ controller });
          },
        }),
        { headers: { "Content-Type": "text/event-stream" } },
      );
    };
  });
  const created = await request.post("/api/chats", {
    data: { name: "Illustration owner handoff", mode: "roleplay", characterIds: [], connectionId: "synthetic" },
  });
  expect(created.ok()).toBeTruthy();
  const chat = (await created.json()) as { id: string };
  const emit = (index: number, type: string, data: unknown, close = false) =>
    page.evaluate(
      ({ index, event, close }) => {
        const streams = (
          window as unknown as {
            illustrationHandoffStreams: Array<{ controller: ReadableStreamDefaultController<Uint8Array> }>;
          }
        ).illustrationHandoffStreams;
        streams[index]!.controller.enqueue(new TextEncoder().encode(`data: ${JSON.stringify(event)}\n\n`));
        if (close) streams[index]!.controller.close();
      },
      { index, event: { type, data }, close },
    );
  try {
    await openChat(page, chat.id);
    await page.evaluate(async () => {
      const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
      useUIStore.setState({ streamingSpeed: 1, reduceAmbientEffects: false });
    });
    const input = page.locator("textarea.mari-chat-input-textarea");
    const send = page.locator("button.mari-chat-send-btn");
    const streamCount = () =>
      page.evaluate(
        () => (window as unknown as { illustrationHandoffStreams: unknown[] }).illustrationHandoffStreams.length,
      );
    await input.fill("First reply.");
    await send.click();
    await expect.poll(streamCount).toBe(1);
    await page.evaluate(async (id) => {
      const { useChatStore } = await import("/src/stores/chat.store.ts" as string);
      Object.assign(window, { illustrationPreviousOwner: useChatStore.getState().abortControllers.get(id) });
    }, chat.id);
    const saved = await request.post(`/api/chats/${chat.id}/messages`, {
      data: { role: "assistant", content: "The old reply is still revealing. ".repeat(40).trim() },
    });
    expect(saved.ok()).toBeTruthy();
    const message = (await saved.json()) as { id: string; content: string };
    await emit(0, "agent_start", { phase: "post_generation" });
    await emit(0, "token", message.content);
    await emit(0, "message_saved", message);
    await emit(0, "illustration_queued", { messageId: message.id });
    await emit(0, "done", "", true);
    await expect
      .poll(() =>
        page.evaluate(async (id) => {
          const { useChatStore } = await import("/src/stores/chat.store.ts" as string);
          return useChatStore.getState().backgroundIllustrationChatIds.has(id);
        }, chat.id),
      )
      .toBe(true);
    await input.fill("Second reply.");
    await send.click();
    await expect.poll(streamCount).toBe(2);
    await page.evaluate(async (id) => {
      const { useChatStore } = await import("/src/stores/chat.store.ts" as string);
      Object.assign(window, { illustrationCurrentOwner: useChatStore.getState().abortControllers.get(id) });
    }, chat.id);

    // Changing the existing speed setting makes any stale old RAF publication
    // deterministic while the new provider is held without a single token.
    await page.evaluate(async () => {
      const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
      useUIStore.setState({ streamingSpeed: 100 });
      await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    });
    await expect
      .poll(
        () =>
          page.evaluate(async (id) => {
            const { useChatStore } = await import("/src/stores/chat.store.ts" as string);
            const { useAgentStore } = await import("/src/stores/agent.store.ts" as string);
            const state = useChatStore.getState();
            const owners = window as unknown as {
              illustrationPreviousOwner: AbortController;
              illustrationCurrentOwner: AbortController;
            };
            return {
              buffer: state.streamBuffer,
              newOwner:
                state.abortControllers.get(id) === owners.illustrationCurrentOwner &&
                owners.illustrationCurrentOwner !== owners.illustrationPreviousOwner,
              oldAborted: owners.illustrationPreviousOwner.signal.aborted,
              oldProcessing: useAgentStore.getState().processingRunIdsByChat[id]?.length ?? 0,
            };
          }, chat.id),
        { timeout: 2_000 },
      )
      .toEqual({ buffer: "", newOwner: true, oldAborted: false, oldProcessing: 0 });
    const nextSaved = await request.post(`/api/chats/${chat.id}/messages`, {
      data: { role: "assistant", content: "Only the new reply owns this stream." },
    });
    expect(nextSaved.ok()).toBeTruthy();
    const nextMessage = (await nextSaved.json()) as { id: string; content: string };
    await emit(1, "token", nextMessage.content);
    await emit(1, "message_saved", nextMessage);
    await emit(1, "assistant_message_ready", nextMessage);
    await emit(1, "done", "", true);
    await expect(page.locator(`[data-message-id="${nextMessage.id}"]`)).toContainText(nextMessage.content);
    await expect(send.locator("svg.lucide-circle-stop")).toHaveCount(0);
  } finally {
    await page.close().catch(() => undefined);
    await request.delete(`/api/chats/${chat.id}?force=true`);
  }
});
