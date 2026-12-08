import type { ReactNode } from "react";
import type { CardEditorProps } from "./CardEditor";
import type { CardDraft } from "./card-editor-fields";
import type { EditorTabItem } from "../ui/EditorTabNavigation";
import type { CardSaveOutcome, useCardEditorSession } from "../../hooks/use-card-editor-session";
import type { useCardWriteLock } from "../../hooks/use-card-write-lock";
import type { useWardrobeSpriteJumps } from "./use-wardrobe-sprite-jumps";

/**
 * One card editor screen, two libraries (#10015 D4d-2b). The screen owns what exists once per open card: the draft
 * session, the write lock, dirty state, the leave save, the save state, Prof. Mari's review and the frame. Each library
 * hands it its own handlers through a hook that takes `CardActionsInput` and returns `CardActions`. The screen calls
 * both hooks on every render; the one whose library is not open gets `id: null` and stays idle.
 */
export interface CardActionsInput<Row> {
  /** The open card, or null while the other library's card is open. */
  id: string | null;
  rawCard: Row | undefined;
  refetchCard: () => Promise<{ data?: unknown }>;
  session: ReturnType<typeof useCardEditorSession>;
  writeLock: ReturnType<typeof useCardWriteLock>;
  dirty: boolean;
  avatarPreview: string | null;
  setAvatarPreview: (preview: string | null) => void;
  loadedAvatarPath: string | null;
  scrollToSection: (id: string) => void;
  scrollToElement: (element: HTMLElement) => void;
  /** The open section, for what a library shows per section (the character's Mari chip). */
  activeTab: string;
  /** Typed but uncommitted input (a stats pool name) counts as unsaved; a save clears it if nothing new was typed. */
  stagedInput: {
    mark: () => void;
    commit: () => void;
    epoch: () => number;
    clearIfAt: (epoch: number) => void;
  };
  /** Bumped by Revert, so sections holding uncommitted input text start over from the restored draft. */
  revertEpoch: number;
  wardrobeJumps: ReturnType<typeof useWardrobeSpriteJumps>;
  closeDetail: () => void;
  imageGenerationAvailable: boolean;
  /** The Tags box draft: Revert clears it, so the screen holds it. */
  newTag: string;
  setNewTag: (value: string) => void;
}

/** The frame props a library fills in; the screen fills the rest (tabs, save button, content wrapper, children). */
export type CardEditorLibraryProps<T extends string> = Omit<
  CardEditorProps<T>,
  | "tabs"
  | "activeTab"
  | "onTabChange"
  | "busy"
  | "saveLabel"
  | "saveDisabled"
  | "saveButtonClassName"
  | "onSave"
  | "saveState"
  | "saveError"
  | "contentRef"
  | "workingOffscreen"
  | "onRevealWorkingField"
  | "children"
>;

export interface CardActions<T extends string> {
  tabs: readonly EditorTabItem<T>[];
  /**
   * The library's save: its own guards and error copy, sending the session's changed fields. It reports why a save
   * failed to `onFailure`, or in a toast without one.
   */
  save: (onFailure?: (message: string) => void) => Promise<CardSaveOutcome>;
  /** Prof. Mari's fields by her ids: read from a draft, write into the session. */
  mari: {
    read: (draft: CardDraft | null, fieldId: string) => string;
    edit: (fieldId: string, text: string) => void;
    /** Before her change lands: "clean" (nothing to save), "saved", or "failed" (keep waiting). */
    saveForKeep: () => Promise<"clean" | "saved" | "failed">;
  };
  /** Writes the screen counts as running besides the write lock (the character's sheet write, upload, embed). */
  extraBusy?: boolean;
  /** The card cannot be saved as it is (the character's unreadable onboarding block). */
  saveBlocked?: boolean;
  /** Replaces "Save" while the library waits on something of its own ("Uploading…"). */
  saveLabel?: string;
  /** Null until the card's view can render. */
  view: null | {
    editor: CardEditorLibraryProps<T>;
    modals: ReactNode;
    sections: ReactNode;
  };
}
