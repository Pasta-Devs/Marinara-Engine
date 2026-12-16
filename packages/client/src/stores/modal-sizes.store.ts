import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

/** A resizable dialog's size (Modal `resizeKey`, #10903), in CSS px; only the sides it was resized on. */
export interface ModalSize {
  width?: number;
  height?: number;
}

/** Saved dialog sizes as they were stored; a malformed entry is dropped, so that dialog opens at its default size. */
export function normalizeModalSizes(value: unknown): Record<string, ModalSize> {
  if (!value || typeof value !== "object") return {};
  const sizes: Record<string, ModalSize> = {};
  for (const [key, size] of Object.entries(value as Record<string, unknown>)) {
    const { width, height } = (size ?? {}) as Partial<Record<keyof ModalSize, unknown>>;
    const side = (value: unknown) =>
      typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.round(value) : undefined;
    const saved: ModalSize = {
      ...(side(width) ? { width: side(width) } : {}),
      ...(side(height) ? { height: side(height) } : {}),
    };
    if (saved.width || saved.height) sizes[key] = saved;
  }
  return sizes;
}

interface ModalSizesState {
  /** Resizable dialogs' sizes on a computer, per `resizeKey`; missing until resized. This device only. */
  sizes: Record<string, ModalSize>;
  /** Remembers (or forgets, with null) a resizable dialog's size. */
  setModalSize: (key: string, size: ModalSize | null) => void;
  /** Forgets every size (Reset appearance). */
  clearModalSizes: () => void;
}

/**
 * Kept apart from the UI store's snapshot (#10904): a resize then writes only the sizes, so a tab that is out of date
 * cannot put its older UI settings back by resizing a dialog.
 */
export const useModalSizesStore = create<ModalSizesState>()(
  persist(
    (set) => ({
      sizes: {},
      setModalSize: (key, size) =>
        set((state) => {
          const { [key]: _previous, ...others } = state.sizes;
          return { sizes: size ? { ...others, [key]: size } : others };
        }),
      clearModalSizes: () => set({ sizes: {} }),
    }),
    {
      name: "marinara-engine-modal-sizes",
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({ sizes: state.sizes }),
      merge: (persisted, current) => ({
        ...current,
        sizes: normalizeModalSizes((persisted as { sizes?: unknown } | undefined)?.sizes),
      }),
    },
  ),
);
