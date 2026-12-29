import { expect, test, type APIRequestContext, type Page, type Route } from "@playwright/test";
import { mkdirSync, readFileSync } from "node:fs";
import { PROVIDERS } from "../packages/shared/src/constants/providers.js";
import { hideExistingItems } from "./connections-panel.js";
import { seedUIState } from "./ui-state-fixture.js";

const APP_VERSION = (
  JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { version: string }
).version;
const ENDPOINT = "http://127.0.0.1:19091/team/comfy";

type MediaRow = {
  id: string;
  accountId?: string | null;
  name: string;
  provider: string;
  baseUrl: string;
  model?: string | null;
  imageGenerationSource?: string | null;
  imageService?: string | null;
  videoGenerationSource?: string | null;
  videoService?: string | null;
  comfyuiWorkflow?: string | null;
  defaultParameters?: string | null;
};

async function rows(request: APIRequestContext) {
  return (await (await request.get("/api/connections")).json()) as MediaRow[];
}

async function openAddModels(page: Page, accountId: string, kind?: "chat" | "image" | "video") {
  await page.evaluate(
    async ({ accountId, kind }) => {
      const { openAddModels } = await import("/src/lib/add-connection.ts" as string);
      openAddModels({ accountId, ...(kind ? { kind } : {}) });
    },
    { accountId, kind },
  );
}

function invariant(row: MediaRow) {
  return {
    id: row.id,
    accountId: row.accountId,
    name: row.name,
    provider: row.provider,
    baseUrl: row.baseUrl,
    model: row.model,
    imageGenerationSource: row.imageGenerationSource,
    imageService: row.imageService,
    videoGenerationSource: row.videoGenerationSource,
    videoService: row.videoService,
    comfyuiWorkflow: row.comfyuiWorkflow,
    defaultParameters: row.defaultParameters,
  };
}

function expectNoUnexpectedFailedRequests(failures: string[], successfulDeletes: Set<string>) {
  const unexpected = failures.filter((failure) => {
    // Query invalidation and closing a surface can cancel reads; canceled writes remain failures below.
    if (/^GET .*: net::ERR_ABORTED$/u.test(failure)) return false;
    // Chromium can report ERR_ABORTED for a bodyless response. Accept only a DELETE whose actual HTTP 204
    // response was observed; persistence assertions below separately prove the row was removed.
    const deletion = /^DELETE (.+): net::ERR_ABORTED$/u.exec(failure);
    return !deletion || !successfulDeletes.has(deletion[1]!);
  });
  expect(unexpected).toEqual([]);
}

