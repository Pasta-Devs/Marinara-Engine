// The phone's own Engine sends nothing a person wrote to an AI provider they have not allowed (#11270). A provider is
// the host a request goes to. An address on the phone, the home network or Tailscale needs no permission, and on a
// computer nothing does (platform/provider-permissions.ts).
//
// Two places ask. The functions that send content (llmFetch, and those that send pictures, video, speech, recordings,
// music, decisions and texts to translate) call requireProviderPermission() with the address they are about to use,
// which is what holds.
// The connection storage leaves out the connections that have none, as it does those under review, so an agent or
// a character's own message finds no connection and waits, instead of failing at each turn.
import type { FastifyInstance } from "fastify";
import { isLocalInferenceBaseUrl, isLoopbackIp, isNonRoutableNetworkIp } from "../../middleware/ip-allowlist.js";
import { appErrorFields, ProviderPermissionError } from "../../lib/app-error.js";
import { createAsyncContext } from "../../platform/async-context.js";
import { providerPermissions } from "../../platform/provider-permissions.js";

/** The host a request to `address` needs permission for, or null for one that stays with the person. */
export function providerHostOf(address: string): string | null {
  if (!URL.canParse(address)) return null;
  const host = new URL(address).hostname.toLowerCase().replace(/\.$/, "");
  // isLocalInferenceBaseUrl() counts a host without a dot as local, and a public IPv6 address has none.
  const ipv6 = /^\[(.+)\]$/.exec(host)?.[1];
  const local = ipv6 ? isLoopbackIp(ipv6) || isNonRoutableNetworkIp(ipv6) : isLocalInferenceBaseUrl(address);
  return local ? null : host || null;
}

/** Whether this device asks at all: only a phone's own Engine does. */
export const asksPermission = providerPermissions !== null;

/** The host a request was refused for, so that its answer can say so. */
const refused = createAsyncContext<{ host?: string }>();

/** Whether nothing holds back what a person wrote from `address`. */
export function maySendTo(address: string): boolean {
  const host = providerPermissions && providerHostOf(address);
  return !host || providerPermissions!.answerFor(host) === true;
}

/** For a connection somebody chose: as maySendTo, and the answer to the request says which provider it waits for. */
export function mayUseConnectionAt(address: string): boolean {
  return maySendTo(address) || tellRefusal(address);
}

/** Whether the person said no, which holds back everything: a key check and a model list too. */
export function isProviderRefused(address: string): boolean {
  const host = providerPermissions && providerHostOf(address);
  return !!host && providerPermissions!.answerFor(host) === false && !tellRefusal(address);
}

/** Keeps the host for the answer to the request that asked, when there is one. */
function tellRefusal(address: string): false {
  const request = refused.getStore();
  if (request) request.host = providerHostOf(address)!;
  return false;
}

/** Throws before anything a person wrote goes to `address` without permission. */
export function requireProviderPermission(address: string): void {
  if (mayUseConnectionAt(address)) return;
  throw new ProviderPermissionError(providerHostOf(address)!);
}

/** Translation services that text was held back from. A chat names them, no connection does, so the list of providers
 *  learns of one here: the question comes with the first translation. */
export const heldBackTranslators = new Set<string>();

/** requireProviderPermission() for a translation service. */
export function requireTranslatorPermission(address: string): void {
  if (!maySendTo(address)) heldBackTranslators.add(providerHostOf(address)!);
  requireProviderPermission(address);
}

/**
 * A request that failed because a connection waits for permission says so, whatever the route made of it ("API
 * connection not found"). A stream has its status already, so its own error event tells.
 */
export function tellPermissionRefusals(app: FastifyInstance): void {
  if (!providerPermissions) return;
  app.addHook("preHandler", (_request, _reply, done) => refused.run({}, done));
  app.addHook("onSend", async (_request, reply, payload) => {
    const host = refused.getStore()?.host;
    if (!host || reply.statusCode < 400) return payload;
    const error = new ProviderPermissionError(host);
    reply.code(error.statusCode).header("content-type", "application/json; charset=utf-8");
    reply.removeHeader("content-length");
    return JSON.stringify({ error: error.message, ...appErrorFields(error) });
  });
}
