import type { AiProviderUse } from "@marinara-engine/shared";
import { create } from "zustand";

/** The AI provider the open sheet asks about, by its host. Only a phone's own Engine asks (#11270). */
export const useProviderPermissionStore = create<{ host: string | null; use?: AiProviderUse }>(() => ({ host: null }));

/** Opens the sheet that asks whether this phone may send to `host`; `use` for one that the list knows no use of. */
export const askProviderPermission = (host: string, use?: AiProviderUse) =>
  useProviderPermissionStore.setState({ host, use });