test("guided ComfyUI setup adds distinct image and video models without changing the original", async ({
  page,
  request,
}, info) => {
  test.skip(info.project.name !== "desktop-chromium", "One browser owns the shared endpoint and responsive proof.");

  const pageErrors: string[] = [];
  const failedRequests: string[] = [];
  const successfulDeletes = new Set<string>();
  page.on("response", (response) => {
    if (response.request().method() === "DELETE" && response.status() === 204) successfulDeletes.add(response.url());
  });
  page.on("pageerror", (error) => pageErrors.push(error.message));
  page.on("requestfailed", (failed) =>
    failedRequests.push(`${failed.method()} ${failed.url()}: ${failed.failure()?.errorText ?? "unknown error"}`),
  );
  const initialAccounts = new Set(
    ((await (await request.get("/api/connection-accounts")).json()) as Array<{ id: string }>).map(
      (account) => account.id,
    ),
  );
  let accountId: string | null = null;
  const createdIds = new Set<string>();
  const originalWorkflow = JSON.stringify({
    "3": { class_type: "KSampler", inputs: { steps: "%steps%", positive: "%prompt%" } },
    "9": { class_type: "SaveImage", inputs: { filename_prefix: "original" } },
  });
  const originalParameters = {
    customParameters: { e2e_origin: "keep-me", strength: 0.42 },
  };

  try {
    const originalResponse = await request.post("/api/connections", {
      data: {
        name: `Original Comfy workflow ${info.workerIndex}`,
        provider: "image_generation",
        imageGenerationSource: "comfyui",
        imageService: "comfyui",
        baseUrl: ENDPOINT,
        apiKey: "",
        model: "original-checkpoint.safetensors",
        comfyuiWorkflow: originalWorkflow,
      },
    });
    expect(originalResponse.ok()).toBeTruthy();
    const original = (await originalResponse.json()) as MediaRow;
    createdIds.add(original.id);
    expect(original.accountId).toBeTruthy();
    accountId = original.accountId!;
    const defaultsResponse = await request.put(`/api/connections/${original.id}/default-parameters`, {
      data: originalParameters,
    });
    expect(defaultsResponse.ok()).toBeTruthy();
    const originalBefore = (await (await request.get(`/api/connections/${original.id}`)).json()) as MediaRow;

    await page.route("**/api/app-settings/ui", (route) => route.fulfill({ json: { value: "" } }));
    await seedUIState(page, {
      hasCompletedOnboarding: true,
      sidebarOpen: false,
      rightPanelOpen: false,
      theme: "dark",
    });
    await page.addInitScript(
      (version) => localStorage.setItem("marinara:whats-new:seen-version", version),
      APP_VERSION,
    );
    await page.goto("/");

    // The ComfyUI list offers its checkpoints as rows; the workflow is set later with Edit.
    await page.route("**/api/connections/*/models*", (route) =>
      route.fulfill({ json: { models: [{ id: "second-checkpoint.safetensors", name: "Second checkpoint" }] } }),
    );

    // Browse the existing account directly. The current Add account flow has no account picker.
    await openAddModels(page, accountId);
    let dialog = page.getByRole("dialog", { name: /^Add models to /u });
    await expect(dialog.locator('[data-add-connection-capability="image"]')).toHaveAttribute("aria-pressed", "true");
    await expect(dialog.locator('[data-add-connection-capability="video"]')).toBeVisible();
    await expect(dialog.locator("[data-model-search]")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    // Closing without a pick removes the temporary image row.
    await expect
      .poll(async () => (await rows(request)).filter((row) => row.accountId === accountId).map((row) => row.id))
      .toEqual([original.id]);

    // A refused placeholder leaves the chips to try again and writes nothing.
    const refusedMessage = "E2E refused the first media row";
    const rejectCreate = async (route: Route) => {
      const request = route.request();
      if (request.method() === "POST" && new URL(request.url()).pathname === "/api/connections") {
        await route.fulfill({ status: 500, json: { error: refusedMessage } });
        return;
      }
      await route.fallback();
    };
    await page.route("**/api/connections", rejectCreate);
    await openAddModels(page, accountId);
    dialog = page.getByRole("dialog", { name: /^Add models to /u });
    await expect(page.getByText(refusedMessage, { exact: true })).toBeVisible();
    await expect(dialog.locator('[data-add-connection-capability="image"]')).toBeVisible();
    await expect(dialog.locator('[data-add-connection-capability="video"]')).toBeVisible();
    expect((await rows(request)).filter((row) => row.accountId === accountId).map((row) => row.id)).toEqual([
      original.id,
    ]);
    await page.unroute("**/api/connections", rejectCreate);

    const imageCreatedResponse = page.waitForResponse(
      (response) =>
        response.ok() &&
        response.request().method() === "POST" &&
        new URL(response.url()).pathname === "/api/connections",
    );
    await dialog.locator('[data-add-connection-capability="image"]').click();
    const imageCreated = (await (await imageCreatedResponse).json()) as { id: string };
    createdIds.add(imageCreated.id);
    const checkpoint = dialog.locator('[data-model-id="second-checkpoint.safetensors"] [data-model-option]');
    await expect(checkpoint).toBeVisible();

    mkdirSync(".tmp/connections-media/screenshots", { recursive: true });
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.screenshot({
        animations: "disabled",
        path: `.tmp/connections-media/screenshots/guided-image-${width}-dark.png`,
      });
      expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
    }
    await page.setViewportSize({ width: 1440, height: 900 });

    await checkpoint.click();
    await expect
      .poll(async () => (await rows(request)).find((row) => row.id === imageCreated.id)?.model)
      .toBe("second-checkpoint.safetensors");
    await dialog.locator("[data-add-connection-done]").click();
    await expect(dialog).toHaveCount(0);

    // A video row takes a typed checkpoint the list does not name.
    const videoCreatedResponse = page.waitForResponse(
      (response) =>
        response.ok() &&
        response.request().method() === "POST" &&
        new URL(response.url()).pathname === "/api/connections",
    );
    await openAddModels(page, accountId, "video");
    dialog = page.getByRole("dialog", { name: /^Add models to /u });
    await expect(dialog.locator('[data-add-connection-capability="video"]')).toHaveAttribute("aria-pressed", "true");
    const videoCreated = (await (await videoCreatedResponse).json()) as { id: string };
    createdIds.add(videoCreated.id);
    await dialog.locator("[data-model-search]").fill("motion-checkpoint.safetensors");
    await dialog.locator("[data-model-search]").press("Enter");
    await expect
      .poll(async () => (await rows(request)).find((row) => row.id === videoCreated.id)?.model)
      .toBe("motion-checkpoint.safetensors");
    await dialog.locator("[data-add-connection-done]").click();
    await expect(dialog).toHaveCount(0);

    const saved = await rows(request);
    const originalAfter = saved.find((row) => row.id === original.id);
    const imageAfter = saved.find((row) => row.id === imageCreated.id);
    const videoAfter = saved.find((row) => row.id === videoCreated.id);
    expect(originalAfter).toBeTruthy();
    expect(imageAfter).toBeTruthy();
    expect(videoAfter).toBeTruthy();
    expect(invariant(originalAfter!)).toEqual(invariant(originalBefore));
    for (const row of [originalAfter!, imageAfter!, videoAfter!]) {
      expect(row.accountId).toBe(accountId);
      expect(row.baseUrl).toBe(ENDPOINT);
    }
    expect(imageAfter).toMatchObject({
      name: "Second checkpoint",
      provider: "image_generation",
      model: "second-checkpoint.safetensors",
      imageGenerationSource: "comfyui",
      imageService: "comfyui",
    });
    expect(videoAfter).toMatchObject({
      provider: "video_generation",
      model: "motion-checkpoint.safetensors",
      videoGenerationSource: "comfyui",
      videoService: "comfyui",
    });

    // Closing without a pick removes only that temporary row.
    const cancelledResponse = page.waitForResponse(
      (response) =>
        response.ok() &&
        response.request().method() === "POST" &&
        new URL(response.url()).pathname === "/api/connections",
    );
    await openAddModels(page, accountId, "image");
    dialog = page.getByRole("dialog", { name: /^Add models to /u });
    const cancelledId = ((await (await cancelledResponse).json()) as { id: string }).id;
    createdIds.add(cancelledId);
    await expect(dialog.locator("[data-model-search]")).toBeVisible();
    const close = dialog.getByRole("button", { name: /^Close Add models to /u });
    await expect(close).toBeEnabled();
    await close.click();
    await expect(dialog).toHaveCount(0);
    await expect.poll(async () => (await rows(request)).some((row) => row.id === cancelledId)).toBe(false);
    expect(
      (await rows(request)).filter((row) => [original.id, imageCreated.id, videoCreated.id].includes(row.id)),
    ).toHaveLength(3);
    expect(pageErrors).toEqual([]);
    expectNoUnexpectedFailedRequests(failedRequests, successfulDeletes);
  } finally {
    for (const id of createdIds) {
      await request.delete(`/api/connections/${id}`).catch(() => undefined);
    }
    if (accountId && !initialAccounts.has(accountId)) {
      await request.delete(`/api/connection-accounts/${accountId}`).catch(() => undefined);
    }
  }
});

