// The client host namespace agent packages use (globalThis.__MARINARA_HOST__)
// Package clients take the Engine's live stores, services and libraries from here instead of bundling copies of them
// (docs/development/optional-agent-packages.md, "Host client namespace"). This module is the published contract:
// types and constant lists only, with no runtime import, so a regression and package tooling can read it.
// The namespace only grows. A later member gets a capability API minor; `version` changes only when the shape breaks.
import type { FC, ReactNode, RefObject } from "react";
import type { QueryClient } from "@tanstack/react-query";
import type { useUIStore } from "../stores/ui.store";
import type { useChatStore } from "../stores/chat.store";
import type { useAgentStore } from "../stores/agent.store";
import type { useSidecarStore } from "../stores/sidecar.store";
import type { useDialogStore } from "../stores/dialog.store";
import type { useGalleryStore } from "../stores/gallery.store";
import type { useEncounterStore } from "../stores/encounter.store";
import type { useGameStateStore } from "../stores/game-state.store";
import type { useRollingBackfillStore } from "../stores/backfill.store";

export const MARINARA_HOST_VERSION = 1 as const;

/** Bare specifiers a package build may take from the host. Order is documentation only. */
export const MARINARA_HOST_MODULE_SPECIFIERS = [
  "react",
  "react/jsx-runtime",
  "react-dom",
  "react-dom/client",
  "@tanstack/react-query",
  "zustand",
  "zustand/middleware",
  "sonner",
  "zod",
  "i18next",
  "react-i18next",
  "framer-motion",
  "motion/react",
  "tailwind-merge",
  "clsx",
] as const;
export type MarinaraHostModuleSpecifier = (typeof MARINARA_HOST_MODULE_SPECIFIERS)[number];

/** Public slots resolve independently of the Engine's primary dependencies: API-1 Motion 13 and Zod 3 stay compatible. */
export const MARINARA_HOST_MODULE_IMPORTS = {
  react: "react",
  "react/jsx-runtime": "react/jsx-runtime",
  "react-dom": "react-dom",
  "react-dom/client": "react-dom/client",
  "@tanstack/react-query": "@tanstack/react-query",
  zustand: "zustand",
  "zustand/middleware": "zustand/middleware",
  sonner: "sonner",
  zod: "zod-v3",
  i18next: "i18next",
  "react-i18next": "react-i18next",
  "framer-motion": "framer-motion-v13",
  "motion/react": "framer-motion",
  "tailwind-merge": "tailwind-merge",
  clsx: "clsx",
} as const satisfies Record<MarinaraHostModuleSpecifier, string>;

export const MARINARA_HOST_STORE_NAMES = [
  "ui",
  "chat",
  "agent",
  "sidecar",
  "dialog",
  "gallery",
  "encounter",
  "gameState",
  "backfill",
] as const;
export type MarinaraHostStoreName = (typeof MARINARA_HOST_STORE_NAMES)[number];

/** Capability API 1.848. A persona pick: a persona, a character played as the persona, or `null` for None. */
export type MarinaraHostPersonaChoice = { persona: string } | { character: string } | null;

/**
 * Capability API 1.848. The props a package passes to `components.CharacterSelect`. The component takes a few more
 * that only the Engine uses. Written out here rather than read from CharacterSelect.tsx, so this contract stays
 * types-only and loads none of the app; marinara-host.ts `satisfies` it, so the real component must still accept them.
 */
