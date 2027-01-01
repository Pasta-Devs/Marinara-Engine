import { chatSettingsDrawer, drawerToggle, openChatSettings } from "./chat-settings-tools.js";
import { expect, test } from "@playwright/test";
import { clickTopbarPanel, waitForSidebar } from "./topbar-navigation.js";
import { readFileSync } from "node:fs";
import { chooseOption } from "./select-field.js";
import { mockLoopbackAccess, seedUIState } from "./ui-state-fixture.js";
import { markPhoneClient } from "../mobile/phone-client.mjs";

test.use({ serviceWorkers: "block" });

const version = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;
const catalog = JSON.parse(
  readFileSync(new URL("../packages/client/src/localization/locales/en.json", import.meta.url), "utf8"),
);
const extensionAdvice = catalog["settings.personalExtensions.empty.description"];
const illustrator = {
  id: "illustrator",
  name: "Illustrator",
  description: "Preview fixture",
  author: "Preview",
  phase: "post_processing",
  execution: "feature",
  enabledByDefault: false,
  category: "misc",
  modeAllowlist: ["conversation", "roleplay", "game"],
  defaultPromptTemplate: "",
};
const installedIllustrator = {
  id: "illustrator",
  version: "1.0.0",
  status: "active",
  readiness: "ready",
  manifest: {
    schemaVersion: 1,
    id: "illustrator",
    name: "Illustrator",
    version: "1.0.0",
    engine: { min: "2.0.0", maxExclusive: "3.0.0" },
    kind: ["agent"],
    entrypoints: { agents: "agents.json" },
    permissions: ["agent-runtime"],
    files: [],
  },
};

test.beforeEach(async ({ page }) => {
  await mockLoopbackAccess(page);
  await page.route("**/api/app-settings/ui", (route) => route.fulfill({ json: { value: "" } }));
  await page.addInitScript((value) => localStorage.setItem("marinara:whats-new:seen-version", value), version);
});

for (const language of ["en", "es"]) {
  test(`Admin access help stays by the title and opens the guide section (${language})`, async ({ page, isMobile }) => {
    await page.route("**/api/access/status", (route) =>
      route.fulfill({
        json: {
          loopbackOnly: true,
          host: "127.0.0.1",
          phoneOrigins: [],
          docker: false,
          basicAuth: false,
          loginSource: null,
          loginUser: null,
          adminSecret: true,
          adminSecretSource: "env",
          adminSecretStored: false,
          allowlist: false,
          trustedAuthProxy: false,
          passwordlessPeers: [],
          loginKeepsOpen: [],
          viaProxy: false,
          needsCurrentPassword: false,
        },
      }),
    );
    const translatedGuide = { path: "REMOTE_ACCESS.md", title: "Acceso remoto", dir: "", language, updatedAt: "" };
    const translatedHeading = "Acceso de administrador y acciones privilegiadas";
    if (language === "es") {
      await page.route("**/api/docs/language", (route) => route.fulfill({ json: { active: language } }));
      await page.route("**/api/docs?lang=es", (route) =>
        route.fulfill({ json: { root: "docs", language, docs: [translatedGuide] } }),
      );
      await page.route("**/api/docs/content?path=REMOTE_ACCESS.md&lang=es", (route) =>
        route.fulfill({
          json: {
            ...translatedGuide,
            content: `# ${translatedGuide.title}\n\n## ${translatedHeading}`,
          },
        }),
      );
      await page.route("**/api/docs/search?q=administrador&lang=es", (route) =>
        route.fulfill({
          json: {
            query: "administrador",
            language,
            results: [{ ...translatedGuide, matches: 1, snippets: [{ line: 3, text: translatedHeading }] }],
          },
        }),
      );
    }
    await seedUIState(page, {
      hasCompletedOnboarding: true,
      sidebarOpen: false,
      rightPanelOpen: true,
      rightPanel: "settings",
      settingsTab: "advanced",
    });
    const accessStatus = page.waitForResponse((response) => response.url().endsWith("/api/access/status"));
    await page.goto("/");
    await waitForSidebar(page);
    const pane = page.locator(".mari-settings-panel-chrome");
    await pane.getByRole("button", { name: "Server & updates", exact: true }).click();
    await accessStatus;
    await expect(pane.getByPlaceholder("ADMIN_SECRET", { exact: true })).toBeVisible();
    await expect(pane.getByText("ADMIN_SECRET in .env sets the admin secret.", { exact: false })).toHaveCount(0);
    await expect(pane.getByRole("button", { name: "Make admin secret" })).toHaveCount(0);

    const helpButton = pane.getByRole("button", { name: "Show help for Admin access" });
    const help = page.getByRole("dialog", { name: "Show help for Admin access" });
    await expect(help).toHaveCount(0);
    if (isMobile) {
      await helpButton.tap();
    } else {
      await helpButton.focus();
      await page.keyboard.press("Enter");
    }
    await expect(help).toContainText(
      "Marinara Engine uses the admin secret as a password for remote administrative actions. Learn more",
    );
    const learnMore = help.getByRole("button", { name: "Learn more", exact: true });
    if (isMobile) {
      await learnMore.tap();
    } else {
      await expect(learnMore).toBeFocused();
      await page.keyboard.press("Enter");
    }

    const viewer = page.getByRole("dialog", { name: "Documentation", exact: true });
    const heading = viewer.getByRole("heading", { name: /^Admin access and privileged actions$/iu });
    await expect(help).toHaveCount(0);
    await expect(heading).toBeInViewport();
    await expect
      .poll(() =>
        heading.evaluate((element) => {
          const reader = element.closest<HTMLElement>(".overflow-y-auto");
          return reader ? Math.abs(element.getBoundingClientRect().top - reader.getBoundingClientRect().top) : Infinity;
        }),
      )
      .toBeLessThan(3);

    if (language === "es" && !isMobile) {
      await viewer.getByRole("button", { name: /Acceso remoto.*REMOTE_ACCESS/ }).click();
      await expect(heading).toBeInViewport();
      await viewer.getByRole("searchbox", { name: "Search documentation" }).fill("administrador");
      await viewer.getByRole("button", { name: /Acceso remoto.*administrador/ }).click();
      const localizedHeading = viewer.getByRole("heading", { name: translatedHeading, exact: true });
      await expect(localizedHeading).toBeInViewport();
      await expect(localizedHeading.locator("mark")).toHaveText("administrador");
    }
  });
}