test("a fresh ComfyUI connection can finish as video without leaving its image placeholder", async ({
  page,
  request,
}, info) => {
  test.skip(info.project.name !== "desktop-chromium", "The fresh account uses one shared browser server.");

  const pageErrors: string[] = [];
  const failedRequests: string[] = [];
  const successfulDeletes = new Set<string>();
  page.on("response", (response) => {
    if (response.request().method() === "DELETE" && response.status() === 204) successfulDeletes.add(response.url());
  });
  page.on("pageerror", (error) => pageErrors.push(error.message));
  page.on("requestfailed", (failed) =>
    failedRequests.push(`${failed.method()} ${failed.url()}: ${failed.failure()?.errorText ?? "unknown error"}`),
  );
  const endpoint = "http://127.0.0.1:19092/fresh/comfy";
  const initialAccounts = new Set(
    ((await (await request.get("/api/connection-accounts")).json()) as Array<{ id: string }>).map(
      (account) => account.id,
    ),
  );
  const createdIds = new Set<string>();
  let accountId: string | null = null;

  try {
    await page.route("**/api/app-settings/ui", (route) => route.fulfill({ json: { value: "" } }));
    await seedUIState(page, {
      hasCompletedOnboarding: true,
      sidebarOpen: false,
      rightPanelOpen: false,
      theme: "dark",
    });
    await page.addInitScript(
      (version) => localStorage.setItem("marinara:whats-new:seen-version", version),
      APP_VERSION,
    );
    await page.goto("/");
    await page.evaluate(async () => {
      const { openAddConnection } = await import("/src/lib/add-connection.ts" as string);
      openAddConnection();
    });

    const dialog = page.getByRole("dialog", { name: "New connection", exact: true });
    await dialog.locator('[data-add-connection-service="media:comfyui"]').click();
    const connectSecond = dialog.getByRole("button", { name: "Make a new connection", exact: true });
    if (await connectSecond.isVisible()) await connectSecond.click();
    await dialog.getByLabel("Address", { exact: true }).fill(endpoint);

    const accountCreatedResponse = page.waitForResponse(
      (response) =>
        response.ok() &&
        response.request().method() === "POST" &&
        new URL(response.url()).pathname === "/api/connection-accounts",
    );
    await dialog.locator("[data-add-connection-connect]").click();
    const created = (await (await accountCreatedResponse).json()) as {
      account: { id: string };
      connectionId: string;
    };
    accountId = created.account.id;
    createdIds.add(created.connectionId);
    // Connect opens "Found in ComfyUI — use it for": untick Images, keep Video, name the checkpoint.
    // Connect left one empty image row; Video makes its own row and replaces that empty one.
    const videoRowResponse = page.waitForResponse(
      (response) =>
        response.ok() &&
        response.request().method() === "POST" &&
        new URL(response.url()).pathname === "/api/connections",
    );
    const useDialog = page.getByRole("dialog", { name: "ComfyUI is connected", exact: true });
    await expect(useDialog.locator('[data-add-connection-use="video"]')).toBeVisible();
    await useDialog.locator('[data-add-connection-use="images"] input[type="checkbox"]').uncheck();
    await useDialog
      .locator('[data-add-connection-use="video"] input:not([type="checkbox"])')
      .fill("fresh-video-checkpoint.safetensors");
    await useDialog.locator("[data-add-connection-done]").click();
    const videoCreated = (await (await videoRowResponse).json()) as { id: string };
    createdIds.add(videoCreated.id);
    await expect(useDialog).toHaveCount(0);

    const accountRows = (await rows(request)).filter((row) => row.accountId === accountId);
    expect(accountRows).toHaveLength(1);
    expect(accountRows[0]).toMatchObject({
      id: videoCreated.id,
      provider: "video_generation",
      baseUrl: endpoint,
      model: "fresh-video-checkpoint.safetensors",
      videoGenerationSource: "comfyui",
      videoService: "comfyui",
    });
    expect(accountRows.some((row) => row.provider === "image_generation" && !row.model?.trim())).toBe(false);
    expect(pageErrors).toEqual([]);
    expectNoUnexpectedFailedRequests(failedRequests, successfulDeletes);
  } finally {
    for (const id of createdIds) {
      await request.delete(`/api/connections/${id}`).catch(() => undefined);
    }
    if (accountId && !initialAccounts.has(accountId)) {
      await request.delete(`/api/connection-accounts/${accountId}`).catch(() => undefined);
    }
  }
});

