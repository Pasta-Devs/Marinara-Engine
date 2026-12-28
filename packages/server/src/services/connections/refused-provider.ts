// Which provider a request was refused for (provider-permission.ts), so that its answer can say so. In a file of its
// own because the phone's HTTP notes a refusal too, and it loads before everything provider-permission.ts needs.
import { createAsyncContext } from "../../platform/async-context.js";

export const refusedProvider = createAsyncContext<{ host?: string }>();

/** Keeps the host for the answer to the request that asked, when there is one. */
export function noteRefusedProvider(host: string): void {
  const request = refusedProvider.getStore();
  if (request) request.host = host;
}