test("Access shows the address a phone opens and a QR code of it", async ({ page }) => {
  const [first, second] = ["http://192.168.1.50:7860", "http://10.0.0.5:7860"];
  let network = true;
  await page.route("**/api/access/status", (route) =>
    route.fulfill({
      json: {
        loopbackOnly: !network,
        host: network ? "0.0.0.0" : "127.0.0.1",
        phoneOrigins: network ? [first, second] : [],
        docker: false,
        basicAuth: false,
        loginSource: null,
        loginUser: null,
        adminSecret: false,
        adminSecretSource: null,
        adminSecretStored: false,
        allowlist: false,
        trustedAuthProxy: false,
        passwordlessPeers: [],
        loginKeepsOpen: [],
        viaProxy: false,
        needsCurrentPassword: false,
      },
    }),
  );
  await seedUIState(page, {
    hasCompletedOnboarding: true,
    sidebarOpen: false,
    rightPanelOpen: true,
    rightPanel: "settings",
    settingsTab: "advanced",
  });
  const access = page.locator("#settings-section-access-status");
  const openAccess = async () => {
    await page.goto("/");
    await waitForSidebar(page);
    await page.locator(".mari-settings-panel-chrome").locator("#settings-topic-access-status").click();
    await expect(access.getByText("Open on a phone or tablet", { exact: true })).toBeVisible();
  };
  await openAccess();
  const qr = access.getByRole("img", { name: /^QR code for / });
  const address = access.locator(".select-all");
  await expect(address).toHaveText(first);
  await expect(qr).toHaveAccessibleName(`QR code for ${first}`);
  const firstCode = await qr.locator("path").getAttribute("d");

  await chooseOption(page, access.getByRole("combobox", { name: "Address", exact: true }), second);
  await expect(address).toHaveText(second);
  await expect(qr).toHaveAccessibleName(`QR code for ${second}`);
  expect(await qr.locator("path").getAttribute("d")).not.toBe(firstCode);

  // No login yet, so the phone is refused and the way out is the form below.
  await expect(access.getByText("Marinara refuses the phone until you set a login.", { exact: true })).toBeVisible();
  await access.getByRole("button", { name: "Set it below", exact: true }).click();
  await expect(access.getByLabel("Username", { exact: true })).toBeFocused();

  // Listening on this computer only: what to do instead of an address.
  network = false;
  await openAccess();
  await expect(access.getByText("Marinara answers only this computer.", { exact: false })).toBeVisible();
  await expect(access.getByRole("button", { name: "Open the remote access guide", exact: true })).toBeVisible();
  await expect(qr).toHaveCount(0);
});

