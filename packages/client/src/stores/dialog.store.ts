import type { AvatarCrop } from "@marinara-engine/shared";
import { create } from "zustand";

export type AppDialogTone = "default" | "destructive" | "accent";

type AppDialogCommon = {
  title?: string;
  message: string;
  tone?: AppDialogTone;
  chatStyle?: boolean;
};

export type AlertDialogState = AppDialogCommon & {
  kind: "alert";
  confirmLabel: string;
};

export type ConfirmDialogState = AppDialogCommon & {
  kind: "confirm";
  /** What the button does, as a verb and a noun: "Discard scene", never "Confirm", "OK" or "Yes". */
  confirmLabel: string;
  cancelLabel: string;
  /** A checkbox above the buttons; the confirm then resolves `{ option: checked }`. */
  option?: { label: string };
};

export type PromptDialogState = AppDialogCommon & {
  kind: "prompt";
  confirmLabel: string;
  cancelLabel: string;
  defaultValue?: string;
  placeholder?: string;
  /** Optional image shown above the input (e.g. a preview of the emoji being named). */
  previewImageUrl?: string;
};

export type ChoiceDialogState = AppDialogCommon & {
  kind: "choice";
  cancelLabel: string;
  /** "row": a short decision (Save / Don't save / Keep editing) laid out like a confirm dialog,
   *  one right-aligned row with Cancel on the left and the first choice as the primary button. */
  layout?: "stack" | "row";
  /** No Cancel button: every answer is a choice, and closing the dialog (×, Esc, backdrop) resolves null. */
  hideCancel?: boolean;
  /** Buttons shown stacked; resolves the chosen key. The first is styled as the primary action,
   *  unless the choices carry an avatar: those are equal picks, shown as rows. */
  choices: Array<{
    key: string;
    label: string;
    tone?: AppDialogTone;
    /** Smaller line under the label. */
    description?: string | null;
    /** Shows the choice as a row with this image, or the label's first letter when `url` is null. */
    avatar?: { url: string | null; crop?: AvatarCrop | null };
  }>;
};

export type AppDialogState = AlertDialogState | ConfirmDialogState | PromptDialogState | ChoiceDialogState;

interface DialogStoreState {
  dialog: AppDialogState | null;
  openDialog: (dialog: AppDialogState) => void;
  closeDialog: () => void;
}

export const useDialogStore = create<DialogStoreState>((set) => ({
  dialog: null,
  openDialog: (dialog) => set({ dialog }),
  closeDialog: () => set({ dialog: null }),
}));