export type MarinaraHostCharacterSelectProps = {
  label?: ReactNode;
  title?: string;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  id?: string;
  "aria-label"?: string;
  /** Ids left out of the list. */
  exclude?: readonly string[];
  /** Persona kind: `true` always offers "Play as a character", `false` never; unset follows the user setting. */
  withCharacters?: boolean;
} &
  /** `picker` (default): a field. `menu`: a Settings label/value row. */
  (
    | { variant?: "picker" | "menu" }
    /** `controlled`: no trigger. The package opens it, closes it when asked, and names the element it sits next to. */
    | {
        variant: "controlled";
        open: boolean;
        onOpenChange: (open: boolean) => void;
        anchorRef: RefObject<HTMLElement | null>;
      }
  ) &
  (
    | {
        kind: "character";
        multiple?: false;
        value: string | null;
        onChange: (id: string | null) => void;
        allowNone?: boolean;
      }
    | { kind: "character"; multiple: true; value: readonly string[]; onChange: (ids: string[]) => void }
    | {
        kind: "persona";
        multiple?: false;
        value: MarinaraHostPersonaChoice;
        onChange: (value: MarinaraHostPersonaChoice) => void;
        allowNone?: boolean;
      }
    | { kind: "persona"; multiple: true; value: readonly string[]; onChange: (ids: string[]) => void }
  );

/**
 * Major versions of the host modules, which packages are built against. Their mapped dependencies must match packages/client/package.json,
 * and changing one requires a capability API major (scripts/regressions/marinara-host-namespace.regression.ts).
 */
export const MARINARA_HOST_MODULE_MAJORS = {
  react: 19,
  "react-dom": 19,
  "@tanstack/react-query": 5,
  zustand: 5,
  sonner: 2,
  zod: 3,
  i18next: 26,
  "react-i18next": 17,
  "framer-motion": 13,
  motion: 14,
  "tailwind-merge": 3,
  clsx: 2,
} as const;

/** Engine-owned browser storage. Packages may read these keys; they never write or remove them. */
export const MARINARA_HOST_ENGINE_STORAGE_KEYS = [
  "marinara-engine-ui",
  "marinara-engine-ui:host",
  "marinara-active-chat-id",
  "marinara-input-drafts",
  "marinara-pending-spatial-transitions",
  "marinara-pinned-gallery-images",
  "marinara_sidecar_prompted",
] as const;
/** Engine-owned IndexedDB database. Packages never open it. */
export const MARINARA_HOST_ENGINE_INDEXED_DB = "marinara-tts-audio-cache" as const;

