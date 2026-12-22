// platform/personal-extension-sandbox.ts for the phone build (#11270). An extension's server code runs in a sandboxed
// child process, which a phone cannot start, so the sandbox is unavailable, as on a computer without a supported one.
import type * as Platform from "../platform/personal-extension-sandbox.js";
import { NotAvailableOnDeviceError, refuse } from "./not-available.js";
import type { WebVersionOf } from "./shape.js";
import type * as Web from "./personal-extension-sandbox.js";

export type Shape = WebVersionOf<typeof Web, typeof Platform>;

const FEATURE = "Running an extension's server code";

/**
 * services/extensions/personal-extension-policy.service.ts reports it, and personal-server-extension-runtime.ts then
 * starts no server extension: it marks each enabled one with this reason. It leaves them on in storage, which a
 * computer without a sandbox does not, because a phone starts no programs at all (host.ts, childProcesses).
 */
export const getPersonalExtensionSandboxStatus: typeof Platform.getPersonalExtensionSandboxStatus = () => ({
  available: false,
  backend: null,
  reason: new NotAvailableOnDeviceError(FEATURE).message,
});
export const spawnSandboxedPersonalExtension: typeof Platform.spawnSandboxedPersonalExtension = async () =>
  refuse(FEATURE);