test("a fresh ComfyUI connection saves its ticked rows without a model ID", async ({ page, request }, info) => {
  test.skip(info.project.name !== "desktop-chromium", "The fresh account uses one shared browser server.");
  const endpoint = "http://127.0.0.1:19092/nameless/comfy";
  let accountId: string | null = null;
  try {
    await page.route("**/api/app-settings/ui", (route) => route.fulfill({ json: { value: "" } }));
    await seedUIState(page, { hasCompletedOnboarding: true, sidebarOpen: false, rightPanelOpen: false, theme: "dark" });
    await page.addInitScript(
      (version) => localStorage.setItem("marinara:whats-new:seen-version", version),
      APP_VERSION,
    );
    await page.goto("/");
    await page.evaluate(async () => {
      const { openAddConnection } = await import("/src/lib/add-connection.ts" as string);
      openAddConnection();
    });
    const dialog = page.getByRole("dialog", { name: "Add account", exact: true });
    await dialog.locator('[data-add-connection-service="media:comfyui"]').click();
    const connectSecond = dialog.getByRole("button", { name: "Make a new connection", exact: true });
    if (await connectSecond.isVisible()) await connectSecond.click();
    await dialog.getByLabel("Address", { exact: true }).fill(endpoint);
    const accountCreated = page.waitForResponse(
      (response) =>
        response.ok() &&
        response.request().method() === "POST" &&
        new URL(response.url()).pathname === "/api/connection-accounts",
    );
    await dialog.locator("[data-add-connection-connect]").click();
    accountId = ((await (await accountCreated).json()) as { account: { id: string } }).account.id;

    // The workflow decides what runs, so both rows are saved as they are (#12010).
    const useDialog = page.getByRole("dialog", { name: "ComfyUI is connected", exact: true });
    for (const use of ["images", "video"])
      await useDialog.locator(`[data-add-connection-use="${use}"] input[type="checkbox"]`).check();
    await useDialog.locator("[data-add-connection-done]").click();
    await expect(useDialog).toHaveCount(0);

    const saved = async () =>
      ((await rows(request)) as Array<MediaRow & { defaultForAgents?: string }>)
        .filter((row) => row.accountId === accountId)
        .map((row) => [row.provider, row.name, row.model, row.defaultForAgents])
        .sort();
    // Images uses the empty row Connect made; Video gets one of its own, named after the service.
    await expect.poll(saved).toEqual([
      ["image_generation", "ComfyUI", "", "true"],
      ["video_generation", "ComfyUI", "", "true"],
    ]);
  } finally {
    for (const row of await rows(request))
      if (accountId && row.accountId === accountId) await request.delete(`/api/connections/${row.id}`);
    if (accountId) await request.delete(`/api/connection-accounts/${accountId}`);
  }
});

