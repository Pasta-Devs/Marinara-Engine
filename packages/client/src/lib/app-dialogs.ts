import {
  useDialogStore,
  type AlertDialogState,
  type AppDialogState,
  type ConfirmDialogState,
  type PromptDialogState,
  type ChoiceDialogState,
} from "../stores/dialog.store";
import { translate } from "../localization/i18n";
import { folderMoveOptions, folderNestTargets } from "./folder-tree";

type ActiveDialogResolver = {
  kind: AppDialogState["kind"];
  resolve: (value: DialogResult) => void;
};

/** What a caller passes. Every dialog has a "Cancel" button of its own unless the caller names it. */
type DialogOptions<T extends AppDialogState> = Omit<T, "kind" | "cancelLabel"> & { cancelLabel?: string };

type DialogResult = boolean | string | null | void | { option: boolean };

let activeResolver: ActiveDialogResolver | null = null;

function resolveFallback(kind: AppDialogState["kind"]) {
  if (kind === "confirm") return false;
  if (kind === "prompt") return null;
  if (kind === "choice") return null;
  return undefined;
}

function openDialog<T extends DialogResult>(dialog: AppDialogState): Promise<T> {
  if (activeResolver) {
    activeResolver.resolve(resolveFallback(activeResolver.kind));
    activeResolver = null;
  }

  useDialogStore.getState().openDialog(dialog);

  return new Promise<T>((resolve) => {
    activeResolver = {
      kind: dialog.kind,
      resolve: resolve as (value: DialogResult) => void,
    };
  });
}

export function resolveActiveDialog(value: DialogResult) {
  const resolver = activeResolver;
  activeResolver = null;
  useDialogStore.getState().closeDialog();
  resolver?.resolve(value);
}

export function dismissActiveDialog() {
  const dialog = useDialogStore.getState().dialog;
  if (!dialog) return;
  resolveActiveDialog(resolveFallback(dialog.kind));
}

// Downloaded packages call these through the host (lib/marinara-host.ts), and one written before a confirm had to name
// its button may still leave the label out. The types stop the Engine's own code from doing that.
function buttonLabels(options: { confirmLabel?: string; cancelLabel?: string }) {
  return {
    confirmLabel: options.confirmLabel ?? translate("ui.dialogs.confirm"),
    cancelLabel: options.cancelLabel ?? translate("ui.dialogs.cancel"),
  };
}

export function showAlertDialog(
  options: Omit<AlertDialogState, "kind" | "confirmLabel"> & { confirmLabel?: string },
): Promise<void> {
  return openDialog<void>({
    kind: "alert",
    ...options,
    confirmLabel: options.confirmLabel ?? translate("ui.dialogs.ok"),
  });
}

export function showConfirmDialog(options: DialogOptions<ConfirmDialogState>): Promise<boolean> {
  return openDialog<boolean>({ kind: "confirm", ...options, ...buttonLabels(options) });
}

/** A confirm with a checkbox. Resolves `{ option: checked }` on confirm, or null if dismissed. */
export async function showConfirmWithOptionDialog(
  options: DialogOptions<ConfirmDialogState> & { option: { label: string } },
): Promise<{ option: boolean } | null> {
  const result = await openDialog<boolean | { option: boolean }>({
    kind: "confirm",
    ...options,
    ...buttonLabels(options),
  });
  return result && typeof result === "object" ? result : null;
}