export interface MarinaraHostV1 {
  readonly version: 1;
  /** The Engine's supportedCapabilityApi, e.g. { major: 1, minor: 341 }. */
  readonly capabilityApi: { readonly major: number; readonly minor: number };
  readonly stores: {
    readonly ui: typeof useUIStore;
    /** Includes the pending spatial transition slice (pendingSpatialTransitions,
     *  setPendingSpatialTransition, clearPendingSpatialTransition, setPendingSpatialTransitionStatus). */
    readonly chat: typeof useChatStore;
    readonly agent: typeof useAgentStore;
    readonly sidecar: typeof useSidecarStore;
    readonly dialog: typeof useDialogStore;
    readonly gallery: typeof useGalleryStore;
    readonly encounter: typeof useEncounterStore;
    readonly gameState: typeof useGameStateStore;
    readonly backfill: typeof useRollingBackfillStore;
  };
  readonly services: {
    /** Capability API 1.385: the gallery's existing browser, Android and prepared iPhone image saving. */
    readonly imageDownloads: Pick<
      typeof import("./file-download"),
      "downloadUrlToDevice" | "prepareImageSave" | "savePreparedImageToDevice" | "shouldUseIosImageShare"
    >;
    /** Capability API 1.381: independent package audio players and the shared asset selector. */
    readonly audio: typeof import("./audio-service");
    /** The module namespace of lib/tts-service.ts (ttsService, playWhenAvailable, ...). */
    readonly tts: typeof import("./tts-service");
    /** The module namespace of lib/app-dialogs.ts (showAlertDialog, showConfirmDialog, ...). */
    readonly dialogs: typeof import("./app-dialogs");
  };
  /** Module namespace objects (`import * as m from spec`), including `default` where the library has one. */
  readonly modules: { readonly [K in MarinaraHostModuleSpecifier]: Readonly<Record<string, unknown>> };
  /** The one QueryClient the Engine renders with. */
  readonly queryClient: QueryClient;
  readonly components: {
    readonly Modal: typeof import("../components/ui/Modal").Modal;
    /** Capability API 1.830. The shared switch. */
    readonly Switch: typeof import("../components/ui/Switch").Switch;
    /** Capability API 1.830. The shared checkbox. */
    readonly Checkbox: typeof import("../components/ui/Checkbox").Checkbox;
    /** Capability API 1.830. The shared loading ring; pass `label` to announce it. */
    readonly Spinner: typeof import("../components/ui/Spinner").Spinner;
    /** Capability API 1.832. The shared tab bar (`pill` or `underline`) with arrow-key focus. */
    readonly Tabs: typeof import("../components/ui/Tabs").Tabs;
    /** Capability API 1.832. The shared search field: clear button, Escape clears, optional result count and "/" shortcut. */
    readonly SearchInput: typeof import("../components/ui/SearchInput").SearchInput;
    /** Capability API 1.830. The same confirm dialog as `services.dialogs.showConfirmDialog`, kept here so a package finds it next to the components. */
    readonly showConfirmDialog: typeof import("./app-dialogs").showConfirmDialog;
    /** Capability API 1.831. The shared dropdown: `value`, `options` ({ value, label, description?, group?,
     *  disabledReason? }), `onChange`, `label`; a popover on desktop and a sheet on phones. */
    readonly Select: typeof import("../components/ui/Select").Select;
    /** Capability API 1.836. A layer anchored to `anchorRef`: `open`, `onClose`, `side`, `align`; flips, stays inside
     *  the window, and closes on Escape, an outside press and back, topmost layer first. */
    readonly Popover: typeof import("../components/ui/Popover").Popover;
    /** Capability API 1.848. The shared character and persona picker (`kind`, `multiple`, `variant`, `value`, `onChange`). */
    readonly CharacterSelect: FC<MarinaraHostCharacterSelectProps>;
    /** Capability API 1.848. The shared single-lorebook searchable picker field. */
    readonly LorebookPickerField: typeof import("../components/ui/LibraryPickers").LorebookPickerField;
    /** Capability API 1.848. The shared multi-lorebook searchable field with selected list and saved-set support. */
    readonly LorebookListField: typeof import("../components/ui/LibraryPickers").LorebookListField;
    /** Capability API 1.848. The shared lorebook picker window anchored to `anchorRef`. */
    readonly LorebookPickerWindow: typeof import("../components/ui/LibraryPickers").LorebookPickerWindow;
    /** Capability API 1.848. The generic single-item searchable picker field over foldered lists. */
    readonly PickerField: typeof import("../components/ui/PickerField").PickerField;
    /** Capability API 1.848. The generic multi-item searchable picker field over foldered lists. */
    readonly PickerListField: typeof import("../components/ui/PickerField").PickerListField;
    /** Capability API 1.848. The generic multi-item searchable picker window anchored to `anchorRef`. */
    readonly PickerListWindow: typeof import("../components/ui/PickerField").PickerListWindow;
    /** Capability API 1.848. The shared floating window (move, resize, pin, lock, minimize bubble, pop out). */
    readonly FloatingWindow: typeof import("../components/ui/FloatingWindow").FloatingWindow;
    /** Capability API 1.851. The shared `?` help icon (`text`, optional `label`, `ariaLabel`, `side`, `wide`, `icon`). */
    readonly HelpTooltip: typeof import("../components/ui/HelpTooltip").HelpTooltip;
    /** Capability API 1.859. The shared point-anchored right-click menu (`x`, `y`, `items`, `onClose`, optional `align`, `side`, `targetDocument`). */
    readonly ContextMenu: typeof import("../components/ui/ContextMenu").ContextMenu;
  };
  readonly data: { readonly emojiCatalog: typeof import("./emoji-catalog.generated") };
  /**
   * A frozen copy of lib/api-client.ts's module namespace (api, ApiError, getApiErrorMessage, ...). `api.post` also
   * refreshes a chat's messages after a turn-game move or resign saves a result; everything else is the Engine's own.
   */
  readonly api: typeof import("./api-client");
}