test("an OpenAI-compatible address can be used for Images with a typed model", async ({ page, request }, info) => {
  test.skip(info.project.name !== "desktop-chromium", "The new account uses one shared browser server.");
  const endpoint = "http://127.0.0.1:19095/v1";
  const initialAccounts = new Set(
    ((await (await request.get("/api/connection-accounts")).json()) as Array<{ id: string }>).map(
      (account) => account.id,
    ),
  );
  const createdIds = new Set<string>();
  let accountId: string | null = null;
  try {
    await page.route("**/api/app-settings/ui", (route) => route.fulfill({ json: { value: "" } }));
    await seedUIState(page, { hasCompletedOnboarding: true, sidebarOpen: false, rightPanelOpen: false, theme: "dark" });
    await page.addInitScript(
      (version) => localStorage.setItem("marinara:whats-new:seen-version", version),
      APP_VERSION,
    );
    await page.goto("/");
    await page.evaluate(async () => {
      const { openAddConnection } = await import("/src/lib/add-connection.ts" as string);
      openAddConnection();
    });
    const dialog = page.getByRole("dialog", { name: "New connection", exact: true });
    await dialog.locator('[data-add-connection-service="custom"]').click();
    const connectSecond = dialog.getByRole("button", { name: "Make a new connection" });
    if (await connectSecond.isVisible()) await connectSecond.click();
    // Hold the live address check so Connect runs its own test, and hold the cleanup after that test fails.
    let releaseCleanup = () => {};
    const cleanupHeld = new Promise<void>((resolve) => (releaseCleanup = resolve));
    await page.route("**/api/connections/check", () => new Promise(() => {}));
    await page.route("**/api/connections/*", async (route) => {
      if (route.request().method() === "DELETE") await cleanupHeld;
      await route.fallback();
    });
    await dialog.getByLabel("Server address", { exact: true }).fill(endpoint);
    const cleanup = page.waitForRequest(
      (req) => req.method() === "DELETE" && new URL(req.url()).pathname.startsWith("/api/connections/"),
    );
    await dialog.locator("[data-add-connection-connect]").click();
    await cleanup;
    // Nothing answers at the fake address. Until the failed attempt has cleaned up, a click would be lost.
    await expect(dialog.locator("[data-add-connection-connect]")).toBeDisabled();
    releaseCleanup();
    await dialog.locator("button:not([data-add-connection-connect])", { hasText: "Continue anyway" }).click();
    const images = page.locator('[data-add-connection-use="images"]');
    // The server has no model list, so the Images row asks for the model ID.
    await images.locator('input[type="checkbox"]').check();
    // Done with the field left empty says so there and stays open (#12010).
    await page.locator("[data-add-connection-done]").click();
    await expect(images.getByRole("alert")).toHaveText("Type a model ID here, or untick this row.");
    await images.locator('input:not([type="checkbox"])').fill("flux-dev");
    await expect(images.getByRole("alert")).toHaveCount(0);
    await page.locator("[data-add-connection-done]").click();
    await expect(images).toHaveCount(0);

    const accounts = (await (await request.get("/api/connection-accounts")).json()) as Array<{ id: string }>;
    accountId = accounts.find((account) => !initialAccounts.has(account.id))?.id ?? null;
    const imageRows = (await rows(request)).filter(
      (row) => row.accountId === accountId && row.provider === "image_generation",
    );
    for (const row of imageRows) createdIds.add(row.id);
    expect(imageRows).toHaveLength(1);
    expect(imageRows[0]).toMatchObject({ baseUrl: endpoint, model: "flux-dev", imageGenerationSource: "openai" });
  } finally {
    accountId ??=
      ((await (await request.get("/api/connection-accounts")).json()) as Array<{ id: string }>).find(
        (account) => !initialAccounts.has(account.id),
      )?.id ?? null;
    for (const id of await rows(request).then((all) =>
      all.filter((row) => row.accountId === accountId).map((row) => row.id),
    ))
      createdIds.add(id);
    for (const id of createdIds) await request.delete(`/api/connections/${id}`).catch(() => undefined);
    if (accountId && !initialAccounts.has(accountId))
      await request.delete(`/api/connection-accounts/${accountId}`).catch(() => undefined);
  }
});

