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

/**
 * The name a chat account goes by on the Connections page: the service ("OpenRouter"), or for a server of your own
 * (KoboldCpp, Ollama, LM Studio...) the name it was saved with. A name Marinara made up from the address
 * ("Custom · localhost:5001") reads "Custom". Prompt views show it in place of the raw provider id "custom".
 */
export function connectionAccountName(account: {
  name?: string | null;
  provider: string;
  baseUrl?: string | null;
}): string {
  const providerName = PROVIDERS[account.provider as APIProvider]?.name ?? account.provider;
  if (account.provider !== "custom") return providerName;
  const endpoint = hostOf(account.baseUrl);
  const generated = endpoint ? `Custom · ${endpoint}` : "Custom";
  const savedName = account.name?.trim() ?? "";
  if (!savedName || savedName.localeCompare(generated, undefined, { sensitivity: "accent" }) === 0) return "Custom";
  // A second account at the same address is saved as "Custom · localhost:5001 · …ab12c".
  if (savedName.startsWith(`${generated} · …`) && savedName.length === generated.length + 8) return "Custom";
  return savedName;
}