test("Admin access migrates the saved secret and keeps manual save and clear in Settings", async ({ page }) => {
  const saved: { method: string; value?: string }[] = [];
  let acceptsCookie = true;
  let browserSaved = false;
  await page.addInitScript(() => localStorage.setItem("marinara_admin_secret", "legacy-admin-fixture"));
  await page.route("**/api/access/admin-browser", (route) => {
    const request = route.request();
    const method = request.method();
    if (method === "GET") return route.fulfill({ json: { saved: browserSaved } });
    saved.push({ method, value: request.headers()["x-admin-secret"] });
    browserSaved = method === "PUT" && acceptsCookie;
    return route.fulfill({ status: 204 });
  });
  await seedUIState(page, {
    hasCompletedOnboarding: true,
    sidebarOpen: false,
    rightPanelOpen: true,
    rightPanel: "settings",
    settingsTab: "advanced",
  });
  await page.goto("/");
  await waitForSidebar(page);
  const pane = page.locator(".mari-settings-panel-chrome");
  await pane.getByRole("button", { name: "Server & updates", exact: true }).click();
  await expect.poll(() => saved[0]).toEqual({ method: "PUT", value: "legacy-admin-fixture" });
  const secret = pane.getByPlaceholder("ADMIN_SECRET", { exact: true });
  await expect(secret).toHaveValue("");
  await expect.poll(() => page.evaluate(() => localStorage.getItem("marinara_admin_secret"))).toBeNull();

  acceptsCookie = false;
  await secret.fill("different-admin-fixture");
  const save = pane.getByRole("button", { name: "Save", exact: true });
  await save.click();
  await expect(page.getByText("Could not verify admin access for this browser", { exact: true })).toBeVisible();
  await expect(secret).toHaveValue("different-admin-fixture");
  acceptsCookie = true;
  await page.route("**/api/access/admin-secret", (route) => {
    browserSaved = true;
    return route.fulfill({ json: { secret: "new-admin-fixture", remembered: true } });
  });
  await pane.getByRole("button", { name: "Make admin secret", exact: true }).click();
  await expect(pane.getByText("new-admin-fixture", { exact: true })).toBeVisible();
  await expect(pane.getByRole("alert")).toHaveCount(0);
  await expect(secret).toHaveValue("");

  await secret.fill("different-admin-fixture");
  await save.click();
  await expect.poll(() => saved[2]).toEqual({ method: "PUT", value: "different-admin-fixture" });
  await expect(secret).toHaveValue("");
  await save.click();
  await expect.poll(() => saved[3]?.method).toBe("DELETE");
});

test("Admin access retries migration and keeps the legacy secret until the grant works", async ({ page }) => {
  const now = Date.now();
  await page.clock.setFixedTime(now);
  await page.addInitScript(() => localStorage.setItem("marinara_admin_secret", "existing-admin-fixture"));
  let attempts = 0;
  let checks = 0;
  await page.route("**/api/access/admin-browser", (route) => {
    if (route.request().method() === "GET") {
      checks += 1;
      return route.fulfill({ json: { saved: attempts >= 3 } });
    }
    attempts += 1;
    return route.fulfill({ status: attempts === 1 ? 503 : 204 });
  });
  await page.route("**/api/updates/check*", (route) => route.fulfill({ json: { updateAvailable: false } }));
  await seedUIState(page, {
    hasCompletedOnboarding: true,
    sidebarOpen: false,
    rightPanelOpen: true,
    rightPanel: "settings",
    settingsTab: "advanced",
  });
  await page.goto("/");
  await waitForSidebar(page);
  const pane = page.locator(".mari-settings-panel-chrome");
  await pane.getByRole("button", { name: "Server & updates", exact: true }).click();
  // An opened topic scrolls to its top and takes the focus a moment later. A press before that can miss its button.
  await expect(pane.locator("#settings-section-updates")).toBeFocused();
  await expect.poll(() => attempts).toBe(1);
  const checkForUpdates = pane.getByRole("button", { name: "Check for updates", exact: true });
  const localSecret = () => page.evaluate(() => localStorage.getItem("marinara_admin_secret"));
  expect(await localSecret()).toBe("existing-admin-fixture");
  // The app waits two seconds from the end of a failed try before the next one, and sends the update check only after a
  // try has ended. So the clock may move on once the check is answered, and no sooner.
  const checkOnce = async () => {
    const answered = page.waitForResponse("**/api/updates/check*");
    await checkForUpdates.click();
    await answered;
  };
  await checkOnce();
  expect(attempts).toBe(1);

  await page.clock.setFixedTime(now + 3_000);
  await checkOnce();
  await expect.poll(() => checks).toBe(1);
  expect(await localSecret()).toBe("existing-admin-fixture");

  await page.clock.setFixedTime(now + 6_000);
  await checkOnce();
  await expect.poll(localSecret).toBeNull();
  expect(attempts).toBe(3);
});