test("opening an empty connection initializes once while the account refresh is pending", async ({
  page,
  request,
}, info) => {
  test.skip(info.project.name !== "desktop-chromium", "One browser owns this initialization fixture.");
  const response = await request.post("/api/connection-accounts", {
    data: { name: "Empty setup", provider: "custom", baseUrl: "http://127.0.0.1:19094/v1", apiKey: "" },
  });
  expect(response.ok()).toBeTruthy();
  const { account, connectionId } = await response.json();
  await request.delete(`/api/connections/${connectionId}`);
  let release!: () => void;
  const released = new Promise<void>((resolve) => {
    release = resolve;
  });
  let refreshStarted!: () => void;
  const refresh = new Promise<void>((resolve) => {
    refreshStarted = resolve;
  });
  let creations = 0;
  try {
    await page.route("**/api/app-settings/ui", (route) => route.fulfill({ json: { value: "" } }));
    await page.route("**/api/connections", async (route) => {
      if (route.request().method() === "POST") creations++;
      await route.fallback();
    });
    await page.route("**/api/connection-accounts", async (route) => {
      if (route.request().method() === "GET" && creations) {
        refreshStarted();
        await released;
      }
      await route.fallback();
    });
    await page.route("**/api/connections/*/models*", (route) => route.fulfill({ json: { models: [] } }));
    await seedUIState(page, { hasCompletedOnboarding: true, sidebarOpen: false, rightPanelOpen: false });
    await page.addInitScript(
      (version) => localStorage.setItem("marinara:whats-new:seen-version", version),
      APP_VERSION,
    );
    await page.goto("/");
    await openAddModels(page, account.id);
    await refresh;
    // Let the model-list refresh render while its sibling account refresh is still deliberately held.
    await expect.poll(async () => (await rows(request)).filter((row) => row.accountId === account.id).length).toBe(1);
    // A fixed wait: a second creation would come in this time.
    await page.waitForTimeout(350);
    expect(creations).toBe(1);
    release();
    const dialog = page.getByRole("dialog", { name: /^Add models to /u });
    await expect(dialog.locator('[data-add-connection-step="3"]')).toBeVisible();
    await dialog.getByRole("button", { name: /^Close Add models to /u }).click();
    await expect(dialog).toHaveCount(0);
    await expect.poll(async () => (await rows(request)).filter((row) => row.accountId === account.id).length).toBe(0);
  } finally {
    release();
    for (const row of await rows(request))
      if (row.accountId === account.id) await request.delete(`/api/connections/${row.id}`);
    await request.delete(`/api/connection-accounts/${account.id}`);
  }
});

test("switching kinds keeps a fresh connection's chat catalog available", async ({ page, request }, info) => {
  test.skip(info.project.name !== "desktop-chromium", "One browser owns this fresh setup flow.");
  let accountId: string | null = null;
  try {
    await page.route("**/api/app-settings/ui", (route) => route.fulfill({ json: { value: "" } }));
    await page.route("**/api/connections/*/test", (route) =>
      route.fulfill({ json: { success: true, latencyMs: 1, message: "ok", modelName: null } }),
    );
    await page.route("**/api/connections/*/models*", (route) =>
      route.fulfill({ json: { models: [{ id: "gpt-fixture", name: "Fixture chat" }] } }),
    );
    // A Main model left by an earlier spec would make Connect close the window instead.
    await hideExistingItems(page, request, "/api/connections");
    await seedUIState(page, { hasCompletedOnboarding: true, sidebarOpen: false, rightPanelOpen: false });
    await page.addInitScript(
      (version) => localStorage.setItem("marinara:whats-new:seen-version", version),
      APP_VERSION,
    );
    await page.goto("/");
    await page.evaluate(async () => {
      const { openAddConnection } = await import("/src/lib/add-connection.ts" as string);
      openAddConnection({ provider: "openai" });
    });
    const setupDialog = page.getByRole("dialog", { name: "New connection", exact: true });
    const second = setupDialog.getByRole("button", { name: "Make a new connection", exact: true });
    if (await second.isVisible()) await second.click();
    await setupDialog.getByLabel("API key", { exact: true }).fill("fixture-not-real");
    const createdAccount = page.waitForResponse(
      (response) =>
        response.ok() &&
        response.request().method() === "POST" &&
        new URL(response.url()).pathname === "/api/connection-accounts",
    );
    await setupDialog.locator("[data-add-connection-connect]").click();
    accountId = ((await (await createdAccount).json()) as { account: { id: string } }).account.id;

    // With no Main model yet, a passing Connect opens "Found in OpenAI — use it for" with the catalog's pick (#8456).
    const dialog = page.getByRole("dialog", { name: "OpenAI is connected", exact: true });
    await expect(dialog.locator('[data-add-connection-use="main"]')).toContainText("Fixture chat");
    await dialog.getByRole("button", { name: "Skip", exact: true }).click();
    await expect(dialog).toHaveCount(0);
    // The account stays; looking at the image job made no image row.
    await expect
      .poll(async () => (await rows(request)).filter((row) => row.accountId === accountId).map((row) => row.provider))
      .not.toContain("image_generation");
  } finally {
    if (accountId) {
      for (const row of await rows(request)) {
        if (row.accountId === accountId) await request.delete(`/api/connections/${row.id}`);
      }
      await request.delete(`/api/connection-accounts/${accountId}`);
    }
  }
});