export function confirmNonEmptyFolderDelete(
  itemCount: number,
  options: DialogOptions<ConfirmDialogState>,
): Promise<boolean> {
  // Every folder deletion asks first, even an empty one (a stray tap on Delete is easy on phones).
  // An empty folder keeps only the "Delete "name"?" question, not the line about moving items.
  if (itemCount <= 0 && typeof options.message === "string") {
    const question = options.message.match(/^(.*[”"]\?)\s/)?.[1];
    return showConfirmDialog(question ? { ...options, message: question } : options);
  }
  return showConfirmDialog(options);
}

export function showPromptDialog(options: DialogOptions<PromptDialogState>): Promise<string | null> {
  return openDialog<string | null>({ kind: "prompt", ...options, ...buttonLabels(options) });
}

/** A stacked-button choice dialog. Resolves the chosen `key`, or null if dismissed. */
export function showChoiceDialog(options: DialogOptions<ChoiceDialogState>): Promise<string | null> {
  return openDialog<string | null>({
    kind: "choice",
    ...options,
    cancelLabel: options.cancelLabel ?? translate("ui.dialogs.cancel"),
  });
}

export interface MoveFolderOption {
  id: string;
  name: string;
  /** The folder it sits inside (#10402): the choice lists folders as a tree, each named by its path. */
  parentId?: string | null;
}

/** Prompts for a short folder name, returning the trimmed non-empty string or null when cancelled/blank. */
export async function promptNewFolderName(t: (key: string) => string = translate): Promise<string | null> {
  const raw = await showPromptDialog({
    title: t("ui.folders.newTitle"),
    message: t("ui.folders.newMessage"),
    placeholder: t("ui.folders.namePlaceholder"),
    confirmLabel: t("ui.folders.create"),
    cancelLabel: t("ui.dialogs.cancel"),
  });
  const trimmed = raw?.trim();
  return trimmed ? trimmed : null;
}

/** Prompts for the name of a new folder inside `parentName` (#10402); null when cancelled or blank. */
export async function promptNewSubfolderName(parentName: string): Promise<string | null> {
  const raw = await showPromptDialog({
    title: translate("ui.folders.newSubfolder"),
    message: translate("ui.folders.newSubfolderMessage", { name: parentName }),
    placeholder: translate("ui.folders.namePlaceholder"),
    confirmLabel: translate("ui.folders.create"),
    cancelLabel: translate("ui.dialogs.cancel"),
  });
  const trimmed = raw?.trim();
  return trimmed ? trimmed : null;
}

/**
 * Prompts the user to pick a target folder (or "No folder").
 * Returns `undefined` when dismissed, `null` for root/no folder, or the chosen folder ID.
 */
export async function promptMoveToFolder({
  folders,
  title = translate("lorebook.editor.batch.move"),
  message,
  noFolderLabel = translate("ui.folders.noFolder"),
  onCreateFolder,
}: {
  folders: readonly MoveFolderOption[];
  title?: string;
  message: string;
  noFolderLabel?: string;
  /** Optional handler to create a new folder on the spot and return its ID (or null/undefined if cancelled). */
  onCreateFolder?: () => Promise<string | null | undefined>;
}): Promise<string | null | undefined> {
  const choice = await showChoiceDialog({
    title,
    message,
    choices: [
      // Uniform tone: no folder is a recommended target, so none gets the primary highlight.
      ...folderMoveOptions(folders).map((folder) => ({ key: folder.id, label: folder.name, tone: "accent" as const })),
      ...(onCreateFolder
        ? [{ key: "__create__", label: translate("ui.folders.newTitle"), tone: "accent" as const }]
        : []),
      { key: "__none__", label: noFolderLabel, tone: "accent" as const },
    ],
  });
  if (choice === null) return undefined;
  if (choice === "__create__") {
    const createdId = await onCreateFolder?.();
    return createdId ?? undefined;
  }
  return choice === "__none__" ? null : choice;
}

/**
 * Prompts for the folder a folder moves into (#10402): "Top level" and every folder it may nest inside, named by
 * path. Returns `undefined` when dismissed or when there is nowhere else to go, `null` for the top level, or the id.
 */
export async function promptFolderParent({
  folders,
  folderId,
  folderName,
}: {
  folders: readonly MoveFolderOption[];
  folderId: string;
  folderName: string;
}): Promise<string | null | undefined> {
  const targets = folderNestTargets(folders, folderId);
  const atTop = !folders.find((folder) => folder.id === folderId)?.parentId;
  const choices = [
    ...(atTop ? [] : [{ key: "__top__", label: translate("ui.folders.topLevel"), tone: "accent" as const }]),
    ...targets.map((folder) => ({ key: folder.id, label: folder.name, tone: "accent" as const })),
  ];
  if (choices.length === 0) {
    await showAlertDialog({
      title: translate("ui.folders.moveFolderTitle"),
      message: translate("ui.folders.moveFolderNowhere", { name: folderName }),
    });
    return undefined;
  }
  const choice = await showChoiceDialog({
    title: translate("ui.folders.moveFolderTitle"),
    message: translate("ui.folders.moveFolderMessage", { name: folderName }),
    choices,
  });
  if (choice === null) return undefined;
  return choice === "__top__" ? null : choice;
}
