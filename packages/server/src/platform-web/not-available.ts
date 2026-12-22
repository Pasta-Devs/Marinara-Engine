// The one refusal the phone build's off switches give (#11270). A feature that needs a computer has a web version
// that only refuses, and every refusal reads the same and carries the same code, so a caller can test for it. The error
// itself is in lib/app-error.ts, where the error handler finds it on every build.
import { NotAvailableOnDeviceError } from "../lib/app-error.js";

export { NOT_AVAILABLE_ON_DEVICE, NotAvailableOnDeviceError } from "../lib/app-error.js";

/** Throws the refusal for `feature`. An async export that calls it rejects with it. */
export function refuse(feature: string): never {
  throw new NotAvailableOnDeviceError(feature);
}
