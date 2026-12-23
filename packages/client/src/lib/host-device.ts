export function isHostDeviceBrowser(): boolean {
  if (typeof window === "undefined") return true;
  if (window.location.protocol === "file:") return true;

  const hostname = window.location.hostname.toLowerCase();
  return (
    hostname === "" ||
    hostname === "localhost" ||
    hostname.endsWith(".localhost") ||
    hostname === "0.0.0.0" ||
    hostname === "127.0.0.1" ||
    hostname === "::1" ||
    hostname === "[::1]"
  );
}

/**
 * Whether nobody between this page and its Engine can read what it sends: HTTPS, an Engine on this device, or the
 * iPhone app's own address (marinara-ui://app), which reaches no network. The browser's secure context is all three.
 */
export function isPrivateConnection(): boolean {
  return window.isSecureContext;
}

export const HOST_DEVICE_FILE_MANAGER_MESSAGE =
  "System folders can only be opened from the device hosting Marinara Engine.";

export class HostDeviceFileManagerError extends Error {
  constructor() {
    super(HOST_DEVICE_FILE_MANAGER_MESSAGE);
    this.name = "HostDeviceFileManagerError";
  }
}
