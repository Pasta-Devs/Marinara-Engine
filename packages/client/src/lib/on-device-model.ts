import { LOCAL_SIDECAR_CONNECTION_ID } from "@marinara-engine/shared";
import { isLoopbackHostname } from "./keep-alive";

/** What Docker and Podman call the machine a container runs on. */
const CONTAINER_HOST_NAMES = new Set(["host.docker.internal", "host.containers.internal"]);

/** Whether an address is the Engine's own machine, not another one on the network (`isLocalServerAddress` has both). */
function isOwnMachineAddress(address: string | null | undefined): boolean {
  const trimmed = address?.trim();
  if (!trimmed) return false;
  let host: string;
  try {
    host = new URL(trimmed.includes("://") ? trimmed : `http://${trimmed}`).hostname.toLowerCase().replace(/\.$/u, "");
  } catch {
    return false;
  }
  return isLoopbackHostname(host) || host === "0.0.0.0" || CONTAINER_HOST_NAMES.has(host);
}

/**
 * Whether the model behind a connection shares this device's processor and graphics chip with the page: the built-in
 * model, or a server on the Engine's own machine, in a page that is open on that machine. A model on another computer
 * of the home network does not count, and neither does a page another device opened over the network: drawing less on
 * one computer does nothing for a model on another. `isOnDeviceModelWriting` in stores/chat.store.ts says when such a
 * model is writing a reply.
 */
export function modelRunsOnThisDevice(input: {
  connectionId: string | null | undefined;
  baseUrl: string | null | undefined;
  pageHostname: string;
}): boolean {
  if (!isLoopbackHostname(input.pageHostname)) return false;
  return input.connectionId === LOCAL_SIDECAR_CONNECTION_ID || isOwnMachineAddress(input.baseUrl);
}
