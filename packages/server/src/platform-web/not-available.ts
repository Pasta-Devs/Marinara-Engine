// The one refusal the phone build's off switches give (#11270). A feature that needs a computer has a web version
// that only refuses, and every refusal reads the same and carries the same code, so a caller can test for it.

export const NOT_AVAILABLE_ON_DEVICE = "ERR_NOT_AVAILABLE_ON_DEVICE";

export class NotAvailableOnDeviceError extends Error {
  readonly code = NOT_AVAILABLE_ON_DEVICE;
  readonly feature: string;

  constructor(feature: string) {
    super(`${feature} is not available on this device.`);
    this.name = "NotAvailableOnDeviceError";
    this.feature = feature;
  }
}

/** Throws the refusal for `feature`. An async export that calls it rejects with it. */
export function refuse(feature: string): never {
  throw new NotAvailableOnDeviceError(feature);
}
