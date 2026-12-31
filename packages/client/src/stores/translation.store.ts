import { create } from "zustand";

// Translation config (set from chat metadata)
export type { TranslationConfig } from "@marinara-engine/shared";
import type { TranslationConfig } from "@marinara-engine/shared";

// Zustand store for translation cache
interface TranslationStore {
  /** Config for the currently active chat */
  config: TranslationConfig;
  setConfig: (config: TranslationConfig) => void;
  /** messageId -> translated text */
  translations: Record<string, string>;
  /** messageId -> the source text that was translated (used to detect stale swipe/edit content) */
  translationSources: Record<string, string>;
  /** messageId -> hidden translation display state */
  hiddenTranslationIds: Record<string, boolean>;
  /** messageId -> currently translating */
  translating: Record<string, boolean>;
  setTranslation: (id: string, text: string, source?: string) => void;
  removeTranslation: (id: string) => void;
  /** Drop a cached translation so it can be regenerated, without marking the message hidden. */
  invalidateTranslation: (id: string) => void;
  setTranslating: (id: string, val: boolean) => void;
  /** Clear all translations (e.g. on chat switch) */
  clearAll: () => void;
  /** Seed translations from message extras (e.g. on chat load) */
  seedFromMessages: (
    messages: Array<{ id: string; content?: string; extra?: string | Record<string, unknown> | null }>,
  ) => void;
}

export const useTranslationStore = create<TranslationStore>((set) => ({
  config: { provider: "google", inputTargetLanguage: "en", outputTargetLanguage: "en" },
  setConfig: (config) => set({ config }),
  translations: {},
  translationSources: {},
  hiddenTranslationIds: {},
  translating: {},
  setTranslation: (id, text, source) =>
    set((s) => {
      const { [id]: _, ...hiddenRest } = s.hiddenTranslationIds;
      return {
        translations: { ...s.translations, [id]: text },
        translationSources: source === undefined ? s.translationSources : { ...s.translationSources, [id]: source },
        hiddenTranslationIds: hiddenRest,
      };
    }),
  removeTranslation: (id) =>
    set((s) => {
      const { [id]: _, ...rest } = s.translations;
      const { [id]: __, ...sourceRest } = s.translationSources;
      return {
        translations: rest,
        translationSources: sourceRest,
        hiddenTranslationIds: { ...s.hiddenTranslationIds, [id]: true },
      };
    }),
  invalidateTranslation: (id) =>
    set((s) => {
      const { [id]: _, ...rest } = s.translations;
      const { [id]: __, ...sourceRest } = s.translationSources;
      return { translations: rest, translationSources: sourceRest };
    }),
  setTranslating: (id, val) => set((s) => ({ translating: { ...s.translating, [id]: val } })),
  clearAll: () => set({ translations: {}, translationSources: {}, translating: {}, hiddenTranslationIds: {} }),
  seedFromMessages: (messages) =>
    set((s) => {
      const seeded: Record<string, string> = {};
      const seededSources: Record<string, string> = {};
      for (const msg of messages) {
        if (!msg.extra || s.translating[msg.id]) continue;
        try {
          const extra = typeof msg.extra === "string" ? JSON.parse(msg.extra) : msg.extra;
          if (
            extra.translation &&
            typeof extra.translation === "string" &&
            extra.translationHidden !== true &&
            !s.hiddenTranslationIds[msg.id]
          ) {
            seeded[msg.id] = extra.translation;
            if (typeof extra.translationSource === "string") {
              seededSources[msg.id] = extra.translationSource;
            } else if (typeof msg.content === "string") {
              seededSources[msg.id] = msg.content;
            }
          }
        } catch {
          // Skip messages with malformed extra JSON
        }
      }
      // Every mounted message reads these records, so keep them when nothing new was found.
      const isNew = (known: Record<string, string>, found: Record<string, string>) =>
        Object.entries(found).some(([id, text]) => known[id] !== text);
      if (!isNew(s.translations, seeded) && !isNew(s.translationSources, seededSources)) return s;
      // Server translations can arrive after an older result was seeded on chat
      // navigation. Persisted extras win unless a manual translation is in flight.
      return {
        translations: { ...s.translations, ...seeded },
        translationSources: { ...s.translationSources, ...seededSources },
      };
    }),
}));