test("a vendor connection set up for images can open its chat catalog without retyping access", async ({
  page,
  request,
}, info) => {
  test.skip(info.project.name !== "desktop-chromium", "One browser owns the vendor fixture.");
  const created = await request.post("/api/connections", {
    data: {
      name: "Original image",
      provider: "image_generation",
      imageGenerationSource: "openai",
      imageService: "openai",
      baseUrl: "https://api.openai.com/v1",
      apiKey: "fixture-vendor-key",
      model: "gpt-image-fixture",
    },
  });
  expect(created.ok()).toBeTruthy();
  const image = (await created.json()) as MediaRow;
  expect(image.accountId).toBeTruthy();
  try {
    await page.route("**/api/app-settings/ui", (route) => route.fulfill({ json: { value: "" } }));
    await page.route("**/api/connection-accounts", async (route) => {
      if (route.request().method() !== "GET") {
        await route.fallback();
        return;
      }
      const response = await route.fetch();
      await route.fulfill({
        response,
        json: ((await response.json()) as Array<{ id: string }>).filter((account) => account.id === image.accountId),
      });
    });
    await page.route("**/api/connections/*/models*", (route) =>
      route.fulfill({
        json: {
          models: [
            { id: "gpt-fixture", name: "Fixture chat" },
            { id: "gpt-fixture-two", name: "Second fixture chat" },
          ],
        },
      }),
    );
    await seedUIState(page, { hasCompletedOnboarding: true, sidebarOpen: false, rightPanelOpen: false });
    await page.addInitScript(
      (version) => localStorage.setItem("marinara:whats-new:seen-version", version),
      APP_VERSION,
    );
    await page.goto("/");
    await openAddModels(page, image.accountId!, "chat");
    const dialog = page.getByRole("dialog", { name: /^Add models to /u });
    await expect(dialog.locator('[data-add-connection-capability="chat"]')).toHaveAttribute("aria-pressed", "true");
    await expect(dialog.locator('[data-model-id="gpt-fixture"]')).toBeVisible();
    await dialog.locator('[data-model-id="gpt-fixture"] [data-model-option]').click();
    // The rows ignore a tap while a pick is saving, so the second pick waits until the first one is saved.
    await expect(dialog.getByText("1 model added")).toBeVisible();
    const close = dialog.getByRole("button", { name: /^Close Add models to /u });
    const done = dialog.locator("[data-add-connection-done]");
    await expect(close).toBeEnabled();
    // Every pick after the first saves a new Model through for-model. Close and Done wait for that save as they do
    // for the first pick's, or a tap on them mid-save is dropped when they switch off for the star.
    let releasePick!: () => void;
    const pickHeld = new Promise<void>((resolve) => (releasePick = resolve));
    await page.route("**/api/connection-accounts/*/for-model", async (route) => {
      await pickHeld;
      await route.fallback();
    });
    const pickSent = page.waitForRequest((sent) => sent.url().endsWith("/for-model"));
    await dialog.locator('[data-model-id="gpt-fixture-two"] [data-model-option]').click();
    await pickSent;
    await expect(close).toBeDisabled();
    await expect(done).toBeDisabled();
    releasePick();
    await expect(dialog.getByText("2 models added")).toBeVisible();
    await expect
      .poll(async () => (await rows(request)).filter((row) => row.accountId === image.accountId).length)
      .toBe(3);
    const linked = (await rows(request)).filter((row) => row.accountId === image.accountId);
    expect(linked).toHaveLength(3);
    expect(linked.filter((row) => row.id !== image.id).every((row) => !!row.model?.trim())).toBe(true);
    for (const row of linked.filter((row) => row.id !== image.id)) {
      const detail = await (await request.get(`/api/connections/${row.id}`)).json();
      expect(detail.apiKeyEncrypted).toBeTruthy();
      expect(row.accountId).toBe(image.accountId);
      expect(row.baseUrl || PROVIDERS[row.provider as keyof typeof PROVIDERS]?.defaultBaseUrl).toBe(
        "https://api.openai.com/v1",
      );
    }
    expect(linked.find((row) => row.id !== image.id)).toMatchObject({
      provider: "openai",
    });
    expect(linked.find((row) => row.id === image.id)).toMatchObject({
      provider: "image_generation",
      model: "gpt-image-fixture",
    });
    await close.click();
    await expect(dialog).toHaveCount(0);
    await expect
      .poll(async () => (await rows(request)).filter((row) => row.accountId === image.accountId).length)
      .toBe(3);
  } finally {
    for (const row of await rows(request))
      if (row.accountId === image.accountId) await request.delete(`/api/connections/${row.id}`);
    await request.delete(`/api/connection-accounts/${image.accountId}`);
  }
});

