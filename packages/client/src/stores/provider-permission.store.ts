import { create } from "zustand";

/** The AI provider the open sheet asks about, by its host. Only a phone's own Engine asks (#11270). */
export const useProviderPermissionStore = create<{ host: string | null }>(() => ({ host: null }));

/** Opens the sheet that asks whether this phone may send to `host`. */
export const askProviderPermission = (host: string) => useProviderPermissionStore.setState({ host });
