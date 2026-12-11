import { PROVIDERS } from "../constants/providers.js";
import type { APIProvider } from "../types/connection.js";

function hostOf(url: string | null | undefined): string {
  const value = url?.trim() ?? "";
  if (!value) return "";
  try {
    return new URL(value).host;
  } catch {
    return value;
  }
}

/** A key's end added to an automatic name ("127.0.0.1:7950 · …ab12"): a separator, an ellipsis and four characters. */
const KEY_TAIL_LENGTH = 8;

/**
 * Names Marinara made up for a server of your own at `endpoint`: the address alone ("localhost:5001", the current
 * name), and the older "Custom · localhost:5001" / "Custom".
 */
export function generatedCustomNames(endpoint: string): string[] {
  return endpoint ? [endpoint, `Custom · ${endpoint}`] : ["Custom"];
}

/** The automatic name `savedName` is, or begins with before a key's end; null for a name the user chose. */
export function generatedCustomName(savedName: string, endpoint: string): string | null {
  for (const generated of generatedCustomNames(endpoint)) {
    if (savedName.localeCompare(generated, undefined, { sensitivity: "accent" }) === 0) return generated;
    if (savedName.startsWith(`${generated} · …`) && savedName.length === generated.length + KEY_TAIL_LENGTH)
      return generated;
  }
  return null;
}

/**
 * The name a chat connection goes by on the Connections page: the service ("OpenRouter"), or for a server of your
 * own (KoboldCpp, Ollama, LM Studio...) the name it was saved with. A name Marinara made up from the address
 * ("localhost:5001", or the older "Custom · localhost:5001") reads as the address. Prompt views show it in place of
 * the raw provider id "custom".
 */
export function connectionAccountName(account: {
  name?: string | null;
  provider: string;
  baseUrl?: string | null;
}): string {
  const providerName = PROVIDERS[account.provider as APIProvider]?.name ?? account.provider;
  if (account.provider !== "custom") return providerName;
  const endpoint = hostOf(account.baseUrl);
  const savedName = account.name?.trim() ?? "";
  if (!savedName || generatedCustomName(savedName, endpoint) !== null) return endpoint || providerName;
  return savedName;
}
