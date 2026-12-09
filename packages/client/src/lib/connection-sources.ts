// The three ways people reach a model, as the New connection window's selector names them (QC panel 6, p1-02, p4-07):
// a hosted service with its key, a proxy (an OpenAI-compatible address someone runs or shares), or a server on the
// computer that runs Marinara (Ollama, LM Studio…).
import { isLocalServerAddress } from "@marinara-engine/shared";

export type ConnectionSource = "service" | "proxy" | "local";
export const CONNECTION_SOURCES: readonly ConnectionSource[] = ["service", "proxy", "local"];

const STORAGE_KEY = "marinara-new-connection-source";

/** The tab this device last chose, or null when it never chose one. */
export function readConnectionSource(): ConnectionSource | null {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (CONNECTION_SOURCES.includes(stored as ConnectionSource)) return stored as ConnectionSource;
  } catch {
    /* storage blocked: the default */
  }
  return null;
}

export function storeConnectionSource(source: ConnectionSource) {
  try {
    window.localStorage.setItem(STORAGE_KEY, source);
  } catch {
    /* storage blocked: the choice lasts this window only */
  }
}

/**
 * The service a pasted key belongs to, read from its prefix alone (the key is never sent anywhere to guess). Only
 * prefixes that one service uses count: a bare `sk-` is also DeepSeek's, Moonshot's and most proxies', so only
 * OpenAI's own `sk-proj-`, `sk-svcacct-` and `sk-admin-` keys pick OpenAI.
 */
const KEY_PREFIXES: readonly [RegExp, string][] = [
  [/^sk-ant-/u, "anthropic"],
  [/^sk-or-/u, "openrouter"],
  [/^sk-(?:proj|svcacct|admin)-/u, "openai"],
  [/^AIza/u, "google"],
  [/^pst-/u, "media:novelai"],
];
export function serviceOfKey(text: string): string | null {
  const key = text.trim();
  // A key is one long word; a search for "sk-ant" or "AIza" is not a key yet.
  if (key.length < 24 || /\s/u.test(key)) return null;
  return KEY_PREFIXES.find(([prefix]) => prefix.test(key))?.[1] ?? null;
}

/**
 * The tab an existing account belongs to. `hosted`: an online service that rides the OpenAI-compatible provider
 * (LinkAPI, AI Horde, BeaverNet). An address on this computer or the home network is a server you run (Ollama,
 * ComfyUI…); any other OpenAI-compatible address is a proxy; everything else is an online service.
 */
export function sourceOfAccount(
  provider: string | null | undefined,
  baseUrl: string | null | undefined,
  hosted = false,
): ConnectionSource {
  if (hosted) return "service";
  if (isLocalServerAddress(baseUrl)) return "local";
  return provider === "custom" ? "proxy" : "service";
}