test("Admin access clear stops migration even when verification fails", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("marinara_admin_secret", "existing-admin-fixture"));
  let attempts = 0;
  let clears = 0;
  await page.route("**/api/access/admin-browser", (route) => {
    const method = route.request().method();
    if (method === "DELETE") {
      clears += 1;
      return route.fulfill({ status: 204 });
    }
    if (method === "GET") return route.fulfill({ json: { saved: true } });
    attempts += 1;
    return route.fulfill({ status: 503, json: { error: "Migration temporarily unavailable" } });
  });
  await page.route("**/api/updates/check*", (route) => route.fulfill({ json: { updateAvailable: false } }));
  await seedUIState(page, {
    hasCompletedOnboarding: true,
    sidebarOpen: false,
    rightPanelOpen: true,
    rightPanel: "settings",
    settingsTab: "advanced",
  });
  await page.goto("/");
  await waitForSidebar(page);
  const pane = page.locator(".mari-settings-panel-chrome");
  await pane.getByRole("button", { name: "Server & updates", exact: true }).click();
  await expect.poll(() => attempts).toBeGreaterThan(0);
  const verification = page.waitForResponse(
    (response) => response.url().endsWith("/api/access/admin-browser") && response.request().method() === "GET",
  );
  const save = pane.getByRole("button", { name: "Save", exact: true });
  await save.click();
  expect(await (await verification).json()).toEqual({ saved: true });
  await expect(save).toBeEnabled();
  expect(clears).toBe(1);
  expect(await page.evaluate(() => localStorage.getItem("marinara_admin_secret"))).toBeNull();

  const attemptsAfterClear = attempts;
  await page.clock.setFixedTime(Date.now() + 3_000);
  const updateCheck = page.waitForResponse("**/api/updates/check*");
  await pane.getByRole("button", { name: "Check for updates", exact: true }).click();
  await updateCheck;
  expect(attempts).toBe(attemptsAfterClear);
});

test("Focused sections keep one title and restore section headings in Show all", async ({ page }) => {
  await seedUIState(page, {
    hasCompletedOnboarding: true,
    sidebarOpen: false,
    rightPanelOpen: true,
    rightPanel: "settings",
    settingsTab: "general",
  });
  await page.goto("/");
  await waitForSidebar(page);
  const pane = page.locator(".mari-settings-panel-chrome");
  await pane.locator("#settings-topic-application").click();
  await expect(pane.getByText("App behavior", { exact: true })).toHaveCount(1);
  await expect(pane.locator("#settings-section-application button").first()).toBeVisible();
  await pane.getByRole("button", { name: "All settings", exact: true }).click();
  await expect(pane.locator("#settings-section-application").getByText("App behavior", { exact: true })).toBeVisible();
  await pane.getByRole("tab", { name: "Data", exact: true }).click();
  await pane.getByRole("button", { name: "Topics", exact: true }).click();
  await pane.locator("#settings-topic-backup-export").click();
  await expect(pane.getByRole("heading", { name: "Backup & restore", exact: true })).toBeVisible();
  const backup = pane.locator("#settings-section-backup-export");
  for (const name of ["Download backup", "Export profile", "Import profile (JSON/ZIP)"]) {
    await expect(backup.getByRole("button", { name, exact: true })).toBeVisible();
    await expect(pane.getByRole("button", { name, exact: true })).toHaveCount(1);
  }
  await expect(backup.getByRole("switch", { name: "Keep my current versions" })).toBeVisible();
  await expect(backup.locator(":scope > div").first()).toHaveClass(/mari-settings-section__content/);
  await pane.getByRole("button", { name: "Back to topics", exact: true }).click();
  await expect(pane.locator("#settings-topic-profile-marinara")).toHaveCount(0);
});

