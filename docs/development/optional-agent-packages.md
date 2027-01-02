# Optional Agent and Capability Packages

Status: implemented; first shipped in the v2.3.0 development cycle (issue #3612). The current Capability API is the `supportedCapabilityApi` constant in `packages/shared/src/schemas/capability-package.schema.ts` (1.885 when this line was checked). The version sections below are not in numeric order.

## Objective

Marinara Engine's base distribution must not compile or ship optional agent and capability implementations. Fresh installations start with no optional packages. Upgrades preserve capabilities that were available before this package system was introduced.

The official catalog, package sources, reproducible artifacts, validation scripts, and contribution workflow live in [Pasta-Devs/Marinara-Agents](https://github.com/Pasta-Devs/Marinara-Agents). Installed artifacts live beneath the configured Marinara data directory so application updates cannot overwrite them.

## Package model

An agent package may contribute one or more declarative agents and optional trusted executable capabilities:

- server entry points for routes, lifecycle hooks, prompt providers, result handlers, and storage migrations;
- client entry points for panels, chat surfaces, settings sections, setup choices, runtime displays, and full Game-mode surfaces;
- shared JSON schemas and stable wire contracts;
- package-owned assets, documentation, and Professor Mari knowledge fragments.

Packages target a versioned Marinara capability API. They must not import private source paths from the engine.

Client entry points run under the Engine page's Content Security Policy, which lets them compile and run WebAssembly but refuses `eval()` and `new Function()`. A package that uses WebAssembly declares Capability API 1.861, because older Engines refuse it.

Client capability elements receive the Engine's selected UI locale through their `lang` and `dir` attributes and the
`capabilityProps.localization` object. Package-owned interfaces keep their own locale files and fall back to package
English; the Engine does not translate package prompts or package-authored machine values. Locale changes reuse the
existing `marinara-capability-props` event so an installed interface can rerender without an Engine restart.

### Shared connection picker

Client capability elements also receive `capabilityProps.ui.pickConnection(options)`. It opens the
Engine's searchable saved-model picker, filtered by `chat`, `image`, `video`, `audio`, `decision`, or
`all`. Models stay grouped by their account, and unavailable choices explain their state.

The result distinguishes an explicit selection (`{ status: "selected", value }`, where `null` means
the caller's inherited/default choice) from cancellation (`{ status: "cancelled" }`). Opening or using
the picker does not save package settings, change a chat, or change global defaults. The package owns
those actions after selection. Older Engines may lack this optional UI method: feature-detect it.

See the [shared picker API and package example](../../packages/shared/CONNECTION_PICKER.md) for the
public TypeScript types, filter meanings, lifecycle, and Engine component usage. Packages must not
import private Engine React components or build another picker merely to list Connections.

### Delivery and caching

Installed package files are served with strong validators derived from the manifest's per-file
SHA-256 hashes — the same values the Engine re-verifies the bytes against on every read. The
client bundle (`/api/capability-packages/<id>/client`) and every package asset always revalidate
(`no-cache` plus an `ETag`), so an unchanged file answers `304 Not Modified` instead of
re-downloading, while a republished file is picked up immediately. Nothing is served `immutable`:
install policy permits republishing the same version with different bytes, so no package URL is
content-addressed.

Capability API 1.1 adds a generic runtime facade to the server activation context.
Packages can read the effective agent-debug state and write through the Engine's
Pino logger, including explicit debug-mode overrides, without importing the
private logger or runtime-configuration modules. The facade exposes operations,
not the underlying Engine objects.

Capability API 1.2 adds transaction-scoped chat/message operations, narrow
chat-metadata writes and lore-entry existence reads, and the spatial snapshot
compatibility store. Packages can validate domain changes inside an Engine
transaction and atomically commit metadata with an owner message, swipe, or spatial
snapshot without receiving a database handle or table object. Engine retains
rollback and historical-storage compatibility; packages retain validation and
domain policy. The same API exposes normalized chat and character records, eligible
lore-entry selection, JSON-ish response parsing, and resolved language-model calls.
Connection credentials, provider implementations, database handles, and storage
objects remain private to Engine.

### Host client namespace

The Engine owns its client state and its libraries, and agent package clients use them instead of bundling copies. A
bundled copy keeps its own separate state: package clients that bundled the UI settings store saved an older version of it over the
Engine's settings on every load (Pasta-Devs/Marinara-Agents#1478), and each bundled chat store kept pointing at the chat that was
open when the page loaded.

Before the Engine imports the first package client, it defines one global:

```ts
globalThis.__MARINARA_HOST__ = {
  version: 1,
  capabilityApi,
  stores,
  services,
  modules,
  queryClient,
  components,
  data,
  api,
};
```

The property is not writable or configurable, and the namespace and its `stores`, `services`, `modules`, `components`
and `data` objects are frozen. The package loader (`useCapabilityClientModules`) loads `lib/marinara-host.ts` with
`import()` and awaits `ensureMarinaraHost()` before it imports any package client, so the namespace is complete when a
package module is evaluated. An Engine with no package clients never loads it. If it cannot load (a stale chunk after an
update, for example), each package shows its existing load error and the rest of the Engine keeps working. The
TypeScript type is `MarinaraHostV1` in `packages/client/src/lib/marinara-host-contract.ts`, together with the lists on
this page. Package builds declare matching structural types instead of importing Engine source.

| Member                                                                                              | Value                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| --------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `version`                                                                                           | `1`. It changes only when the namespace changes in a breaking way.                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `capabilityApi`                                                                                     | The Engine's `supportedCapabilityApi`, for example `{ major: 1, minor: 341 }`.                                                                                                                                                                                                                                                                                                                                                                                                     |
| `stores`                                                                                            | The live zustand stores `ui`, `chat`, `agent`, `sidecar`, `dialog`, `gallery`, `encounter`, `gameState` and `backfill`. `chat` includes the pending spatial transition slice.                                                                                                                                                                                                                                                                                                      |
| `services.tts`                                                                                      | The `lib/tts-service.ts` module (`ttsService`, `playWhenAvailable`, ...).                                                                                                                                                                                                                                                                                                                                                                                                          |
| `services.audio`                                                                                    | From capability API 1.381, the `lib/audio-service.ts` module: independent music/SFX players, the shared asset manifest and default music selection; from 1.857 it also registers a package-provided music source. See [Package audio](#package-audio).                                                                                                                                                                                                                             |
| `services.dialogs`                                                                                  | The `lib/app-dialogs.ts` module (`showAlertDialog`, `showConfirmDialog`, `showPromptDialog`, `showChoiceDialog`).                                                                                                                                                                                                                                                                                                                                                                  |
| `services.imageDownloads`                                                                           | From capability API 1.385, the gallery's existing `downloadUrlToDevice`, `shouldUseIosImageShare`, `prepareImageSave` and `savePreparedImageToDevice` helpers.                                                                                                                                                                                                                                                                                                                     |
| `modules`                                                                                           | Library modules, keyed by bare specifier (below).                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `queryClient`                                                                                       | The one React Query `QueryClient` the Engine renders with.                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `components.Modal`                                                                                  | The Engine's `Modal`, with its overlay order, Escape and back-button handling.                                                                                                                                                                                                                                                                                                                                                                                                     |
| `components.Switch`, `components.Checkbox`                                                          | From capability API 1.830, the Engine's shared switch and checkbox, so a package matches the host look.                                                                                                                                                                                                                                                                                                                                                                            |
| `components.Spinner`                                                                                | From capability API 1.830, the Engine's shared loading ring. It is hidden from screen readers unless you pass a `label`, which makes it a status region.                                                                                                                                                                                                                                                                                                                           |
| `components.Tabs`                                                                                   | From capability API 1.832, the Engine's shared tab bar. `variant="pill"` is the segmented track for switching views; `variant="underline"` is text tabs for sections inside a sheet or dialog. Arrow keys, Home and End move between tabs.                                                                                                                                                                                                                                         |
| `components.SearchInput`                                                                            | From capability API 1.832, the Engine's search field. Pass `value`, `onChange` and a screen-reader `label`. It has a clear button, and Escape clears the text first. `resultCount` shows "4 found", `busy` shows a spinner, `size="compact"` fits dense toolbars, and `slashShortcut` lets "/" focus the field.                                                                                                                                                                    |
| `components.showConfirmDialog`                                                                      | From capability API 1.830, the Engine's confirm dialog, the same function as `services.dialogs.showConfirmDialog`.                                                                                                                                                                                                                                                                                                                                                                 |
| `components.Select`                                                                                 | From capability API 1.831, the Engine's dropdown: pass `value` (a string or `null`), `options` (`{ value, label, description?, icon?, group?, disabledReason? }`), `onChange(next)` and a `label`; optional `placeholder`, `disabled`, `id`, `title`, `aria-describedby`, `className`, `searchable` and `buttonRef`. It opens a popover on desktop and a sheet on phones, with search from eight options. Use it instead of a native `<select>`.                                   |
| `components.Popover`                                                                                | From capability API 1.836, the Engine's anchored layer: pass `open`, `onClose`, `anchorRef` and the content; optional `side` (`top` / `bottom`), `align` (`start` / `center` / `end`), `gap`, `matchAnchorWidth`, `role`, `className` and `dismiss` (for example `{ outsideClick: false }`). It flips when there is no room, stays inside the window, and closes on Escape, an outside press and back, topmost layer first, so a popover inside a dialog closes before the dialog. |
| `components.CharacterSelect`                                                                        | From capability API 1.848, the Engine's shared character and persona picker (`kind`: `"character"` or `"persona"`, `multiple`, `variant`, `value`, `onChange`, `exclude`, `allowNone`; `variant: "controlled"` has no trigger and takes `open`, `onOpenChange`, `anchorRef`). Opens a searchable popover on desktop and bottom sheet on phones with avatars and chips.                                                                                                             |
| `components.LorebookPickerField`, `components.LorebookListField`, `components.LorebookPickerWindow` | From capability API 1.848, the Engine's shared single- and multi-lorebook searchable pickers (with folder `"Add all"` and saved lorebook sets support).                                                                                                                                                                                                                                                                                                                            |
| `components.PickerField`, `components.PickerListField`, `components.PickerListWindow`               | From capability API 1.848, the generic searchable pickers underneath `LorebookPickerField` / `LorebookListField` for any foldered or custom list of items.                                                                                                                                                                                                                                                                                                                         |
| `components.FloatingWindow`                                                                         | From capability API 1.848, the Engine's shared floating window (`id`, `title`, `closeLabel`, `getDefaultLayout`, `children`), with move, resize, pin, lock, minimize bubble, and pop-out support.                                                                                                                                                                                                                                                                                  |
| `components.HelpTooltip`                                                                            | From capability API 1.851, the Engine's `?` help icon (`text`, optional `label`, `ariaLabel`, `side`, `wide`, `icon`). Hover or tap shows the help; only one is open at a time.                                                                                                                                                                                                                                                                                                    |
| `components.ContextMenu`                                                                            | From capability API 1.859, the Engine's shared right-click menu (`x`, `y`, `items`, `onClose`, optional `align`, `side`, `autoFocus`, `destructiveTone`, `zIndex`, `catchOutside`, `targetDocument`). Clamps to stay inside the viewport, supports `dividerBefore` section separators, keyboard navigation, and mobile bottom-sheet layout.                                                                                                                                        |
| `data.emojiCatalog`                                                                                 | The `lib/emoji-catalog.generated.ts` module.                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `api`                                                                                               | The `lib/api-client.ts` module (`api`, `ApiError`, `getApiErrorMessage`, ...). Its `api.post` also refreshes a chat's messages after a turn-game move or resign saves a result.                                                                                                                                                                                                                                                                                                    |

A package reads a member only after checking it, for example
`const host = globalThis.__MARINARA_HOST__; if (host?.version === 1 && typeof host.stores?.ui?.getState === "function")`.
For image downloads, use `shouldUseIosImageShare()` to follow the gallery's platform policy. On iPhone,
prepare the image with `prepareImageSave(url, filename)` before the user's save gesture, then call
`savePreparedImageToDevice(prepared)` directly from that gesture. It handles cancelled sharing silently and
does not replace a failed share with a WebKit download preview. Other platforms use `downloadUrlToDevice`.
These helpers save to the client device, including when the Engine server runs in Docker.
Members are only ever added to the namespace. Each new member comes with a new capability API minor version, and a package that needs the member requires that
minor version. Packages built for the namespace require the capability API version that added it, so an older Engine never
installs them and keeps the version it has. When a member is missing anyway, the package never falls back to a bundled
copy of a stateful Engine service: the `ui` and `chat` stores become read-only copies that never write, and every other
member reports that the feature needs a newer Marinara Engine.

**Host modules.** `modules[specifier]` is a complete module namespace, including `default` where the library has one.
`MARINARA_HOST_MODULE_IMPORTS` in the client contract maps each public slot to the dependency it imports. Most map
to themselves. The stable `framer-motion` slot maps to `framer-motion-v13` (an exact npm alias of Motion 13.5.1),
while the opt-in `motion/react` slot maps to the Engine's primary `framer-motion` 14 dependency. Package tooling uses this mapping for both its export inventory and TypeScript paths; public slot names need not be physical dependencies. The specifiers are `react`, `react/jsx-runtime`, `react-dom`,
`react-dom/client`, `@tanstack/react-query`, `zustand`, `zustand/middleware`, `sonner`, `zod`, `i18next`,
`react-i18next`, `framer-motion`, `motion/react`, `tailwind-merge` and `clsx`. A package build resolves these specifiers to shims that
read the namespace, so the package renders with the Engine's one React and shares its React Query cache and toasts.

- Packages never render a `<Toaster>` and never create a `QueryClient`. A `toast` from `sonner` shows at the user's
  toast position. The Engine's query defaults (30-second `staleTime`, one retry, no refetch on window focus) apply
  unless a query sets its own options, and a new package-owned query key starts with the package id.
- A package keeps its own i18next instance from `i18next.createInstance()` inside `<I18nextProvider>`. It never uses
  `initReactI18next`, `setI18n` or `setDefaults`, which would replace the Engine's instance. Host components
  translate their own labels with the Engine's instance inside that provider; what a package passes them as children
  keeps the package's.
- `lucide-react`, `chess.js`, `scheduler` and `@marinara-engine/shared` are not host modules; packages bundle what they
  use of them.
- Packages are built against these majors: `react` 19, `react-dom` 19, `@tanstack/react-query` 5, `zustand` 5,
  `sonner` 2, `zod` 3, `i18next` 26, `react-i18next` 17, `framer-motion` 13, `motion` 14 (the `motion/react` slot),
  `tailwind-merge` 3 and `clsx` 2. Replacing the major behind an existing public slot requires a capability API **major**.
  Adding a distinct slot is additive: capability API 1.377 adds `motion/react` without changing `framer-motion`.
  `scripts/regressions/marinara-host-namespace.regression.ts` pins each slot's mapped dependency and major.
- The Engine validates its own data with native Zod 4. Existing packages keep Zod 3 through the explicit
  `zod-v3` compatibility dependency, both in the client `zod` slot and in package-server imports. This preserves
  their existing records, defaults and module exports. The alias carries the reviewed bounded-collection security
  backport in `patches/zod@3.25.76.patch`; it is not stock Zod 3. These legacy package validators retain Zod 3
  behavior apart from that documented security repair. The core upgrade does not apply Zod 4's other validation
  changes to them.
- Existing installed packages keep their full Motion 13 namespace and do not need rebuilding. A package choosing
  Motion 14 imports `motion/react` through the host shim and declares capability API 1.377 or newer. Older hosts
  reject that declaration rather than silently substituting Motion 13. Keep each animation tree on one version:
  `AnimatePresence`, `MotionConfig`, `LayoutGroup`, motion values and their consumers must come from the same slot.
  The versions have distinct contexts; no context bridge is provided. Package views mount their own React roots,
  while the host `Modal` uses CSS animations. Do not expect shared layout or presence across the version boundary.

**Store fields packages read.** Published packages read these fields today. The Engine keeps each of them, and
dropping or renaming one needs a capability API major (`MARINARA_HOST_STORE_FIELDS` pins them with `Pick<>`):

| Store       | Fields                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ui`        | `achievementsEnabled`, `debugMode`, `includeReasoningInExports`, `enableStreaming`, `userStatus`, `enterToSendConvo`, `conversationCallVoiceVolume`, `conversationCallVoiceMuted`, `setConversationCallVoiceVolume`, `setConversationCallVoiceMuted`, `conversationTimeZone`, `noodleNavigation`, `setNoodleNavigation`, `noodleSelectedPersonaId`, `setNoodleSelectedPersonaId`, `reviewImagePromptsBeforeSend`, `musicPlayerEnabled`, `musicPlayerSource`, `sidebarOpen`, `setSidebarOpen`, `chatBackground`, `setChatBackground`, `characterDetailId`, `lorebookDetailId`, `presetDetailId`, `connectionDetailId`, `agentDetailId`, `toolDetailId`, `personaDetailId`, `regexDetailId`, `openAgentDetail`, `openSpatialMapDetail`, `botBrowserOpen`, `gameAssetsBrowserOpen`, `modal`, `rightPanelOpen`, `closeModal`, `closeRightPanel`, `closeBotBrowser`, `closeAllDetails` |
| `chat`      | `activeChatId`, `activeChat`, `isStreaming`, `streamingChatId`, `abortControllers`, `reset`, `pendingSpatialTransitions`, `setPendingSpatialTransition`, `clearPendingSpatialTransition`, `setPendingSpatialTransitionStatus`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `agent`     | `setYoutubePlay`, `setPackageActivity`, `reset`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `sidecar`   | `modelDownloaded`, `modelDisplayName`, `fetchStatus`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `dialog`    | `dialog`, `openDialog`, `closeDialog`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `gallery`   | `pinImage`, `pinVideo`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `encounter` | `reset`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `gameState` | `current`, `setGameState`, `reset`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `backfill`  | `resetBackfill`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |

**Engine-owned browser storage.** Packages may read these keys and never write or remove them: `marinara-engine-ui`,
`marinara-engine-ui:host`, `marinara-active-chat-id`, `marinara-input-drafts` (local and session storage),
`marinara-pending-spatial-transitions`, `marinara-pinned-gallery-images` and `marinara_sidecar_prompted`. They never
open the IndexedDB database `marinara-tts-audio-cache`. To change a setting, a package calls the store's action, for
example `host.stores.ui.getState().setConversationCallVoiceMuted(true)`, and the Engine saves it.

**App dialogs.** The Engine renders its alert, confirm, prompt and choice dialogs on its topmost layer, which is the
command bar's layer. A dialog that a package opens therefore shows above the package's own overlay and takes focus.

**Package builds from before the namespace.** They bundle their own copy of the UI store at version 74 and save over
`marinara-engine-ui` with only the settings that copy knows. The Engine also saves each write to a host-only
`marinara-engine-ui:host` copy, and when it loads, it ignores a stored blob older than its own version while that copy
is at the current version. The Engine still sets `globalThis.React` and `globalThis.ReactDOM` for installed bundles
that use the classic JSX runtime.

### Capability API 1.7 chat branches

Capability API 1.7 adds normalized branch metadata to `CapabilityChatRecord`:

```ts
branch: {
  title: string | null;
  parentChatId: string | null;
  parentMessageId: string | null;
  childMessageId: string | null;
} | null;
```

`title` is the trimmed persisted branch name. Roots return `null`. Known
Engine-created branches expose the immediate parent chat, the source fork
message, and the copied child message. Empty branches use null message anchors.
Legacy branches, malformed metadata, and imported group siblings without a
known relationship return null lineage fields; Engine does not infer historical
relationships. Generic export/import omits parent and message IDs because IDs
change between installations. Parent deletion leaves child lineage untouched.

### Capability API 1.8 Game experiences

Capability API 1.8 adds package-provided Game experiences, per-turn Game prompt context, and resource writes.

A package may provide an entire Game mode rather than an addition to the built-in one. It declares the `game-surface` slot and is chosen while a game is created, from the Experiences block of the setup wizard; the choice is recorded on the game and fixed for its lifetime, so an experience is never switched on or off part-way through a run. The surface draws its own HUD, menus, and combat over the shared narration, and declares which built-in systems it replaces. Anything left undeclared stays built-in, so an experience opts out only of what it actually implements. The optional `contributions.gameSurface.surfaceClass` names a class the Engine applies to the game area while that surface is mounted, letting the package's stylesheet restyle the shared chrome that renders outside its own element.

Packages holding the `prompt-context` permission contribute text to the system prompt of each generated Game turn, so a package that owns live state can keep the model consistent with what the player is looking at. A contribution may also declare which built-in game systems it replaces, and Engine then stops instructing the model to drive them. Contributions are collected per turn and are never required: a contributor that returns nothing is skipped, and one that throws, or that does not settle within its deadline, is logged and skipped without affecting generation.

The resource facade provides write methods as well as read methods, so a package's setup flow can find-or-create the player persona and its lorebook. Engine retains storage, validation, and identity; packages retain domain content.

### Capability API 1.10 package assets

Capability API 1.10 adds general package-owned static asset delivery. A manifest may declare
`contributions.assets.paths` — an allowlist of up to 256 image (`png`/`webp`/`gif`/`jpg`/`jpeg`),
JSON and, since 1.345, audio (`ogg`/`mp3`/`wav`) files shipped inside the package — and the Engine serves them over
`/api/capability-packages/<id>/assets/<path>` through the exact verification chain browser-tab
icons already use: path containment, `files[]` hash membership, a passive content-type allowlist,
and integrity re-verification on every read. Active document types (SVG, HTML, scripts) are
rejected by the schema; every declared path must be hash-pinned in `files[]`; and the in-package
`manifest.json` is never servable, even if declared. Declaring `contributions.assets` requires a
`schemaVersion` 2 manifest with `capabilityApi` 1.10 or newer — a v1 manifest cannot declare it
at all. Assets always revalidate — like the client bundle they carry a strong manifest-hash
`ETag` and answer an unchanged revalidation with `304 Not Modified` and no body, so a shipped
tileset re-downloads only when its bytes actually change. (Responses are deliberately never
`immutable`: install policy permits republishing the same version with different bytes, so a
version-tagged URL is not content-addressed.) This is what lets a `game-surface` experience ship
real art instead of inlining it into its client bundle.

A manifest that violates these rules is rejected at install with one of: "A declared package
asset must be listed in the package file manifest", "contributions.assets requires schemaVersion
2 and capabilityApi 1.10 or newer", the schema's extension error for a path of another file type, or —
for archives whose filenames differ only by case, which case-insensitive filesystems would
collapse onto one file — "Package contains duplicate file" / "Package manifest declares files
that collide on case-insensitive filesystems".

Every capability element receives its own identity for this purpose: `capabilityProps.packageId`
and `capabilityProps.packageVersion` arrive alongside `localization`, so a bundle builds its
asset URLs as `/api/capability-packages/<packageId>/assets/<path>` (optionally keyed with
`?v=<packageVersion>` so a version bump busts any intermediary cache) without re-fetching the
installed list or scraping its own import URL.

### Capability API 1.11 experience combat seam

Capability API 1.11 adds combat controls to the `game-surface` capability props. `combatActive`
becomes true as soon as the built-in combat UI mounts — unlike `chatMeta.gameActiveState`,
the GM's narrative scene state, which lags the flip and can say "combat" without any encounter
existing — and `combatStyle` carries the effective style (`classic`, `tactical` or, since 1.878,
`narrated`). A `narrated` game has no combat UI, so `combatActive` stays false there and the GM's
scene state says whether a fight is on; `requestCombat()` starts one without an encounter.
`requestCombat()` asks the Engine to generate an encounter through the exact pass the manual
Start combat button uses, minus the confirm dialog, since the experience's own interface already
expressed the intent; the Engine's generation pass still decides what the encounter is.
Deliberately absent: any way for a package to supply combatants or combat state directly —
combat stays Engine-owned.

`requestCombat()` is identity-stable, silent on the package path, and returns a code the
Experience renders its own feedback from: `"started"`, or a refusal — `"combat-active"`,
`"pending"` (a generation is already in flight), `"no-turn"` (the GM has not written a turn
yet), or `"unavailable"` (concluded session or replay). `combatPending` and `combatError`
mirror the generation's progress and failure so a package is never left waiting on
`combatActive` after a failed generation. Like the 1.7 and 1.8 additions (and unlike
`contributions.assets` from 1.10, which older declarations cannot use), these props are delivered to every `game-surface` package
regardless of the `capabilityApi` it declares. The number 1.11 only records when they were added, so a
package that _requires_ them declares 1.11 and older Engines refuse it cleanly.

### Capability API 1.12: spatial events for the owning experience

Capability API 1.12 addresses the spatial capability events to the game-owning experience
package as well. `spatial_transition_committed`, `spatial_transition_rejected`, and the
untyped `spatial_context_refresh` nudge — previously addressed only to `hierarchical-maps` on
the `marinara-capability-server-event` window event — are now dual-dispatched with
`packageId` set to the chat's `gameExperienceId`. Payloads differ per event: a committed
event carries `{ chatId, commandId, currentLocationId, definitionRevision, travel? }`; a
rejected event carries `{ chatId, commandId, code?, message? }` (no location fields — the
move did not happen); the refresh nudge carries `data: null`. An experience that sent a
travel command via `sendMessage`'s `pendingSpatialTransition` argument can therefore confirm
or clear its journey the moment the host knows, instead of inferring the outcome from later
state reads. 1.12 also closes a gap that affected World Maps itself: transitions rejected on
either silent HTTP path — the pre-stream owner-turn commit inside a generation, or the
standalone REST commit — previously produced no event at all; both now synthesize
`spatial_transition_rejected`, and only on definitive evidence (a `spatial_*` error code
other than `already_applied`). Inconclusive failures — a network error that may have lost a
successful commit — deliver the untyped `spatial_context_refresh` nudge instead, so listeners
reconcile from server state instead of a guessed result. Note that a committed event
whose `travel.mode` is `"step_by_step"` with `complete: false` means the journey continues —
keep your pending state until the completing event. As with 1.11, events are
delivered regardless of the declared `capabilityApi`; declare 1.12 only if your package
requires them.

### Capability API 1.13: transient narration collapse

Capability API 1.13 adds `requestsCollapsedNarration` to the chrome declaration a
`game-surface` package passes to `setExperienceChrome`. While the flag is true the Game mode
narration box folds down to its slim handle, so an experience can clear the screen for a
cutscene or a full-screen beat.

The flag is a REQUEST, not a saved preference. The player's own collapse setting is never written, and
the flag is honored only while your experience is the active surface — drop the flag, or stop
being the active surface, and the box returns to whatever the player chose. That is the
"always reopens afterwards" guarantee; there is deliberately no way to persist a collapse
from a package.

The Engine's safety rules outrank the request. The box force-expands whenever the player's
text input is on screen (including at the very start of a scene, before any segment exists),
because that input is the only way to take a turn — a package that could hide it could strand
the player permanently. The box may fold over the segment-advance controls: the handle stays on
screen and raises its attention indicator while there is more narration to read, and for a
pending scene-analysis, generation, or combat-generation retry. A player who expands the box by hand during a request keeps it
open until the request drops. As with 1.11 and 1.12, the field is
honored regardless of the declared `capabilityApi`. The number 1.13 only records when the field was
added, so a package that _requires_ it declares 1.13.

### Capability API 1.14: tracker surfaces and agent lifecycle

Capability API 1.14 adds two `contributions.slots` values for active, enabled Roleplay
agent packages with a client entrypoint:

- `roleplay-tracker` mounts the package's `toolbar` view in the Roleplay HUD. Its props
  include `chatId`, `chatMode`, `mobileCompact`, the host's `toolbarButtonClass`,
  `onRerunTracker`, `trackerRetryBusy`, `lockMode`, and `onToggleLockMode`. The callbacks
  are optional: check that they exist before using them.
- `chat-activity` (Capability API 1.820) mounts the package's `activity` view in the chat's Agent
  activity panel. See [Capability API 1.820](#capability-api-1820-showing-a-package-in-agent-activity).
- `tracker-panel` mounts the package's `tracker` view inside the existing tracker panel,
  with `chatId`, `chatMode`, and `detached`. Reuse that host surface rather than opening
  a second panel. Both slots also receive the ordinary capability identity and localization props.

Prompt-context contributions remain registered through `api.registerPromptContext` and
require `prompt-context` permission. The request now exposes `targetCharacterIds`,
`personaId`, and `placedAgentTypes` (optional for compatibility). `placedAgentTypes` tells
the contributor which agent-data sections the preset already placed, so it can avoid
duplicating its context. The host retains each contribution's package identity in
`packageBlocks` to place package-owned text at the corresponding agent section. A
contributor returning audience-specific text should respect the supplied target character IDs.
From capability API 1.849, `api.registerPromptContext(contributor, { timeoutMs })` may ask for a longer deadline
than the default 2 s, up to 5 s (see [Capability API 1.849](#capability-api-1849-lorebook-management-for-packages)).
From 1.849 the request also carries `regenerateMessageId` on a regenerate or swipe: the message being replaced. The
Engine's own lorebook scan leaves it and everything after it out, so a contributor that reads the chat should too.
It also carries `currentLocation` (`locationId`, breadcrumb `path`, linked `lorebookEntryIds`) when World Maps is
added to the chat and its map belongs to the chat's mode. A package that claims lorebooks should inject those
linked entries itself: a claim skips them in the Engine's scan too. Peek prompt's live preview and the dry run
call contributors as well, with `preview: true`: return the same text, but record nothing.

A server entrypoint may also register its own post-processing lifecycle service through
`api.registerService("agent-runtime:<package-id>", service)`. It needs the `agent-runtime`
permission; registration for another package ID is rejected. The optional hooks are:

```ts
const cleanup = api.registerService(`agent-runtime:${packageId}`, {
  prepareContext({ agent, context }) {
    // Return small, JSON-serializable context for this agent, or nothing.
    return { chatId: context.chatId };
  },
  finalizeResult({ agent, context, preparedContext, result }) {
    // Validate or enrich the result before the host publishes/applies it.
    return result;
  },
});
// Return cleanup from activate(), or include it in the activation cleanup.
```

`prepareContext` runs before post-processing; its non-null result is scoped to the agent
and included in its prompt as serialized runtime context. `finalizeResult` receives that
value plus the generated result, and returns an `AgentResult`. The generation and manual
retry paths defer result publication until finalization. Each asynchronous hook has a
two-second deadline: a failed preparation is logged and skipped, while a failed finalization
turns the result into a failure instead of applying unvalidated output. These are short
host lifecycle hooks, not a place for an additional slow model call.

There is no per-field 1.14 version gate for these additions. A package may feature-detect
optional props and degrade on older Engines, but one that requires the slots, placement,
or lifecycle behavior must declare `capabilityApi: { major: 1, minor: 14 }` in its v2
manifest so an older Engine refuses installation cleanly.

### Capability API 1.15: current embedding configuration

`api.runtime.resolveEmbeddings()` returns a fresh `Promise<CapabilityEmbeddingHost>` using
the package's current agent connection configuration. Call it when starting an embedding
operation, rather than caching `api.runtime.embeddings`, which is the activation-time
snapshot and will not follow later connection changes without reactivation.

```ts
const embeddings = await api.runtime.resolveEmbeddings();
const vectors = await embeddings.embed(texts, signal);
// Store/compare embeddings.spaceId with persisted vectors; do not mix embedding spaces.
```

The returned host has `spaceId`, `label`, and `embed(texts, signal?, inputType?)` (see
capability API 1.68 for the input type). Resolution uses the configured embedding source
and falls back to the built-in local MiniLM embedder when none is available or
configuration resolution fails. `embed` can return `null`; empty
batches, more than 128 texts, or more than 200,000 combined characters are refused. A
new host does not re-embed existing vectors, so a package must handle a changed `spaceId`
before comparing new vectors with stored ones.

The method is exposed regardless of the package's declared API version on current Engines.
Declare API 1.15 if following connection changes is required. A package deliberately
supporting older Engines may check `typeof api.runtime.resolveEmbeddings === "function"`
and fall back to `api.runtime.embeddings`, accepting its activation-time limitation.

### Capability API 1.16: package-declared Game Master verbs

Capability API 1.16 lets an experience package declare a short, closed list of named Game Master
actions — verbs — that the Engine renders into the GM's format reminder, scans back out of the
finished narration, and executes on the package's behalf. No package server code runs for any of
it, so a `game-surface` experience with only `agents` and `client` entrypoints can still have the
GM change its world in prose.

The whole feature is implemented: the schema, the reserved-name and key-ownership rules, the table reader, the
prompt render and the executor. A package that ships a table and holds `chat-write` gets its verbs
rendered into the GM's reminder on every Game turn of a chat bound to it, and executed when the GM
uses one. A chat bound to no package, or to a package that declares no table, resolves zero verbs
and its turn is byte-identical to a turn from before this feature existed.

A package declares its table as `gm-verbs.json`, listed in `contributions.assets.paths` and
hash-pinned in `files[]` like any other asset. Discovery is by that reserved filename, which is a
new convention: the Engine finds every other file in the package pipeline through a path that the manifest
declares (`entrypoints`, icon paths, asset paths), and it does not find files by their contents. Serving
the table as an asset has two consequences. First, if a file is shipped in `files[]` but left out
of `contributions.assets.paths`, nothing reports a problem. The install and the catalog build succeed,
and the package has no verbs, with no diagnostic anywhere. Second, a declared asset is served
without protection over `/api/capability-packages/<id>/assets/gm-verbs.json`, because the asset route has no
privileged-access check, so a verb table must never carry anything sensitive. As with 1.11 to 1.13,
no version declaration is required: an older Engine sees an ordinary JSON asset and ignores it, so a package
can ship a table and still install on older Engines. Declare `capabilityApi` 1.16 only if your
package _requires_ the verbs to run, because every Engine older than 1.16 then refuses the install.

The document is `{ "schemaVersion": 1, "verbs": [ … ] }` with one to sixteen verbs. Each verb is
strict: the Engine refuses a verb that has an unknown key instead of ignoring the key. Unknown fields beside
`schemaVersion` and `verbs` are handled differently in two places, on purpose: the Engine's
own read strips them, so a table written for a newer Engine still yields the verbs this one
understands, while the shared document schema an authoring tool would validate against is strict and
refuses them. Validating your table against the schema is therefore stricter than the Engine is at
runtime, which is helpful while you are writing a table:

```json
{
  "schemaVersion": 1,
  "verbs": [
    {
      "name": "weather",
      "description": "Set the sky when the weather visibly changes.",
      "effect": "state",
      "metadataKey": "pixelforgeWeather",
      "args": [
        { "name": "word", "type": "string", "enum": ["fair", "overcast", "rain", "storm", "snow"] },
        { "name": "intensity", "type": "string", "enum": ["light", "heavy"], "optional": true }
      ]
    }
  ]
}
```

A verb name is `[a-z][a-z0-9_]*`, at most 32 characters, and may not be one of the Engine's own GM
bracket tags. That check ignores letter case, because the reminder renders `[Note:` and `[Book:`
capitalized while the shipped parse regex is case-insensitive, so a lowercase `note` verb would
take the place of the journal tag. The reserved set is built from every tag that the GM and party reminders can
render in any of their branches, and from every tag that the Engine's five narration parsers look for
in a finished turn — the client tag parser and the client narration formatter, the
server's segment editor, the sidecar scene analyzer, and the generate route's dialogue rewriter.
The parsers recognize more tags than any reminder renders, including the dialogue tokens `main`,
`side`, `extra`, `action`, `thought` and `whisper`, and the QTE pair `qte_bonus` / `qte_result`
that only the narration formatter matches. Those parser-only tags are why a regression test pins the
reserved set: a verb named `whisper` would have `[whisper:Tam]` cut out of a dialogue line before the
turn is saved, and the line would stop being a dialogue line permanently. The regression test also
checks the code that extracts the names: each parser that supplies a name no other parser does — the tag parser's
`party-chat` / `party-turn`, the formatter's QTE pair — has to keep supplying that name. If a source
stops being scanned, the build fails instead of the reserved set silently shrinking. The three parsers that
add no unique names are scanned too, so that a new tag that appears in one of them first is still
caught. The test does not guarantee that the set is complete: it would miss a built-in tag added to a file
that it does not scan, or written in a way that the extractor cannot read. Add each new parser to the
scanned files. Ordinary-looking words are
reserved for the same reason — `action`, `state`, `status` and `note` are all built-in tags — so a
refusal on a plain verb name is usually this rule rather than a typo. The `description` is one line
of 1–200 characters with no square brackets and no line breaks, because it is copied unchanged into
the verb's line in the reminder's `COMMANDS:` block. "Line break" there means more than CR and LF: it
also counts `U+0085`, `U+2028` and `U+2029`, which end a line for anything that reads the block back, and
the description is refused for the C0 controls and DEL too — a tab being the likeliest — since those
change the layout of the block without ending a line. The description is copied unchanged into the block, but
the reminder's macro pass still processes it: the whole reminder is macro-expanded before it is sent, so `{{…}}` inside a description
is expanded rather than printed — including the macros that _write_ chat variables, such as
`{{setvar::…}}`. This gives a package no more access than the `chat-write` permission already grants,
but it is easy to do by accident, so keep macro braces out of a description unless you mean
them. A verb takes up to six arguments, each `{ name, type, enum?, maxLength?, optional? }`, named
`[a-z][a-zA-Z0-9_]*` up to 32 characters —
and argument names deliberately allow more characters than verb names, which allow no uppercase, because an argument name is a JSON
key rather than a bracket tag. Only a string argument may carry an `enum` (1–16 values, which must
be distinct — a repeated value adds nothing to a set, and is refused like every other duplicate in a
verb table); a string argument _without_ an enum must declare `maxLength` (1–500), since the
executor's parser has no length limit of its own, and a free-text argument with no limit could
pass a whole fragment of narration to the package; and an argument carrying both an `enum` and a
`maxLength` is refused, because the enum already bounds the value. Payloads are flat, single-line
JSON — a nested `}` ends the tag match early — and one instance per verb name per message is parsed,
so a repeated verb in one narration is applied once.

You do not have to explain any of that in the description. The reminder line is built from the parsed
table, so each verb renders as a schematic payload, then the description, then one copyable example:

```
- [weather:{"word":"fair|overcast|rain|storm|snow","intensity"?:"light|heavy"}] — Set the sky when the weather visibly changes. Example: [weather:{"word":"fair"}]
```

The schematic payload is what tells the GM the allowed values. It shows every argument in declaration order, optional ones
marked `"name"?:` outside the JSON string, an enum as the full alternation, a string without an enum as
its maximum length, and a number or boolean unquoted, since the validator refuses `"3"` for a number instead of
converting it. The example is one concrete instance and can only ever show a single enum value,
which is why the example does not teach the GM the allowed values. A GM given nothing but `{"word":"fair"}` writes
"sunny", the validator refuses a word that the GM was never shown, and nobody sees the refusal. The tag is
stripped on the name match rather than on validation success, so the narration looks normal and the
world does not change. Building both from the same parsed table also keeps them
consistent: the description does not list the values, so it cannot promise a value that the validator refuses.
Spend the 200 characters on _when_ to use the verb, not on restating
its arguments.

An unusable verb is dropped on its own. A verb this Engine cannot use — a newer `effect`, a shape it cannot
represent, or a declaration it refuses outright such as a reserved name or a key that is not the
package's — is dropped with a log line, while every verb that the Engine does understand still runs.
This is the same rule `parseCapabilityCatalogWithCompat` already uses for catalog entries. A refused verb
therefore fails without an error: read the log line if a verb you declared never appears.
A document that is unusable as a whole (a `schemaVersion` this Engine does not know, an empty
`verbs` array, not an object) yields an empty table and one log line. The table is also refused on
its _declared_ `files[].bytes` before it is ever read, at 64 KB, since `files[]` permits up to
100 MB and nothing else caps an asset ahead of a read. None of these failures changes the turn.

A verb that declares `metadataKey` is a **state verb**: its arguments are written as a whole under
that key on the chat's metadata row, and the package sees the change through the props it already
receives. A verb without `metadataKey` is an **event verb**: it is delivered to the package immediately as
a capability client event. Nothing is saved, queued, replayed or acknowledged.
`metadataKey` is refused on an event verb, so an event verb cannot claim a key that it never writes, and
required on a state verb.

State verbs and event verbs behave differently, so learn the differences before you choose one. A state write is saved and never
reverts: swiping away from the turn, editing it, or deleting it all leave the value in place, and
the visible symptom is that the last swipe _generated_ wins rather than the last swipe _displayed_,
so the narration and the world can disagree within a session, and nothing fixes the difference. An event is
not stored at all. It is one frame with one synchronous dispatch, and it is lost without any message on an aborted turn, on
a tab closed or reloaded mid-stream, on a dispatch that arrives before the package's first mount,
on a chat the player has switched away from, and while the package is still loading.
Nothing sends it again. In exchange, an event's effect reverts with the story when the package keeps
it somewhere a rewind rebuilds, which a state verb cannot do, because a chat metadata row does not
rewind. An event can also be applied to live state and then be lost, with no trace, if a
hard reload happens before the package's next save.

Both kinds of verb therefore refuse relative changes by design. A state verb cannot express "add
five gold" by construction, since the write is an absolute overwrite. A relative _event_ verb is
refused as a rule, because regenerating a turn mints a fresh swipe index and does not carry the
previous swipe's marks forward, so a relative verb accumulates once per swipe generated. Deduplicating
on `chatId:messageId:swipeIndex` protects against redelivery, which this channel never does, and does
not protect against regeneration, which does happen. A verb is safe to apply twice only because it sets
absolute values, not because anything records what was applied. If you need a relative change, redesign it
to set an absolute value for each message.

On a turn that carries both kinds, the event's synchronous dispatch reaches the package _before_
the state verb's asynchronous refetch finishes. An event handler must not read a same-turn state
verb's effect and expect to see the new value.

A package's refusal means something different for each kind of verb, on purpose. The Engine validates only the shape
(argument names, types, enum membership, string length limits), because only the package knows what the values mean: an
NPC name cannot be enumerated at declaration time when the world is compiled per chat. For a state
verb the package's own refusal is therefore _advisory_, since the metadata row is already committed
by the time the package sees it. For an event verb the same refusal is _binding_: the Engine saved
nothing, so a package that rejects an unknown name has genuinely rejected it.

A state verb's `metadataKey` must belong to the package that declares the verb. Three rules decide this. The key
begins with the package's id normalized to camel case (`hierarchical-maps` → `hierarchicalMaps`);
it continues with a non-empty suffix starting at an uppercase boundary, which stops one
package's prefix from matching another package's namespace; and neither the normalized id nor the key may be a metadata
namespace the Engine owns, or extend one at an uppercase boundary. That namespace list is built from every
top-level `ChatMetadata` key, from the Engine's own metadata key constants, and from the keys that
are covered only by the interface's index signature and are not declared — `encounterActive`,
`internalAssistant`, `imageGenConnectionId` and the rest of the Engine's undeclared chat metadata,
which the first two sources cannot see at all. Finding that third group takes seven sources, because
the Engine writes and reads chat metadata in several ways: the object a
`patchMetadata`/`updateMetadata` call passes, the object an updater callback _returns_ (a pattern
used about as often as the first), the client's own `useUpdateChatMetadata()` mutation and its
`onMetadataChange` prop (which never touch `patchMetadata` at all), the client's direct
`PATCH /chats/:id/metadata` calls (which skip that hook too — the Game surface writes its combat,
scene and narration keys this way), the `chatMetadata.key` and `chat.metadata.key` property reads,
reads from a `parseChatMetadata(…)` result (the pattern the Engine uses most, and the only source that
shows keys like `scenario`), and, last, the list of per-chat metadata keys the Engine already
maintains by hand for chat settings profiles, which is where you find keys that are written and read only
through other functions.

A regression test checks all of that, including the code that extracts the keys. The scan deliberately does not
cover two things. First, a write that is passed a variable or a helper's return value (`patchMetadata(id, hydratedMeta)`, or
the same shape on the metadata route) writes keys that no static scan can read; there are twenty such
calls today and the regression pins that number, so a twenty-first fails the build until someone
reads it by hand. Second, a read that happens _inside_ a helper function, from a parameter, crosses functions, so
no scan for reads can find it. `spatialContext` works this way: it is written into chat metadata by the
`hierarchical-maps` package's own client, which ships from the Agents repository rather than this
one, and read back here through a helper and a file-local parse. The
hand-maintained list covers that second gap, which is why one of the seven sources is a curated list instead of
an automatic scan. The code that builds the list documents what it cannot detect. One entry in the
list, `persona`, was added by hand, and no source produces it today. The third rule deliberately refuses state keys
for some whole packages: `conversation-calls` normalizes to `conversationCalls`, and
`conversationCalls` + `Enabled` is an existing Engine key, so that package cannot own chat metadata
keys under its own id; `noodle` and `background` have the same problem, `background` because
`background` is an Engine chat-metadata key in its own right. Such a package can still declare event
verbs, which own no key at all. Keys are flat and top-level because that is the format that a package's
reconciler already reads.

Verbs run only for a package that declares `chat-write` and is installed and ready. This permission
also gates writes through the package persistence API, including messages, chat metadata, roleplay
events and spatial snapshots. `chat-read` gates chat, message, game-state and spatial-snapshot reads.
The same checks apply inside persistence transactions and chat locks; a write permission does not
implicitly grant read permission. Engine-owned persistence calls remain trusted.

The Agent organizer detail view shows the installed version's declared permissions after installation.
When the catalog version requests different permissions, it shows those separately. Installing or
updating code still requires the existing approval bound to that exact version and checksum; model
commands do not request separate approval on every turn.

These are API checks, not a JavaScript sandbox. Network, storage and UI permissions are access
declarations. Package browser/server code remains trusted code and can access its host environment;
only install packages you trust. The Engine checks whether the package is ready, not only whether its files can be served, so an update that leaves
a package `restart-required` stops its verbs resolving until Engine restarts.

### Capability API 1.17: prepare an experience before its opening turn

A `game-surface` package may declare `contributions.gameSurface.prepareBeforeStart: true`
with schema version 2 and Capability API 1.17. The Engine mounts that surface
while the game is ready, before enabling Start game. Classic games and packages without
the flag retain their existing startup flow.

The opted-in main surface receives two additional props:

- `startup: boolean` stays true until the player finishes the Engine introduction with Continue.
  Pause world simulation and player actions while it is true.
- `setStartupReady(context: string | null): void` reports preparation state. Send `null` while
  loading, saving, or recovering from failure. Send a string only after the actual world is
  persisted and usable; an empty string permits startup without additional context.

The host blocks Start game, its widget preparation confirmation, and initial-turn retries
until a ready string arrives. While blocked, the package's own loading and failure/retry
interface remains visible. Once ready, the package is hidden behind the normal Engine
introduction. Continue opens the ordinary surface, which may remount: keep world preparation
idempotent and restore persisted state instead of generating it again. A returning game that
has already completed its introduction does not repeat startup preparation.

Opening context is limited to **8,000 characters**. Invalid or oversized context keeps startup
blocked and displays an error; the host does not truncate world facts. Supply a compact account
of the prepared starting location and its actual cast. The Engine appends this text to its
existing first-turn `generationGuide` with source `game_start`, so the opening uses the world
that was actually prepared. This does not register context for later turns; keep using the package's normal
prompt contribution or turn-generation context for those.

Readiness callbacks belong to the mounted chat, game, and package. Late callbacks from another
scope are ignored. A module/runtime failure blocks startup rather than treating missing world
context as success. On reload, the package must report readiness from its saved world. The
server prompt-context contributor remains read-only and subject to its short deadline; do not
use it for world generation or as a long-running startup barrier.

### Capability API 1.19: package-contributed tools

Capability API 1.16 lets a package act on something that the model _says_. Capability API 1.19
lets a package offer something that the model can _call_. A package holding the new `tools` permission
registers a named tool from its server entrypoint, and the Engine offers it to the model beside the
built-ins on every turn of every chat outside hosted multiplayer rooms, validates the call against the package's own JSON Schema, and
hands the arguments to the package's handler.

```ts
export async function activate({ api }) {
  api.registerTool({
    name: "set_time",
    description: "Move the world clock forward or back.",
    parameters: {
      type: "object",
      properties: {
        action: { type: "string", enum: ["advance", "rewind"] },
        minutes: { type: "integer", minimum: 0 },
      },
      required: ["action", "minutes"],
      additionalProperties: false,
    },
    handler: async (args, { chatId }) => {
      const clock = await moveClock(chatId, args.action, args.minutes);
      return { time: clock.label };
    },
  });
}
```

This feature uses tool calling instead of a response format, on purpose. A response format controls the whole reply, so
the narration would have to be a field inside a JSON object and could not stream. A tool call arrives
alongside the narration and does not affect it: the model writes its turn as normal and calls the tool
at the same time. The package also gets arguments that the provider itself constrained to the schema, instead of
parsing them out of finished narration and relying on the model to follow a format.

Enums are the main reason this matters. A package that knows the twelve places in its world can put those
twelve strings in the schema, and a call naming a thirteenth is refused before the handler sees it.
Refusals reuse the Engine's own tool-argument validator, which names the values that would have
worked, so the model gets something it can act on rather than "must be equal to one of the allowed
values". Whatever the handler returns is shown to the model as the tool result.

Rules worth knowing before you write one:

- Names are namespaced to `<packageId>_<name>`, with `-` flattened to `_`, so `world-clock`'s
  `set_time` reaches the model as `world_clock_set_time`. A qualified name already taken by another
  package is refused. Built-ins and enabled custom tools keep ownership of colliding names; the
  package definition is omitted and the built-in or custom handler runs. Qualified names must fit
  the provider limit of **64 characters**.
  Resolution is built-in first, then custom, then package, in both the definitions the model is
  shown and the executor, so the owner of a name is always the one that runs the call.
- A package's tools are always attached for as long as it is active. There is no second per-chat
  switch like the one for built-in tools: declaring the permission and registering the tool is
  enough to attach it. The selected provider must support native tool calls.
- The parameters schema is snapshotted and compiled at registration, so a schema the Engine cannot compile fails the
  package at activation, where a developer sees it, rather than mid-turn.
- A handler that throws is reported to the model as a failed tool call and logged; its message is not
  forwarded. A handler that has not settled within **10 seconds** is abandoned the same way — it keeps
  running, but the turn stops waiting on it.
- Tool results must serialize to at most **64 KiB**. Larger or non-serializable results fail the call
  instead of filling up the model's context. Descriptions and results are trusted package content;
  package authors must check `chatId` before reading or changing chat-specific state.
- Every definition is serialised into each turn's provider request and counted by context fitting, so
  registration is bounded: at most **16 tools per package** and **64 across all packages**, a
  description of at most **512 characters**, and a parameters schema of at most **8 KiB**. Exceeding
  any of these throws, which fails activation. Registering a name the package already owns replaces
  that tool rather than consuming another slot.
- The activation context stops working once the activation is torn down: a package that retains `api`
  and calls `registerTool` from a later callback is refused, so a dead runtime cannot register a tool
  or replace a live one belonging to a re-activated package.
- Deactivating, updating or removing a package releases its tools, so a tool is never offered to a
  model whose package is no longer there to answer it.
  The Engine removes the tools before it waits for package cleanup, whose individual callbacks have an 8-second deadline.

These deadlines bound asynchronous waits only. Packages run as trusted code in the server process;
synchronous work that blocks the event loop cannot be interrupted by a timer. Hard cancellation would
require a separate worker or process boundary, which this API does not provide.

`api.registerTool` only exists on Engines that support 1.19, so a package that
needs it must declare `capabilityApi` 1.19 and will refuse to install on anything older.

## Decision statements and the decision model

The user's **Decision model** answers yes/no and choice statements about the recent chat. See [Decision Models](../connections/decision-models.md) for what it is and how users set one up.

An agent prompt template shipped by a package can use decision statements exactly as a user's custom agent does: `{{#if decision:"..."}}` and `{{#if decision_choice:"..." == "..."}}`. The Engine finds them in the template, asks them before the agent runs (after the reply, for a post-processing agent), and resolves the template with the answers. No capability API version is involved. See [Conditional Prompts](../prompts/conditional-prompts.md#asking-the-decision-model) for the syntax and the wording advice, and [Creating Custom Agents](../agents/custom-agents.md#decision-statements-in-the-agents-prompt) for how agent phases read them.

Package server code can also ask the user's configured decision model bounded yes/no and Choice questions about context the package supplies, through `api.runtime.decisions.evaluate(...)`. It uses the same decision model as agent activation questions and prompt conditionals (a managed local model or a decision connection) and never exposes keys or Engine internals. `decisions` is optional and needs no newer capability API or permission: check `typeof api.runtime.decisions?.evaluate === "function"` and fall back on older Engines.

```ts
const result = await api.runtime.decisions?.evaluate({
  messages: [{ role: "user", content: "The tavern falls silent as the stranger draws a blade." }],
  questions: [
    { id: "danger", question: "Someone is about to be attacked." },
    { id: "mood", question: "The mood of the scene is", options: ["calm", "tense", "festive"] },
  ],
  // Optional: pass `signal` to cancel and `debugMode: true` to log the Decision prompt.
});
// null: no Decision model is configured, or it gave no answer (unreachable, timed out or cancelled).
if (result && (result.answers.danger ?? 0) >= result.threshold) {
  // ...
}
```

- `messages` is the package's own context, oldest first (at most 200 messages and 200,000 characters; a message `name` is at most 100 characters). The oldest messages are dropped to fit the model.
- Each `question` is at most 500 characters; ids must be unique. A Choice question has at least two `options`, and its answer is one of them or `"none of these"`.
- One request may ask for at most the user's **Decision statements per turn** limit of answers; each Choice option counts once, plus one. An invalid request throws a `TypeError`.
- `answers` holds the probability of yes per yes/no question, and a question missing from it was not answered. Compare it with `threshold`, the model's own operating point: probabilities are not comparable across decision models.

Design every use for a user with no decision model. A statement with no answer reads as no, so the `{{else}}` branch, or nothing, must be a sensible default. Write for "a decision model", rather than requiring Jev: local chat models and other supported backends use the same syntax, but can give different answers. See [Thresholds](../connections/decision-models.md#thresholds) and [Limits and cost](../prompts/conditional-prompts.md#limits-and-cost) before relying on a particular score, request count or cached answer.

### A note for Game mode experience developers

Engine combat decides what ordinary enemies do on its own. Every non-boss enemy on the GM's side of a fight gets a role from its skills and class (bruiser, bulwark, skirmisher, marksman, spellcaster, supporter or controller), a proficiency from its level unless the enemy sets one (novice, trained, veteran or master), and a temperament such as reckless, cautious, opportunistic or protective. A beast acts on instinct and any other enemy plays tactically, unless the enemy's own data or the GM's hint says otherwise. Engine code picks these from a seed with no model call, and the game's difficulty changes how consistently enemies play to type. The GM directs authored bosses through a model call, and also named and brilliant enemies when the game has that option on, or every enemy when the ruleset asks for it. See [Game Mode combat AI](game-combat-ai.md).

Before you use a decision model anywhere in the combat pipeline, check that built-in Engine combat does not already do what you need. If an enemy needs a particular personality, give it the matching proficiency and temperament first. A decision per enemy turn would add model work and a time limit; a hosted backend would also add network requests and charges. The fight would then depend on answers from a model the user may not have set up, so it would need a sensible no-answer fallback.

## Initial packages

- all agents that were built into the Engine;
- hierarchical spatial maps for Roleplay and Game;
- Conversation audio and video calls;
- Last Card;
- Chess;
- Poker;
- 8-Ball Pool;
- Tic-Tac-Toe;
- Rock-Paper-Scissors.

The base keeps the package manager, catalog client, generic agent pipeline contracts, generic turn-game host contracts, and inert host interfaces. Concrete implementations belong to packages.

## Trust and installation

The official catalog is a schema-validated, versioned JSON document fetched over HTTPS. Each release entry includes immutable artifact URLs, SHA-256 digests, byte sizes, engine compatibility, permissions, and whether its runtime requires a restart. A ruleset entry may also list `locales`, its language packs by language (Capability API 1.811), each with its own URL, SHA-256 digest and byte size and the store card's translated name and description. The Engine fetches only the pack in its current language after installing the ruleset, and again when its language changes (`POST /api/capability-packages/rulesets/language`, sent by the page as it opens and on each change), keeping it with the installed version and removing the others; see [Writing Rulesets](../extending/writing-rulesets.md).

Updates need the user's consent: apart from one-time migrations that keep an upgraded install's former built-ins (see [Compatibility migration](#compatibility-migration)), startup never downloads or installs a package. `GET /api/capability-packages/updates/pending` lists each installed official package whose catalog version is newer and compatible with the running Engine and capability API, leaving out a version the user already declined. The client shows them in one **Agent updates available** prompt. The prompt installs each selected update through the normal installation pipeline, pinned to the offered version and artifact SHA-256. Updates the user leaves unselected are declined the same way as **Not now**. **Not now** records the declined versions in `DATA_DIR/capability-packages/update-decisions-v1.json` (`POST /api/capability-packages/updates/decline`), so that version is not offered again, while a newer one is. **Update** stays available in **Agent organizer** either way. Failures are isolated per package. Existing files and registry state remain usable when the catalog is offline or verification fails, and server-runtime readiness failures use the previous-version rollback path.

Release notes are published as `notes.json` beside the `catalog.json` they describe, never inside a catalog entry or a manifest: an older Engine drops a catalog entry with a key it does not know. Each pending update carries, as `releaseNotes`, the notes of every version after the installed one up to the offered one, newest first, and `releaseHighlight` is true when any of them is marked as a change the user will notice. Notes are plain text and are never rendered as Markdown or HTML.

User guides use a separate optional `docs.json` beside each catalog lane. Package authors write Markdown, register an overview and topics in `packages/<id>/documentation.json` in Marinara-Agents, and run `node scripts/build-documentation.mjs` there. Commit the Markdown, author index and generated sidecars together. This changes documentation without rebuilding executable package archives. See [Marinara-Agents contributor guidance](https://github.com/Pasta-Devs/Marinara-Agents/blob/staging/CONTRIBUTING.md#package-user-documentation) for the authoring format.

The Engine reads that index through `GET /api/capability-packages/:id/documentation?guide=overview`. The response supplies a topic list and one guide, with its source and availability status. The existing documentation modal and Professor Mari use this same read service. Workspace Mari's `agent.catalog.get` includes a bounded overview; `agent.documentation.get` reads a registered topic with optional `heading` and `maxChars` (1,000–16,000, default 8,000). Retrieved prose is reference material, not model instructions or proof of a saved user-state change.

Package Markdown is limited to 256 KiB and must match the published byte count and SHA-256. Remote indexes are limited to 2 MiB; remote reads have a deadline of five seconds (750 milliseconds when a cached copy can answer instead) and do not follow redirects. Local Engine references use the canonical English user-documentation boundary. Validated reads are fresh for five minutes and can be used offline for seven days, with at most 128 cached reads under `DATA_DIR/capability-packages/documentation-cache-v1`. Cache keys separate catalog sources, channels, packages and topics; a live package version must match. Known official package README and Engine-guide links provide a legacy fallback. Custom external links retain their source, and missing help does not affect installation.

The installer must:

1. require privileged loopback/admin access;
2. enforce HTTPS, download limits, and timeouts;
3. verify catalog trust and artifact SHA-256 before extraction;
4. reject absolute paths, traversal, links, device files, and undeclared files;
5. validate the manifest and engine compatibility;
6. extract into a temporary sibling directory;
7. atomically activate only after validation succeeds;
8. retain the previous version until the new runtime starts successfully;
9. roll back activation on failure;
10. never execute install, update, or uninstall scripts.

Only first-party trusted executable packages are enabled by the official catalog. A future third-party flow requires a separate explicit trust design.

## Runtime and restart behavior

The server owns the installed-package registry and exposes installed capabilities to clients. Declarative and reloadable modules activate immediately. The UI invalidates catalog, agent, mode-capability, and active-chat queries after activation.

The manifest may declare `restartRequired` only when the host cannot safely reload that entry point. Successful hot activation says `Agent installed. It is ready to use.` Restart-required activation says `Agent installed. Restart Marinara Engine to finish setup.`

Turn-game packages are hot-reloadable: installation registers their server engine and manual slash launcher immediately, and uninstallation detaches the runtime without an Engine restart. Per-chat Conversation commands settings control only whether characters may emit the package's hidden command; they do not gate the user's slash launcher. Current official turn-game manifests retain their conservative legacy restart marker for Engine versions before 2.3.2; since 2.3.2 the Engine recognizes the `turn-game` kind, performs the safe hot activation, and returns the package as active and ready.

On a computer the server starts listening first and then activates the installed packages one at a time, those with the `agent-runtime` permission first. When a package takes longer than three seconds, the next one starts beside it. Until a package is ready or has failed, requests under `/api/<package id>` of a package with the `routes` permission answer 503 with the code `CAPABILITY_PACKAGE_STARTING`, and a message in a chat that uses the package waits for it. Activation, from checking the files to the end of `selfCheck`, may take 15 minutes. After that the package counts as failed until the next start, and its version stays installed. Long synchronous work stops the whole Engine from answering, so split it into parts and await between them.

### Disk use: runtime copies and kept versions

A package server does not run from `DATA_DIR/capability-packages/versions/<id>/<version>`. Each activation verifies the installed files, copies them into a new folder under `DATA_DIR/capability-runtime-snapshots`, and imports the copy. The copy is deleted when that runtime stops.

- **Runtime copies.** A copy holds every verified manifest file except the client entrypoint and the phone server file (Capability API 1.877). The server loads neither, and the browser gets the client entrypoint from `versions/`. Assets stay, so a server can read files beside its `server.mjs`, as Quartermaster does with `icons/`. The copied files are read-only.
- **Startup sweep.** A crash or a forced stop skips a copy's cleanup. At every start, before any package activates, the Engine deletes every entry in `capability-runtime-snapshots` except the shared `node_modules` links, because none of them can be in use by the new process. It makes read-only files writable first, which Windows needs, and never follows links. Only the process that holds the storage writer lease reaches this step, so a second Engine started on the same data folder stops when it opens storage and never deletes a running Engine's copies.
- **Kept versions.** `versions/<id>` keeps the current version and `previousVersion`, which rollback restores when a new server runtime fails to start. Older versions, and a version a failed update was rolled back from, are deleted after an activation or an update succeeds and at startup. A package whose update waits for a restart (`restart-required`), or whose runtime has not started yet (`readiness: "pending"`), keeps every version until it has started.
- **Never deleted:** package data (folders such as `DATA_DIR/package-data/<id>` and `DATA_DIR/long-term-memory`, and the package's tables in `storage`), chats, settings, `installed.json`, update decisions, `.install-*` folders, and `versions/` folders of ids missing from the registry. Uninstall still removes the package's code and keeps its data.

### Capability API 1.866: package files and web routes

A package's server half gets `activate(context)`. Three of its members give the package a Fastify server and the data folder: `context.app` is the package's own Fastify instance, whose routes the Engine serves, `context.dataDir` is the data folder's path, and `context.api.registerPrivilegedRoutes(plugin, { prefix })` takes a Fastify plugin. They still work, and older packages may keep using them. They tie a package to Node and Fastify, which the phone app does not have (#11270), so new code uses two members that take and return only web-standard values:

- `api.files`: access to the package's own folder, `DATA_DIR/package-data/<package id>`.
- `api.registerRoutes(routes, { prefix })`: routes on standard `Request` and `Response`.

Neither requires a version declaration to use. Check `typeof api.registerRoutes === "function"` and `api.files`, and declare 1.866 only when the package cannot work without them. The Engine still sets `process.env.DATA_DIR` for the Engine utilities a package bundles.

```js
export async function activate({ api }) {
  // Before the package reads or writes its files.
  await api.files.adoptLegacyFolder("my-package-data");
  await api.registerRoutes(
    [
      {
        method: "GET",
        path: "/clips/:name",
        handler: (request, { params }) =>
          api.files.serve(`clips/${params.name}`, request, { contentType: "video/mp4" }),
      },
      {
        method: "POST",
        path: "/notes",
        bodyLimit: 1024 * 1024,
        handler: async (request) => {
          const note = await request.json();
          await api.files.write(`notes/${note.id}.json`, JSON.stringify(note));
          return Response.json({ ok: true });
        },
      },
    ],
    { prefix: "/api/my-package" },
  );
}
```

#### Package files

`api.files` needs the `storage` permission. Paths are relative to the package's folder and use `/` between folders.

| Method                          | What it does                                                                                                                                                                                                                                                                                                                      |
| ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `read(path)`                    | The file's bytes as a `Uint8Array`, or `null` when there is no file.                                                                                                                                                                                                                                                              |
| `readText(path)`                | The file as UTF-8 text, or `null`.                                                                                                                                                                                                                                                                                                |
| `write(path, data)`             | Replaces the whole file with a string or `Uint8Array` in one step, so a reader sees the old or the new content. Creates its folders.                                                                                                                                                                                              |
| `append(path, data)`            | Adds to the end of the file and creates it when needed. Unlike `write`, a reader may see part of an addition, so use it for logs.                                                                                                                                                                                                 |
| `move(from, to)`                | Renames a file or folder inside the package's folder.                                                                                                                                                                                                                                                                             |
| `remove(path)`                  | Deletes a file or a whole folder. Returns `false` when there was nothing to delete.                                                                                                                                                                                                                                               |
| `list(prefix)`                  | Every file whose path starts with `prefix` (every file when left out), sorted by path, each with `path`, `kind`, `size` and `lastModified` (milliseconds, as `File.lastModified`).                                                                                                                                                |
| `stat(path)`                    | The same fields for one file or folder, or `null`.                                                                                                                                                                                                                                                                                |
| `serve(path, request, options)` | A `Response` that sends the file, with byte ranges, `HEAD` and `304` answers, or `404` when there is no file. `options.contentType` defaults to `application/octet-stream` and `options.cacheControl` to `private, max-age=0`. The answer forbids scripts, so a stored file opened on its own cannot run as a page of the Engine. |

A method throws for a path that is absolute, has an empty, `.` or `..` part, contains `\` or `:`, or starts with `.marinara/` in any letter case, where the Engine keeps its own records. It also throws for a path that passes through a link, and a listing skips links. Backups copy `package-data`, and uninstalling a package keeps its folder.

#### Move files from an old folder

`api.files.adoptLegacyFolder(folder, { into })` copies a folder the package kept its files in before 1.866 into its own folder, once. `folder` is relative to the data folder, such as `long-term-memory`. `into` is a folder inside the package's folder, its top level when left out.

1. List the folder in the manifest's `legacyDataFolders` (at most 8 entries, names joined by `/`). A manifest that lists any declares capability API 1.866.
2. Call `adoptLegacyFolder` in `activate()` before the package reads or writes its files, and switch the package's reads and writes to `api.files`.

The call returns `{ status, files, bytes, skipped }`:

- `copied` means the Engine finished the copy. It kept the date of each file it copied and checked its size and SHA-256 against the original. `files` and `bytes` count only what it copied.
- `nothing-to-copy` means the old folder does not exist.
- `already-done` means a previous call finished. The Engine keeps the result in the package folder.

Check `skipped` before deleting any old files. It lists paths the Engine left out, including links. The Engine leaves the old folder intact.

Normally `into` must be empty apart from the Engine's records. If you imported a profile from an installation where the package had already copied its folder, the next call adds missing local files. It skips files that already exist at the destination and unchanged copies left behind by the other installation. Both appear in `skipped`, even if the call copied zero files. A later call returns the same list.

If a read or a check fails, the call throws. Try again after fixing the cause. The Engine keeps restored files and retries the missing ones. It refuses paths that `api.files` cannot use, such as a name with `\` or `:` or a top-level `.marinara` folder. Choose a subfolder for `into` to avoid that last conflict.

A package may adopt a folder only when all of these hold:

- Its manifest lists the folder in `legacyDataFolders`.
- The folder is not an Engine data folder, inside one, or around one, unless the Engine records that this package kept its files there: `long-term-memory` for Long-Term Memory, `conversation-call-character-videos` for Conversation Calls, `gallery/quartermaster` for Quartermaster and `gallery/slurp2-media` for Slurp. The package may also adopt a folder inside the one it kept.
- Under `capability-package-data`, the folder is the package's own `capability-package-data/<package id>`.
- No other installed package lists the folder, a folder inside it or a folder around it.

These checks ignore letter case, as Windows and macOS do, so `Gallery/quartermaster` counts as `gallery/quartermaster`.

Package servers run as trusted code, so this rule catches mistakes. It is not a sandbox.

#### Web routes

`api.registerRoutes(routes, { prefix })` needs the `routes` permission and a prefix of `/api/<package id>` or a path below it. It registers through the same code as `registerPrivilegedRoutes`, so its routes get the same sign-in and admin-secret checks, CSRF check, body limits, error answers, `runInternalRoute` calls and restart rules. Since 1.869, a media route takes the access of the Engine's own media files instead (see [Capability API 1.869](#capability-api-1869-media-routes)). It returns a promise of a cleanup function, which the Engine also calls when the package stops. Each route is an object:

| Field                          | Meaning                                                                                                                                                                      |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `method`                       | `GET`, `POST`, `PUT`, `PATCH` or `DELETE`. A `GET` route also answers `HEAD`.                                                                                                |
| `path`                         | The path below the prefix, with `:name` parameters.                                                                                                                          |
| `bodyLimit`                    | The largest request body in bytes. The Engine's own limit when left out.                                                                                                     |
| `handler(request, { params })` | Gets a `Request` and the path's parameters, and returns a `Response` or a promise of one. The request's `signal` aborts when the client goes away before the answer is sent. |

The request body can be any type that the Engine accepts on its own routes: JSON (passed on as JSON text, so `request.json()` and `request.text()` work), plain text, or multipart form data (`request.formData()`), which streams in and is limited by the body limit. Before 1.868, other content types get the Engine's `415` answer before the handler runs (see [Capability API 1.868](#capability-api-1868-fastify-routes-on-web-routes)). A JSON response is compressed like the Engine's own answers. Any other body streams, so a large file can be sent from a `ReadableStream`. A handler that throws gets the Engine's error answer.

### Capability API 1.867: Engine pictures and private files

Some packages read pictures the Engine keeps (avatars, gallery pictures and Professor Mari's sprites), save a picture into a chat's avatar folder to make it a persona's avatar, or keep backups that only the user's account should be able to read. Before 1.867 they needed `node:fs` and a folder path (`context.dataDir`, or the app's own folder) for that. Two additions replace them:

- `api.media`: the Engine's pictures by the URL the Engine serves them at, read-only, and the pictures a package saves into a chat's avatar folder.
- `api.files.write` and `api.files.append` take `{ private: true }` for a file only its owner can read.

Neither requires a version declaration to use. Check `api.media` before you use it, and declare 1.867 only when the package cannot work without it. Neither needs a new permission.

```js
export async function activate({ api }) {
  // Professor Mari's profile picture, which ships with the app.
  const mari = await api.media.read("/sprites/mari/Mari_profile.png");
  // A character's avatar, by the URL its card holds, when it is small enough to send.
  const info = await api.media.stat(character.avatarPath);
  const avatar = info && info.size <= 8 * 1024 * 1024 ? await api.media.read(character.avatarPath) : null;
  // An outfit picture, kept in this chat's avatar folder, as the persona's avatar in every chat.
  const avatarPath = await api.media.saveChatAvatar(chatId, portraitBytes);
  await api.runtime.resources.updatePersona(personaId, { avatarPath });
  // A checkpoint only the user's account can read.
  await api.files.write("checkpoints/latest.json", JSON.stringify(checkpoint), { private: true });
}
```

#### Read the Engine's pictures

`api.media.read(url)` takes the URL a card, a chat or a post already holds and returns `{ bytes, mimeType, size, lastModified }`, or `null` when there is no picture there. `bytes` is a `Uint8Array`, `mimeType` is the type the bytes show, and `lastModified` is in milliseconds, as `File.lastModified`. `api.media.stat(url)` returns the same without `bytes`, so a package can check the size before it reads. A query such as `?v=2` is ignored.

| URL                                                 | Picture                                                                            | Permission  |
| --------------------------------------------------- | ---------------------------------------------------------------------------------- | ----------- |
| `/api/avatars/file/<name>`                          | A character's or persona's avatar                                                  | None        |
| `/api/avatars/npc/<chat id>/<name>`                 | A chat's avatar: a portrait of someone in that chat, or one `saveChatAvatar` saved | `chat-read` |
| `/api/gallery/file/<chat id>/<name>`                | A picture in the chat's gallery                                                    | `chat-read` |
| `/api/characters/<id>/gallery/file/<name>`          | A picture in a character's gallery                                                 | None        |
| `/api/characters/personas/<id>/gallery/file/<name>` | A picture in a persona's gallery                                                   | None        |
| `/api/global-gallery/file/<name>`                   | A picture in the global gallery                                                    | None        |
| `/sprites/<path>`                                   | A sprite that ships with the app, such as `/sprites/mari/Mari_profile.png`         | None        |

The calls make the same checks as the Engine's own file routes. With links followed, the file must be inside the data folder (the app's own folder for a bundled sprite), and its bytes must be a PNG, JPEG, WebP, GIF or AVIF picture that matches its extension. A gallery picture is read from its owner's folder, or from the gallery's shared folder, even when the gallery lists no entry for it. Any other URL, such as a full `https://` address, returns `null`. Without `chat-read`, reading a chat's picture throws, as reading its messages does. The pictures a card or the global gallery holds need no permission, like `api.runtime.resources` and `api.runtime.sprites`.

#### Save a picture as a chat's avatar

`api.media.saveChatAvatar(chatId, bytes)` saves a picture into the chat's avatar folder, `DATA_DIR/avatars/npc/<chat id>`, under a new name, and returns its URL, such as `/api/avatars/npc/<chat id>/<package id>_<32 hex digits>.png`. Pass that URL as `avatarPath` to `api.runtime.resources.updatePersona` to make it the persona's avatar. That changes the persona itself, so the new avatar shows in every chat, not only in the one whose folder holds the file. The picture must be a PNG, JPEG, WebP, GIF or AVIF, and its extension comes from its bytes. The call throws for a chat id with `/`, `\` or `..`.

The Engine keeps these pictures until the package removes them. `api.media.removeChatAvatar(url)` deletes a picture the package saved and returns `false` when it is already gone. It throws for any other picture, so a package cannot delete the Engine's portraits or another package's pictures. Both calls need the `storage` permission, like `api.runtime.integrations.images.save`.

#### Private files

`api.files.write(path, data, { private: true })` and `api.files.append(path, data, { private: true })` leave a file that only the account running Marinara can read and write (mode `0600`), for backups and checkpoints. `append` makes a file that is already there private too. On Windows, which has no such modes, the file gets the same access as the rest of the data folder.

### Capability API 1.868: Fastify routes on web routes

Routes added with `registerPrivilegedRoutes`, the older way, read the body and query Fastify parsed, return objects for Fastify to send as JSON, and may add a content-type parser for a body such as a backup `.zip`. Since 1.868, `api.registerRoutes` does each of these too, and the table after the list shows what replaces the other parts of a Fastify route:

- The handler's second argument also holds `query` and `body`. `query` is the query string, with an array for a name given more than once, as Fastify's `request.query` had it. `body` is a JSON body parsed or a `text/plain` body's text, as Fastify's `request.body` had it, and `undefined` for any other body. The `Request` still carries the body.
- A handler may return any value instead of a `Response`. The Engine sends it as JSON with status 200, and `undefined` as an empty 200 answer. For another status or headers, return a `Response`.
- A body of a type the Engine has no parser for, such as `application/zip` or `application/octet-stream`, reaches the handler unread instead of getting a `415` answer. Read it with `request.arrayBuffer()`, or stream it from `request.body`. The route's `bodyLimit` applies to it: reading past it fails with a `413` error, which the Engine sends when the handler lets it throw. Routes added the older way keep the `415` answer for such a body.

A package cannot use these features without checking the version. An Engine before 1.868 passes no `query` or `body`, fails a handler that returns anything but a `Response`, and refuses other body types, so a package that relies on them declares 1.868 or checks `api.runtime.capabilityApi`.

| Fastify route                                     | Route for `api.registerRoutes`                      |
| ------------------------------------------------- | --------------------------------------------------- |
| `request.body`, `request.query`, `request.params` | `body`, `query` and `params` in the second argument |
| `request.headers["x-name"]`                       | `request.headers.get("x-name")`                     |
| Return an object                                  | Return it the same way                              |
| `reply.code(404).send(body)`                      | `return Response.json(body, { status: 404 })`       |
| `reply.header(name, value)`                       | The `headers` of the `Response` the handler returns |
| `{ bodyLimit }` in the route options              | `bodyLimit` on the route                            |
| `addContentTypeParser` for the route's body       | Nothing: read the body from the `Request`           |

```js
await api.registerRoutes(
  [
    {
      method: "POST",
      path: "/battle",
      handler: (_request, { body, query }) => startBattle(body.runId, query.timeZone),
    },
    {
      method: "POST",
      path: "/restore",
      bodyLimit: 512 * 1024 * 1024,
      handler: async (request) => {
        const archive = new Uint8Array(await request.arrayBuffer());
        if (archive.length === 0) return Response.json({ error: "Upload a backup archive." }, { status: 400 });
        return Response.json(await startRestore(archive), { status: 202 });
      },
    },
  ],
  { prefix: "/api/my-package" },
);
```

### Capability API 1.869: media routes

A route from `api.registerRoutes` needs a browser signed in with Marinara's login, this computer, or the admin secret. A page sends the admin secret with its API calls, but `<video>`, `<audio>`, `new Audio()` and `<img>` send neither the secret nor the CSRF header the remembered admin access needs. On a device that entered only the admin secret, or on a trusted network with no login, a file such a route sends gets a `403` answer, while the Engine's own avatars, gallery pictures and videos load there.

Set `media: true` on a `GET` route that sends such a file. The route then takes the access the Engine's own media file routes take, such as `/api/avatars/file/<name>`: any device that may open the app may load it, and a device that may not open the app is refused as before. `HEAD` requests to the route get the same access.

```js
await api.registerRoutes(
  [
    {
      method: "GET",
      path: "/clips/:name",
      media: true,
      handler: (request, { params }) => api.files.serve(`clips/${params.name}`, request, { contentType: "video/mp4" }),
    },
  ],
  { prefix: "/api/my-package" },
);
```

- Only a route that sends a file for a page to load should use it. The route must not change anything, because any page the device opens can load it.
- `media: true` on a route of any other method makes `registerRoutes` throw.
- A path the package first registered with `registerPrivilegedRoutes` in the same Engine run keeps the admin check until the Engine restarts, because Fastify keeps the hooks of a route's first registration.
- A package does not need to declare 1.869. An Engine before 1.869 ignores `media` and keeps the admin check, so the file loads only where the package's other routes work.

### Capability API 1.885 – Agent content packs

An official Agent ZIP can declare `contributions.contentPacks` in its v2 manifest. Each entry has `id`, `name`, `required`, `bytes` (index plus files) and `sha256` (index). Omit the field for ordinary Agents. For an Agent with packs, set `capabilityApi` to `{"major":1,"minor":885}` or a later 1.x version. Engines that do not recognize `contributions.contentPacks` skip the entire Agent in the catalog.

Use 1 to 48 characters for the pack ID. Join groups of lowercase ASCII letters and digits with single hyphens (`city-art-2`). Give the pack a nonempty, single-line name of at most 100 characters. Write SHA-256 hashes as 64 lowercase hexadecimal digits.

Publish `artifacts/content-packs/<agent>/<sha256>/index.json` and its files together on the matching Marinara-Agents branch. The index lists `files` with a relative `path`, byte count `bytes` and `sha256`.

Keep each path to 160 characters or fewer, including the extension. Use only ASCII letters, digits, `_` and `-` in folder names and file stems. Separate folders with `/`. Use one dot before a lowercase extension (`.json`, `.png`, `.jpg`, `.jpeg`, `.gif` or `.webp`).

The pack index occupies `index.json` at the root, so give any asset there a different name. Nested paths such as `cards/index.json` are fine. List at least one file and give each file a positive byte count. Each `.json` file must contain valid JSON. Image extensions must match the format, with both `.jpg` and `.jpeg` valid for JPEG.

An Agent can declare up to 32 packs totaling 1 GiB. Each pack can contain up to 1,024 files of 16 MiB each. Keep the index within 512 KiB and the whole pack, including its index, within 256 MiB. Use distinct pack IDs and index hashes. File paths must be unique even when you ignore capitalization.

Read installed files at `GET /api/capability-packages/:id/content-packs/:packId/assets/*`. An unselected pack returns `404`. Publish a new Agent version to update a pack. The user reviews required packs and any optional packs they already selected together.

### Capability API 1.884: a last frame and pictures of people in a clip

`api.runtime.integrations.videos.animateGalleryImage` takes two more pictures beside the Gallery picture, which is always the first frame. Both are optional, and each picture is a data URL or bare base64 of at most 20 MB:

- `lastFrameImage`: the picture the clip ends on. It wins over `loop`.
- `characterImages`: up to 10 entries of `{ name, image }`, each a picture of someone in the clip, in the order they matter.

`api.runtime.integrations.videos.describe(connectionId)` then also resolves:

- `endsOnPicture`: whether the clip can end on `lastFrameImage`.
- `characterPictures`: how many pictures of people go along with the first frame, or `0` where none do.
- `maxSecondsWithPictures`: the longest clip when either goes along. It is the same as `maxSeconds` on most services.

The clip is made in any case. The Engine leaves out a picture that the model can't take, that can't be read or that is too large, and writes a line to the log. The last frame goes first and then the people in their order, because some models take fewer people beside a last frame, or none. Where Gemini Omni refuses a request with pictures of people, the Engine asks once more without them.

The Engine adds its own line to the prompt. It says which picture shows whom, and that the clothes, the place and the light come from the first frame, so a package describes only what happens. ComfyUI and SwarmUI workflows get no such line and take the pictures through [placeholders](../media/comfyui.md#comfyui-video-workflows).

xAI makes a clip with a last frame or pictures of people at 720p or less. Gemini Omni's `maxSecondsWithPictures` is 10. Both also hold for `loop`, which sends the first frame as the last one.

An older Engine ignores the two inputs and leaves the three fields out. Check `typeof info.characterPictures === "number"` before you rely on them. The permissions stay as they were, and a package need not declare 1.884.

### Capability API 1.883: package tables in a fixed number of files

`context.app.db._fileStore.registerTables(tables, { groupRows: true })` keeps each listed table's rows in 32 files instead of one file per row, which opens much faster for a large table. An older Engine ignores the second argument and keeps one file per row, so the package needs no version declaration. A package that uses `groupRows` must always `await` `registerTables`, because it answers a promise on a computer too. The Engine then reads the rows in short steps and keeps answering requests meanwhile.

The Engine converts an existing table in the background when it registers the table with the option, and keeps an archive of the old rows. A package that is updated while the Engine runs is converted at the next Engine start. A converted table stays converted when a later package version leaves the option out. An Engine older than storage format 14 refuses to start on the converted data. See `docs/development/file-storage.md`.

### Capability API 1.882: a ruleset's Choose Your Action fights

A ruleset definition may have `cya`: how it fights in Choose Your Action, a turn-based style without a board. Somebody picks an action, whoever it is aimed at may answer, the ruleset's own dice are thrown, and the file says what comes of it. A ruleset with `cya` and no `combat` is played in this style; beside `combat` it is one more style to pick. Only `actions`, `health` and `foes` are required, and no part belongs to one system.

- `order`, `turn`: who acts when (the party first, or by a number off the sheet), and how many main and bonus actions a turn has.
- `actions`: what may be done, each with a `check`, the `answers` it allows, `cost`, `extras`, and what happens when it wins, ties or loses. `answers` are what a target may do about it (dodge, fight back, dive for cover).
- `compare`: how two rolls are held against each other: by their outcome `bands`, or by their `totals`.
- `health`: harm off a `pool` (with armor, major wounds and dying), on `boxes` with consequences, or a danger that takes a number of `steps`.
- `weapons`, `range`, `crowded`, `best`: what the weapon list on the sheet means, how distance makes a shot harder, and which bands do the most harm.
- `spends`, `invoke`, `pool`, `concede`: what is paid once the dice have fallen, for the party and for its foes.
- `dread`: what the sight of a creature costs, and when somebody breaks. `breaks` is a loss of so much at once, and `limits` what a counter comes to as it rises to a part of another or falls to a number. Both also hold for a check on that save outside a fight, where the bout is told to the Game Master.
- `zones`, `chase`, `places`, `conditions`, `ends`: where people stand, how they run, what a place gives, what a condition does to a roll, and what a full or empty counter means.
- `foes`: `grades` for people and things the story makes up, and `creatures` with a `threat` beside one member of the party.

A number on a sheet is written `{ "skill": "dodge" }` (also `save`, `ability`, `derived`, `field`, `track`, `pool`); a foe reads the same id from its own `numbers`, where `any` stands for every skill and save it does not name. Harm is written as dice, numbers and words added up, such as `1d10+db` or `margin`, with the words explained in `amounts`.

Somebody can fight with the weapons on their sheet and with any in their bags that `weapons.known` has a name for.

A weapon may name the `ammo` it is loaded with, which comes out of the bags. It starts a fight holding as many as the party carries for it, up to its `shots`, so a gun nobody has rounds for is empty. `weapons.take` is the action that picks up a fallen friend's weapon, and `weapons.crossfire` makes a shot at somebody a friend is fighting hand to hand harder.

Install refuses a definition with `cya` under a declaration older than 1.882.

### Capability API 1.880: checks that move the sheet

Three optional parts of a ruleset, for systems whose dice cost something:

- `resolution.marks`: what a roll writes on the roller's sheet by itself. Each has `on` (`always`, `success`, `failure`, `critical-success`, `critical-failure`, `complication`, `dark-highest`, `exact`), may be held to outcome `bands` or to some `skills`, `saves` or `abilities`, and moves one `track` or `pool` `up` or `down` by an `amount`: a number, dice, a number less the highest die (`{ "lessHighest": 6 }`), or `"stakes"`, which the Game Master writes on the check as `stakes="1/1d6"` (on a success, on a failure).
- `resolution.buys`: what a player may pay for, from a track or a pool. `dice` are bought before the roll, on kinds that throw a pool. `bonus` is added to a failed roll as often as makes it succeed, up to `most`, and costs nothing where it could not. `reroll` throws a failed check again. The Game Master writes `buy="id"` on the check.
- `atMax` and `atMin` on a plain track: other tracks it moves, a state it sets, where it `resets` to, and words for the Game Master.

The record then has `bought="…"` and `marked="…"`, and the Game Master writes no sheet command for either. Install refuses a definition with any of them under a declaration older than 1.880.

### Capability API 1.879: free hands, grips that end with distance, and a budget floor

- A contest in `combat.contests` may need an item slot free (`freeSlot`). Without one free, the contest is not offered.
- A condition that a contest applies may end once its holder is farther than a distance from the winner (`onWin.applies[].endsAway`).
- An encounter budget may set `combat.threat.budget.floor`, the share of the budget a fight should be worth at least. Invented opponents are raised one tier at a time to reach it.
- The keys require the version. An Engine before 1.879 refuses a ruleset that has them, so a ruleset that uses one declares 1.879. No permission.

### Capability API 1.877: a server file for phones

The phone app (#11270) runs the Engine inside its web view, without Node. It cannot load a package's `server.mjs` there: the web view has no `node_modules`, and code that uses the web view's native `await` loses the chat locks and storage transactions the Engine tracks. So a package ships a second build of the same server for phones and names it in `entrypoints.phoneServer`:

```json
{
  "schemaVersion": 2,
  "capabilityApi": { "major": 1, "minor": 877 },
  "entrypoints": { "server": "server.mjs", "phoneServer": "phone-server.js" }
}
```

- The phone file is listed in `files` with its size and SHA-256, like every other file, and needs `entrypoints.server` beside it.
- An Engine on Node, on a computer or in Termux, checks the file and never loads it. The phone app checks every file too, and runs the phone file in place of `server`.
- In the phone app, a package that has `server` and no `phoneServer` stays installed but turned off. Its data and its version are kept.
- This key requires the version. An Engine before 1.877 refuses a manifest with the key, so a package that has it declares 1.877.

#### Build the phone file

Build it with the Engine's own tool, from an Engine checkout with its packages installed (`pnpm install`). As a command:

```bash
node scripts/build-package-phone-server.mjs path/to/server.mjs --out path/to/phone-server.js
```

Or from the package's build script, where every option except `entry` goes to esbuild:

```js
const { buildPackagePhoneServer } = await import(`${engineRoot}/scripts/build-package-phone-server.mjs`);
const { text } = await buildPackagePhoneServer({ entry: "src/server.ts" });
```

The tool bundles what the server imports, such as `zod`. It fails when it finds something a phone cannot run, and lists every one with the file that has it:

- a Node built-in the phone has no version of, such as `node:net`, or a function its version lacks, such as `cpus` from `node:os`;
- a package that needs Node itself, such as `sharp`;
- an `import()` or `require()` of something the build cannot see;
- `await` outside a function.

It does not check a function read from what `require()` returns, or a name only a CommonJS file has, such as `__dirname`. Those fail when the package runs.

#### What the server can use on a phone

- `activate(context)` gets the same `api` as on a computer. `context.app` is the Engine's own router, which takes the Fastify calls the Engine makes and is not Fastify itself. `context.dataDir` is a path in the app's storage.
- `async_hooks`, `crypto`, `fs`, `fs/promises`, `os`, `path`, `stream`, `stream/promises`, `string_decoder`, `url`, `util` and `zlib` hold the functions the Engine uses on a phone, and a few that only packages call. `AsyncLocalStorage` has `run`, `exit` and `getStore`, `AsyncResource` has `runInAsyncScope` and `bind`, and `zlib` has `deflateSync` and `inflateSync`.
- `homedir()` from `node:os` answers `/`. That folder contains no app files and accepts none: a read there fails with `ENOENT`, as for a file a computer does not have, and a write with `EROFS`.
- `import.meta.url` reads as the address of `server` among the installed files, so a path built from it finds the files beside the server.
- Whatever the server holds during one call, such as a chat lock or an `AsyncLocalStorage` value, stays in effect across `await`, promises and timers. A callback that the web view calls itself does not get it, such as the `pull` of a `ReadableStream` or an event listener. Do not wait there for work on a chat the same call has locked: the two would wait for each other.
- Read files with `node:fs/promises` or `api.files`. `readFileSync` throws, because a phone reads its storage only asynchronously.
- `fetch` reaches the Engine's own API as on a computer, at `http://127.0.0.1` or `http://localhost` with the port in `process.env.PORT`, or 7860 when that is not set. The app answers the request itself and checks it as a computer does, so send the same headers. Do not take the port from a request your routes receive: on a phone that is not the port the Engine answers on.
- The Engine answers its own address only once it has started. A request made in `activate` while the Engine starts fails there.
- `fetch` reaches every other address through the app.
- Await `context.app.db._fileStore.registerTables(tables)`. On a phone it returns a promise and reads the tables' files first, so a query on one of the tables fails until the promise resolves. On a computer it registers them before it returns, unless the package passes `groupRows` (see Capability API 1.883).
- `api.files.adoptLegacyFolder` copies an old folder that came with a profile or a backup from a computer. Each copy has the time it was made, not the date of the original, because a phone's storage sets file times itself.

## Compatibility migration

On the first upgraded launch:

- custom agents remain untouched;
- every legacy built-in agent visible to that installation is recorded as installed;
- maps, Conversation calls, and Conversation games retain their prior availability;
- existing per-chat configuration, snapshots, game state, call history, and agent memory remain in place;
- migration is idempotent and records its completion only after all legacy availability entries are durable.

Legacy package artifacts remain available from the official catalog as migration sources. Fresh installations do not expose or activate them until the user installs them.

## Uninstallation

Uninstall removes the package from active chat selections, deletes its agent configuration and downloaded executable files, and detaches its runtime at restart when needed. Historical chats, messages, map snapshots, call summaries, and completed game records remain readable so removing a package cannot destroy user work. Destructive removal of historical domain data is a separate, explicit user action.

Every uninstall requires confirmation. Affected chats fall back to their ordinary base surfaces without corrupting history.

## Catalog interface

The Agents panel contains an `Agent organizer` control matching the `Download` button in the Characters and Personas panels, which opens the card browser. It opens a full-screen responsive library with search, package kinds, compatibility information, install/update state, permissions, storage cost, documentation, and uninstall controls.

Desktop shows a sidebar with search, mode filter and sections next to the store pages. Mobile shows search, mode filter and section chips above the page; an agent page replaces the list, with explicit back navigation and touch-sized actions. Empty, offline, incompatible, corrupt-download, interrupted-install, update, rollback, and restart-required states are all fully supported.

## Extraction gate

An extraction is complete only when the base production client and server bundles no longer contain the package implementation, a fresh install cannot activate it without downloading the package, an upgraded install retains it, and package install/update/uninstall passes on desktop, mobile, and Termux-compatible filesystems.

### Capability API 1.30: wound tracks, spending on a check, and fights that use a wound track

A ruleset's `live.tracks` entry may declare `levels` and `kinds`, which turns it from a bounded
integer into a WOUND TRACK: a column of boxes, each with its own label and penalty, where the character's
current wound is marked. `levels` is 1 to 16 levels, best first and worst last, each a `label` and an integer `penalty`.
`kinds` is 1 to 6 types of harm that the track can take, each an `id`, a short `label` and a distinct
`severity`. The two go together: `kinds` without `levels` is refused, because there would be nothing
to mark. In addition, `resolution.penaltyFrom` names the track whose penalty applies to every roll:
under `dice-pool` it removes that many dice from the pool and never below `pool.min`, and under
`dice-sum` it is a flat modifier on the roll.

Version 1.30 also added the following, and a package that ships any ONE of them
declares 1.30:

- `combat.health` may name a wound track instead of a pool, and then `combat.damageKinds` says what
  each damage type marks: `default`, an optional `byType` map, and `marks`, which is `per-blow`
  where each hit marks one box or `per-point` where a damage roll counts health levels.
  `damageKinds` is required with a wound track and refused with a pool.
- `resolution.spend` (a `dice-pool` ruleset only): the pool a player may spend on a check, how much one
  payment costs, whether it buys `successes` or `dice`, and `perCheck`, the ceiling on one roll.
- `mechanics.check` on a catalog entry: how something that the character PICKED changes a check, as
  `reroll` (`upTo` and `once` or `until`), `dice`, `successes` or `threshold`. Also pool-only.

```json
{
  "capabilityApi": { "major": 1, "minor": 30 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json"] } }
}
```

A wound track's length is its number of levels, so its `min` is 0 and its `max` is `levels.length`, and a file
that says otherwise is refused rather than quietly corrected. A track named by `resolution.penaltyFrom`
must be a wound track: a plain track has no penalty to apply.

The version declaration is required, for the same reason as 1.20 through 1.28: an Engine that cannot read `levels`,
`kinds`, `penaltyFrom`, `damageKinds`, `resolution.spend` or `mechanics.check` refuses the whole
ruleset file, so install reads the verified bytes of `ruleset.json` and refuses the package under an
older declaration. Nothing changes for a ruleset whose tracks are plain numbers, whose health is a pool
and which does not declare spending on a check.

### Capability API 1.29: what one turn of a ruleset fight can do

Five additions, all optional, to the `combat` block and to the catalog entries a fight reads:

- One hit may deal up to three damage amounts in ADDITION to the first. `mechanics.plus` on a catalog entry
  and `damage.plus` on a creature action are each `{ dice?, flat?, type?, save?: { save,
difficulty?, onSuccess: "none" | "half" } }`. Each amount has its own roll and damage type, is doubled separately
  by a critical, and gets its own save from the target. The whole hit still causes only one concentration check and
  one check for going down.
- `combat.attacks[].strikes` is a value reference that says how many strikes a character gets for spending
  that list's budget once. The unused strikes stay available until the turn ends, and while any remain, no row of
  that list costs budget.
- `mechanics.free` costs no budget, `mechanics.gives` returns budgets for this turn only (up to each budget's
  maximum), and `mechanics.standard` lets its holder buy named standard actions with
  another budget. A `utility` entry that declares `gives` or `standard` is offered on the menu instead of being
  left out.
- A new entry kind, `rider`, and a creature's own `riders`, add extra damage to the first
  qualifying hit of a turn or a round. They apply automatically and never appear on the menu.
- The closed condition effect list gains `own-saves-advantage`, `own-saves-disadvantage`,
  `resist-all`, `cannot-target-source` and `cannot-approach-source`, and a condition may limit which
  saves it affects (`saves`), count only while its source is in sight (`whileSourceInSight`) or
  end when its source is knocked out (`endsWhenSourceDown`).

```json
{
  "capabilityApi": { "major": 1, "minor": 29 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json"] } }
}
```

The version declaration is required, for the same reason as 1.20 through 1.28: an Engine that cannot read these keys
refuses the whole ruleset file, or the catalog file that contains them, so install reads the verified
bytes of `ruleset.json` and of every declared `catalogs/<id>.json` and refuses either one under an
older declaration. No permission is needed, and nothing changes for a ruleset that declares none of them.

### Capability API 1.28: a ruleset fight on a board

A ruleset's `combat` block may say how much distance one battlefield cell represents
(`distance: { label, perCell }`). Without this key, a fight cannot use positions. The block may also declare these keys:
`ranged` sets the penalty for a shot past its normal distance, or a shot taken with a foe in an adjacent cell;
`cover` sets how much cover adds to the defense that an attack is rolled against;
`opportunity` names the budget used to pay for a strike at someone who moves away; an attack list may
give its rows a `reach` and a `range`, each read from a column of that list or written once for
every row; and a creature action's `range` may be `{ "normal": 30, "long": 120 }` instead of a plain
number.

```json
{
  "capabilityApi": { "major": 1, "minor": 28 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json"] } }
}
```

A ruleset that declares `ranged`, `cover`, `opportunity` or any weapon reach or range WITHOUT
`distance` is refused at import: none of them means anything without a cell size. The
board uses the tactical combat style's own generator, terrain and deployment, so this version
adds no second battlefield model and no permission.

The version declaration is required, for the same reason as 1.20 through 1.27: an Engine that cannot read these keys
refuses the whole ruleset file, or the catalog file that contains a creature whose range is a pair,
so install reads the verified bytes of `ruleset.json` and of every declared `catalogs/<id>.json` and
refuses either one under an older declaration. Nothing changes for a ruleset that does not declare
distance.

### Capability API 1.27: ruleset bestiaries

A ruleset catalog may declare `"holds": "creatures"` and carry creature stat blocks instead of sheet
rows. A creature is described with the numbers that the `combat` block already declares: health that may be a
number or dice thrown when the fight starts, a defense, an initiative modifier, ability scores and
save modifiers under the sheet's own ids, damage types it resists, is vulnerable to or is immune to, the
conditions it is immune to, its threat tier, traits the Game Master is shown, and actions
that may hit, force a save, apply a condition, be limited to a number of uses, recharge on a
roll, run a sequence of the block's other actions for one budget, or be bought with the
creature's own signature points.

```json
{
  "capabilityApi": { "major": 1, "minor": 27 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json", "catalogs/beasts.json"] } }
}
```

A catalog of creatures declares no `feeds` and is never offered by the sheet editor's picker: it is
read during fights, not by character sheets. The fight that reads it is the combat director's
`ruleset` style, which needs no Capability API version of its own: it uses whatever `combat` block
and bestiary an installed ruleset already has.

The version declaration is required, for the same reason as 1.20 through 1.26: an Engine that cannot read `holds` or an
entry's `creature` refuses the whole ruleset file, or the catalog file that contains it, so install
reads the verified bytes of `ruleset.json` and of every declared `catalogs/<id>.json` and refuses
either one under an older declaration. No permission is needed, and nothing changes for a ruleset without a bestiary.

### Capability API 1.26: ruleset combat

A ruleset may carry an optional top-level `combat` block that says how a fight is RESOLVED with the ruleset's
own numbers: what is rolled and against what, the action economy, which sheet lists are attacks and
which are abilities, what its conditions do, concentration, what happens to a character at zero, its
damage types and the scale used to pick an opponent. The same release lets a catalog
entry's `mechanics` say how many targets it takes, that it always lands, what conditions it applies,
what temporary points it grants, how it grows with the sheet and which budget it spends.

```json
{
  "capabilityApi": { "major": 1, "minor": 26 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json"] } }
}
```

A game on a ruleset that declares `combat`, with the combat director on, fights its battles by
this block on the battle screen. A ruleset without it runs fights as before, through its
`battle` block or the player's Classic or Tactical preference.

The version declaration is required, for the same reason as 1.20 through 1.25: an Engine that cannot read `combat` or
the new `mechanics` keys refuses the whole ruleset file, or the catalog file that contains them, so
install reads the verified bytes of `ruleset.json` and of every declared `catalogs/<id>.json` and
refuses either one under an older declaration. No permission is needed, and nothing changes for a ruleset with
neither.

### Capability API 1.25: ruleset layers and world guidance

A ruleset may declare an optional top-level `layers` array: named variants of itself (Low magic, Hard
winter) that a player turns on when creating a game. The chosen layers are saved in that game's pin and never change.
The same release gives the base `gm` block an optional `worldGuidance` string, which world generation
reads once at setup so that the setting suits the rules the party will play with.

```json
{
  "capabilityApi": { "major": 1, "minor": 25 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json"] } }
}
```

A layer can have only a fixed set of effects, and each one either removes options or appends text: guidance added after the
ruleset's own, values removed from an enum field, the difficulty ladder replaced by one of the same
resolution kind, and catalog entries hidden from the sheet editor's picker. From 1.64 a layer can also
take coins out of the ruleset's currencies, and from 1.813 it can take sellers and wares off the market and
replace loot tables. Nothing is added, so a
character sheet stays readable whichever layers a game chose, and a layer adds no package code and no
extra model call. Only the ruleset's own file can declare layers.

The version declaration is required, for the same reason as 1.20 through 1.24: an Engine that does not know `layers` or
`gm.worldGuidance` refuses the whole ruleset file, so install reads the verified bytes of `ruleset.json`
and refuses either one under an older declaration. No permission is needed, and nothing changes for a ruleset with
neither.

### Capability API 1.24: the dice-pool resolution kind

A ruleset's `resolution` may declare `"kind": "dice-pool"` instead of `"dice-sum"`. The check then rolls
the number of dice from the character sheet and counts the dice that reach a target, with optional doubled
faces, exploding faces, cancelling faces, botches, exceptional successes and a range of situational dice
that the Game Master may add or remove for one check.

```json
{
  "capabilityApi": { "major": 1, "minor": 24 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json"] } }
}
```

The sheet format does not change: the value that `dice-sum` adds to the roll becomes the number of dice here. So the kind
adds no new sheet vocabulary, no editor slot and no package code.

The version declaration is required, for the same reason as 1.20 through 1.23: an Engine that knows only `dice-sum` refuses
the whole ruleset file, so install reads the verified bytes of `ruleset.json` and refuses a `dice-pool`
resolution under an older declaration. No permission is needed, and nothing changes for a ruleset that sums its dice.

### Capability API 1.23: scaled catalog values

A catalog entry's row may carry an optional `scaled` map: up to four of that row's own number columns
whose value the ruleset calculates, instead of the player entering it. Each one is an ordinary value reference with an
optional step table, so a class resource can follow a level and a feature's uses can follow an ability
score without the format learning any new arithmetic.

```json
{
  "capabilityApi": { "major": 1, "minor": 23 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json", "catalogs/spells.json"] } }
}
```

The value is calculated when the sheet is edited, never when it is read, so live state, the Game
Master's prompt block and the battle bridge all keep reading the stored number.

A scaled row can sit inline in `ruleset.json` or in a `catalogs/<id>.json` asset. The manifest
declares both files as assets but cannot show the keys inside them, so install reads the verified
bytes of both and refuses a `scaled` key under a
declaration older than 1.23, exactly as it does for `catalogs` under 1.21 and `battle` under 1.22. An
older Engine's strict schema would refuse the file that contains it anyway. No permission is needed, and nothing changes
for a ruleset whose catalogs have no `scaled` values.

The same release adds the `[sheet: op="use" name="..."]` command, which pays a catalog entry's
`mechanics.cost` plus one use of every row pool that entry wrote. It needs no version declaration, because it reads
catalogs that the Engine already serves.

### Capability API 1.22: the battle block

A ruleset may carry an optional `battle` block, which lets a battle use the numbers on the character
sheet: the live pool used as hit points, an optional pool that becomes MP, the pools that become
spell slots, and the sheet lists whose catalog-marked rows become the Engine's own `CombatSkill`s.
When the fight ends, the hit points, energy and slots that were spent are written back through the same
sheet operations that a player's own buttons use.

```json
{
  "capabilityApi": { "major": 1, "minor": 22 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json"] } }
}
```

This is not a combat adapter. The damage arithmetic stays the Engine's, and `attackRoll`, `save`,
`concentration` and `perCostStep` on a catalog entry are not used by this block: rules-accurate resolution
is the job of the ruleset's `combat` block ([Capability API 1.26](#capability-api-126-ruleset-combat)). `coverage.combat` keeps its own meaning and
the bridge never reads it.

The block lives inside `ruleset.json`, which the manifest cannot show, so install reads the verified
bytes and refuses a `battle` key under a declaration older than 1.22, exactly as it does for
`catalogs` under 1.21. An older Engine's strict schema would refuse the whole ruleset file anyway.
No permission is needed, and nothing changes for a ruleset without a `battle` block.

### Capability API 1.21: ruleset catalogs

A ruleset may ship **catalogs**: named collections of ready-made entries (spells, class features,
gear) that the sheet editor offers in a picker, so a player does not type a list row by row. The
header lives in `ruleset.json` under `catalogs`; the entries sit either inline in that header or in
a reserved asset of their own, one file per catalog:

```json
{
  "capabilityApi": { "major": 1, "minor": 21 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json", "catalogs/spells.json"] } },
  "files": [
    { "path": "ruleset.json", "sha256": "<sha256>", "bytes": 25767 },
    { "path": "catalogs/spells.json", "sha256": "<sha256>", "bytes": 418204 }
  ]
}
```

`catalogs/<id>.json` is a reserved asset family: the file name is the catalog's own id, so the
Engine finds the file from the ruleset alone and no catalog can name another one's file. A catalog
asset is hash-pinned in `files[]` like every other declared asset, only ever ships alongside the
`ruleset.json` that declares it, and is refused on its declared size above 2 MB before it is read (1 MB before Capability API
1.340; a package with a catalog file over 1 MB declares 1.340).
Its contents go through the same checks the inline entries go through, against the same sheet, so a
catalog can never write a row the sheet could not hold. Up to 12 catalogs per ruleset and 2000
entries per catalog.

The client fetches a catalog only when a picker opens, through
`GET /api/capability-packages/rulesets/catalog?rulesetId=&catalogId=&version=`. The installed-ruleset
list never carries inline entries, only a count, because it is read whenever a sheet editor opens.
Catalog text is never added to a prompt: the Game Master still sees only what `gm.sheetSummary` names,
so catalogs cost no tokens.

As with 1.20, the version declaration is required. The install check has two parts, because catalogs are declared inside the
ruleset file, not in the manifest. Declaring a `catalogs/<id>.json` asset requires 1.21, and
a `ruleset.json` that carries a `catalogs` key is refused at install when the manifest declares
less, because an older Engine's strict schema would refuse the whole ruleset file anyway. No
permission is needed, as before.

### Capability API 1.20: Game mode rulesets

A ruleset is a game's rules as validated data: a resolution kind the Engine already implements, a
character sheet declared from a closed set of primitives, rests, and guidance for the Game Master
prompt. A package ships it as the reserved-filename asset `ruleset.json`, discovered by convention
exactly like `gm-verbs.json`: listed in `contributions.assets.paths` and hash-pinned in `files[]`.

```json
{
  "schemaVersion": 2,
  "capabilityApi": { "major": 1, "minor": 20 },
  "id": "ruleset-5e-2014",
  "kind": ["ruleset"],
  "permissions": [],
  "entrypoints": {},
  "contributions": { "assets": { "paths": ["ruleset.json"] } },
  "files": [{ "path": "ruleset.json", "sha256": "<sha256 of the file>", "bytes": 25767 }]
}
```

The snippet shows only the keys that matter to a ruleset; the usual manifest fields (`name`,
`version`, `description`, `engine`, `builtAgainst`) are still required.

A ruleset package needs no permission, no server or client entrypoint and no agent. The kind and the
asset go together: a package of kind `ruleset` must list `ruleset.json`, and a package that lists
`ruleset.json` must declare the kind, so a package cannot ship a ruleset under another kind. Nothing in the
file is executed: there are no expression strings, and a mechanic that no resolution kind expresses
is an Engine change that adds a kind, not something a ruleset can do. The format is documented in the
author guide, [`writing-rulesets.md`](../extending/writing-rulesets.md), and the code that reads it in
[Game Mode architecture](game-mode-architecture.md).

The version declaration is required. A ruleset package does nothing on an Engine that cannot read it, so a
manifest that lists `ruleset.json` must declare Capability API 1.20, and an older Engine refuses the
install cleanly.

The Engine refuses the asset on its declared size above 512 KB before reading it (256 KB before Capability
API 1.340; a package whose ruleset is over 256 KB declares 1.340), re-verifies it
against the install-time hash, and validates it with the strict shared schema
(`packages/shared/src/schemas/ruleset.schema.ts`). A file it cannot use is dropped with one log line
that names the package and the first few `path: message` problems. Two packages that declare the same
ruleset id resolve to the first in package-id order, and the other is dropped with a log line.
`engine-legacy` and `traditional` are Engine-owned ids that a ruleset file may not use.

A game pins its ruleset once, at creation, as `chat.metadata.gameRuleset`. A game with no pin uses the Engine's
own rules, exactly as before. A pin that the install cannot satisfy (the package is gone, or the installed
definition is older than the pinned version) is reported as unavailable and never reinterpreted as
another ruleset. The pin is matched on the ruleset id and on the package that supplied it, so
another package claiming the same id does not take over an existing game.

### Capability API 1.73: the avatar agents

The Engine hosts the two avatar agents, `2d-avatars` (PNGTuber sprites and mesh avatars) and
`3d-avatars` (VRM models). Their packages contain very little: an agent definition each, default prompts,
locales and the catalog entry. The Engine owns everything else: per-owner storage under
`DATA_DIR/avatar-models/`, import, the lazy-loaded renderers, the setup on each agent's Agent editor
page, the stream director, the expression classifier and the generation routes. The shared contract
is `packages/shared/src/types/avatars.ts` (its schemas are in `schemas/avatars.schema.ts`), and the
client half is `packages/client/src/features/avatars/contract.ts`. The user guide is
[`docs/agents/avatars.md`](../agents/avatars.md).

There is no new manifest field. An avatar package declares schema version 2 and Capability API 1.73,
so an Engine without these surfaces refuses the install instead of listing an agent that shows
nothing. Both packages are in the official catalog.
The 2D agent's generation prompts ship as the `avatarGenerationTemplates` prompt template
collection in its `defaultSettings`, with the ids in `AVATAR_PROMPT_TEMPLATE_IDS`; the Agent editor
merges and resets them like any other built-in template collection.

### Capability API 1.72: an experience's map pack

A `game-surface` package that sets up through the Game wizard (`gameSurface.setup`, 1.18) can ship a
map pack with schema version 2 and Capability API 1.72: its own setting kit, ready-made worlds built
with that kit, and its own tile pack. Each is the share file Game mode and Pixelforge already read and
write (a `.worldkit.json`, `.world.json` files and a `.tilepack.json`), and each is also a declared,
hash-pinned asset.

```json
{
  "gameSurface": {
    "setup": {},
    "mapPack": {
      "kit": "map/riverlands.worldkit.json",
      "worlds": ["map/upriver.world.json", "map/downriver.world.json"],
      "tiles": "map/riverlands.tilepack.json"
    }
  },
  "assets": {
    "paths": [
      "map/riverlands.worldkit.json",
      "map/upriver.world.json",
      "map/downriver.world.json",
      "map/riverlands.tilepack.json"
    ]
  }
}
```

`worlds` (at most 32) and `tiles` are optional. A world file may include its world's story script,
which ships with the map as part of it. A world file of version 2 also includes the
world's `snapshot`, the world as it was made: an Engine whose world generator has changed since
reads the world from it, exactly as it was made, so a pack keeps working across Engine updates. Write
the files from a game's or library world's **Download** (or `GET /api/game/:chatId/world/file`), which
include it. A pack file is at most 8 MB, the largest share file the Engine reads (tile packs have their
own smaller limits), so a world whose file is larger (a very big world's snapshot) cannot ship in a pack. A world whose story sets an `intro`
needs Capability API 1.339 (see [The intro message](writing-story-scripts.md#the-intro-message)).
`tiles` may be an image tile pack (tile pack version 2: PNG sheets on a grid of cells, with sprites of
several cells), which needs Capability API 1.80; the Engine decodes and checks its sheets once per
package version. With the experience on, a new game is locked
to the pack's kit. If the pack ships worlds, the player picks one of them (including its story) and cannot create
another world. Turning the
Experience off restores the player's own choices. `POST /api/game/create` enforces the same
lock. The game keeps its kit and world like any game, so it stays playable if the package is removed, and
draws its overworld and towns with the pack's tiles while the package is installed.

The Engine reads the files through the verified asset path (declared size at most 8 MB each, hash
re-checked) and checks them as it checks share files. A pack is refused whole, with the reason, when a
file cannot be read, when a world was made with another kit or does not fit it, or when its bytes are
not the ones installed; the experience then cannot start a game. A ruleset is never part of a map
pack: an experience that needs its own rules ships a separate ruleset package.

#### Capability API 1.344: creature packs

`mapPack.creatures` lists up to 8 `.creaturepack.json` files (each a declared asset, read and checked as
the library reads a creature pack). In a game of the experience, every fight takes a creature's art from
these packs first, in their order, and then from the creature pack chosen in the library.

#### Capability API 1.345: music

A package's assets may be audio from 1.345: `.ogg`, `.mp3` or `.wav`, 16 MB each at most. `mapPack.music`
names the experience's tracks and when they play:

```json
"music": {
  "tracks": [
    { "id": "valley", "path": "music/valley.ogg", "title": "The Held Valley" },
    { "id": "town", "path": "music/thrushwick.ogg" },
    { "id": "fight", "path": "music/fight.ogg" }
  ],
  "default": "valley",
  "combat": "fight",
  "places": [{ "place": "p3", "track": "town" }]
}
```

Each track is also a declared asset, and every track id that the block refers to must be one of `tracks`. A place in `places` is
a place of one of the pack's worlds, by id. Outside a fight, the game plays the place's track. If the place has none, it plays the
track of the nearest enclosing place that has one, and otherwise `default`. In a fight, it plays `combat`. A story's
`music` action (see [Writing Game Mode Story Scripts](writing-story-scripts.md)) plays one
of the tracks instead of all of these until the action ends. With none of these, the Engine's own music plays.
A player who has picked their own music source (the Music DJ, Spotify) hears that instead, because the player's choice
always takes priority.

#### Capability API 1.346: people

`mapPack.people` is a `.people.json` file (a declared asset) that adds art and details to the named people of the pack's
worlds. People come from the world itself, generated and named or added by hand in its edits (Pixelforge
or the World tab), so they appear at their places like everyone else. The file describes who they are:

```json
{
  "peopleVersion": 1,
  "people": [
    {
      "person": "p3-e1",
      "portrait": "people/maud.png",
      "expressions": { "happy": "people/maud-happy.png", "angry": "people/maud-angry.png" },
      "sprite": "maud-walk",
      "description": "Keeper of Thrushwick's bells, older than she lets on.",
      "voice": "Slow, warm, and fond of proverbs about weather.",
      "lore": [{ "keys": ["bells", "bell tower"], "content": "The bells have rung the year out for 200 years." }]
    }
  ],
  "lore": [{ "name": "The Held Autumn", "keys": ["autumn", "harvest"], "content": "The year has not turned." }]
}
```

- `person` is a person id of one of the pack's worlds (`<place id>-<n>`, or `-e<n>` for one added by
  hand), and that person must have a name there.
- `portrait` and `expressions` (`neutral`, `happy`, `sad` and the other narration expressions) are
  pictures among the package's assets. The portrait shows in the Journal once the player meets the person, and
  the expressions are used for the lines they speak.
- `sprite` is a character of the pack's own (image) tiles, which the person uses when walking on town and place
  maps, instead of an automatically chosen sprite.
- `description`, `voice` and `lore` become a lorebook made with each new game of the experience
  (_Experience name_: people), active from the first turn: one entry per person, triggered by the person's
  name, one per `lore` entry, triggered by its own keys, and one per entry of the file's own `lore`.

#### Capability API 1.347: companions

A person may be a companion: someone who can join the party, so that a party without healing, scouting or
light in the dark can still do what the story requires.

```json
{
  "person": "p3-4",
  "portrait": "people/hob.png",
  "companion": {
    "role": "Healing and herb lore",
    "sheets": {
      "5e-2014": {
        "v": 1,
        "level": ["level"],
        "builds": [
          { "at": 1, "build": { "abilities": { "wis": 16 }, "fields": { "level": 1, "class": "Cleric" } } },
          { "at": 3, "build": { "abilities": { "wis": 16 }, "fields": { "level": 3, "class": "Cleric" } } }
        ]
      }
    }
  }
}
```

- `sheets` holds a sheet for each ruleset the companion can join a game of, by the ruleset's id. `v` is
  the ruleset's sheet version the builds were written for (older versions are migrated in the same way as stored sheets).
- `level` names the sheet fields that hold a character's level in that ruleset, and the Engine adds them up (a multiclass
  sheet has one per class). Each build's level fields must add up to its `at`, and the builds must be in ascending order.
- A companion joins with the build for the highest level the party has reached (the lowest while the
  party is below them all), and after each turn moves up to a higher build once the party reaches it. If the player
  raised the sheet above its build, the Engine leaves it unchanged, and nothing lowers a level. The companion's health, pools and
  conditions are stored separately from the build, so they survive a level-up. Ship a build for each level the
  companion should be playable at.
- The story adds and removes companions with the `recruit` and `dismiss` actions. The Game Master is
  told who the companions are, where they are and what they offer, and may add only companions to the party (a
  `[party_change]` that names anyone else is refused); the player's own library characters may still join.
- A companion joins as any recruit does: they are in the party's list, have their card and sheet, and
  fight in tactical combat. In a game on a ruleset they have no sheet for, they join with a blank sheet.

A people file with companions needs 1.347; without, 1.346. A story that recruits or dismisses someone
needs 1.347, and each person it names must be a companion in the pack's people file.

#### Capability API 1.350: checking a pack before export

An authoring app (Pixelforge) can have the Engine check a whole map pack before it exports the package,
exactly as an installed one is read, without installing it:

```
POST /api/game/experience/check
{ "mapPack": { ...the manifest's gameSurface.mapPack block },
  "files": { "map/valley.worldkit.json": { ...parsed JSON }, ... },
  "assets": [{ "path": "people/maud.png", "bytes": 48213 }, { "path": "music/valley.ogg", "bytes": 3100000 }] }
```

`files` holds every JSON file the block names (kit, worlds, tiles, creature packs, people), parsed;
`assets` lists the package's other assets (pictures, audio) by path and size. The answer is
`{ "ok": true | false, "minor": <n>, "issues": [{ "path": "...", "message": "..." }] }`: `minor` is the
Capability API minor (1.`minor`) the pack needs, and `issues` names each problem by the block's key
(`mapPack.music.default`) or the file it is in. The manifest's own rules (declared assets, track ids,
audio sizes) are all reported; the files' checks stop at the first problem, as an install does.

#### Capability API 1.351: held seasons

A world's story may keep places in a particular season, whatever the date (`seasons`, and the `season` action: see
[writing story scripts](writing-story-scripts.md#seasons)), and a world's battlefields may be
painted with seasons (`seasons` rows and `seasonKeys`). A map pack with either needs 1.351. The overworld
returns these fixed seasons as `seasons` (place id to season, `*` for the whole world) from
`GET /api/game/:chatId/overworld`; a generated battlefield includes its tiles' starting seasons as `seasons`,
keyed `"x,y"`.

#### Capability API 1.355: ruleset overlays

While the experience is on, its map pack may add its own creatures, conditions and items to the rulesets
that its games use. These do not belong in the ruleset package.

```json
"mapPack": { "kit": "...", "rulesets": [{ "ruleset": "5e-2014", "overlay": "rules/5e.overlay.json" },
                                        { "ruleset": "dnd5e", "overlay": "rules/dnd5e.overlay.json" }] }
```

Each `.overlay.json` (declared as an asset like the pack's other files) is for one ruleset, by its id. A
ruleset imported from a file (`local/<id>`) or a repository (`<owner>/<id>`) plays the overlay for its bare
id, unless the pack also has an overlay for its exact id:

```json
{ "overlayVersion": 1,
  "creatureTags": [{ "id": "unreaped", "label": "Unreaped" }],
  "conditions": [{ "condition": "owed_frost_held", "effects": ["own-attacks-disadvantage"] }],
  "sheetConditions": [{ "id": "owed_frost_held", "label": "Held by the Frost" }],
  "creatures": [{ "id": "the-owed", "label": "The Owed", "creature": { ... } }],
  "catalogs": { "magic_items": [{ "id": "lantern-of-dusk", ... }] } }
```

`creatureTags` join the ruleset's `combat.creatureTypes.tags`, `conditions` its `combat.conditions`,
`sheetConditions` its `sheet.live.conditions`, `creatures` its `creatures` catalog, and each list of
`catalogs` the catalog of that id. A game of that ruleset with the experience on plays the ruleset with
all of it merged in (story fights, `give`, the Game Master's own uses), and the merged ruleset is validated again
as a whole. If an overlay's entries do not fit the ruleset, or the overlay reuses an id that the ruleset already has, the whole overlay
is left out and the game uses the ruleset without it. `POST /api/game/experience/check` merges each overlay
into its ruleset as installed and reports what does not fit.

From Capability API 1.367 an overlay may add sheet tracks too, `"tracks": [{ "id": "owing", "label":
"Owing", "min": 0, "max": 20, "default": 0 }]`, shaped as the ruleset's `sheet.live.tracks` and joining
them: a track that the overlay declares is shown on the sheet and changed by sheet commands, and a
story's Held Ground or a board's light rule can mark it. A pack with an overlay that adds tracks needs 1.367.

#### Capability API 1.357: dungeon looks and Game Master wording for hand-made maps

An experience's maps made by hand can use the experience's own dungeon art, not only the library's cave, crypt,
temple and station sets, and can be described to the Game Master with the experience's own wording.

```json
"mapPack": { "kit": "...", "dungeons": ["looks/corn-maze.tilepack.json", "looks/snowfield.tilepack.json"] }
```

Each is an image tile pack (`tilePackVersion` 2) laid out as a dungeon set: `dn_floor`, `dn_wall`,
`dn_liquid`, `dn_prop0` to `dn_prop7` (`dn_liquid` may have edge pieces, as a library set's). It must draw
at least `dn_floor` and `dn_wall`; the other tiles fall back to plain colours. A hand map (`edits.maps`) whose
`pack` is one of their ids is drawn with it, before any library pack of that id. No two may share an id.

A hand map may also include its own wording for the Game Master:

```json
"words": { "floor": "stubbled earth", "wall": "walls of standing corn", "liquid": "a ditch of rainwater",
           "props": ["a scarecrow", null, "a corn-dolly shrine"] }
```

`props` is one entry per prop slot, 0 to 7 (`null` for a slot with no description). The Game Master is then given
this description of the map: "A place made by hand (stubbled earth, walls of standing corn), with a ditch of rainwater in it;
in it: a scarecrow (2), a corn-dolly shrine", instead of only being told that the map was made by hand. Both need
an experience that declares 1.357.

#### Capability API 1.359: items that cost a story number

An overlay may list items that spend (or add to) one of the experience's story number flags when used:

```json
{
  "overlayVersion": 1,
  "storyUses": [{ "item": "magic_items/jar-of-someone-elses-death", "flag": "debts_settled", "add": -2, "atLeast": 2 }]
}
```

`item` is `catalog/entry` of the merged ruleset (the overlay's own items count), named once. In a fight,
using that item (the acting fighter's sheet item) is refused while the flag, with any spends not yet
recorded, is below `atLeast`: "Jar of Someone Else's Death needs 2 Debts Settled; the party has 1." An accepted
use is saved with the game, and the next story turn records it once (`spend="<id>"`, by the
Engine), within the flag's `min` and `max`, and tells the Game Master what it cost. Each flag must be a
number flag of one of the pack's stories. A map pack with `storyUses` needs 1.359.

#### Capability API 1.360: parties beyond six, and companions who never fight

A story fight may have variants for parties larger than six, or open-ended variants (`"party": { "min": 7 }`), and a
story condition may ask the party's size (`{ "partySize": { "is": ">=", "value": 7 } }`; see
[writing story scripts](writing-story-scripts.md#conditions)).

A companion of the people file may never fight:

```json
{ "person": "p3-7", "companion": { "role": "Keeps the ledger", "noncombatant": true, "sheets": { ... } } }
```

A noncombatant companion travels with the party, and the Game Master is told that the companion never fights. The companion is not counted in the
party's size (for fight variants and `partySize` conditions) and is not added to fights. A people file
with a noncombatant needs 1.360.

### Capability API 1.372: GM setup values

`contributions.gameSurface.setup.defaults` sets the values that the Game wizard fills in when the player picks the experience.
Pixelforge's Experience tab writes it. Every key is optional, and the player may still change each value:

```json
"setup": {
  "defaults": {
    "name": "The Held Autumn",
    "genre": ["Fantasy"],
    "setting": "Sallowmarch, a valley where nothing has died for forty years.",
    "tone": ["Whimsical", "Dark"],
    "difficulty": "Normal",
    "rating": "sfw",
    "language": "English",
    "combatStyle": "tactical",
    "playerGoals": "Find out why the year will not turn.",
    "preferences": "Quiet dread over gore.",
    "gameSpecialInstructions": "Keep the valley's names.",
    "artStylePrompt": "Muted autumn watercolour.",
    "intro": { "mode": "defined", "text": "The leaves have not fallen in nine years.", "locked": true }
  }
}
```

- `name`: at most 100 characters.
- `genre` and `tone`: 1 to 12 names each, at most 60 characters, no commas. Joined, each list stays within 200 characters.
- `difficulty`: `Casual`, `Normal`, `Hard` or `Brutal`.
- `rating`: `sfw` or `nsfw`.
- `combatStyle`: `classic`, `tactical` or `narrated` (1.878).
- Text limits: `setting` 4,000 characters, `language` 100, `playerGoals` and `preferences` 2,000, `gameSpecialInstructions` 2,000, `artStylePrompt` 500.

`intro` is the Game Master's intro message (1.339), with the same rules as a story script's `intro`
(see [Writing story scripts](writing-story-scripts.md#the-intro-message)). It is the only
value that locks. A locked intro shows as read-only in the wizard, and the game opens with it whatever the
setup sends. The game keeps the intro as it was when the game began (`chat.metadata.gameExperienceIntro`).
It takes priority over the story's own `intro`. Values from a setup-file import are kept, and turning the
Experience off leaves the filled values unchanged.

### Capability API 1.373: Experience files

An experience that contains only pictures, music and data can be shipped as one `<id>.experience.json` file
instead of a package zip. Players import it from the Game wizard's Experiences section with
**Import an experience file**; it needs no agents catalog.

Its manifest has `"kind": ["experience"]` and nothing else in `kind`, needs `capabilityApi` 1.373 or newer,
and contains no code: `entrypoints` is `{}`, `permissions` is empty, there is no `restartRequired` or
`prepareBeforeStart`, and `contributions.slots` is exactly `["game-surface"]`. Every file in `files` is
`.png`, `.jpg`, `.jpeg`, `.gif`, `.webp`, `.ogg`, `.mp3`, `.wav` or `.json`. The package draws
no game surface of its own. The experience works through its `gameSurface` contributions (setup, maps, worlds,
creature packs, music).

The file is JSON with its keys in this order:

```json
{"format":"marinara-experience","version":1,
"manifest":{ ... },
"files":{
"art/portrait.png":"iVBORw0KGgo...",
"music/theme.ogg":"T2dnUwAC..."
}}
```

- `manifest` is the package manifest as above, at most 1 MB, and comes before any file.
- `files` maps each path in the manifest's `files` to its bytes in standard base64 (padding only at its end,
  no whitespace or line breaks inside it). Every listed file appears exactly once, and nothing else does.
- Paths are written without escapes, so a path with a quote, a backslash, a control character or a lone surrogate is refused.

Before anything is sent, the wizard reads only the start of the file, up to the end of its manifest, and
shows a review: the name, version and description, the import size, how much of it is pictures, music and
data, and Import and Don't import. Import sends the file to `POST /api/capability-packages/experience-file`
(content type `application/vnd.marinara.experience+json`). The server reads it as it arrives, writes each
file to a temporary folder, and checks its size and `sha256` against the manifest. A file that does not
match, a missing or extra file, a cut-off file or an older version than the one installed is refused, and
none of the written files are kept.

Each file's contents must then match its extension. Pictures pass the signature check character card imports use
(`isAllowedImageBuffer`) and must be the type their extension names, so a page or an SVG named `.png` is
refused. They are stored without their metadata: PNG keeps only the chunks needed to draw the image (no `tEXt`, `zTXt`,
`iTXt`, `eXIf` or `iCCP`), JPEG drops its APP segments but JFIF and Adobe and its comments (so EXIF
orientation is not kept), GIF drops comments, plain text and application extensions but the loop count,
and WebP drops its EXIF, XMP and ICC chunks. Music must be well-formed Ogg Vorbis or Opus (every page's
checksum checked; its comments and cover art are blanked in place), MP3 (its ID3 and APE tags removed) or
WAV (only its `fmt `, `fact` and `data` chunks kept). Data files must be UTF-8 JSON. Any bytes after the end of a
picture or sound file are dropped. The installed manifest records the stored files' sizes and hashes. A newer version replaces the installed one, as a catalog update does. An
Experience file cannot replace a package of another kind with the same id.

An experience is never accepted as a package zip. An agents catalog lists one only with an artifact URL
ending in `.experience.json`. The Engine installs that file through the same reader, checks and stripping,
and refuses it unless its manifest is the one the catalog lists. A catalog entry that is an experience
(`kind` `experience`, or the `game-surface` slot) with any other artifact is refused before anything is
downloaded, and the first-start catalog install skips experiences. Experiences already installed keep
working.

Pixelforge 0.45.0 exports an experience as this file, and only opens experience files.

### Capability API 1.18: keep experience setup in the Game wizard

A `game-surface` package can declare `contributions.gameSurface.setup` with schema
version 2 and Capability API 1.18. The Engine keeps its usual seven setup steps,
including Party, goals, models, and lorebooks. The Engine offers experiences only for new games;
reopening setup for an existing game preserves its experience and package config.
Packages without this declaration retain their legacy setup dialog.

```json
{
  "setup": {
    "seed": { "key": "seed", "label": "World seed" },
    "config": { "generate": true, "packWanted": true },
    "requires": { "enableCustomWidgets": false }
  }
}
```

All three fields are optional. The declared seed appears beneath the selected
Experience with a Randomize button. The seed is an unsigned whole number from 0
to 4294967295; blank, fractional, negative, exponent, or hex input blocks Start.
The host writes the numeric seed and declared constants to `experienceConfig`;
`config` cannot contain the seed key. Constants must serialize to at most 8,000
characters. A seed label is package-authored display text; omit it to use the
Engine's localized label.

A declared widget requirement is enforced while the experience is active. The
host sets the control to the declared value, locks it, and explains which
Experience set it. A setup-file import cannot override the declared value. The
player's own earlier choice is kept unchanged and is restored as soon as the
Experience is turned off. The spatial-map setup controls are hidden for these
Experiences, so the wizard does not open a separate map draft, template, or builder.

The Lorebooks step can select up to 100 individual enabled entries, including
entries from unattached books. Disabled books, entries, and chat exclusions are
respected. These ids travel in `GameSetupConfig.activeLorebookEntryIds`. On
`/game/setup` they are additive forced entries: they skip probability rolls but
retain ordinary token limits. Global, character-bound, and attached lore still
participate in the ordinary scan. Packages can read the same selected ids from
the setup config for their own world-generation request. Imported entry ids that
do not exist on this machine are reported and skipped.

A setup-file import restores an installed compatible experience and its valid
numeric seed, but discards arbitrary package config. The current manifest supplies
constants again. If a file has no usable experience seed, the
prefilled random seed stays. Existing games skip experience imports with an
explanation. Creation snapshots retain the experience name and seed for the setup
summary.

Use the existing startup-readiness declaration independently when the world must
be prepared before the opening turn. Declare API 1.18 as the package minimum;
older hosts cannot interpret this setup declaration.

### Capability API 1.71: read messages as agents read them

In Roleplay, a message can include whispers that are not part of its `content`. Every agent the Engine
runs reads them, and a package that reads the chat itself can now read the same text. Each record
from `persistence.listMessages(chatId)` gets `agentContent`: the message as Engine agents read it.
Each whisper appears in its place, marked `[Private whisper to <name>: …]`, and the text of a message that is only
a whisper is its whispers. A masked phrase appears as `[mask: show="…" truth="…"]`; the player reads only `show`.
A document that a character hands over, such as a letter, comes after the
message. The player's private notes are left out.

`agentContent` is there only in Roleplay chats. It is missing in other modes and in a hosted
multiplayer room, where everyone sees what agents write. `content` never changes: it is still the
public text. `extra` doesn't change either: it is the message's saved data, with every whisper in it,
in every mode. Never show text built from it to players or characters a whisper was not for, and never
show the truth of a mask.

```ts
const messages = await api.runtime.persistence.listMessages(chatId);
const history = messages.map((message) => message.agentContent ?? message.content);
```

Older Engines leave the field out, so a package that reads
`agentContent ?? content` does not need to declare 1.71. It needs the `chat-read` permission, like
`listMessages`. Whispers are private: anything a package writes from them, such as a note or a memory,
can reach characters the whisper was not for.

### Capability API 1.68: embed search queries as queries

`embeddings.embed(texts, signal?, inputType?)` takes a third argument: pass `"query"` for search
text, such as a recall query. Texts default to `"document"`. Some embedding models expect a prefix
on queries, and some also on documents: e5 and nomic-embed-text use one of each, and Snowflake
Arctic Embed v2 prefixes only queries. The Engine adds the right one. Recall is worse when a query
is embedded as a document. Other models, including the built-in MiniLM embedder, get no prefix
either way. The input type does not change `spaceId`, so stored vectors stay comparable and nothing
needs re-embedding.

```ts
const embeddings = await api.runtime.resolveEmbeddings();
const [queryVector] = (await embeddings.embed([query], signal, "query")) ?? [];
const memoryVectors = await embeddings.embed(memoryTexts, signal); // documents
```

An older Engine ignores the third argument, so a package can always pass it and
does not need to declare 1.68. Pass the input type as the third argument, never in an options
object: an older Engine passes the second argument straight to the provider as an abort signal.

### Capability API 1.67: open a character in the editor

The browser view gets `openCharacter(characterId, { tab })`. It opens the character editor, on the
given tab when there is one, so a package can send the user to a card field it reads. Older Engines
do not have it: check that `openCharacter` exists before you show the link.

Since #9191 `tab` also takes a section inside a tab: `character-sheet`, `image-instructions`, `sprites` or
`gallery`, all in the **Images** tab. `sprites` and `gallery` were tabs before, so old links keep working. The
character's selfie instructions (`conversationImageInstructions`) moved from `convo` to `image-instructions`;
an Engine from before #9191 does not know that id and opens the editor at the top.

```ts
if (typeof props.openCharacter === "function") props.openCharacter(characterId, { tab: "image-instructions" });
```

### Capability API 1.66: scenes from package threads

A roleplay scene usually branches from a Conversation (`/scene`). A package holding the new `scenes`
permission can let its own threads, such as a direct-message thread, be the origin instead. The scene
is an ordinary scene chat: the same planner, prompt-preference dialog, scene instructions, End scene,
Discard and Convert controls, and the same character memory when it concludes. The package handles the
thread side: what the planner reads, the lock while the scene runs, and what happens with the recap.

```ts
export async function activate({ api }) {
  api.registerSceneOrigin({
    // Planning context, or null when the thread no longer exists.
    getContext: async (threadId) => ({
      characterIds: [creatorCharacterId],
      personaId,
      connectionId: null, // the Engine's default connection
      transcript: [{ speaker: "Mina", content: "Come to my shoot tonight?" }],
      notes: "Stage persona, limits and anything else the scene writer must respect.",
    }),
    // Lock the thread. Return false when it already has an active scene.
    claim: async (threadId, { sceneChatId, characterIds }) => lockThread(threadId, sceneChatId),
    // Unlock and receive the outcome.
    release: async (threadId, end) => {
      if (!(await holdsLock(threadId, end.sceneChatId))) return;
      if (end.kind === "concluded") await saveRecap(threadId, end.summary);
      await unlockThread(threadId);
    },
  });
}
```

The browser view (`home-browser-tab`) receives these props:

- `startScene({ originId, prompt?, planHint?, plan?, data?, initiatorCharacterId?, initiatorName? })` opens the
  scene prompt-preference dialog, plans and creates the scene, and opens its chat. Pass `plan` (a
  `SceneFullPlan`: name, description, hidden scenario, first message, scene system prompt, rating,
  relationship history, participation guide, background, cast) to write the scene yourself; the
  dialog and the Engine planner are skipped and the scene is created exactly as planned. It resolves to
  `{ chatId }`, or `null` when the user cancels or creating fails (the user sees why). The helper always
  uses the package's own id. The helper is for convenience and is not a security boundary: the scene routes accept any package
  id, so `getContext` must return only what the player may see in that thread anyway.
- `openChat(chatId)` goes to a chat, for a "Go to scene" button on a locked thread.
- `focusSceneOriginId` is the thread to show when the user comes back from a scene (Back, End scene,
  Discard). Call `onFocusSceneOriginHandled()` once you have shown it.

Rules worth knowing:

- `data` is this scene's own settings, a plain JSON object of at most 4,000 characters. The Engine
  keeps it with the scene and passes it to `claim(originId, { sceneChatId, characterIds, data })` and
  to `release` as `end.data`, so each scene can decide for itself: `claim` may admit a scene without
  locking (return `true` and store nothing), and `release` may unlock without taking the recap, or
  take it with the scope that the scene asked for.
- Only `getContext` is required. A package that just wants to start scenes leaves out `claim` and
  `release`: nothing is locked, any number of scenes can run from the same origin, and nothing is
  delivered when they end (**Back** still returns to the package). Leave out only `release` to lock
  without receiving the outcome, or only `claim` to receive outcomes without a lock.
- One provider per package; registering again replaces it, and deactivating removes it.
- `characterIds` must be Engine characters; unknown IDs are dropped, and a context without one known
  character is refused. An unknown `personaId` is treated as none. `notes` is given to the
  planner and, with the transcript, to the scene writer as hidden context. It has no fixed length, and
  is shortened only when it does not fit the model's context window.
- `claim` runs after the scene chat exists. `false` discards it with a 409; a throw discards it with
  a 503. `getContext`, `claim` and `release` each have 8 seconds: a late `getContext` or `claim`
  counts as a failure (503, the scene chat is removed), a late `release` is logged and dropped.
- `release` gets `concluded` (with `summary`, `description`, `scenario`, `rating` and the cast),
  `abandoned`, `deleted` or `converted`. It must be idempotent and must ignore a scene that does not
  hold the lock. A release that throws, or that arrives while the package is inactive, is logged and
  dropped: the scene chat stays ended either way, so reconcile a stale lock by reading the scene chat
  with `chat-read`. Its metadata has `sceneStatus`, and a concluded scene also has `sceneSummary`.
- The Engine writes nothing into a Conversation for a package origin. Character memory is stored on
  conclude exactly as for a Conversation scene.

`scenes` is refused on a manifest that declares a `capabilityApi` older than 1.66.

### Capability API 1.376: Home browser fullscreen

A `home-browser-tab` view receives `capabilityProps.browserFullscreen`:

- `active`: whether this package currently fills the Home browser content area.
- `setActive(boolean)`: enter or leave fullscreen for this active package.
- `enterLabel` and `exitLabel`: localized accessible labels for the toggle.

This is in-app fullscreen: Home's tabs, address bar and bookmarks are hidden, while the Engine
topbar stays available. It does not call the browser Fullscreen API or require browser fullscreen
support. The state is temporary and resets on navigation away from the package or Home. Keep an
exit button available on every package screen and use `aria-pressed` to reflect `active`. Prop updates
must update the button without replacing unfinished forms. Packages depending on this control
declare capability API 1.376 or newer; older packages can keep their existing layouts.

### Capability API 1.814: cache the stable part of a package prompt

A package that writes with `api.runtime.languageModels` can mark where the part of its prompt that is the same on every call ends: set `cacheBreakpoint: true` on a message passed to `chatComplete`. The prompt up to and including that message is cached, so later calls that start with the same text pay less for it. Put the instructions, character sheets and story so far first, keep them byte for byte the same from call to call, and put what changes after the marked message.

The call follows its connection's **Enable prompt caching** like any other call on that connection (1.840). With it off, the Engine asks for no caching and ignores the marker, though providers that cache on their own, including Claude (Subscription), still cache. With it on:

- Anthropic: the Engine puts a cache breakpoint on each marked message, system messages included, and adds none of its own. A call with no marked message is cached where the connection caches: the last system message and the message at **Cache depth**. The cache lasts 5 minutes, or 1 hour (see 1.815). A cache write costs more than the normal input price, once, and a cache read costs a fraction of that price; the exact rates depend on the model, so see Anthropic's model pricing. Anthropic takes at most four breakpoints: with more marked messages, the last four count. A marked message with no text marks the message before it instead. A prefix shorter than the model's minimum is not cached and costs as usual.
- OpenAI, Gemini, xAI and DeepSeek cache identical prefixes on their own: the marker changes nothing.
- OpenRouter does not take the marker: the call is cached where the connection caches. Custom OpenAI-compatible endpoints ignore it.
- Claude (Subscription): the Agent SDK caches on its own and the marker is not sent.

`usage` reports `cachedPromptTokens` (read from the cache) and `cacheWritePromptTokens` (written to it) when the provider reports them. `promptTokens` stays counted the provider's way. On Anthropic and Claude (Subscription) it is only the input neither read from nor written to the cache, so the whole prompt is `promptTokens + cachedPromptTokens + cacheWritePromptTokens`, and `promptTokens` drops to the uncached tail once a call is cached. OpenAI-compatible routes (OpenRouter included) and Gemini already count the cached tokens in `promptTokens`, so adding them again counts them twice.

Older Engines ignore the field, so a package can always set it. Declare 1.814 when the package relies on the caching or on the cache usage.

```ts
const model = await api.runtime.languageModels.resolveForRequest({ connectionId });
const result = await model.chatComplete([
  // Marking the instructions too keeps them read from the cache when the story so far changes.
  { role: "system", content: instructions, cacheBreakpoint: true },
  { role: "system", content: storySoFar, cacheBreakpoint: true },
  { role: "user", content: nextTurn },
]);
const cacheRead = result.usage?.cachedPromptTokens ?? 0;
```

### Capability API 1.815: choose how long a package prompt stays cached

`chatComplete` takes `cacheTtl: "5m" | "1h"`: how long the call's prompt stays cached on Anthropic and on Claude through OpenRouter. When the connection's **Extended token caching (1 hour)** is on, the cache lasts an hour whatever the call asks (1.840). When it is off, `"1h"` asks for an hour, and `"5m"` or leaving it out gives 5 minutes. Ask for `"1h"` when the same prefix comes back more than five minutes apart, for example a story's context that each scene reuses while the player reads. A 1-hour cache write costs more than a 5-minute one, so it saves money only when the prefix is read again within that hour.

On a connection with **Enable prompt caching** off the option changes nothing, since nothing is cached. Providers that cache on their own (OpenAI, Gemini, xAI, DeepSeek) ignore it. Claude (Subscription) caches either way: `"1h"` or the connection's 1-hour cache asks the Agent SDK for an hour, `"5m"` asks for 5 minutes, and with no `cacheTtl` Claude's default for the account applies, as in its chats.

Older Engines ignore the option, so a package can always pass it. Declare 1.815 when the package relies on it.

### Capability API 1.851: help icon

`__MARINARA_HOST__.components.HelpTooltip` is the Engine's shared `?` help icon: pass `text` (and optionally
`label`, `ariaLabel`, `side`, `wide`, or `icon: "info"`). It shows on hover or tap, and opening one closes any other.
Feature-detect it; no permission is required.

### Capability API 1.859: right-click context menu

`__MARINARA_HOST__.components.ContextMenu` is the Engine's shared point-anchored right-click menu: pass `x`, `y`,
`items` (each `{ label, onSelect, icon?, disabled?, destructive?, hint?, checked?, toggle?, dividerBefore? }`), and
`onClose`, plus optional `align`, `side`, `autoFocus`, `destructiveTone`, `zIndex`, `catchOutside`, or `targetDocument`
for popped-out windows. Feature-detect it; no permission is required.

### Capability API 1.850: runtime lorebook placement and grouping

`api.registerLorebookProvider(handler, { timeoutMs })` lets a package return lorebook entries for Engine placement. The options argument is optional. It requires
the `prompt-context` and `chat-read` permissions (the handler receives message text in `scanMessages`) and a
`registerLorebookClaims` claim for the current chat. Feature-detect the
optional method, or declare capability API 1.850 when the package requires it. Registration returns a cleanup
function; deactivation removes the provider and rejects registrations from the ended activation.

The handler receives `(request, context)` and returns `{ entries, handledLorebookIds?, diagnostics? }`.
`request` contains `chatId`, `chatMeta`, `characterIds`, `personaId`, `activeLorebookIds`, `excludedLorebookIds`,
`scanMessages`, `presetOutletNames`, `previewOnly` and `generationTriggers`. Exclusions here contain user and host
exclusions, without package claims. `presetOutletNames` lists unique, trimmed names from `{{outlet::name}}` macros
in enabled preset sections; disabled sections and groups are omitted. Names remain case-sensitive.
`context` identifies the package and version and carries the caller's capability context. Each provider gets its own
copy of `request`, arrays and `chatMeta` included, so changing it affects neither the Engine's scan nor another
provider; the claim lists and other host scan state are not part of it.
`request.mode` is the authoritative chat mode, ahead of `chatMeta.chatMode` and `chatMeta.mode`. `regenerateMessageId`
identifies the message a swipe replaces, and is always `null` (never `undefined`) when there is none: a new reply, or a
scan with no reply at all such as the preset editor's preview. `currentLocation` is null without a map owned
by the current mode; otherwise it contains `{ locationId, path, lorebookEntryIds }` from the resolved World Maps location.
Previews run the same provider with `previewOnly: true`; the handler should return the entries it picks without recording state.
Providers do not run in hosted multiplayer rooms or for exact player-selected entry lists. A Conversation chat's
Peek prompt does not run lorebook providers (it passes no provider scan), so provider lore shows in generation but
not there.

Every contribution requires `lorebookId`, which must be claimed by the returning package. Engine warns and drops
unclaimed contributions. With `entryId`, Engine resolves the enabled stored entry and verifies that it belongs to
that lorebook. Disabled books, entries and ancestor folders, excluded source agents and user exclusions still win.
Without `entryId`, supply `content`; `id` and `name` are optional, and Engine namespaces the inline id by package.
Inline contributions also require an existing, enabled, claimed book and respect user and source exclusions.
All contributions respect the book's chat scope. Stored entries with missing or inactive source-message swipes are excluded.

| Entry field       | Behavior                                                                                                                                                                                                                                                                                                         |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `content`         | Overrides the raw template of an inline or stored entry. Omission uses the stored content. Engine expands includes and resolves macros before placement.                                                                                                                                                         |
| `position`        | `before`, `after`, `depth` or `outlet`. Defaults to the stored position, or `before` for inline entries.                                                                                                                                                                                                         |
| `depth`, `role`   | Defaults to the stored values, or depth `4` and role `system`. Roles are `system`, `user` and `assistant`.                                                                                                                                                                                                       |
| `outletName`      | Named outlet target. Defaults to the stored name. An unnamed outlet has no injection target.                                                                                                                                                                                                                     |
| `order`           | Interleaves with native entries in the same placement; defaults to the stored order or `100`.                                                                                                                                                                                                                    |
| `groupTag`        | Adjacent visible entries sharing a trimmed, non-empty tag get one wrapper in the preset's `xml`, `markdown` or `none` format. Each Before, After and named outlet bucket groups separately; depth groups also require equal depth and role. Empty content is dropped after macros, so empty groups emit nothing. |
| `score`, `source` | Optional activation metadata retained in scan results.                                                                                                                                                                                                                                                           |

Provider entries are deduplicated by entry id, and the provider's placement takes precedence. Provider entries retain stored images.
Image-only stored entries remain active when resolved text is empty. Stored provider entries use per-chat ephemeral
overrides and consume one count when included in a live turn; previews leave countdowns unchanged. Inline entries
have no persisted countdown. Providers do not advance native sticky, cooldown or delay state, and keep the existing state of their covered books' entries. Provider entries don't
count against the Engine's lorebook token budget: the package chose them and manages its own retrieval budget.

Providers share prompt-context's default 2 s deadline. The registration's `timeoutMs` can extend it to 5 s; a caller's
explicit timeout takes precedence, with the same limits.
A throw, timeout, malformed non-array `entries`, or a provider released or replaced before its turn, or while its
handler ran (a stale result is discarded), returns only that package's claimed books to the native scan.
Providers handle the claims that the scan itself excluded; the claim resolver is not called again. There is one exception to returning books to the native scan: a book that a package without a provider also claims stays with that package's prompt-context contributor
(and its claimed-book fallback if it fails), so a failing provider doesn't put it in the prompt a second time. The preset preview runs no
contributors and no fallback, so it selects the claims of packages that have a provider once, for both the exclusion and
the dispatch: books claimed by a package without a provider stay in its native scan, a provider registered after the
selection is not run for this scan, and the books of a provider released after the selection return to the native scan. User and host exclusions remain in force. A successful `{ entries: [] }` handles the claimed books
without a fallback scan. `handledLorebookIds` defaults to all of the package's claims; an explicit subset leaves the
other claimed books to native scanning. API 1.849 prompt-context contributors keep their existing claimed-book rescan.

### Capability API 1.849: lorebook management for packages

For packages that manage lorebooks themselves, such as the Lorebook Manager: its graph, its retrieval and its
post-turn updater.

**Entry reads and writes** on `api.runtime.resources` (all optional, so feature-detect them):

- `listLorebookSummaries(lorebookIds?)` returns lorebooks with their entries as summaries: `name`, `description`,
  `tag`, `keys`, `secondaryKeys`, `enabled`, `constant`, `locked`, `relationships` and `updatedAt`, with no
  content. Use it for routing, graphs and a cheap model pass over many entries.
- `createLorebookEntry(lorebookId, entry)` creates one entry and returns it, id included.
- `updateLorebookEntry(entryId, patch)` changes only the fields the patch names and returns the entry, or `null`
  for an unknown id. A locked entry is refused unless the patch only unlocks it.
- Both writes are validated by the lorebook editor's schema (a malformed field throws, an unknown one is dropped)
  and keep a character's embedded book in sync, like the editor's own saves.

**Lorebook claims.** `api.registerLorebookClaims(resolver)` needs the `prompt-context` permission. On every scan the
Engine calls `resolver({ chatId, chatMode, chatMeta })`, and the lorebook ids it returns are skipped by the Engine's
own scan in that chat. A claimed book is excluded however it is attached (chat, character, persona or global), and so
do its World Maps `current_location` entries. Use it when the package injects those books itself, through its
prompt-context contributor, so they aren't injected twice.

- The resolver must be synchronous and cheap, so answer from state the package keeps in memory (for example its
  chat bindings). A resolver that throws or returns a promise claims nothing.
- Nothing is written to the chat. Claims end when the package is disabled or uninstalled, and they don't apply in
  hosted multiplayer rooms, where package context doesn't run.
- Claims apply to the scans that build the prompt (generation, a chat's Peek prompt, retries, the lorebook test
  scan) and to the lorebook context agents read there. The preset editor's own preview builds the prompt directly
  and runs no package context, so it keeps claimed books in its native scan. A Roleplay chat with advanced memory
  on is the exception: its preview goes through the dry run, which runs package context and applies claims. Claims don't hide a book from membership checks, `{{include::}}`,
  agent lorebook triggers, or entries the user picks explicitly (Game setup, Game lore picks).
- The scan runs before contributors, so a claimed book is injected only by the package. If its contributor throws,
  times out or isn't registered when the turn runs, the Engine re-scans that package's claimed books the way it would
  have without the claim (keywords, constants, current-location entries; no embeddings or decision statements),
  using the part of the lorebook token budget that the turn's scan left unused, and puts the result where the package's text would
  have gone, so no lore is lost. A book that another claimant delivered that turn is not re-scanned. A book that a 1.850
  lorebook provider handled in the scan (placed it, or returned it to the native scan) is not re-scanned either. The restored entries
  count as the turn's own: an Individual group turn still drops those limited to another character, and their images
  go in. One exception: an Individual group conversation that scans lorebooks per responder gets no re-scan that
  turn. Still return your local result when an optional model call fails. The fallback is only a safety net.
- The chat's Lorebooks section shows "Handled by <package name>" on a claimed book.
  `GET /api/chats/:id/lorebook-claims` returns `{ claims: [{ packageId, packageName, lorebookIds }] }`.

**Longer contributor deadline.** `api.registerPromptContext(contributor, { timeoutMs })` may ask for a deadline
between the default 2 s and 5 s, for a contributor that makes one model call over its candidates. Every second
delays the reply, so return a local fallback when the call runs long, and ask only for what it needs.

**EntityRef.** `LorebookEntry.relationships` keys are bare entry ids, or typed `<kind>:<id>` references to other
things: `char:`, `persona:`, `book:`, `loc:`, `npc:`, `item:`, `itemdef:`, `lore:`. `@marinara-engine/shared`
exports `parseEntityRef`, `formatEntityRef`, `toRelationshipKey` (store entries bare, everything else typed; an entry id that would read back as something else,
such as `loc:5` or `lore:abc`, keeps the explicit `lore:` prefix) and
`remapEntryRelationships`. Duplicating a lorebook remaps links between its own entries and keeps every other
link. Before 1.849 it dropped card, persona and cross-book links.

### Capability API 1.848: host pickers, floating window, and editor deep-links

`__MARINARA_HOST__.components` adds the shared searchable pickers (`CharacterSelect`, `LorebookPickerField`,
`LorebookListField`, `LorebookPickerWindow`, `PickerField`, `PickerListField`, `PickerListWindow`) and
`FloatingWindow`. Packages rendered in an agent detail view also receive `onOpenCharacter(characterId)` and
`onOpenPersona(personaId)` alongside `onOpenLorebook(lorebookId, entryId?)`, where passing `entryId` jumps straight
to and expands that lorebook entry. No permission required.

### Capability API 1.847: switched-off lorebook folders

Each record from `runtime.resources.listLorebooks()` carries `disabledFolderIds`: the ids of the folders that are
switched off, and of every folder inside one. Play skips an entry whose `folderId` is in the list, whatever the
entry's own `enabled` says, so a package that builds prompts from lorebook entries should skip it too. Older Engines
leave the field out: treat a missing list as no folder switched off, or declare 1.847.

```ts
const books = await api.runtime.resources.listLorebooks(ids);
for (const book of books) {
  const off = new Set(book.disabledFolderIds ?? []);
  const entries = book.entries.filter((entry) => !off.has((entry as { folderId?: string | null }).folderId ?? ""));
}
```

### Capability API 1.853: add and change wardrobe items

Packages can add an outfit or Form to a character or persona card, and change one item. Both need `character-write`,
are queued with the editor's saves of that card, and need no card version. Older Engines leave the methods out,
so check for them. There is no delete: chats store item ids.

- `wardrobe.addItem(ownerId, { name, kind, summary?, description?, tags?, triggerTags?, default? })` adds the item at
  the end and resolves it as `list` shows it, with its new id. `kind` is `"outfit"` or `"form"`.
- `wardrobe.updateItem(ownerId, itemId, changes)` changes the fields given and resolves the item. `null` clears
  `summary`, `description`, `tags` or `triggerTags`. The id never changes, and `itemId` must be an id, not a name.
- `summary` is new on `list` too: the one-line description the Character Tracker and Persona Stats see when they pick
  outfits, empty when none (they then read the start of `description`). It is cut to 120 characters.
- `default: true` (outfits only) makes the item the default outfit in place of any other; `false` stops it being the
  default. `triggerTags` entries that aren't among `tags` are dropped, as with `setTags`.
- Pictures and sprite folders can't be written. Fields an item has that packages can't see stay as stored, and so do
  the items a call doesn't touch.
- Both throw for an unknown owner or item, an unknown or malformed field, a missing name or kind (`addItem`), a Form
  marked default, or a full wardrobe. Nothing is saved then.

### Capability API 1.846: open package guides from an agent page

Every installed package detail view (`view="detail"`) receives `onOpenDocs?: (guideId?: string) => void`
in `capabilityProps`. Call `onOpenDocs()` to open the package's documentation modal on its overview,
or pass a registered topic ID (such as `onOpenDocs("setup")`) to open that topic directly. Missing or
invalid slugs fall back to `"overview"`. Older Engines leave `onOpenDocs` undefined, so check
`props.onOpenDocs?.(...)` before calling it or declare `1.846`.

Packages using `"header": "engine"` also show the Engine's **Read how this agent works** book button in
the header next to **Manage package** automatically.

### Capability API 1.845: Forms and the default outfit, Form keywords

- When a character wears a Form whose description replaces Appearance, the card's default outfit is removed. `wardrobe.active(ownerId, { chatId })`
  then returns `outfit: null` with no `outfitIsDefault`, unless the chat picked an outfit to wear with the Form. A
  Form without a description keeps the default outfit on. A pick of the default outfit where it would be worn anyway reports
  `outfitIsDefault: true`.
- Forms take keyword tags too: `wardrobe.list` gives Forms their `triggerTags`, and `wardrobe.setTags` keeps them.
  Older Engines drop keywords on Forms.

### Capability API 1.844: the chat's player

A chat's player can be a card from Personas or a card played from Characters, and a card can move between the two
libraries without leaving its chats. `getChat` and `listChats` now give each chat `player`: the card's `id` and the
`library` it lives in now, or `null` when the chat has no player or its card no longer exists.

`personaId` stays the stored Personas field. It is empty when the user plays a card from Characters, and it still
holds a persona's id after that card moves to Characters, so read `player` to know who the user plays. Older Engines
leave `player` out; fall back to `personaId` there.

```ts
const chat = await api.runtime.persistence.getChat(chatId);
const playerId = chat?.player !== undefined ? (chat.player?.id ?? null) : (chat?.personaId ?? null);
```

### Capability API 1.843: keyword tags

An outfit's tags can work as keywords (a Form's too, since 1.845). When one of the last two messages names a keyword (whole word, ignoring case), `<current_wardrobe>` reminds the narrator that the owner has that outfit or Form, at most three per person and turn. The tags themselves are never sent to the model.

- `wardrobe.list(ownerId)` gives each item `triggerTags`: the tags that are keywords, a subset of `tags`, empty when none (and on forms before 1.845). Older Engines leave the field out.
- `wardrobe.setTags(ownerId, itemId, tags, { triggerTags })` sets which tags are keywords. Entries that aren't in `tags` are dropped. Forms take them since 1.845. Without `triggerTags`, the stored keywords stay wherever their tag is still there, so removing a tag removes its keyword. The call still resolves the tags as stored; read `list` for the keywords. Older Engines ignore the options.

```ts
const { wardrobe } = context.api.runtime;
// Make "party" bring up the club outfit when the chat mentions it.
await wardrobe?.setTags(villagerId, "club", ["party", "night"], { triggerTags: ["party"] });
```

### Capability API 1.842: the default outfit

A card can mark one outfit as its default: what a chat wears while it picks no outfit. It works like a picked outfit in the prompt and for images and sprites, but adds no post-history reminder.

- `wardrobe.list(ownerId)` marks that item with `default: true`. Other items, and older Engines, leave the field out.
- `wardrobe.active(ownerId, { chatId })` returns the default as `outfit` when the chat picked none, with `outfitIsDefault: true`. When the chat removed the outfit, including the default, `outfit` is `null` and `outfitOff: true`.
- `wardrobe.setActive(ownerId, { chatId, outfitId: null })` clears the pick, so the default outfit is worn again. `setActive(ownerId, { chatId, outfitOff: true })` removes the outfit, including the default. Passing both `outfitOff` and an `outfitId` throws. Older Engines ignore `outfitOff`, so check `capabilityApi` first when it matters.

```ts
const { wardrobe } = context.api.runtime;
const now = await wardrobe?.active(villagerId, { chatId });
// Swimming: take everything off, even the usual clothes, until the scene puts something on.
if (now?.outfit) await wardrobe?.setActive(villagerId, { chatId, outfitOff: true });
```

### Capability API 1.841: wardrobe tags

Wardrobe items can carry tags, like `date`, `formal` or `sportswear`. Users add them in the card editor to label outfits, and they are never sent to a model, so a package can pick or sort outfits by tag without a model call.

- `wardrobe.list(ownerId)` items have `tags`: an array of strings, empty when the item has none. Older Engines leave the field out.
- `wardrobe.setTags(ownerId, itemId, tags)` replaces one item's tags and leaves the rest of the card alone. It resolves the tags as stored: trimmed, at most 40 characters each and 20 per item, with duplicates dropped ignoring case (the first spelling stays). `[]` clears them. The call is queued with the editor's saves of that card and needs no card version. It needs `character-write`, and throws for an unknown owner or item. Older Engines leave it out, so check for it.

Like every package write to a card, a tag change can be overwritten when the user saves an editor draft of that card opened before it; the editor sends its whole wardrobe. Use `setTags` rather than `resources.updateCharacterExtensions` for tags: the latter call replaces the whole `wardrobe` value, so any item the package didn't send back is lost.

For example, an app agent dresses two villagers for a date with one of their `date` outfits, and a manager package tags an untagged wardrobe once:

```ts
const { wardrobe } = context.api.runtime;
const items = (await wardrobe?.list(villagerId)) ?? [];
// Tags keep the spelling the user typed, so compare without case.
const dateOutfits = items.filter(
  (item) => item.kind === "outfit" && item.tags?.some((tag) => tag.toLowerCase() === "date"),
);
const outfit = dateOutfits[Math.floor(Math.random() * dateOutfits.length)];
if (outfit) save.villagers[villagerId].outfitId = outfit.id;

// A manager with character-write: one model run suggests tags, then each item is written alone.
for (const [itemId, tags] of Object.entries(suggestedTags)) {
  await wardrobe?.setTags?.(villagerId, itemId, tags);
}
```

### Capability API 1.840: package calls follow the connection's prompt caching

A `chatComplete` call through `api.runtime.languageModels` follows its connection's **Enable prompt caching**, **Cache depth** and **Extended token caching (1 hour)** like any other call on that connection. Sections 1.814 and 1.815 say what each setting does to a package call.

Before 1.840, Anthropic cached a marked call even with the connection's caching off but never an unmarked one, OpenRouter got no `cache_control` on a package call, Claude (Subscription) took the connection's 1-hour cache only on marked calls and never `"5m"`, and `cacheTtl` won over the connection's 1-hour cache. A package needs no change. Declare 1.840 only when it relies on this behavior.

### Capability API 1.839: wardrobe

`api.runtime.wardrobe` reads a character's or persona's authored wardrobe. A missing `wardrobe` means an older Engine. An app agent can keep clothing choices in its own save without changing a chat's picks.

- `list(ownerId)` returns `{ id, name, kind, description, spriteFolder, pictures }` items. `kind` is `"outfit"` or `"form"`, `description` is the item's prose, and `spriteFolder` is the linked folder's name or null when unlinked or deleted. Pictures carry an `index` and an optional `label` from the saved caption, never a storage path. Unknown owners return an empty list.
- `readPicture(ownerId, itemId, index)` returns `{ base64, mimeType }`, or null when the picture is gone. These reads need no permission.
- `active(ownerId, { chatId })` reads the chat's `{ outfit, form }` with `chat-read`. Missing chats and stale item ids return null slots.
- `setActive(ownerId, { chatId, outfitId?, formId? })` changes the chat's picks with `chat-write`. Omitted slots stay as they are; null clears a slot. Each id must name an existing item of the matching kind. The narrator, Illustrator and sprites follow the new pick from the next reply on. An open chat shows it once it reloads the chat, which it does after every reply, so a change made during a turn (a tracker agent) appears with that reply; a change made while the chat sits idle appears on the next one.

`sprites.resolve` also takes `wardrobeItem`, the item's id. Its live folder takes precedence over `outfit`; an unknown item or deleted folder leaves the usual outfit matching in place. It uses the same folder rule as chat: Outfits allow stand-ins for missing expressions, while a Form stays within its folder for a sprite family that the folder contains. The client `/api/sprites/:ownerId/match` route accepts the same parameter.

For example, an app agent dresses a villager in "Rain gear" in its own save and shows that outfit's happy sprite. If no saved sprite matches, it reads the wardrobe pictures as references for image generation:

```ts
const { wardrobe, sprites } = context.api.runtime;
const item = (await wardrobe?.list(villagerId))?.find((entry) => entry.name === "Rain gear");
if (item) {
  save.villagers[villagerId].outfitId = item.id;
  const picture = await sprites?.resolve(villagerId, {
    kind: "expression", expression: "happy", wardrobeItem: item.id,
  });
  if (picture?.source === "selected" || picture?.source === "library") return picture.sprite.url;
  const references = (await Promise.all(item.pictures.map(({ index }) =>
    wardrobe!.readPicture(villagerId, item.id, index),
  ))).filter((image) => image !== null).map((image) => image.base64);
  // Pass `referenceImages: references` when generating the missing happy picture.
}
```

### Capability API 1.838: persona records carry the card

`runtime.resources.listPersonas()` and `createPersona()` return a persona the way `listCharacters()` returns a character:

- `data` is the persona's authored card (a CharacterData object). Name, description, personality, scenario, example dialogue and tags sit at its top level; backstory, appearance, about me, colors, image appearance and the status bars (`personaStats`) sit in `data.extensions`.
- `comment`, `avatarPath`, `isActive` (the stored text `"true"` / `"false"`), `createdAt` and `updatedAt` sit on the record.
- `data.avatarPath` repeats the record's `avatarPath`, so a package that still reads the flat row keeps the real portrait path. It is a compatibility copy, not part of the card: read `avatarPath` from the record.

Before 1.838, `data` was the flat persona row (`data.appearance`, `data.tags` as JSON text). Read both shapes, preferring the record fields and `data.extensions.<key>`, so one package version works on older and newer Engines. The writes (`createPersona`, `updatePersona`) take the same fields as before.

### Capability API 1.858: clean speech text the way Speak does

`services.tts.ttsService.cleanSpeechText(text)` returns the text a line should speak after the user's saved text to speech settings clean it. Speak and auto-play run every line through the same cleanup, so a package that voices its own lines with `speak` or `speakSequence` skips what the user chose to skip there, such as bracketed text, tag content and code blocks, and drops markdown and scene tags. It returns `""` when nothing is left to say, so skip that line.

- It is synchronous. It reads the settings Speak has already loaded and never calls the server. Until they have loaded, the default settings apply.
- The result is plain text on one line for synthesis. Keep showing the original text.
- It cleans text only. It does not pick out dialogue for **Only read dialogues**, and it does not split a reply into speakers or choose voices; Speak does those separately. With **Only read dialogues** on, `cleanSpeechText('She walks. "Hello."')` still returns the narration, so a package that voices narration decides for itself whether to skip it.
- Pass the cleaned text to both `prepareAudio` and the later `speak` or `speakSequence`. The cache finds a clip by its `cacheKey` alone, so a clip prepared from the raw text would play in place of the cleaned line.

It needs no permission. Older Engines leave the method out, so check `typeof ttsService.cleanSpeechText === "function"` and keep your own cleanup as the fallback. Declare 1.858 only when the package cannot work without it.

### Capability API 1.835: prepare voice clips ahead

`services.tts.ttsService.prepareAudio(text, options?)` makes a line's clip into the shared audio cache without playing it. Call it with the same text and options a later `speak` or `speakSequence` will use: `cacheKey`, `cacheAliases`, `voice`, `speaker`, `tone` and `audioConnectionId`. That call then starts playing at once, with no second synthesis.

- A clip already cached, or being made by another call, is not made again.
- Playback is never stopped or changed, so a package can prepare the next lines while one plays.
- A line without text or a `cacheKey` is skipped, since nothing could find its clip.
- `options.signal` stops only the wait. The synthesis already sent goes on and is cached, unless `abortCacheGenerationOnAbort` is set.

It needs no permission. Older Engines leave the method out, so check `typeof ttsService.prepareAudio === "function"` and keep voicing lines as they appear. Declare 1.835 only when the package cannot work without it.

### Capability API 1.834: saved sprites and the artwork rule

`api.runtime.sprites` reads a character's or persona's saved sprites, so a package uses the art the user already has before it draws new art. It needs no permission. Older Engines leave it out, so check for it.

- `list(ownerId)`: every saved sprite as `{ handle, kind, name, label, folder, url, mimeType }`. `kind` is `"expression"` (a face) or `"full-body"`. `folder` is the sprite folder it is filed in, which users often name for an outfit. SVG sprites are left out, since no image model reads them.
- `resolve(ownerId, { kind, expression?, outfit?, selected?, maxReferences? })`: applies the artwork rule, which checks these in order.
  1. `selected`: a saved sprite's handle the user chose, such as the picture of an equipped outfit. It takes priority while it exists: `{ source: "selected", sprite }`.
  2. A saved sprite that already shows the request: `{ source: "library", sprite, match }`. The expression (or pose, for full body) must match by name, and the outfit by folder name or a name facet (`happy_winter_coat`, see [name variants](../characters/sprites.md#name-variants)). With no expression, the outfit's default picture (neutral, idle, default) matches. The right expression in another outfit is not a match.
  3. Saved sprites to draw it from: `{ source: "reference", references }`, up to `maxReferences` (1 to 4, default 4), best first: the outfit's own pictures, the expression in another outfit, then the default face and the default full-body picture. Read them with `read` and pass them as `referenceImages` to `integrations.images.generate`.
  4. `{ source: "none" }`: draw from the character's description.
- `read(ownerId, handle)`: `{ base64, mimeType, transparent }`, or null when the sprite is gone. `transparent` is true when the picture already has a transparent background, so keep it as it is: don't send it through background removal.

Art that the package itself keeps for an explicit choice, such as Otome Hearth outfits or Life Sim seasonal clothing, takes priority over all of this and needs no call. A client view gets the same answer from `GET /api/sprites/:ownerId/match?kind=expression&expression=happy&outfit=winter%20coat`.

```ts
const sprites = context.api.runtime.sprites;
const pick = sprites ? await sprites.resolve(characterId, { kind: "full-body", expression: "wave", outfit }) : null;
if (pick?.source === "selected" || pick?.source === "library") return pick.sprite.url;
const references =
  pick?.source === "reference"
    ? (await Promise.all(pick.references.map((entry) => sprites!.read(characterId, entry.handle))))
        .filter((picture) => picture !== null)
        .map((picture) => picture.base64)
    : [];
// Generate with `referenceImages: references`, and ask for a transparent picture only on a connection that can
// make one (its Transparent backgrounds setting).
```

### Capability API 1.816: animated GIF images

`images.generate` takes `animation: { frameCount?, frameDurationMs? }` on the request and then returns one looping GIF: `mimeType: "image/gif"`, `ext: "gif"`, which `images.save` stores as a `.gif` file. `{}` uses the Engine defaults, 9 frames of 200 ms. The Engine clamps `frameCount` to 2 to 12 and `frameDurationMs` to 20 to 2000 in steps of 10, and chooses the frame size itself: the smallest valid frame in the shape of `width` and `height`, such as 816x816 for a square or 608x1088 for 9:16. Twelve frames of that size stay under OpenAI's documented 8,294,400 pixels.

Only GPT Image 2.6 Flare or Sunburst (`gpt-image-2.6-flare`, `gpt-image-2.6-sunburst`) on an OpenAI connection makes GIFs. A GIF is drawn from the prompt alone: OpenAI makes GIFs on `/v1/images/generations` only, which takes no picture. The Engine refuses these requests before any queue slot or paid call, with an error whose `code` is `"animation-unsupported"`:

- A connection that can't make GIFs (ChatGPT (Codex login), OpenRouter, NanoGPT, ToAPIs, or any other service or model): "This image connection can't make GIFs. Use GPT Image 2.6 Flare or Sunburst on an OpenAI connection."
- A picture, meaning a non-empty `referenceImage` or `referenceImages` entry, or `referenceIsCanvas: true`: "A GIF is drawn from the prompt alone, so it can't start from a picture."

An empty `referenceImages` array or an empty string is no picture. `POST /api/characters/avatar-generation` takes the same `animation` in its body and answers these refusals with 400 `{ error, code: "animation-unsupported" }`. Otherwise its `image` is a `data:image/gif;base64,…` URL.

A GIF request that the service answers with a still picture fails with "The image service sent back a still picture instead of a GIF." That answer was already paid for, so the Engine counts it as a failed attempt, and the request's fallback connection is tried once when it can make GIFs. A fallback connection that can't make GIFs is skipped. The connection's custom parameters can add options such as `complexity` and set `quality`, as on stills, but they can't change the model, size or frames, or add `background`, `output_compression`, `stream`, `partial_images`, `response_format` or `prompt_rewriter`. A GIF request sends `quality` only when it is `low`, `medium`, `high`, `xhigh` or `max`; with the default (Auto) it leaves the field out, so OpenAI's default applies.

An older Engine ignores `animation` and generates a still picture, which you still pay for. Check the Engine before asking, so that you don't pay for a still picture you didn't want:

- A client bundle reads `__MARINARA_HOST__.capabilityApi`.
- A server package reads `api.runtime.capabilityApi`, new in 1.816. Older Engines leave it out, so a missing value means an older Engine.

```ts
const host = context.api.runtime.capabilityApi;
const makesGifs = !!host && (host.major > 1 || (host.major === 1 && host.minor >= 816));
const result = await context.api.runtime.integrations!.images.generate(source, baseUrl, apiKey, serviceHint, {
  prompt,
  width: 1024,
  height: 1024,
  ...(makesGifs ? { animation: {} } : {}),
});
const isGif = result.mimeType === "image/gif";
```

On a 1.816 Engine, catch `code === "animation-unsupported"` to generate a still picture instead. Declare 1.816 only when the package can't work without GIFs. No permission is needed.

### Capability API 1.817: telling a package that a chat was branched

The `long-term-memory:runtime` service can add an optional `chatBranched({ chatId, parentChatId })` method.
The Engine awaits it once when a chat is branched, after the branch route has finished copying (messages,
metadata and snapshots) and before it returns the new chat, so the branch's messages and `branchParentChatId`
metadata are already readable inside the call. A package can use it to fix up the copy before anyone reads it.

Errors and calls slower than a few seconds are logged and ignored; the branch is returned either way. Without
the method nothing changes. Older Engines never call it, so the package must still work when
the call does not happen. No permission is needed.

### Capability API 1.818: embeddings from a connection the package chooses

`api.runtime.embeddingsFor(connectionId)` resolves embeddings from a source the package's own setting names, instead of the agent connection that `resolveEmbeddings()` follows. Unlike `resolveEmbeddings()`, it never falls back to the app-wide **Embeddings** default.

| `connectionId`                                                                    | Resolves                                                                                                                                                 |
| --------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `null`                                                                            | The built-in local MiniLM embedder.                                                                                                                      |
| A connection id                                                                   | That connection's own embedding source: its **Embedding provider**, **Embedding endpoint URL** and embedding model, as **Test embedding** resolves them. |
| An id that names no connection, or a connection without a usable embedding source | `null`. It logs and resolves; it does not throw.                                                                                                         |

The returned host is the same shape as `resolveEmbeddings()`: `spaceId`, `label` and `embed(texts, signal?, inputType?)`, with the same limits (128 texts, 200,000 combined characters) and the 1.68 input type. `embed` resolves `null` when the call fails. Each source has its own `spaceId`, so re-embed stored vectors when the setting changes.

```ts
const runtime = api.runtime;
const chosen = settings.embeddingConnectionId ?? null; // null: the built-in local model
const embeddings =
  typeof runtime.embeddingsFor === "function"
    ? ((await runtime.embeddingsFor(chosen)) ?? (await runtime.embeddingsFor(null)))
    : await runtime.resolveEmbeddings();
const [queryVector] = (await embeddings?.embed([query], signal, "query")) ?? [];
```

Older Engines leave the method out, so check that it exists before calling it, and fall back as the example does. Declare 1.818 only when the package cannot work without it. No permission is needed.

### Capability API 1.820: showing a package in Agent activity

The `chat-activity` slot adds your own card to a chat's Agent activity panel, the one the Agent activity icon
opens, in the chat drawer and in the tracker panel. Declare it in `contributions.slots` and register an `activity`
view; the Engine mounts one element for each active package that has a client entrypoint and that the chat runs
(the package's id is among the chat's enabled agents). It goes after the agents' status and outputs, before the
custom agents' saved outputs.

```json
{ "contributions": { "slots": ["chat-activity"] } }
```

The element gets `chatId` and `onOpenAgentSettings()`, which opens the package's own agent page, plus the ordinary
capability identity and localization props. The Engine adds no frame around the element: draw your own card, and render nothing
when you have nothing to show. Once your client code has loaded, an empty element takes no space. While any package
card is mounted, the panel does not show "No agent activity yet", so show your own idle message if you want one.

The version declaration is required: an Engine older than 1.820 refuses the manifest, so a package that declares `chat-activity` declares
1.820.

#### Showing that a package is busy or needs attention

`__MARINARA_HOST__.stores.agent.getState().setPackageActivity(packageId, chatId, { busy?, alert? })` turns on the Agent
activity icon for that chat (`packageId` is your manifest `id`), wherever the icon is (the chat drawer, its popped-out window and the tracker panel). While any
package reports `busy: true` the icon spins like it does for the chat's own agents; `alert: true` shows its dot. A
field you leave out keeps its value, and an entry with both false is removed. Signals are kept per chat, so switching
chats shows only that chat's.

```ts
const agent = globalThis.__MARINARA_HOST__?.stores.agent?.getState();
agent?.setPackageActivity?.(id, chatId, { busy: true });
try {
  await doWork();
} finally {
  agent?.setPackageActivity?.(id, chatId, { busy: false });
}
```

The Engine never clears a signal on its own, not even when your `activity` element unmounts (the icon matters most
while the panel is closed): your package must clear it, and a reload or `reset()` clears everything. Changing chats leaves it. A busy or alerting
package also counts as activity, so the panel does not show "No agent activity yet"; pair the signal with an `activity`
card so the panel has something to show. Older Engines
leave the method out, so check that it exists, as above. Declare 1.820 only when the package cannot work without it.
No permission is needed.

### Capability API 1.833: list a chat's World State snapshots

`persistence.getGameState(chatId)` returns only the newest committed World State. `persistence.listGameStates(chatId)`
returns the committed snapshot of each message's active swipe, in message order, each in the same record shape as
`getGameState`. A package can read the in-story date the tracker saved for any message instead of asking a model to
find it in the text.

A message with no committed snapshot, a snapshot saved for a swipe the user has not kept, a snapshot whose message was
deleted and a snapshot not tied to a message are left out, so the last entry can differ from `getGameState`. It needs
the `chat-read` permission, like `getGameState`, and is read-only. Older Engines leave the method
out, so check that it exists, as above. Declare 1.833 only when the package cannot work without it.

```ts
const states = (await api.runtime.persistence.listGameStates?.(chatId)) ?? [];
```

### Capability API 1.391: Advanced memory scene summaries and the memory block

`persistence.listChatSummaries(chatId)` also returns `advancedMemory`: the chat's enabled, completed
Advanced memory scene summaries, in the order they were written; a scene summarized again moves to the end,
so use `startMessageId` for story order. Each one has its `id`, `sceneId`, `kind` (`"scene"`), `title`,
`content`, `timeline`, `startMessageId`, `endMessageId`, `audienceCharacterIds`, `sourceFingerprint`,
`updatedAt` and `memory`. Older chats can hold several copies of one scene with the same `sceneId`.
Constant, temporary, excerpt and recollection records are not listed.

The `long-term-memory:runtime` service can add an optional `summaryMemoryInstruction()` method that
returns one paragraph, or `null`. When the chat lists Long-Term Memory as an active agent, the Engine
appends that paragraph to each first-pass request of a scene summary (every part of a scene split into
several) and asks for a `"memory"` string in the same JSON reply. It stores that string untouched and returns it as `memory`; the Engine never parses
it, so the package defines its format. A scene summarized in several parts gets each part's block, joined
by a blank line; the combining requests never see the blocks. The paragraph is capped at 4,000
characters.

`memory` is `null` when the reply had no block, after the user edits the summary by hand, and on records
written before 1.391. Without the method, or in a chat that does not list Long-Term Memory, the summary
request is unchanged.

The block is one flat string written from the whole scene, including messages some participants never
saw; unlike the recap, it has no per-reader sections. A package that shows memories to a character must
filter the records by `audienceCharacterIds` itself.

Older Engines do not return `advancedMemory`: check that it exists, or declare 1.391.

```ts
const scenes = (await api.runtime.persistence.listChatSummaries?.(chatId))?.advancedMemory ?? [];
```

### Capability API 1.390: the Engine draws an agent page header

A package with `contributions.agentDetail` can set `"header": "engine"`. The Engine then draws the
same header as on every other agent page: Back, the store banner and logo, the name, the Active
toggle for the open chat, the **Read how this agent works** book button (since 1.846) and Manage
package. The `detail` view gets two extra props:
`engineHeader: true` and `headerSlot`, an element in the header actions. Hide your own header when
`engineHeader` is set, and render extra header buttons (for example "Add memories" or help) into
`headerSlot`, with a React portal or `appendChild`. `headerSlot` is `null` on the first render, so
wait for the next props update. Without the flag, the package keeps the full page as before.
Declare capability API 1.390 when you set it.

### Capability API 1.389: hide or show messages from the AI

`persistence.setMessagesHiddenFromAI(chatId, messageIds, hidden)` hides messages of one chat from the AI,
or shows them again, as the Engine's summary does with **Hide summarised messages**. It needs the
`chat-write` permission and changes the message and every swipe. A chat that is not found rejects.

- Ids that are not messages of this chat are ignored.
- A message whose visibility the user set by hand is never changed.
- It resolves the ids whose flag this call changed. A message that was already hidden (by the summary,
  for example) is not returned, so record the returned ids and show only those again later.

Older Engines do not have the method: check that it exists, or declare 1.389.

```ts
const hidden = (await api.runtime.persistence.setMessagesHiddenFromAI?.(chatId, messageIds, true)) ?? [];
```

### Capability API 1.388: a service only the Engine can read

Every service a package registers is readable by every other package through `runtime.services.get(key)`. A
service meant for the Engine alone, such as a runtime the Engine calls during generation, takes a third argument:

```ts
api.registerService("my-package:runtime", service, { hostOnly: true });
```

The Engine's own lookup still returns it. `runtime.services.get` returns `null` for it to every package, the owner
included. Releasing the service clears the flag, so the key can be registered again without it. An Engine older than
1.388 ignores the argument, so the service stays readable there; do not rely on `hostOnly` for secrecy on older
Engines.

### Capability API 1.387: read a chat's summaries

`persistence.listChatSummaries(chatId)` returns the summaries the Engine keeps for a chat, so a package
does not parse the chat's metadata for them. It needs the `chat-read` permission, like `listMessages`,
and returns copies:

- `day` and `week`: Conversation summaries by date (`"DD.MM.YYYY"`, a week by its Monday), each
  `{ summary, keyDetails }`.
- `rolling`: the rolling summary entries in the chat's order, disabled ones included (check `enabled`).
  A chat that only has the older single summary reads it as one entry with `origin: "legacy"`, dated
  with the chat's last update time.
- `gameSessions`: a Game's summary of each previous session. Every entry is complete: a missing text
  field reads `""`, a missing list `[]`, an older `revelations` list joins `keyDiscoveries`, and a missing
  `sessionNumber` is the entry's position (from 1). An entry without a date takes the chat's last update time.

A chat without summaries, or one that is not found, gets empty values. Older Engines do not have the
method: check that it exists, or declare 1.387.

```ts
const { day, week, rolling, gameSessions } = (await api.runtime.persistence.listChatSummaries?.(chatId)) ?? {};
```

### Capability API 1.386: open a connection, and raw generation for packages

The browser view gets `openConnection(connectionId)`. It opens the connection editor on that saved
connection, so a package that lets the user pick a connection can offer "Edit connection" instead of
its own provider settings. When the editor closes, Home comes back to the package's tab; leaving the
editor another way, such as opening a chat, does not. The desktop layout unmounts Home, and the
package view with it, while the editor is open: save what the user typed first. Older Engines do not
have it: check that `openConnection` exists before you show the button.

```ts
if (typeof props.openConnection === "function") props.openConnection(connectionId);
```

A browser package can also write text with a saved connection, without a server part of its own:
`POST /api/generate/raw` through the host api client, which adds the CSRF and admin headers.

- `connectionId`: the saved connection. Its saved parameters apply, and `parameters` (`temperature`,
  `maxTokens`, `maxContext`, `topP`, `topK`, `minP`, `frequencyPenalty`, `presencePenalty`,
  `reasoningEffort`, `verbosity`, `serviceTier`, `customParameters`, `enabledParameters`) overrides
  them one field at a time.
- `messages`: 1 to 200 `{ role: "system" | "user" | "assistant", content }`. Adjacent messages of one
  role are merged and the prompt is fitted to the model's context, as for the Engine's own generations.
- `streaming`: `true` answers with server-sent events; otherwise the answer is `{ content, runId }`, or
  `{ aborted: true, runId }`.
- `runId`: your id for the run. `POST /api/generate/raw/abort` with `{ runId }` stops it, and so does
  closing the request.
- `debugMode` (1.386): pass the browser view's `debugMode`. When it is true, or the server runs with
  `DEBUG_AGENTS`, the server logs the final messages sent to the provider and the reply. The body is
  strict, so an older Engine refuses the field: send it only when it is true, from a package that
  declares 1.386.

The events are `raw_started` (`{ runId }`), `token` (the next piece of text), `result` (`{ content }`,
the whole text), `aborted`, `error` (the message), `fallback_used` when the Engine's fallback connection
answered instead, and `done`, always last.

### Capability API 1.50: Professor Mari actions

A package holding the new `mari-actions` permission can offer named actions to Professor Mari. It
registers one service under its own id; Mari's `package_service` tool lists every offered action and
runs one when the user asks for it.

```ts
export async function activate({ api }) {
  api.registerService("mari-actions:my-package", {
    list: () => [
      {
        name: "add-idea",
        summary: "Give a Creator an idea for a post.",
        inputs: { accountId: "The Creator.", text: "The idea." },
      },
    ],
    run: async (name, input, { signal }) => {
      const parsed = schemas[name]?.safeParse(input);
      if (!parsed?.success) return { ok: false, status: 400, error: "Invalid input." };
      return { ok: true, value: await doIt(name, parsed.data, signal) };
    },
  });
}
```

Rules worth knowing:

- The key must be `mari-actions:<package-id>` for the registering package. Registration throws without
  the permission or under another package's id, so an action Mari runs always belongs to the package it
  names.
- `list()` returns `{ name, summary?, inputs? }` entries. Names are 1 to 80 letters, digits, `.`, `_` or
  `-`; other entries are not shown. `summary` and `inputs` are what Mari reads, so write them in plain
  language. Only the first 50 actions can be seen or run, Mari sees at most 40 inputs per action, input
  names are cut at 80 characters and each text at 300 characters.
  `list()` must answer within 5 seconds, or the package's actions are left out.
- `run(name, input, { signal })` is called only with a listed name and a plain JSON object of at most 64,000
  characters. The input comes from a model: validate it against your own schema before doing anything.
  Answer `{ ok: true, value }` or `{ ok: false, status?, error }`; Mari sees the first 2,000 characters
  of the error text. `signal` aborts when the user stops Mari or after 5 minutes; the Engine stops
  waiting at that point, so stop your work too.
- The Engine elides data URLs in `value` before Mari reads it, and truncates long answers. Return ids
  and short text, not files.
- Listing is read-only. Every run counts as a change for Mari's permissions mode: Plan refuses it, and
  Manual waits for the user to accept it. The Engine cannot preview or undo a package action, so no
  change card with an **Undo** button is shown; offer an undo action of your own when a change is hard to take back.
  Because of this, Plan mode also refuses actions that only read.
- Deactivating or removing the package removes its actions.

`mari-actions` is refused on a manifest that declares a `capabilityApi` older than 1.50.

### Capability API 1.36: package achievements

A package holding the new `achievements` permission can add badges to the Home **Achievements** panel,
read whether they are unlocked, and unlock them. The panel shows them under a section headed with the
package name, after the Engine's own badges.

```ts
export async function activate({ api }) {
  api.registerAchievements([
    { id: "first_run", title: "First Run", description: "Ran the package once.", iconPath: "art/first-run.png" },
    {
      id: "ten_runs",
      title: "Regular",
      description: "Ran the package ten times.",
      target: 10,
      readProgress: () => runs,
    },
  ]);
  // Later, when the package decides a badge is earned:
  if (await api.runtime.achievements.unlock("first_run")) celebrate();
}
```

Rules worth knowing:

- Ids are namespaced to `<packageId>.<id>`. A built-in id has no dot, so the two cannot collide. The
  host accepts the local or the namespaced id, and refuses any id the package did not register itself.
- `unlock(id)` resolves `true` only for the call that unlocked the badge. `isUnlocked(id)` and `list()`
  read state; `list()` returns the package's own badges with progress.
- The package does the counting. A ranked badge sets `target` and a `readProgress` callback, both
  or neither; the
  Engine unlocks it on the same pass as its own ranked badges once the count reaches the target. Keep
  the counter in the persistence host. A callback that throws, or does not settle within **2 seconds**,
  reports zero and is logged. As with tools, this bounds asynchronous waits only: synchronous work
  that blocks the event loop cannot be interrupted.
- `iconPath` is a path inside the package's asset root, served from the package assets route. A locked
  card still shows the padlock. When the art fails to load, the card falls back to `icon` (default
  `trophy`).
- `title` and `description` are the display text. A locale pack can override them through
  `capabilityAchievements.<packageId>.<id>.title` and `.description`.
- At most **32 badges per package**. A batch with one invalid entry registers nothing.
- Deactivating or removing the package hides its badges. Unlocks are kept, as with the Engine's own
  badges, and show again when the package returns.

`api.registerAchievements` and `api.runtime.achievements` only exist on an Engine this new, so a
package that uses them declares `capabilityApi` 1.36.

### Capability API 1.35: agent Home widgets

An agent package can offer up to three cards for the Home widget grid. The Engine never places them
automatically: the user adds, hides, and restores them in the **Home widgets** window, where they are
grouped under the agent, and reorders them by dragging them on Home. The Engine controls the grid, the frame, and the layout; the package controls what is
inside the card.

Declare the `home-widget` slot and the widget definitions together:

```json
{
  "schemaVersion": 2,
  "capabilityApi": { "major": 1, "minor": 35 },
  "kind": ["agent"],
  "permissions": ["ui"],
  "entrypoints": { "client": "client.js" },
  "contributions": {
    "slots": ["home-widget"],
    "homeWidgets": [
      {
        "id": "latest",
        "label": "Latest Posts",
        "description": "The newest posts from the feed.",
        "size": "large",
        "iconPath": "art/widget.png",
        "accent": "violet",
        "surface": "solid",
        "header": "banner"
      }
    ]
  }
}
```

- `id` is lower-case kebab case, at most 64 characters, and unique within the package.
- `label` (1–80 characters) is the text in the **Home widgets** window, and `description` (up to 200) is passed to
  the card. A locale pack can override them through `localizations.<locale>.homeWidgets.<id>.label` and `.description`.
- `size` is `compact` or `large`. A large widget takes more room in the grid.
- `icon` is one of the Engine's icon names (`activity`, `bell`, `calendar`, `chart`, `circle`, `clock`,
  `file`, `flame`, `heart`, `image`, `list`, `message`, `sparkles`, `star`, `zap`). `iconPath` is package
  art (`gif`, `jpg`, `jpeg`, `png`, `webp`) and must be listed in `files[]`.
- `accent`, `surface`, and `header` pick from the Engine's presentation presets.

The install is refused when the package is not an `agent` with the `ui` permission and a client
entrypoint, when the slot and `homeWidgets` are not declared together, when two widgets share an id, or
when `capabilityApi` is older than 1.35.

The Engine mounts the package's client element with `view="widget"`. On top of the usual
`packageId`, `packageVersion`, and `localization`, `capabilityProps` carries:

- `widgetId`, `widgetLabel`, `widgetDescription`, `widgetIcon`, `widgetIconPath`, `widgetAccent`,
  `widgetSurface`, and `widgetHeader`: the definition of the card being drawn, so one bundle can draw
  every widget it declares.
- `active`: `true` only while Home is showing and the card is visible. Pause polling and animation when
  it is `false`.
- `onOpenNoodle()`: opens the package's own Home browser tab. Despite the name, it works for any package
  that also declares the `home-browser-tab` slot. Without that tab, it and `onOpenPost` do nothing.
- `onOpenPost(id)`: opens the package's own Home browser tab at one item. `id` is a string of up to 128
  characters; anything else is ignored. The tab's `view="browser"` element then receives
  `focusPostId: id`. It should call `onFocusPostHandled()` once it has shown the item, so that the tab does not focus the item again. Switching to any other tab drops a pending focus.

A widget is a small view of the agent, not a second copy of it. Keep it small, and send the user to the
browser tab for anything larger.

### Capability API 1.34: creatures with their own character sheet

A bestiary creature may include a `sheet`: a character sheet that uses the ruleset's own fields, and it can be
partial. A fight builds the creature exactly as it builds a party member, so its health, defense, saves,
initiative, speed and the abilities on its lists come from the ruleset's own declarations, and the creature
pays for abilities out of its own pools. A creature with a sheet does not set any of `health`, `defense`, `initiativeModifier`,
`speed`, `abilities` or `saves` alongside the sheet, and it may not have block actions of its own:

```json
{
  "capabilityApi": { "major": 1, "minor": 34 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json", "catalogs/creatures.json"] } }
}
```

The install check reads the ruleset's own bytes and every catalog file in the install, exactly as for
1.27. A row on a creature's sheet may carry `_catalog: "<catalog>/<entry>"` for an entry of a
catalog that feeds that list, and the Engine loads those catalogs for the fight along with the
bestiary. The version declaration is required, for the same reason as 1.20 through 1.33: an Engine that cannot read the
key refuses the whole strict catalog file, so a package that ships one declares 1.34. No permission.

### Capability API 1.33: reaction triggers

A catalog entry's `mechanics.reaction` may be an object rather than `true`. `on` names the event that
triggers the reaction, `at` says who the reaction targets, and `cancels` stops the pending action
from happening at all:

```json
{
  "capabilityApi": { "major": 1, "minor": 33 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json", "catalogs/spells.json"] } }
}
```

`on` is `aimed` (before something hits the entry's holder) or `harmed` (after something has hurt
the holder). Setting `on` is what adds the entry to the reaction menu for that event. `at` is `source`, which targets
whoever caused the event, or `chosen`, which keeps the entry's own targets. Only an `aimed` entry
may `cancel`, because an event that has already happened cannot be canceled. The cost of a canceled
action is still spent, because it was paid before anyone was asked to react.

An entry that still uses `"reaction": true` only says that it is not used on the holder's own turn. That is not
enough information to offer it, so it appears on no menu and needs no newer version. The object form requires the version declaration, for
the same reason as 1.20 through 1.32: an Engine that cannot read the object refuses the whole strict
catalog file, so a package that ships one declares 1.33. No permission.

### Capability API 1.32: weapons that limit their own strikes

An attack source may declare `strikesCappedBy`, a boolean column of its own list. Where that column
is set on a row, that row gets a single strike, however many `strikes` the list gives. A weapon
that fires once a turn therefore stays at one shot, while the other rows strike as often as the sheet says.
The feature exists for SRD 5.1's Loading property: "you can fire only one piece of ammunition
when you use an action, bonus action, or reaction to fire it, regardless of the number of attacks
you can normally make."

```json
{
  "capabilityApi": { "major": 1, "minor": 32 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json"] } }
}
```

It needs `strikes` beside it and is refused without one, because a list that gives one strike per spend
already limits every row to one. The version declaration is required, for the same reason as 1.20 through 1.31: an Engine
that cannot read the key refuses the whole ruleset file, so a package that ships it declares 1.32.
No permission.

### Capability API 1.31: host generation integrations

Server packages can call `api.runtime.integrations` to use the current Engine's LLM, image and video services. Declare capability API 1.31 in the package manifest and check that the integration host is available during activation. Older Engines reject the newer API requirement before activating the package. Provider operations require the `network` permission; saving, staging and removing media require `storage`.

- `llm.createProvider(...)` accepts the same connection settings as Engine's provider factory, including custom request parameters and headers. The returned provider supports `chat`, `chatComplete`, `embed`, `maxContextValue` and `maxTokensOverrideValue`. It exposes no credential properties.
- `llm.localSidecar()` returns the host's local sidecar provider through the same facade.
- `llm.withFallback(...)` wraps a provider created by the same package host. It preserves Engine's admission, fallback notifications and provider selection behavior.
- `images.generate(...)` and `videos.generate(...)` use the live Engine implementations, including cancellation, request logging, network checks and media queues. Forward the caller's `signal` and UI `debugMode` when present. From 1.816, an image request's `animation` asks for a looping GIF (see [Capability API 1.816](#capability-api-1816-animated-gif-images)).
- `images.save`, `images.remove`, `images.stage` and `images.sweepStaged` reuse the gallery's safe writes and staged-file lifecycle. `videos.save` and `videos.remove` reuse the video storage path. `images.resolveNovelAiRequestSize` reuses the host's NovelAI size normalization. Video duration and public reference-upload normalization are also available through `videos.resolveDuration` and `videos.resolveReferenceUpload`.
- `speech.transcribe(audio, { filename, mimeType, signal })` sends recorded audio to the speech-to-text server the user set in the **Dictation** job settings in **Connections** and resolves the transcript, or `null` while that server is off, so the package keeps its own transcription. It applies the host's URL policy (`STT_LOCAL_URLS_ENABLED`), size and time limits, and never exposes the saved key. `speech` is optional and needs no newer capability API: check `typeof api.runtime.integrations?.speech?.transcribe === "function"` and fall back on older Engines.

Shared request/result types are exported by `@marinara-engine/shared`. Keep package-specific prompt building and orchestration in the package; call these host entrypoints for provider I/O instead of copying Engine service implementations. Pure helpers and types may still be bundled.

### Capability API 1.881: what a video connection makes

A package that animates a saved Global Gallery picture with `api.runtime.integrations.videos.animateGalleryImage` writes the prompt itself. `api.runtime.integrations.videos.describe(connectionId)` tells it what to write for. It takes the id of a saved video connection and resolves:

- `minSeconds` and `maxSeconds`: the shortest and longest clip in whole seconds. These are the lengths `animateGalleryImage` gets when it asks for 1 second and for 60. A length between them can still change to the nearest one the model has. Both are the same when the service makes only one length from a picture.
- `promptMaxLength`: the most characters of a prompt that reach the service. The Engine shortens a longer prompt, and `animateGalleryImage` refuses one of more than 20,000 characters.
- `startsFromPicture`: `false` when the clip does not open on the picture. The model may take no picture or use it only as a reference, or the ComfyUI or SwarmUI workflow may have no slot for it. Describe the whole scene in the prompt then.
- `instructions`: the user's **Video prompting instructions** on that connection, or `""`. They are for the model that writes the prompt, so give them to that model and do not copy them into the prompt.

It needs only the `network` permission: it opens no picture, and it may ask OpenRouter, NanoGPT or Atlas Cloud what the model takes. It rejects a connection that is missing or is not for videos, as `animateGalleryImage` does. The key, the address and the model stay in the Engine.

Some services, such as NanoGPT, do not tell the Engine how long their clips can be. `maxSeconds` is then 60, the longest length the Engine asks for, and the clip may be shorter.

Call it before you write each prompt, because the user can change the connection at any time. Older Engines leave the method out, so check `typeof api.runtime.integrations?.videos.describe === "function"` and choose a length yourself there. A package need not declare 1.881.

### Package audio

From capability API **1.381**, `__MARINARA_HOST__.services.audio` provides Engine-owned playback and
asset selection. Declare that minor in the package manifest, and update the Engine alongside the package.
Speech remains in `services.tts`; music and sound effects use `services.audio`.
`services.tts.ttsService.speakSequence(requests, id?, options?)` accepts `options.audioConnectionId`
from 1.381, applying that selected speech connection to every chunk while retaining each request's
voice. Leave it undefined for the normal default, or pass `""` to explicitly use legacy TTS settings.
An unknown, deleted, quarantined or non-speech `audioConnectionId` is ignored and normal speech
resolution runs: the saved speech selection, then the default/fallback connection, then legacy settings.
If the saved speech selection itself is unavailable, playback is refused instead of using another
connection. Packages that require a particular connection should validate the saved ID before playback.

To make voice clips before their lines play, see [Capability API 1.835](#capability-api-1835-prepare-voice-clips-ahead).

To clean a line's text the way Speak does before you voice it, see [Capability API 1.858](#capability-api-1858-clean-speech-text-the-way-speak-does).

- `createPlayer()` returns an independent player with `unlock()`, `playMusic(tag, assets?)`,
  `stopMusic(immediate?)`, `playSfx(tag, assets?, loopCount?)`, `setVolumes({ music, sfx })`,
  `setMuted(boolean)` and `dispose()`. Volumes range from 0 to 1. `assets` is a record keyed by tag,
  whose entries have `{ path: string, url?: string }`; paths use the existing Game asset server, while
  `url` can address a package-owned asset. Playback reuses the Engine's crossfade, autoplay retry and
  SFX pool. Call `unlock()` directly in a user gesture when starting audio; browser autoplay rules still apply.
- Keep one player for the mounted package surface and call `dispose()` on unmount. Disposal permanently
  stops that player's audio, releases its context and gesture listeners, and makes later calls do nothing.
  It does not stop Game or another package's player. Create a new player when the surface mounts again.
- `getAssetManifest()` fetches `/api/game-assets/manifest` through the Engine API client and returns
  `{ scannedAt, count, assets, byCategory }`. Each asset has `tag`, `category`, `subcategory`, `name`,
  `path` and `ext`. Pass `manifest.assets` to playback; refetch after adding generated assets if needed.
- `selectDefaultMusic(cue, manifest, { currentTag?, genre? }?)` returns an existing music tag or `null`.
  Cues are `home`, `combat`, `boss`, `happy`, `tense`, `sad` and `bond`. It reuses the Game music scorer
  and only the state-based library; another Game's area/tier tracks and generated package-context
  tracks are excluded. Pass the current tag to keep fitting music stable. Choose again when the cue
  changes, rather than on volume changes. Built-in cues can share a track: this helper does not generate
  music or promise a distinct composition for each mood.

From capability API **1.857**, `registerMusicSource(packageId, source)` lets a package act as the music player
itself, instead of only playing clips. The Engine lists the source in the music-source picker as
`package:<id>`, where `<id>` also names the package's Music DJ prompt template in the Music DJ agent's
settings. Music DJ then runs without Spotify or YouTube tools and hands each `local_music_control`
intent to `source.play(intent)`; in Game mode the Engine calls `source.setScene({ state, tier })`
whenever the scene changes. The source is `{ id, label, play(intent), stop() }` plus optional
`setVolume(v)`, `setMuted(m)`, `setActive(active, chatId?)` and `setScene(scene)`. The package manages
the audio and the player state; the Engine only shows the shared mini player and forwards what the user
chose. `registerMusicSource` returns an unregister function; registering the same id again from the same
package replaces it, and another package registering it is refused. When the user turns the player off
or picks another source, the Engine calls `setActive(false)` and then `stop()`. An error thrown by a source
method is logged rather than passed on. Feature-detect the function for older Engines.

For a generated `{ tag, path }` returned by the Engine, play it with
`player.playMusic(tag, { [tag]: { path } })`. Generation/provider selection stays server-side; packages
must not duplicate provider requests or access saved credentials. Use the Engine's generation endpoint
for opt-in generated music and effects, and keep generated context keys separate for each package world
and cue. A failed or unavailable generated track can fall back to `selectDefaultMusic`.

### Capability API 1.341: host runtime services and shared server libraries

A package server that bundles its own copy of an Engine service runs a second instance of it, with its own state:
its own Intiface connection, its own connection admission, its own chat metadata queue and its own service registry.
Capability API 1.341 adds `api.runtime` members that reach the Engine's live instances instead, and lets package
servers take a few libraries from the Engine instead of bundling them. Every new member is optional in
`CapabilityRuntimeHost`, so check that it exists before using it.

- `runtime.services.get(key)` returns a service a package registered with `api.registerService`, or `null` while it is
  absent or during a shared-room generation. It reads the Engine's own registry, so every package sees it.
  `agent-runtime:` and `mari-actions:` keys always return `null`; only the Engine reads those. It also returns `null` for a service
  registered with `hostOnly` (Capability API 1.388), for every package including its owner.
- `runtime.commands.parse(content)`, `strip(content)` and `instructions()` read conversation commands with the
  Engine's grammar and every package's registered tags.
- `runtime.logger.isLevelEnabled(level)` says whether the Engine logger writes that level now.
- `runtime.persistence.patchChatMetadata(chatId, patch, { touchUpdatedAt })` is the Engine's queued metadata patch,
  with one queue per chat shared with the Engine's own writers, the shared-room guard and write ordinals. Keys in the
  patch replace those keys and every other key stays. `patch` may be a function of the current metadata. Inside
  `withChatLock` for the same chat it runs within that lock: patches made there run one at a time, each reading the result of the previous one,
  and the lock ends once all of them have finished. A patch that a running patch's function awaits (for
  example `await wardrobe.setActive(...)`) is written before that function's own write, so return only the keys you
  changed. A patch started there without `await` has no guaranteed order relative to that write, so await it.
  Like `updateChatMetadata`, it refuses a new reference to
  a global gallery image that no longer exists.
- `runtime.persistence.appendMessages(chatId, messages)` adds messages, each with its first swipe, in one batch and
  returns them. `createChatNote` and `createChatInfluence` add a note or a one-time influence from a conversation to
  its connected roleplay. These four persistence members need `chat-write`.
- `runtime.persistence.updateCharacterStatus(chatId, characterId, { status, activity, duration })` applies a
  `[schedule_update]` the way the Engine does after a Conversation reply: a temporary status on the character card,
  so the character shows it in every chat until it ends. `status` is `online`, `idle`, `dnd` or `offline`, `activity`
  is at most 500 characters, and one of the two is required. `duration` is written as the command writes it (`2h`,
  `30m`); without one, or with one it cannot read, the status lasts 60 minutes, and never more than a week. It resolves
  `{ status, activity, expiresAt }`, or `null` when nothing changed: a status that the user set by hand is kept,
  and a shared room keeps its own routines. It rejects an update that is not valid, a chat that is not a Conversation
  chat and a character that is not in the chat, and it needs `chat-write`. It was added to capability API 1.341 after the
  first Engines that report 1.341 were released, so check `typeof api.runtime.persistence.updateCharacterStatus === "function"`, and
  skip the status change when it is missing.
- `runtime.integrations.admission` is the Engine's connection admission, so a package's background work waits for the
  user's own requests on the same connection. `withProvider(provider, connectionId, mode)` wraps a provider created by
  the same package's integrations, `run(connectionId, mode, operation)` runs one attempt, `tryBackground(connectionId)`
  takes the background slot when the connection is idle, and `isFailure(error)` recognizes the Engine's busy and
  rejected errors. It needs no permission because it only reserves slots.
- `runtime.integrations.haptics` (`status`, `connect`, `executeCommand`) uses the Engine's one Intiface Central
  connection. It needs `network`.
- `runtime.integrations.spotify` (`commandsAvailable`, `playSong`) uses the Music DJ agent's Spotify account.
  `playSong` rejects with `ConversationSpotifyCommandError`; the codes `spotify_unavailable` and
  `missing_playback_scope` mean Spotify is not set up, so drop the command quietly. It needs `network`.
- `runtime.integrations.speech.transcribeLocal(wav)` transcribes a PCM WAV recording with the Local Whisper model
  downloaded in **Connections**, and rejects with the Engine's message when it is not downloaded. It needs `network`.
- `runtime.integrations.images.addToChatGallery(input)` adds an image saved with `images.save` to the chat's
  gallery, and `images.persistToEntityGalleries(input)` adds it to the galleries of the characters and personas it
  shows, as Engine-generated images are. Both need `storage`.

**Never a bundled copy.** When one of these members is missing, the package reports the feature as needing a newer
Marinara Engine. It never falls back to a bundled copy of a stateful Engine service, such as the provider registry,
the local sidecar, connection admission, haptics, Spotify, the logger, a registry or a storage queue, because a second
copy would split state that the Engine keeps in one place. Pure helpers and types may still be bundled.

**Shared server libraries.** A package server may leave `zod`, `adm-zip`, `dotenv`, `nanoid` and `jsonrepair` out of
its bundle and import them by name, as it already may for `@huggingface/transformers`, `onnxruntime-node`,
`onnxruntime-web`, `sharp`, `pino`, `pino-pretty` and `undici`. The Engine builds managed links in each package's
host-managed runtime copy by resolving its server's declared dependencies with Node's package resolver. This works
with direct, hoisted and partially hoisted dependencies, including when `DATA_DIR` is outside the Engine checkout.
Zod is the compatibility exception: a package's `zod` import resolves to the full `zod-v3` dependency, including its
default, named, CommonJS and subpath exports. Other libraries resolve to the same module instance that the Engine uses. The
Engine's own `zod` imports continue to resolve to native Zod 4. The names above remain direct production dependencies
of `packages/server`. Managed snapshots link declared dependencies; undeclared transitives such as `ws` are not part
of the shared-library contract. Missing optional libraries are skipped, and installed development tools remain
available. A missing or incompatible Zod 3 alias fails activation explicitly instead of letting a package silently
load native Zod 4. Host dependency setup failures preserve the requested package version and rollback metadata;
after the Engine dependency is repaired, activation can retry without reinstalling the package.
Windows uses junctions for these links; source and launcher installs, Android and Termux, and both Docker images use
the same dependency-resolution contract. Legacy shared data links are refreshed when the physical server dependency
directory is available. Existing real directories are left alone, and fresh runtime copies resolve their dependencies
independently of that legacy data link. A package's own declared bundled dependency tree remains intact.

At startup, legacy API-1 packages disabled by the known Zod migration errors are retried through the normal
compatibility and file-integrity checks. This lets a repaired Engine recover an already failed installation without
deleting its maps or other package data. Other error messages remain disabled. Historical registry entries
record only error messages, so recovery recognizes the exact legacy `innerType` and nested `curve` failures.

**Declaring it.** A package that uses any of this declares `schemaVersion: 2`, `capabilityApi: { major: 1, minor: 341 }`
and `builtAgainst`, and keeps its `engine` range. A `schemaVersion: 1` manifest is never checked against the
capability API, so it moves to version 2. The Engine checks the capability API, not the Engine version: an Engine without
these members refuses the install or update ("Package requires capability API 1.341; this Engine supports ..."),
leaves the package out of its update list, and keeps the installed version running.