test("Add models keeps a model picked just before Done, and never deletes a saved media connection without a model", async ({
  page,
  request,
}, info) => {
  test.skip(info.project.name !== "desktop-chromium", "One browser owns the shared endpoint.");

  const initialAccounts = new Set(
    ((await (await request.get("/api/connection-accounts")).json()) as Array<{ id: string }>).map(
      (account) => account.id,
    ),
  );
  let accountId: string | null = null;
  const createdIds = new Set<string>();
  try {
    // A saved ComfyUI image connection whose checkpoint lives in its workflow, so it has no model.
    const savedResponse = await request.post("/api/connections", {
      data: {
        name: `Workflow-only Comfy ${info.workerIndex}`,
        provider: "image_generation",
        imageGenerationSource: "comfyui",
        imageService: "comfyui",
        baseUrl: ENDPOINT,
        apiKey: "",
        comfyuiWorkflow: JSON.stringify({ "9": { class_type: "SaveImage", inputs: { filename_prefix: "mine" } } }),
      },
    });
    expect(savedResponse.ok()).toBeTruthy();
    const saved = (await savedResponse.json()) as MediaRow;
    createdIds.add(saved.id);
    expect(saved.model ?? "").toBe("");
    accountId = saved.accountId!;
    expect(accountId).toBeTruthy();

    await page.route("**/api/app-settings/ui", (route) => route.fulfill({ json: { value: "" } }));
    await seedUIState(page, { hasCompletedOnboarding: true, sidebarOpen: false, rightPanelOpen: false });
    await page.addInitScript(
      (version) => localStorage.setItem("marinara:whats-new:seen-version", version),
      APP_VERSION,
    );
    await page.goto("/");

    // The list answers at once; the reload after a pick answers late, as a busy or remote ComfyUI does.
    let modelLists = 0;
    await page.route("**/api/connections/*/models*", async (route) => {
      modelLists += 1;
      if (modelLists > 1) await new Promise((resolve) => setTimeout(resolve, 2_500));
      await route.fulfill({ json: { models: [{ id: "late-checkpoint.safetensors", name: "Late checkpoint" }] } });
    });

    // Video setup on that account must not take the saved image connection for a leftover placeholder.
    const videoCreatedResponse = page.waitForResponse(
      (response) =>
        response.ok() &&
        response.request().method() === "POST" &&
        new URL(response.url()).pathname === "/api/connections",
    );
    await openAddModels(page, accountId, "video");
    const dialog = page.getByRole("dialog", { name: /^Add models to /u });
    await expect(dialog.locator('[data-add-connection-capability="video"]')).toHaveAttribute("aria-pressed", "true");
    const videoCreated = (await (await videoCreatedResponse).json()) as { id: string };
    createdIds.add(videoCreated.id);
    expect((await rows(request)).some((row) => row.id === saved.id)).toBe(true);

    // Tap a model, then Done straight away, while its save is still reloading the list.
    const checkpoint = dialog.locator('[data-model-id="late-checkpoint.safetensors"] [data-model-option]');
    await expect(checkpoint).toBeVisible();
    await checkpoint.click();
    await expect
      .poll(async () => (await rows(request)).find((row) => row.id === videoCreated.id)?.model)
      .toBe("late-checkpoint.safetensors");
    await dialog.locator("[data-add-connection-done]").click();
    await expect(dialog).toHaveCount(0);

    const after = await rows(request);
    expect(after.find((row) => row.id === videoCreated.id)?.model).toBe("late-checkpoint.safetensors");
    expect(after.find((row) => row.id === saved.id)).toBeTruthy();
  } finally {
    for (const id of createdIds) {
      await request.delete(`/api/connections/${id}`).catch(() => undefined);
    }
    if (accountId && !initialAccounts.has(accountId)) {
      await request.delete(`/api/connection-accounts/${accountId}`).catch(() => undefined);
    }
  }
});