test("Export profile and Download backup give the finished file to the browser and say when they can't", async ({
  page,
  request,
}, testInfo) => {
  const name = `Export Vale ${testInfo.project.name}`;
  const created = await request.post("/api/characters", { data: { data: { name } } });
  expect(created.ok(), await created.text()).toBeTruthy();
  const { id } = await created.json();
  try {
    await seedUIState(page, {
      hasCompletedOnboarding: true,
      sidebarOpen: false,
      rightPanelOpen: true,
      rightPanel: "characters",
      settingsTab: "import",
    });
    await page.goto("/");
    await waitForSidebar(page);
    // An editor with unsaved edits asks before the page goes. A prepared file's link opens with the page staying, so
    // nothing asks. On a phone the editor covers the panel's buttons.
    const questions: string[] = [];
    page.on("dialog", (dialog) => {
      questions.push(dialog.type());
      void dialog.dismiss();
    });
    const editorTitle = page.locator(".mari-editor-header .mari-editor-title-input");
    const beside = !testInfo.project.name.includes("mobile");
    if (beside) {
      await page.getByText(name, { exact: true }).first().click();
      await editorTitle.fill(`${name} edited`);
      await expect(page.locator(".mari-editor-header .mari-editor-status")).toHaveAttribute("data-state", "dirty");
    }
    await clickTopbarPanel(page, "settings");
    const pane = page.locator(".mari-settings-panel-chrome");
    await pane.locator("#settings-topic-backup-export").click();
    const button = pane.getByRole("button", { name: "Export profile", exact: true });
    const exportNative = async () => {
      await button.click();
      await page.getByRole("dialog").getByText("Marinara native").click();
    };

    // A profile ZIP has room for tens of thousands of files, so the server's answer for more is made up here.
    await page.route("**/api/backup/export-profile/start?*", (route) =>
      route.fulfill({ status: 202, json: { jobId: "many", status: "preparing" } }),
    );
    await page.route("**/api/backup/download/status/many", (route) =>
      route.fulfill({ json: { status: "failed", filename: "", code: "PROFILE_EXPORT_TOO_LARGE", error: "" } }),
    );
    await exportNative();
    await expect(page.getByText(catalog["settings.transfer.exportProfile.tooManyFiles"])).toBeVisible();

    // Two pages can wait for one file. The other one fetched it, so this one says so and stops waiting.
    await page.unroute("**/api/backup/download/status/many");
    await page.route("**/api/backup/download/status/many", (route) =>
      route.fulfill({ json: { status: "handed-over", filename: "marinara-profile.json" } }),
    );
    await page.route("**/api/backup/download/start", (route) =>
      route.fulfill({ status: 202, json: { jobId: "many", status: "preparing" } }),
    );
    const elsewhere = page
      .locator("[data-sonner-toast]")
      .filter({ hasText: catalog["settings.transfer.downloadStartedElsewhere"] });
    const backupButton = pane.getByRole("button", { name: "Download backup", exact: true });
    for (const [waiting, start] of [
      [button, exportNative],
      [backupButton, () => backupButton.click()],
    ] as const) {
      await start();
      await elsewhere.locator("[data-close-button]").click();
      await expect(elsewhere).toHaveCount(0);
      await expect(waiting).toBeEnabled();
    }
    await page.unroute("**/api/backup/export-profile/start?*");
    await page.unroute("**/api/backup/download/start");

    const url = page.url();
    const download = page.waitForEvent("download");
    await exportNative();
    const file = await download;
    expect(new URL(file.url()).pathname).toMatch(/^\/api\/backup\/download\/file\//u);
    expect(file.suggestedFilename()).toBe("marinara-profile.json");
    const profile = readFileSync(await file.path(), "utf8");
    expect(JSON.parse(profile).type).toBe("marinara_profile");
    expect(profile).toContain(name);
    await expect(page.getByText(catalog["settings.transfer.exportProfile.downloadStarted"])).toBeVisible();
    expect(questions).toEqual([]);
    expect(page.url()).toBe(url);
    if (beside) await expect(editorTitle).toHaveValue(`${name} edited`);
    await expect(button).toBeEnabled();

    // Download backup opens its link the same way.
    const backupDownload = page.waitForEvent("download");
    await backupButton.click();
    const backup = await backupDownload;
    expect(new URL(backup.url()).pathname).toMatch(/^\/api\/backup\/download\/file\//u);
    expect(backup.suggestedFilename()).toMatch(/^marinara-backup-.*\.zip$/u);
    expect(await backup.failure()).toBeNull();
    await expect(page.getByText(catalog["ui.panels.advancedsettings.backupDownloadStarted"])).toBeVisible();
    expect(questions).toEqual([]);
    expect(page.url()).toBe(url);
    if (beside) await expect(editorTitle).toHaveValue(`${name} edited`);
    await expect(backupButton).toBeEnabled();
  } finally {
    await request.delete(`/api/characters/${id}`).catch(() => undefined);
  }
});

test("Empty Personal extensions shows its guidance once and retains External extensions", async ({ page }) => {
  await seedUIState(page, {
    hasCompletedOnboarding: true,
    sidebarOpen: false,
    rightPanelOpen: true,
    rightPanel: "settings",
    settingsTab: "addons",
  });
  await page.route("**/api/personal-extensions", (route) => route.fulfill({ json: [] }));
  await page.route("**/api/personal-extensions/policy", (route) =>
    route.fulfill({ json: { externalExtensionsEnabled: true, externalExtensionsEnvEnabled: true } }),
  );
  await page.goto("/");
  await waitForSidebar(page);
  const pane = page.locator(".mari-settings-panel-chrome");
  await pane.locator("#settings-topic-personal-extensions").click();
  await expect(pane.getByText(extensionAdvice, { exact: true })).toHaveCount(1);
  await expect(pane.locator("#settings-section-external-extensions")).toBeVisible();
  await expect(pane.locator("#settings-section-external-extensions button").first()).toBeVisible();
  await pane.getByRole("button", { name: "All settings", exact: true }).click();
  await expect(pane.getByText(extensionAdvice, { exact: true })).toHaveCount(1);
});

test("A phone's own Engine says where third-party extensions work, at their switch and under Addons", async ({
  page,
}) => {
  // The page as the phone app packs it, on this server.
  await page.route("/", async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, body: markPhoneClient(await response.text()) });
  });
  await seedUIState(page, {
    hasCompletedOnboarding: true,
    sidebarOpen: false,
    rightPanelOpen: true,
    rightPanel: "settings",
    settingsTab: "addons",
  });
  await page.route("**/api/personal-extensions", (route) => route.fulfill({ json: [] }));
  await page.route("**/api/personal-extensions/policy", (route) =>
    route.fulfill({ json: { externalExtensionsEnabled: false, externalExtensionsEnvEnabled: false } }),
  );
  await page.goto("/");
  await waitForSidebar(page);
  const pane = page.locator(".mari-settings-panel-chrome");
  await pane.locator("#settings-topic-personal-extensions").click();
  await expect(pane.getByText(extensionAdvice, { exact: true })).toBeVisible();
  const addons = pane.locator("#settings-section-external-extensions");
  const note = addons.getByText(/^Third-party extensions don't run/u);
  await expect(note).toBeVisible();
  const message = await note.innerText();
  await expect(addons.getByRole("button", { name: /^Import extension/u })).toHaveCount(0);

  await pane.getByRole("tab", { name: "Advanced", exact: true }).click();
  await pane.getByRole("button", { name: "All settings", exact: true }).click();
  const importSwitch = pane.getByRole("switch", { name: "Allow third-party extension imports", exact: true });
  await expect(importSwitch).toBeDisabled();
  await expect(importSwitch).toHaveAccessibleDescription(message);
  await expect(pane.locator("#settings-section-danger-zone").getByText(message, { exact: true })).toBeVisible();
  await expect(pane.getByText(catalog["settings.externalExtensions.toggle.locked"])).toHaveCount(0);

  // The control the message names is there, under the labels it uses.
  const engine = pane.locator("#settings-section-app-engine");
  const section = catalog["settings.sections.appEngine.title"];
  const control = catalog["settings.sections.appEngine.connect"];
  await expect(engine.getByText(section, { exact: true })).toBeVisible();
  await expect(engine.getByRole("link", { name: control, exact: true })).toBeVisible();
  expect(message).toContain(
    `Marinara Engine on a computer: go to Settings → Advanced → ${section} and tap ${control}.`,
  );
});

