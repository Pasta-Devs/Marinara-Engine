import type { PersonalExtension, PersonalExtensionPolicy, PersonalExtensionSource } from "@marinara-engine/shared";
import type { DB } from "../../db/connection.js";
import { isExternalExtensionsEnvEnabled } from "../../config/runtime-config.js";
import { NotAvailableOnDeviceError } from "../../lib/app-error.js";
import { createAppSettingsStorage } from "../storage/app-settings.storage.js";
import { getHostCapabilities } from "../../platform/host.js";
import { getPersonalExtensionSandboxStatus } from "../../platform/personal-extension-sandbox.js";

export const EXTERNAL_EXTENSIONS_SETTINGS_KEY = "external-extensions-enabled";

/**
 * Why third-party extensions stay off when the Engine runs on a phone, and where they work (#11601); null on a
 * computer. The client says the same from its catalog (settings.externalExtensions.onPhone).
 */
export function externalExtensionsPhoneReason(): string | null {
  if (getHostCapabilities().childProcesses) return null;
  return "Third-party extensions don't run when the Engine is on this phone. To use them, connect this app to a Marinara Engine on a computer: go to Settings → Advanced → Engine in this app and tap Connect to another device.";
}

/** For a closed gate: a phone has no .env file to name, so it refuses with the reason above. A computer goes on. */
export function refuseExternalExtensionsOnPhone(): void {
  const reason = externalExtensionsPhoneReason();
  if (reason) throw new NotAvailableOnDeviceError("Third-party extensions", reason);
}

export function isExternalPersonalExtensionSource(source: PersonalExtensionSource): boolean {
  return source !== "professor_mari";
}

export async function getPersonalExtensionPolicy(db: DB): Promise<PersonalExtensionPolicy> {
  const externalExtensionsEnvEnabled = isExternalExtensionsEnvEnabled();
  const userEnabled = (await createAppSettingsStorage(db).get(EXTERNAL_EXTENSIONS_SETTINGS_KEY)) === "true";
  const sandbox = getPersonalExtensionSandboxStatus();
  return {
    externalExtensionsEnvEnabled,
    externalExtensionsEnabled: externalExtensionsEnvEnabled && userEnabled,
    serverSandboxAvailable: sandbox.available,
    serverSandboxBackend: sandbox.available ? sandbox.backend : null,
    serverSandboxReason: sandbox.available ? null : sandbox.reason,
  };
}

export function canExecutePersonalExtension(
  extension: Pick<PersonalExtension, "source">,
  policy: PersonalExtensionPolicy,
): boolean {
  return !isExternalPersonalExtensionSource(extension.source) || policy.externalExtensionsEnabled;
}

export async function setExternalExtensionsEnabled(db: DB, enabled: boolean): Promise<PersonalExtensionPolicy> {
  if (enabled && !isExternalExtensionsEnvEnabled()) {
    refuseExternalExtensionsOnPhone();
    throw new Error("External Extensions are locked. Set ENABLE_EXTERNAL_EXTENSIONS=true in .env first.");
  }
  await createAppSettingsStorage(db).set(EXTERNAL_EXTENSIONS_SETTINGS_KEY, enabled ? "true" : "false");
  return getPersonalExtensionPolicy(db);
}