/**
 * Store fields published packages read today, measured from their bundles. `MarinaraHostStoreFields` pins each one
 * with a `Pick<>`, so the client build fails when the Engine drops or renames one: that needs a capability API major.
 * Noodle's `openCharacter` comes from its own capability props, not from the UI store, so it is not listed.
 */
export const MARINARA_HOST_STORE_FIELDS = {
  ui: [
    "achievementsEnabled",
    "debugMode",
    "includeReasoningInExports",
    "enableStreaming",
    "userStatus",
    "enterToSendConvo",
    "conversationCallVoiceVolume",
    "conversationCallVoiceMuted",
    "setConversationCallVoiceVolume",
    "setConversationCallVoiceMuted",
    "conversationTimeZone",
    "noodleNavigation",
    "setNoodleNavigation",
    "noodleSelectedPersonaId",
    "setNoodleSelectedPersonaId",
    "reviewImagePromptsBeforeSend",
    "musicPlayerEnabled",
    "musicPlayerSource",
    "sidebarOpen",
    "setSidebarOpen",
    "chatBackground",
    "setChatBackground",
    "characterDetailId",
    "lorebookDetailId",
    "presetDetailId",
    "connectionDetailId",
    "agentDetailId",
    "toolDetailId",
    "personaDetailId",
    "regexDetailId",
    "openAgentDetail",
    "openSpatialMapDetail",
    "botBrowserOpen",
    "gameAssetsBrowserOpen",
    "modal",
    "rightPanelOpen",
    "closeModal",
    "closeRightPanel",
    "closeBotBrowser",
    "closeAllDetails",
  ],
  chat: [
    "activeChatId",
    "activeChat",
    "isStreaming",
    "streamingChatId",
    "abortControllers",
    "reset",
    "pendingSpatialTransitions",
    "setPendingSpatialTransition",
    "clearPendingSpatialTransition",
    "setPendingSpatialTransitionStatus",
  ],
  agent: ["setYoutubePlay", "setPackageActivity", "reset"],
  sidecar: ["modelDownloaded", "modelDisplayName", "fetchStatus"],
  dialog: ["dialog", "openDialog", "closeDialog"],
  gallery: ["pinImage", "pinVideo"],
  encounter: ["reset"],
  gameState: ["current", "setGameState", "reset"],
  backfill: ["resetBackfill"],
} as const satisfies { readonly [K in MarinaraHostStoreName]: readonly string[] };

type StoreState<T extends { getState: () => unknown }> = ReturnType<T["getState"]>;
type Fields<K extends MarinaraHostStoreName> = (typeof MARINARA_HOST_STORE_FIELDS)[K][number];

export interface MarinaraHostStoreFields {
  readonly ui: Pick<StoreState<typeof useUIStore>, Fields<"ui">>;
  readonly chat: Pick<StoreState<typeof useChatStore>, Fields<"chat">>;
  readonly agent: Pick<StoreState<typeof useAgentStore>, Fields<"agent">>;
  readonly sidecar: Pick<StoreState<typeof useSidecarStore>, Fields<"sidecar">>;
  readonly dialog: Pick<StoreState<typeof useDialogStore>, Fields<"dialog">>;
  readonly gallery: Pick<StoreState<typeof useGalleryStore>, Fields<"gallery">>;
  readonly encounter: Pick<StoreState<typeof useEncounterStore>, Fields<"encounter">>;
  readonly gameState: Pick<StoreState<typeof useGameStateStore>, Fields<"gameState">>;
  readonly backfill: Pick<StoreState<typeof useRollingBackfillStore>, Fields<"backfill">>;
}

declare global {
  var __MARINARA_HOST__: MarinaraHostV1 | undefined;
}