test("App icon shows only in an app that can change it, and marks the one the app has", async ({ page }) => {
  await seedUIState(page, {
    hasCompletedOnboarding: true,
    sidebarOpen: false,
    rightPanelOpen: true,
    rightPanel: "settings",
    settingsTab: "appearance",
  });
  const pane = page.locator(".mari-settings-panel-chrome");
  const title = catalog["settings.appearance.appIcon.title"];
  const search = pane.getByRole("searchbox", { name: "Search all settings", exact: true });
  const openAppStyle = async () => {
    await page.goto("/");
    await waitForSidebar(page);
    await pane.locator("#settings-topic-app-style").click();
    await expect(pane.locator("#settings-section-app-style")).toBeVisible();
  };
  // A browser has no icon to change.
  await openAppStyle();
  await expect(pane.locator("#settings-control-disable-seasonal-themes")).toBeVisible();
  await expect(pane.getByRole("radiogroup", { name: title, exact: true })).toHaveCount(0);
  await search.fill(title);
  await expect(pane.locator("#settings-search-results").getByText(title, { exact: true })).toHaveCount(0);

  // What the phone and desktop apps give the page. This one has never heard of two of the icons.
  await page.addInitScript(() => {
    const app = { current: "", asked: [] as string[] };
    const show = (icon: string) => {
      app.current = icon;
      window.dispatchEvent(new Event("marinara:app-icon"));
    };
    Object.assign(window, {
      testApp: { asked: app.asked, show },
      marinaraAppIcon: {
        icons: () => ["Default", "MariMidnight", "MariMarinara", "MariPesto", "MariCarbonara"],
        current: () => app.current,
        choose: (icon: string) => void app.asked.push(icon),
      },
    });
  });
  type TestApp = { testApp: { asked: string[]; show: (icon: string) => void } };
  const asked = () => page.evaluate(() => (window as unknown as TestApp).testApp.asked);
  const show = (icon: string) => page.evaluate((name) => (window as unknown as TestApp).testApp.show(name), icon);
  await openAppStyle();
  const icons = pane.getByRole("radiogroup", { name: title, exact: true });
  await expect(icons, "until the app has said which one it shows").toHaveCount(0);
  await show("Default");
  await expect(icons.getByRole("radio")).toHaveCount(5);
  const radio = (name: string) => icons.getByRole("radio", { name, exact: true });
  await expect(radio("Default")).toBeChecked();
  await expect(pane.getByText(catalog["settings.appearance.appIcon.credit"], { exact: true })).toBeVisible();
  for (const label of await icons.locator("label").all()) {
    const box = (await label.boundingBox())!;
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
    await expect(label.locator("img")).toHaveJSProperty("naturalWidth", 128);
  }
  expect(await asked(), "looking at the setting asks for nothing").toEqual([]);

  // The mark follows the app, which may refuse.
  await icons.getByText("Pesto", { exact: true }).click();
  expect(await asked()).toEqual(["MariPesto"]);
  await expect(radio("Default")).toBeChecked();
  await show("MariPesto");
  await expect(radio("Pesto")).toBeChecked();
  await radio("Pesto").focus();
  await page.keyboard.press("ArrowLeft");
  expect(await asked()).toEqual(["MariPesto", "MariMarinara"]);

  await search.fill(title);
  await pane.locator("#settings-search-results").getByText(title, { exact: true }).click();
  await expect(icons).toBeVisible();
});

