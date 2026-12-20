import { expect, test } from "@playwright/test";
import { installPackageClient, preparePackagePage, waitForPackageClient } from "./host-package-fixture.js";
import { seedUIState } from "./ui-state-fixture.js";

const PACKAGE_ID = "e2e-host-picker-i18n-package";

/**
 * A package client that mounts the host's list picker inside its own i18next instance, the documented package
 * pattern, with its own default namespace. The picker's title is a canonical-English label, as a package passes it.
 */
const PICKER_CLIENT = `
const host = globalThis.__MARINARA_HOST__;
const React = host.modules.react;
const { createRoot } = host.modules["react-dom/client"];
const { I18nextProvider } = host.modules["react-i18next"];
const packageI18n = host.modules.i18next.createInstance();
packageI18n.init({
  lng: "en",
  initAsync: false,
  defaultNS: "compendium",
  resources: { en: { compendium: { heading: "Compendium" } } },
});
globalThis.__e2eMountPicker = () => {
  const node = document.createElement("div");
  document.body.append(node);
  createRoot(node).render(
    React.createElement(
      I18nextProvider,
      { i18n: packageI18n, defaultNS: "compendium" },
      React.createElement(host.components.PickerListWindow, {
        title: "Characters",
        anchorRef: { current: node },
        items: [{ id: "alya", label: "Alya" }],
        selectedIds: [],
        onToggle() {},
        onAdd() {},
        onClose() {},
      }),
    ),
  );
};`;

test.describe("Host pickers inside a package's own i18n provider", () => {
  test.beforeEach(({}, testInfo) => {
    test.skip(!testInfo.project.name.includes("desktop"), "One browser, sized to a phone, proves the sheet.");
  });

  test("the phone sheet shows the Engine's title, not a catalog key", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await preparePackagePage(page);
    await seedUIState(page, { hasCompletedOnboarding: true });
    await installPackageClient(page, PACKAGE_ID, PICKER_CLIENT);
    await page.goto("/");
    await waitForPackageClient(page);

    await page.evaluate(() => (globalThis as { __e2eMountPicker?: () => void }).__e2eMountPicker!());

    const sheet = page.getByRole("dialog", { name: "Characters", exact: true });
    await expect(sheet).toBeVisible();
    await expect(sheet.getByText("Alya")).toBeVisible();
    await expect(page.getByText("chat.presence.characters")).toHaveCount(0);
  });
});