test("Chat Image and Video shortcuts open their specific generation topics", async ({ page, request }) => {
  test.setTimeout(120_000);
  await seedUIState(page, {
    hasCompletedOnboarding: true,
    sidebarOpen: false,
    rightPanelOpen: false,
    chatHelpSeenModes: ["conversation", "roleplay", "game"],
  });
  await page.route("**/api/capability-packages/agents", (route) => route.fulfill({ json: [illustrator] }));
  await page.route("**/api/capability-packages/installed", (route) => route.fulfill({ json: [installedIllustrator] }));
  await page.route("**/api/agents", (route) => route.fulfill({ json: [] }));
  const created: string[] = [];
  try {
    for (const mode of ["conversation", "game"]) {
      const response = await request.post("/api/chats", {
        data: { name: "Settings shortcut fixture", mode, characterIds: [] },
      });
      expect(response.ok()).toBeTruthy();
      const { id } = await response.json();
      created.push(id);
      expect(
        (
          await request.patch(`/api/chats/${id}/metadata`, {
            data: {
              enableAgents: true,
              activeAgentIds: ["illustrator"],
              gameId: "settings-shortcut-fixture",
              gameSessionStatus: "active",
              gameSessionNumber: 1,
              gameIntroPresented: true,
              gameSceneVideosEnabled: true,
            },
          })
        ).ok(),
      ).toBeTruthy();
      if (mode === "game")
        expect(
          (
            await request.post(`/api/chats/${id}/messages`, {
              data: { role: "assistant", content: "Settings shortcut fixture." },
            })
          ).ok(),
        ).toBeTruthy();
      await page.addInitScript((chatId) => localStorage.setItem("marinara-active-chat-id", chatId), id);
      for (const topic of mode === "game" ? ["image", "video"] : ["image"]) {
        await page.goto("/");
        await openChatSettings(page);
        const drawer = chatSettingsDrawer(page, "agents");
        const agents = drawerToggle(drawer);
        if ((await agents.getAttribute("aria-expanded")) !== "true") await agents.click();
        const card = drawer.locator(`#chat-settings-agent-menu-${id}-illustrator`);
        const toggle = card.locator("button[aria-expanded]").first();
        await expect(toggle).toBeVisible();
        if ((await toggle.getAttribute("aria-expanded")) !== "true") await toggle.click();
        await expect(
          card
            .getByRole("button")
            .filter({ hasText: topic === "image" ? "Image generation settings" : "Video generation settings" }),
        ).toBeVisible();
        await card
          .getByRole("button")
          .filter({ hasText: topic === "image" ? "Image generation settings" : "Video generation settings" })
          .click();
        const pane = page.locator(".mari-settings-panel-chrome");
        const sections = { image: "style-profiles", video: "video-generation" };
        await expect(
          pane.locator(`#settings-section-${topic === "image" ? sections.image : sections.video}`),
        ).toBeVisible();
        await expect(
          pane.locator(`#settings-section-${topic === "image" ? sections.video : sections.image}`),
        ).toBeHidden();
        await expect(pane.getByRole("button", { name: "Back to topics", exact: true })).toBeVisible();
      }
    }
  } finally {
    for (const id of created)
      expect((await request.delete(`/api/chats/${id}?force=true`, { timeout: 10000 })).ok()).toBeTruthy();
  }
});

test("Advanced topics put debugging and maintenance in their own places", async ({ page }) => {
  await seedUIState(page, {
    hasCompletedOnboarding: true,
    sidebarOpen: false,
    rightPanelOpen: true,
    rightPanel: "settings",
    settingsTab: "advanced",
  });
  await page.goto("/");
  await waitForSidebar(page);
  const pane = page.locator(".mari-settings-panel-chrome");
  await expect(pane.getByRole("button", { name: "Multiplayer", exact: true })).toBeVisible();
  await expect(pane.getByRole("button", { name: "Model request parameters", exact: true })).toBeVisible();
  await expect(pane.locator("#settings-topic-admin-access")).toHaveCount(0);
  await pane.getByRole("button", { name: "Server & updates", exact: true }).click();
  const maintenance = pane.locator("#settings-section-updates");
  await expect(maintenance.getByText("Admin access", { exact: true })).toBeVisible();
  await expect(maintenance.getByRole("button", { name: "Refresh app", exact: true })).toBeVisible();
  await expect(maintenance.getByRole("button", { name: "Restart server", exact: true })).toBeVisible();
  await pane.getByRole("button", { name: "Back to topics", exact: true }).click();
  await pane.getByRole("button", { name: "Debug & support", exact: true }).click();
  const support = pane.locator("#settings-section-support-diagnostics");
  for (const name of ["Debug mode", "Show tap timings"]) {
    await expect(support.getByRole("switch", { name, exact: true })).toBeVisible();
  }
  await expect(support.getByRole("button", { name: "Open console", exact: true })).toBeVisible();
  const row = support.locator("#settings-control-copy-support-diagnostics");
  const copy = row.getByRole("button", { name: "Copy support diagnostics", exact: true });
  const help = row.getByRole("button", { name: "Show help", exact: true });
  await expect(copy).toBeVisible();
  await expect(help).toBeInViewport();
  const [rowBounds, helpBounds] = await Promise.all([row.boundingBox(), help.boundingBox()]);
  expect(rowBounds).not.toBeNull();
  expect(helpBounds).not.toBeNull();
  expect(helpBounds!.x + helpBounds!.width).toBeLessThanOrEqual(rowBounds!.x + rowBounds!.width + 1);
  await help.click();
  await expect(page.getByText(/Copies app version, system, GPU/)).toBeVisible();
});

for (const mode of ["conversation", "roleplay"] as const) {
  test("Show message timestamps controls the " + mode + " transcript", async ({ page, request }) => {
    await seedUIState(page, {
      hasCompletedOnboarding: true,
      sidebarOpen: false,
      rightPanelOpen: false,
      settingsTab: "advanced",
      roleplayDisplayStyle: "classic",
      chatHelpSeenModes: ["conversation", "roleplay", "game"],
      showTimestamps: false,
    });
    const created = await request.post("/api/chats", { data: { name: "Timestamp fixture", mode, characterIds: [] } });
    expect(created.ok()).toBeTruthy();
    const { id } = await created.json();
    try {
      expect(
        (
          await request.post("/api/chats/" + id + "/messages", {
            data: { role: "user", content: "A message with a saved time." },
          })
        ).ok(),
      ).toBeTruthy();
      await page.addInitScript((chatId) => localStorage.setItem("marinara-active-chat-id", chatId), id);
      await page.goto("/");
      const transcript = page.locator('[data-chat-mode="' + mode + '"]');
      await expect(transcript.getByText("A message with a saved time.", { exact: true })).toBeVisible();
      const timestamps = transcript.locator(".mari-message-timestamp");
      await expect(timestamps).toHaveCount(0);
      await clickTopbarPanel(page, "settings");
      const pane = page.locator(".mari-settings-panel-chrome");
      await pane.locator("#settings-topic-message-tools").click();
      const toggle = pane.getByRole("switch", { name: "Show message timestamps", exact: true });
      await toggle.click();
      await expect(timestamps).toHaveCount(1);
      await toggle.click();
      await expect(timestamps).toHaveCount(0);
    } finally {
      await request.delete("/api/chats/" + id + "?force=true");
    }
  });
}
