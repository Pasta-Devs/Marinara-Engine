// ──────────────────────────────────────────────
// UI overhaul: the single top bar
//
// One browser-style strip replaces the old top bar and Home's fake browser
// chrome: chat list toggle, Home, one tab per chat or editor you opened, then
// Chat settings, Help, Library and the Library pane toggle on the right.
// Sidebar collapse controls live here, never over the chat background.
// ──────────────────────────────────────────────
import { useGameModeStore } from "../../stores/game-mode.store";
import { holdSidebarForThreePane } from "../../hooks/use-three-pane-sidebar-fold";
import {
  requestCloseChatSettings,
  toggleChatSettings as toggleChatSettingsWindow,
} from "../../lib/chat-settings-close";
import {
  Suspense,
  lazy,
  memo,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { trackTopBarReveal } from "../../lib/root-flags";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CalendarDays,
  CircleHelp,
  FileText,
  Gamepad2,
  GraduationCap,
  Layers,
  Link,
  MessageCircle,
  Pencil,
  Plus,
  Regex,
  Settings2,
  Sparkles,
  Users,
  VenetianMask,
  X,
  type LucideIcon,
} from "lucide-react";
import type { Chat } from "@marinara-engine/shared";
import { readChatModelOverride } from "@marinara-engine/shared";
import { useUIStore } from "../../stores/ui.store";
import { useChatStore } from "../../stores/chat.store";
import { CHAT_SETTINGS_WINDOW_ID, useFloatingWindowStore } from "../../stores/floating-window.store";
import {
  overhaulTabKey,
  useOverhaulStore,
  type LibrarySection,
  type OverhaulTab,
  type OverhaulTabKind,
} from "../../stores/overhaul.store";
import { useChats } from "../../hooks/use-chats";
import { useCharacter, usePersona } from "../../hooks/use-characters";
import { useLorebook } from "../../hooks/use-lorebooks";
import { useConnection, useConnections } from "../../hooks/use-connections";
import { useConnectionAccounts } from "../../hooks/use-connection-accounts";
import { usePresetFull } from "../../hooks/use-presets";
import {
  getChatDisplayName,
  getChatDisplayParts,
  parseChatMetadata,
  splitAtDisplaySuffix,
  stripChatDateSuffix,
} from "../../lib/chat-display";
import { resolveLiveConversationStatus } from "../../lib/conversation-presence-status";
import { useDocsIndex } from "../../hooks/use-docs";
import { useLocalizedUiText } from "../../localization/use-localized-ui-text";
import { cn } from "../../lib/utils";
import { isConnectionFlagTrue } from "../../lib/connection-filters";
import { MariTopbarStatus } from "../layout/MariTopbarStatus";
import { useMariEdgeGlow } from "../../hooks/use-mari-presence";
import {
  PersonalExtensionContributionsMenu,
  PersonalExtensionTopbarButtons,
} from "../layout/PersonalExtensionContributionsMenu";
import { preloadChatSettingsDrawer } from "../chat/ChatCommonOverlays";
import { BrowserPackageTabIcon } from "../chat/BrowserPackageTabIcon";
import { selectHomeBrowserPackages, useInstalledCapabilityPackages } from "../../hooks/use-capability-packages";
import { resolveCapabilityPackageDisplay } from "../../lib/capability-package-localization";
import { useTranslation, useTranslation as useUiTranslation } from "react-i18next";
import { isAssetTab, LIBRARY_SECTIONS, openLibrarySection, pressLibraryButton } from "./library-navigation";
import {
  editorLeaveKeyForTab,
  openSectionEditorKey,
  parkedKeysForTab,
  requestEditorClose,
  tabHoldsEditors,
} from "../../lib/editor-leave";
import { showChoiceDialog } from "../../lib/app-dialogs";
import { discardParkedDraft, useEditorDraftOfferStore, useParkedDraftsStore } from "../../hooks/use-editor-leave-save";
import { translate } from "../../localization/i18n";
import { toast } from "sonner";
import { useTabScrollMemory } from "./use-tab-scroll-memory";
import { markThingTried } from "../../lib/things-to-try-progress";
import { HOME_PAGE, splitDragProps, toggleChatSettingsInMainFrame, useSplitMainFrameStore } from "./split-view";
import { goBackPlace, goForwardPlace, usePlaceHistory } from "./place-history";
import { isApplePlatform } from "../../lib/command-center";
import { buttonShortcut } from "../../lib/keyboard-shortcuts";
import { useNavigationKeys } from "./use-navigation-keys";
import { requestPromptViewerTabClose } from "./prompt-viewer/close-guard";
import { PancakeIcon } from "../../lib/pancake-icon";
import { deletedChatTabs } from "./deleted-chat-tabs";
import { CHAT_MODE_KIND_KEYS, ChatTabMode } from "./ChatTabMode";
import { chatSettingsUsesDock } from "../ui/window-dock/dock-actions";
import { TrackersButton, trackersButtonShown } from "./TrackersButton";
// Its own chunk, so the app shell stays under the bundle budget.
const DesktopTabStrip = lazy(() => import("./DesktopTabStrip").then((module) => ({ default: module.DesktopTabStrip })));

const TAB_ICONS: Record<Exclude<OverhaulTabKind, "chat" | "library" | "app">, LucideIcon> = {
  character: Users,
  persona: VenetianMask,
  lorebook: BookOpen,
  preset: FileText,
  connection: Link,
  agent: Sparkles,
  regex: Regex,
  docs: CircleHelp,
  mari: GraduationCap,
  schedules: CalendarDays,
  "prompt-viewer": PancakeIcon,
};

type CurrentTabInputs = {
  activeChatId: string | null;
  characterDetailId: string | null;
  personaDetailId: string | null;
  lorebookDetailId: string | null;
  presetDetailId: string | null;
  connectionDetailId: string | null;
  agentDetailId: string | null;
  agentCatalogOpen: boolean;
  regexDetailId: string | null;
  toolDetailId: string | null;
  profileDetailId: string | null;
  characterLibraryOpen: boolean;
  cardLibraryKind: string;
  libraryPage: LibrarySection | null;
  activeDocsTab: string | null;
  activeMari: boolean;
  activeSchedules: boolean;
  activePromptViewer: boolean;
  activeApp: string | null;
};

function currentTabFrom(v: CurrentTabInputs): OverhaulTab | null {
  const real = (id: string | null | undefined) => (id && id !== "__new__" ? id : null);
  if (v.activeSchedules) return { kind: "schedules", id: "main" };
  if (v.activePromptViewer) return { kind: "prompt-viewer", id: "main" };
  if (v.activeMari) return { kind: "mari", id: "main" };
  if (v.activeDocsTab) return { kind: "docs", id: v.activeDocsTab };
  // Regex scripts, Connections and Agents open in one viewer per section, so they share its Library tab.
  if (v.regexDetailId) return { kind: "library", id: "regex" };
  if (v.toolDetailId) return { kind: "library", id: "tools" };
  if (v.profileDetailId) return { kind: "library", id: "profiles" };
  if (real(v.personaDetailId)) return { kind: "persona", id: v.personaDetailId! };
  // The agent store page (an agent's install page) is part of Library > Agents too.
  if (v.agentDetailId || v.agentCatalogOpen) return { kind: "library", id: "agents" };
  if (v.connectionDetailId) return { kind: "library", id: "connections" };
  if (real(v.presetDetailId)) return { kind: "preset", id: v.presetDetailId! };
  if (real(v.characterDetailId)) return { kind: "character", id: v.characterDetailId! };
  if (v.characterLibraryOpen)
    return { kind: "library", id: v.cardLibraryKind === "personas" ? "personas" : "characters" };
  if (real(v.lorebookDetailId)) return { kind: "lorebook", id: v.lorebookDetailId! };
  // Backgrounds, Game assets and Rulesets are tabs of one Assets page, so they share its tab.
  if (v.libraryPage) return { kind: "library", id: isAssetTab(v.libraryPage) ? "assets" : v.libraryPage };
  if (v.activeChatId) return { kind: "chat", id: v.activeChatId };
  if (v.activeApp) return { kind: "app", id: v.activeApp };
  return null;
}

/** The page on screen right now, read outside React (split view uses it when a drop lands). */
export function currentTabNow(): OverhaulTab | null {
  const ui = useUIStore.getState();
  const overhaul = useOverhaulStore.getState();
  return currentTabFrom({
    activeChatId: useChatStore.getState().activeChatId,
    characterDetailId: ui.characterDetailId,
    personaDetailId: ui.personaDetailId,
    lorebookDetailId: ui.lorebookDetailId,
    presetDetailId: ui.presetDetailId,
    connectionDetailId: ui.connectionDetailId,
    agentDetailId: ui.agentDetailId,
    agentCatalogOpen: ui.agentCatalogOpen,
    regexDetailId: ui.regexDetailId,
    toolDetailId: ui.toolDetailId,
    profileDetailId: ui.profileDetailId,
    characterLibraryOpen: ui.characterLibraryOpen,
    cardLibraryKind: ui.cardLibraryKind,
    libraryPage: overhaul.libraryPage,
    activeDocsTab: overhaul.activeDocsTab,
    activeMari: overhaul.activeMari,
    activeSchedules: overhaul.activeSchedules,
    activePromptViewer: overhaul.activePromptViewer,
    activeApp: overhaul.activeApp,
  });
}

/** The editor or chat on screen right now, as a tab; null on Home. */
export function useCurrentTab(): OverhaulTab | null {
  const activeChatId = useChatStore((s) => s.activeChatId);
  const characterDetailId = useUIStore((s) => s.characterDetailId);
  const personaDetailId = useUIStore((s) => s.personaDetailId);
  const lorebookDetailId = useUIStore((s) => s.lorebookDetailId);
  const presetDetailId = useUIStore((s) => s.presetDetailId);
  const connectionDetailId = useUIStore((s) => s.connectionDetailId);
  const agentDetailId = useUIStore((s) => s.agentDetailId);
  const agentCatalogOpen = useUIStore((s) => s.agentCatalogOpen);
  const regexDetailId = useUIStore((s) => s.regexDetailId);
  const toolDetailId = useUIStore((s) => s.toolDetailId);
  const profileDetailId = useUIStore((s) => s.profileDetailId);
  const characterLibraryOpen = useUIStore((s) => s.characterLibraryOpen);
  const cardLibraryKind = useUIStore((s) => s.cardLibraryKind);
  const libraryPage = useOverhaulStore((s) => s.libraryPage);
  const activeDocsTab = useOverhaulStore((s) => s.activeDocsTab);
  const activeMari = useOverhaulStore((s) => s.activeMari);
  const activeSchedules = useOverhaulStore((s) => s.activeSchedules);
  const activePromptViewer = useOverhaulStore((s) => s.activePromptViewer);
  const activeApp = useOverhaulStore((s) => s.activeApp);
  return useMemo(
    () =>
      currentTabFrom({
        activeChatId,
        characterDetailId,
        personaDetailId,
        lorebookDetailId,
        presetDetailId,
        connectionDetailId,
        agentDetailId,
        agentCatalogOpen,
        regexDetailId,
        toolDetailId,
        profileDetailId,
        characterLibraryOpen,
        cardLibraryKind,
        libraryPage,
        activeDocsTab,
        activeMari,
        activeSchedules,
        activePromptViewer,
        activeApp,
      }),
    [
      activeApp,
      activeChatId,
      activeDocsTab,
      activeMari,
      activeSchedules,
      activePromptViewer,
      agentCatalogOpen,
      agentDetailId,
      cardLibraryKind,
      characterDetailId,
      characterLibraryOpen,
      connectionDetailId,
      libraryPage,
      lorebookDetailId,
      personaDetailId,
      presetDetailId,
      profileDetailId,
      regexDetailId,
      toolDetailId,
    ],
  );
}

/** Open the Prompt viewer (kolache's AIO) in its tab: from the top bar, Search, or Chat settings on a phone. */
export function openPromptViewerTab() {
  const overhaul = useOverhaulStore.getState();
  useUIStore.getState().closeAllDetails();
  if (overhaul.allTabsOpen) overhaul.setAllTabsOpen(false);
  overhaul.openPromptViewer();
}

export function goHome() {
  window.dispatchEvent(new Event("marinara:home-professor-mari-close"));
  useOverhaulStore.getState().leaveDocs();
  useOverhaulStore.getState().setLibraryPage(null);
  useOverhaulStore.getState().setLibraryHubReturn(false);
  useChatStore.getState().setActiveChatId(null);
  useUIStore.getState().closeAllDetails();
}

export function activateTab(tab: OverhaulTab) {
  const ui = useUIStore.getState();
  const overhaul = useOverhaulStore.getState();
  // Things to try: switching between open tabs (a click, a key, a swipe), not just having two open.
  if (overhaul.tabs.length >= 2) markThingTried("KW1");
  if (tab.kind === "docs") {
    ui.closeAllDetails();
    useOverhaulStore.setState({
      activeDocsTab: tab.id,
      activeMari: false,
      activeSchedules: false,
      activePromptViewer: false,
      libraryPage: null,
    });
    return;
  }
  if (tab.kind === "mari") {
    ui.closeAllDetails();
    overhaul.openMari();
    return;
  }
  if (tab.kind === "schedules") {
    ui.closeAllDetails();
    overhaul.openSchedules();
    return;
  }
  if (tab.kind === "prompt-viewer") {
    ui.closeAllDetails();
    overhaul.openPromptViewer();
    return;
  }
  if (tab.kind === "app") {
    ui.closeAllDetails();
    useChatStore.getState().setActiveChatId(null);
    overhaul.openApp(tab.id);
    return;
  }
  overhaul.leaveDocs();
  switch (tab.kind) {
    case "chat":
      ui.closeAllDetails();
      overhaul.setLibraryPage(null);
      useChatStore.getState().setActiveChatId(tab.id);
      return;
    case "library": {
      // A section tab with edits waiting (Regex scripts, Connections, Agents) opens the item they belong to, where
      // they come back, still unsaved, like an item editor's tab.
      const waiting = parkedKeysForTab(tab, useParkedDraftsStore.getState().keys)[0];
      const field = waiting?.slice(0, waiting.indexOf(":"));
      const itemId = waiting?.slice(waiting.indexOf(":") + 1);
      openLibrarySection(tab.id as LibrarySection);
      if (itemId && field === "regexDetailId") ui.openRegexDetail(itemId);
      else if (itemId && field === "connectionDetailId") ui.openConnectionDetail(itemId);
      else if (itemId && field === "agentDetailId") ui.openAgentDetail(itemId);
      return;
    }
    case "character":
      ui.openCharacterDetail(tab.id);
      return;
    case "persona":
      ui.openPersonaDetail(tab.id);
      return;
    case "lorebook":
      ui.openLorebookDetail(tab.id);
      return;
    case "preset":
      ui.openPresetDetail(tab.id);
      return;
    case "connection":
      ui.openConnectionDetail(tab.id);
      return;
    case "agent":
      ui.openAgentDetail(tab.id);
      return;
    case "regex":
      ui.openRegexDetail(tab.id);
      return;
  }
}

function parseCharacterName(record: unknown): string | null {
  if (!record || typeof record !== "object") return null;
  const data = (record as { data?: unknown }).data;
  try {
    const parsed = typeof data === "string" ? (JSON.parse(data) as { name?: unknown }) : (data as { name?: unknown });
    return typeof parsed?.name === "string" ? parsed.name : null;
  } catch {
    return null;
  }
}

export function nameOf(record: unknown): string | null {
  if (!record || typeof record !== "object") return null;
  const name = (record as { name?: unknown }).name;
  return typeof name === "string" && name.trim() ? name : null;
}

/**
 * "Roleplay · Claude Opus": the chat's mode and the model it talks to. `modelOnly` drops the mode, for the phone's
 * title, where the symbol and CO / RP / GM in front of the name already say it.
 */
/** The chat's model as Chat settings names it: a tried model, the server's loaded "Default", or the saved Model. */
export function useChatModelName(chat: Chat): { modelName: string | null | undefined; loaded: boolean } {
  const { t } = useTranslation();
  const { data: connections } = useConnections();
  const list = Array.isArray(connections) ? (connections as Array<Record<string, unknown>>) : [];
  const connection = chat.connectionId
    ? list.find((item) => item.id === chat.connectionId)
    : list.find((item) => isConnectionFlagTrue(item.isDefault));
  // A tried model (one the chat runs without saving it) is named itself, not the saved Model it runs through.
  const override = chat.connectionId ? readChatModelOverride(chat) : null;
  const { data: accounts } = useConnectionAccounts();
  // Every server of your own has a "Default" (whatever model it has loaded): the account says which one it is
  // (QC panel 2, p4-16: "Roleplay · Default" with three such servers).
  const loadedModelAccount =
    !override && connection && !String(connection.model ?? "").trim()
      ? accounts?.find((account) => account.id === connection.accountId)?.name
      : undefined;
  const connectionName = nameOf(connection);
  // The model id it runs, as the composer chip and Chat settings name it, not a saved Model's own name, which can
  // read like a Connection ("my api") (QC7 p5-09, p11-17).
  const savedModelId = String(connection?.model ?? "").trim();
  const modelName = override
    ? (override.name ?? override.model)
    : savedModelId
      ? savedModelId
      : loadedModelAccount && connectionName
        ? t("connections.loadedModel.ofAccount", { model: connectionName, account: loadedModelAccount })
        : connectionName;
  return { modelName, loaded: Boolean(connections) };
}

/**
 * The "Mode · model" line (split view's own bar) or, with `modelOnly`, the model alone (the phone title, where the
 * symbol and CO / RP / GM in front of the name already say the mode). The desktop top bar shows neither: the mode is
 * on the tab and the model in Chat settings and the button's tooltip, so the room goes to the tabs (tester, Dec 5).
 */
export function ChatSettingsSummary({
  chat,
  fallback,
  modelOnly = false,
}: {
  chat: Chat;
  fallback: string;
  modelOnly?: boolean;
}) {
  const { t } = useTranslation();
  const { modelName, loaded } = useChatModelName(chat);
  if (modelOnly) {
    // Nothing while the Models load, so the line doesn't flash "No model" first.
    const model = modelName ?? (loaded ? t("ui.overhaul.chatSummary.noModel") : "");
    // The phone title reads "Conversation, Wren, <model>": the comma comes only with a model, never trailing.
    return model ? (
      <>
        <span className="sr-only">, </span>
        <small>{model}</small>
      </>
    ) : null;
  }
  const parts = [fallback, modelName].filter(Boolean);
  return <small data-chat-settings-summary="">{parts.join(" · ")}</small>;
}

/** Desktop top bar: Chat settings with "Mode · model" as its tooltip and description, not as a line of its own. */
function TopBarChatSettingsButton({
  chat,
  modeLabel,
  on,
  onToggle,
}: {
  chat: Chat;
  modeLabel: string;
  on: boolean;
  onToggle: (opener: HTMLButtonElement) => void;
}) {
  const { t: localizeUi } = useUiTranslation();
  const localize = useLocalizedUiText();
  const { modelName } = useChatModelName(chat);
  const summary = [modeLabel, modelName].filter(Boolean).join(" · ");
  return (
    <button
      type="button"
      className={cn("ov-text-btn", on && "is-on")}
      aria-expanded={on}
      aria-description={summary || undefined}
      title={
        summary
          ? localizeUi("ui.agents.featureagentdetailhost.value1Value2", {
              value1: localize("Chat settings"),
              value2: summary,
            })
          : localize("Chat settings")
      }
      data-window-opener={CHAT_SETTINGS_WINDOW_ID}
      onClick={(event) => onToggle(event.currentTarget)}
    >
      <Settings2 size={15} aria-hidden="true" />
      <span>{localize("Chat settings")}</span>
    </button>
  );
}

/** Installed Home apps (Noodle, Slurp...) with their tab label and icon. */
function useHomeApps() {
  const { i18n } = useTranslation();
  const installed = useInstalledCapabilityPackages();
  return useMemo(
    () => ({
      loaded: Boolean(installed.data),
      apps: selectHomeBrowserPackages(installed.data).map((item) => {
        const display = resolveCapabilityPackageDisplay(item.manifest, i18n.resolvedLanguage ?? i18n.language);
        return {
          id: item.id,
          version: item.version,
          label: display.homeBrowserTab?.label ?? display.name,
          iconPaths: display.homeBrowserTab?.iconPaths,
        };
      }),
    }),
    [i18n.language, i18n.resolvedLanguage, installed.data],
  );
}

/** Resolves a tab's label with the same queries the editors use, so it is usually cached already. */
export function TabLabel({ tab, chats }: { tab: OverhaulTab; chats: Chat[] }) {
  const { t } = useTranslation();
  const base = useTabLabelText(tab, chats);
  const key = overhaulTabKey(tab);
  const chat = tab.kind === "chat" ? chats.find((entry) => entry.id === tab.id) : undefined;
  // A tab's symbol already says what it is (a character, a lorebook, a chat's mode), so tabs of different kinds that
  // share a name ("pancakecat" the character and "pancakecat" the chat) keep their plain names. Only tabs of the same
  // kind (and, for chats, the same mode) with the same name are told apart, by their order: "Luna", "Luna · 2".
  const kindKey = chat ? null : TAB_KIND_KEYS[tab.kind];
  const kind = kindKey ? t(kindKey) : null;
  const withKind = chat ? `${base}\u0000chat\u0000${chat.mode}` : `${base}\u0000${tab.kind}`;
  const order = chat?.createdAt ?? key;
  useEffect(() => publishTabLabel(key, base, withKind, order), [base, key, order, withKind]);
  const clash = useSyncExternalStore(subscribeTabLabels, () => tabLabelClash(key, base, withKind, order));
  const text = clash > 1 ? t("ui.overhaul.tab.labelN", { name: base, n: clash }) : base;
  // What tells the tab apart (a branch's "· branch N", a clash's "· roleplay 2") stays in view; the name in front of
  // it is what gives way.
  const [name] = splitAtDisplaySuffix(base, chat ? getChatDisplayParts(chat).suffix : "");
  const head = text.startsWith(name) && text.length > name.length ? name : text;
  const tail = head === text ? "" : text.slice(name.length).trim();
  // Short names keep their natural width; only long names give way when the strip is full.
  return (
    <span
      className={cn("ov-tab__label", tail && "ov-tab__label--split")}
      data-short={text.length <= 10 ? "true" : undefined}
      title={
        chat
          ? t("ui.overhaul.tab.labelWithKind", {
              name: text,
              kind: t(CHAT_MODE_KIND_KEYS[chat.mode] ?? TAB_KIND_KEYS.chat!),
            })
          : kind
            ? t("ui.overhaul.tab.labelWithKind", { name: text, kind })
            : text
      }
    >
      {/* The symbol in front is hidden from screen readers, so they hear the kind instead. */}
      {kind ? <span className="sr-only">{kind} </span> : null}
      {tail ? (
        <>
          <span className="ov-tab__label-head">{head}</span>
          <span className="ov-tab__label-tail">{tail}</span>
        </>
      ) : (
        text
      )}
    </span>
  );
}

/**
 * A tab's ✕, named after its tab: "Close Storm at Gull Point", not one "Close tab" per tab (QC panel 3 AX16).
 * The tab on screen's ✕ names Alt+W, which closes it (use-navigation-keys.ts, QC panel 7 p7-12).
 */
export function TabCloseButton({
  tab,
  chats,
  onClose,
  current = false,
}: {
  tab: OverhaulTab;
  chats: Chat[];
  onClose: () => void;
  current?: boolean;
}) {
  const { t } = useTranslation();
  const name = useTabLabelText(tab, chats);
  const label = t("ui.tabs.closeNamed", { name });
  const keys = current ? buttonShortcut(["Alt", "W"]) : null;
  return (
    <button
      type="button"
      draggable
      className="ov-tab__close"
      aria-label={label}
      aria-keyshortcuts={keys?.aria}
      title={keys ? t("shortcuts.withKeys", { label, keys: keys.label }) : label}
      onClick={onClose}
    >
      <X size={12} />
    </button>
  );
}

const TAB_KIND_KEYS: Partial<Record<OverhaulTab["kind"], string>> = {
  character: "ui.overhaul.tab.kindCharacter",
  chat: "ui.overhaul.tab.kindChat",
  persona: "ui.overhaul.tab.kindPersona",
  lorebook: "ui.overhaul.tab.kindLorebook",
  preset: "ui.overhaul.tab.kindPreset",
};

// Every shown tab's plain label (and the label with its kind), so a tab can tell when another one reads the same.
type PublishedTabLabel = { label: string; withKind: string; order: string; count: number };
const tabLabels = new Map<string, PublishedTabLabel>();
const tabLabelListeners = new Set<() => void>();
function subscribeTabLabels(listener: () => void) {
  tabLabelListeners.add(listener);
  return () => tabLabelListeners.delete(listener);
}
function publishTabLabel(key: string, label: string, withKind: string, order: string) {
  const entry = tabLabels.get(key);
  if (entry && entry.label === label && entry.withKind === withKind && entry.order === order) entry.count += 1;
  else tabLabels.set(key, { label, withKind, order, count: 1 });
  tabLabelListeners.forEach((listener) => listener());
  return () => {
    const current = tabLabels.get(key);
    if (!current) return;
    current.count -= 1;
    if (current.count <= 0) tabLabels.delete(key);
    tabLabelListeners.forEach((listener) => listener());
  };
}
/** 0: no other tab reads the same. 1: show the kind. 2+: the kind clashes too, so this is its number by order. */
function tabLabelClash(key: string, label: string, withKind: string, order: string): number {
  const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
  if (!label.trim()) return 0;
  let before = 0;
  let twin = false;
  for (const [otherKey, entry] of tabLabels) {
    if (otherKey === key || !same(entry.withKind, withKind)) continue;
    twin = true;
    if (entry.order < order || (entry.order === order && otherKey < key)) before += 1;
  }
  return twin ? before + 1 : 0;
}

/** The browser tab says which page or chat is open ("Smuggler's Run · Marinara Engine"), audit C23. */
export function DocumentTitle({ tab, chats }: { tab: OverhaulTab | null; chats: Chat[] }) {
  const { t } = useTranslation();
  const localize = useLocalizedUiText();
  const label = useTabLabelText(tab ?? HOME_TITLE_TAB, chats);
  const base = t("app.documentTitle", "Marinara Engine");
  // The tab keeps the short "AIO"; the window title spells it out (owner, Dec 11).
  const text = tab ? (tab.kind === "prompt-viewer" ? localize("AIO (All-in-one)") : label) : localize("Home");
  useEffect(() => {
    document.title = `${text} · ${base}`;
  }, [base, text]);
  useEffect(() => () => void (document.title = base), [base]);
  return null;
}
const HOME_TITLE_TAB = { kind: "library", id: "" } as OverhaulTab;

export function useTabLabelText(tab: OverhaulTab, chats: Chat[]): string {
  const localize = useLocalizedUiText();
  const character = useCharacter(tab.kind === "character" ? tab.id : null);
  const persona = usePersona(tab.kind === "persona" ? tab.id : null);
  const lorebook = useLorebook(tab.kind === "lorebook" ? tab.id : null);
  const preset = usePresetFull(tab.kind === "preset" ? tab.id : null);
  const connection = useConnection(tab.kind === "connection" ? tab.id : null);
  const docsPath = useOverhaulStore((s) => (tab.kind === "docs" ? (s.docsTabs[tab.id] ?? null) : null));
  const docsIndex = useDocsIndex(tab.kind === "docs");
  const homeApps = useHomeApps();
  const docsTitle = (path: string | null) =>
    path ? (docsIndex.data?.docs.find((entry) => entry.path === path.split("#")[0])?.title ?? null) : null;
  let label: string | null = null;
  if (tab.kind === "chat") {
    const chat = chats.find((entry) => entry.id === tab.id);
    label = chat ? getChatDisplayName(chat) || null : null;
    // A shared "[game] " style prefix would make every such tab read "[game…"; the tab's icon shows the mode.
    const unprefixed = label?.replace(/^\[[^\]]{1,24}\]\s*/, "");
    if (unprefixed) label = unprefixed;
    // An imported "Name - 2025-11-25@19h22m33s" shows as "Name": the tab is for the chat's name, not its date.
    if (label) label = stripChatDateSuffix(label);
  } else if (tab.kind === "character") label = parseCharacterName(character.data);
  else if (tab.kind === "persona") label = nameOf(persona.data);
  else if (tab.kind === "lorebook") label = nameOf(lorebook.data);
  else if (tab.kind === "preset")
    label = nameOf((preset.data as { preset?: unknown } | undefined)?.preset ?? preset.data);
  else if (tab.kind === "connection") label = nameOf(connection.data);
  else if (tab.kind === "library") {
    const section = LIBRARY_SECTIONS.find((entry) => entry.id === tab.id);
    label = section ? localize(section.label) : tab.id === "deleted-chats" ? translate("chat.trash.title") : null;
  } else if (tab.kind === "agent") label = tab.id.replace(/[-_]/g, " ");
  else if (tab.kind === "regex") label = localize("Regex script");
  else if (tab.kind === "mari") label = localize("Professor Mari");
  else if (tab.kind === "schedules") label = localize("Character schedules");
  else if (tab.kind === "prompt-viewer") label = localize("AIO");
  else if (tab.kind === "app") label = homeApps.apps.find((app) => app.id === tab.id)?.label ?? tab.id;
  else if (tab.kind === "docs") {
    const title = docsTitle(docsPath);
    label = title ? `${localize("Docs")}: ${title}` : localize("Docs");
  }
  return label ?? localize("Untitled");
}

const PRESENCE_LABEL: Record<string, string> = { online: "Online", idle: "Idle", dnd: "Busy", offline: "Offline" };

/** Convo tabs show the character's presence ("Online"), which used to float over the chat. */
export function TabPresence({ tab, chats, dotOnly = false }: { tab: OverhaulTab; chats: Chat[]; dotOnly?: boolean }) {
  const chat = tab.kind === "chat" ? chats.find((entry) => entry.id === tab.id) : undefined;
  const firstId = chat?.mode === "conversation" ? chat.characterIds?.[0] : undefined;
  const character = useCharacter(firstId ?? null);
  if (!chat || !firstId) return null;
  const meta = parseChatMetadata(chat.metadata);
  const snapshot = (meta?.conversationCharacterStatuses as Record<string, { status?: unknown }> | undefined)?.[firstId];
  const stored = (character.data as { conversationStatus?: unknown } | undefined)?.conversationStatus;
  const raw = resolveLiveConversationStatus(meta, firstId, new Date())?.status ?? snapshot?.status ?? stored;
  const status = typeof raw === "string" && raw in PRESENCE_LABEL ? raw : "online";
  return (
    <small
      className={cn("ov-tab__presence", `is-${status}`)}
      title={dotOnly ? PRESENCE_LABEL[status] : undefined}
      aria-label={dotOnly ? PRESENCE_LABEL[status] : undefined}
    >
      <i aria-hidden="true" />
      {/* Consistency audit H12: in the tab strip the dot is enough, so the name keeps the room. */}
      {dotOnly ? null : PRESENCE_LABEL[status]}
    </small>
  );
}

/** True for an editor tab with unsaved changes: open now, or waiting as a draft. */
function useTabUnsaved(tab: OverhaulTab, current: boolean): boolean {
  const parked = useParkedDraftsStore((s) => parkedKeysForTab(tab, s.keys).length > 0);
  const openDirty = useUIStore((s) => current && s.editorDirty);
  return tabHoldsEditors(tab) && (parked || openDirty);
}

/**
 * An editor tab with unsaved changes shows a small pencil after its name, in the tab's own text colour. It was a
 * ring before, which read as the Conversation online dot in themes with a green accent.
 */
export function TabDraftDot({ tab, current }: { tab: OverhaulTab; current: boolean }) {
  const { t: localizeUi } = useUiTranslation();
  if (!useTabUnsaved(tab, current)) return null;
  const label = localizeUi("editor.draft.tabUnsaved");
  return (
    <span className="ov-tab__draft" role="img" aria-label={label} title={label}>
      <Pencil size={11} aria-hidden="true" />
    </span>
  );
}

/**
 * A game chat still on its setup page has no game pane yet, so it gets no toggle: one there changed nothing on
 * screen (QC panel 7, p6-13). The same test GameSurface uses to show the setup page: no game made yet, or a game
 * whose session is still being set up.
 */
export function useGamePaneToggleShown(chat: { mode?: string; metadata?: unknown } | undefined): boolean {
  const setupActive = useGameModeStore((state) => state.isSetupActive);
  if (chat?.mode !== "game") return false;
  const meta = (chat.metadata ?? {}) as { gameId?: unknown; gameSessionStatus?: unknown };
  return !setupActive && !!meta.gameId && meta.gameSessionStatus !== "setup";
}

/** Game chats: show or hide the right game pane (Party, Inventory, Journal, Map, Sessions). */
export function GamePaneToggle({ touch = false }: { touch?: boolean }) {
  const { t: localizeUi } = useUiTranslation();
  const paneOpen = useOverhaulStore((state) => state.gamePaneOpen);
  const madeRoom = useOverhaulStore((state) => state.gamePaneMadeRoom);
  const setPaneOpen = useOverhaulStore((state) => state.setGamePaneOpen);
  const setForced = useOverhaulStore((state) => state.setGamePaneForced);
  // Folded away to give the scene room, the pane counts as hidden here: pressing shows it over the scene.
  const open = paneOpen && !madeRoom;
  const setOpen = (next: boolean) => {
    if (next && paneOpen && madeRoom) setForced(true);
    else {
      // Opening it with no room beside the scene floats it straight away; it used to fold away on the
      // same tap, so the first tap looked like it did nothing (phone/tablet panel TL7).
      if (next) setForced(true);
      setPaneOpen(next);
    }
  };
  return (
    <button
      type="button"
      className={cn(touch ? "ovm-icon-btn" : "ov-icon-btn", "ov-game-pane-toggle", open && "is-on")}
      aria-pressed={open}
      title={
        open ? localizeUi("ui.overhaul.ovgamepane.hideGamePane") : localizeUi("ui.overhaul.gamepanetoggle.showGamePane")
      }
      aria-label={
        open ? localizeUi("ui.overhaul.ovgamepane.hideGamePane") : localizeUi("ui.overhaul.gamepanetoggle.showGamePane")
      }
      onClick={() => setOpen(!open)}
    >
      <Gamepad2 aria-hidden="true" size={touch ? 22 : 16} />
    </button>
  );
}

function AppTabIcon({ id }: { id: string }) {
  const app = useHomeApps().apps.find((entry) => entry.id === id);
  if (!app) return <Sparkles aria-hidden="true" size={14} className="ov-tab__icon" />;
  return (
    <span className="ov-tab__icon ov-tab__appicon" aria-hidden="true">
      <BrowserPackageTabIcon packageId={app.id} version={app.version} iconPaths={app.iconPaths} />
    </span>
  );
}

/** The picture of what a tab shows (avatar, lorebook or preset image); null falls back to its icon. */
function pictureOf(value: unknown): string | null {
  const item = value as { avatarPath?: unknown; imagePath?: unknown; preset?: { imagePath?: unknown } } | undefined;
  const src = item?.avatarPath ?? item?.imagePath ?? item?.preset?.imagePath;
  return typeof src === "string" && src ? src : null;
}

export function useTabPicture(tab: OverhaulTab | null, chats: Chat[]): string | null {
  const chat = tab?.kind === "chat" ? chats.find((entry) => entry.id === tab.id) : undefined;
  // A chat shows its (first) character.
  const characterId = tab?.kind === "character" ? tab.id : (chat?.characterIds?.[0] ?? null);
  const character = useCharacter(characterId);
  const persona = usePersona(tab?.kind === "persona" ? tab.id : null);
  const lorebook = useLorebook(tab?.kind === "lorebook" ? tab.id : null);
  const preset = usePresetFull(tab?.kind === "preset" ? tab.id : null);
  if (!tab) return null;
  if (tab.kind === "character" || tab.kind === "chat") return pictureOf(character.data);
  if (tab.kind === "persona") return pictureOf(persona.data);
  if (tab.kind === "lorebook") return pictureOf(lorebook.data);
  if (tab.kind === "preset") return pictureOf(preset.data);
  return null;
}

export function TabIcon({ tab, chats, code = true }: { tab: OverhaulTab; chats: Chat[]; code?: boolean | "spoken" }) {
  if (tab.kind === "chat") return <ChatTabMode mode={chats.find((chat) => chat.id === tab.id)?.mode} code={code} />;
  if (tab.kind === "library") {
    const Icon = LIBRARY_SECTIONS.find((entry) => entry.id === tab.id)?.icon ?? Layers;
    return <Icon aria-hidden="true" size={14} className="ov-tab__icon" />;
  }
  if (tab.kind === "app") return <AppTabIcon id={tab.id} />;
  const Icon = TAB_ICONS[tab.kind];
  return <Icon aria-hidden="true" size={14} className="ov-tab__icon" />;
}

/**
 * Shared by the desktop tab bar and the mobile top bar: whatever is on screen gets a tab, and tabs whose
 * chat or app is gone are dropped.
 */
export function useTabBookkeeping(current: OverhaulTab | null, chats: Chat[]) {
  const tabs = useOverhaulStore((s) => s.tabs);
  const touchTab = useOverhaulStore((s) => s.touchTab);
  const closeTab = useOverhaulStore((s) => s.closeTab);
  const activeChatId = useChatStore((s) => s.activeChatId);

  // Whatever is on screen gets a tab, so you can hop back to it. Library sections, Settings and
  // Extensions don't get one by themselves: they are one click away in the Library pane, and you pin one by
  // dragging its row onto the tab strip (DesktopTabStrip). Neither do the Docs (the Docs button).
  useEffect(() => {
    if (current && current.kind !== "library" && current.kind !== "docs") touchTab(current);
  }, [current, touchTab]);

  // Opening a chat leaves the app it was opened over.
  useEffect(() => {
    if (activeChatId && useOverhaulStore.getState().activeApp) useOverhaulStore.setState({ activeApp: null });
  }, [activeChatId]);

  // Drop app tabs whose app was uninstalled.
  const homeApps = useHomeApps();
  useEffect(() => {
    if (!homeApps.loaded) return;
    for (const tab of tabs) {
      if (tab.kind === "app" && !homeApps.apps.some((app) => app.id === tab.id)) closeTab(tab);
    }
  }, [closeTab, homeApps, tabs]);

  // Drop chat tabs whose chat was deleted. Not the chat on screen: one just made or imported opens before the
  // refreshed list has it, and this sweep closed its new tab, so the strip kept the previous chat's tab while the
  // new chat showed (QC panel 3, p2-12). Deleting the open chat moves off it first, and the sweep then drops it.
  useEffect(() => {
    for (const tab of deletedChatTabs(tabs, chats, activeChatId)) closeTab(tab);
  }, [activeChatId, chats, closeTab, tabs]);
}

/**
 * Close a tab; when it was the one on screen, move to its neighbour (or Home). `onClosed` runs once the tab has
 * actually closed (not when a Save / discard question kept it open).
 */
export function closeTabAndMove(
  tab: OverhaulTab,
  tabs: OverhaulTab[],
  currentKey: string | null,
  onClosed?: () => void,
) {
  const key = overhaulTabKey(tab);
  const index = tabs.findIndex((entry) => overhaulTabKey(entry) === key);
  const close = () => {
    useOverhaulStore.getState().rememberClosedTab(tab);
    useOverhaulStore.getState().closeTab(tab);
    onClosed?.();
    if (key !== currentKey) return;
    const remaining = useOverhaulStore.getState().tabs;
    const next = remaining[Math.min(index, remaining.length - 1)];
    if (next) activateTab(next);
    else goHome();
  };
  // The Prompt viewer keeps unsaved edits while you switch tabs; closing its tab asks first.
  if (tab.kind === "prompt-viewer" && requestPromptViewerTabClose(close)) return;
  const editorKey = editorLeaveKeyForTab(tab);
  const offer = useEditorDraftOfferStore.getState().offer;
  if (editorKey && key === currentKey && offer?.key === editorKey && offer.state === "found") {
    // The open editor still offers edits from before a reload: closing would quietly leave them behind (IR2-5).
    void showChoiceDialog({
      title: translate("editor.leave.title"),
      message: translate("editor.draft.closeTabMessage"),
      choices: [
        { key: "restore", label: translate("editor.draft.restore") },
        { key: "discard", label: translate("editor.leave.discard"), tone: "destructive" },
      ],
      cancelLabel: translate("editor.draft.keepTab"),
      layout: "row",
    }).then((choice) => {
      if (choice === "restore") {
        useOverhaulStore.getState().setAllTabsOpen(false);
        offer.restore();
      } else if (choice === "discard") {
        offer.discard();
        close();
      }
    });
    return;
  }
  if (editorKey && key === currentKey) {
    // Closing the open editor's tab is leaving for real: Save / Don't save / Keep editing first.
    if (!requestEditorClose(editorKey, close, true)) close();
    return;
  }
  // A section tab (Regex scripts, Connections, Agents): the item open in it asks first, then any other item whose
  // edits wait in the tab.
  const sectionOpenKey = key === currentKey ? openSectionEditorKey(tab, useUIStore.getState()) : null;
  const sectionWaiting = () =>
    parkedKeysForTab(tab, useParkedDraftsStore.getState().keys).filter((each) => each !== sectionOpenKey);
  if (!editorKey && tabHoldsEditors(tab)) {
    const askWaiting = () => {
      const waiting = sectionWaiting();
      if (waiting.length === 0) return close();
      void showChoiceDialog({
        title: translate("editor.leave.title"),
        message: translate("editor.draft.closeTabMessage"),
        choices: [
          { key: "open", label: translate("editor.draft.openToSave") },
          { key: "discard", label: translate("editor.leave.discard"), tone: "destructive" },
        ],
        cancelLabel: translate("editor.draft.keepTab"),
        layout: "row",
      }).then((choice) => {
        if (choice === "open") {
          useOverhaulStore.getState().setAllTabsOpen(false);
          activateTab(tab);
        } else if (choice === "discard") {
          for (const each of waiting) discardParkedDraft(each);
          close();
        }
      });
    };
    if (sectionOpenKey && requestEditorClose(sectionOpenKey, askWaiting, true)) return;
    askWaiting();
    return;
  }
  if (editorKey && useParkedDraftsStore.getState().keys.includes(editorKey)) {
    // Its edits wait as a draft in this tab: closing it would throw them away, so ask.
    void showChoiceDialog({
      title: translate("editor.leave.title"),
      message: translate("editor.draft.closeTabMessage"),
      choices: [
        { key: "open", label: translate("editor.draft.openToSave") },
        { key: "discard", label: translate("editor.leave.discard"), tone: "destructive" },
      ],
      cancelLabel: translate("editor.draft.keepTab"),
      layout: "row",
    }).then((choice) => {
      if (choice === "open") {
        // Straight to the tab, with its Save in view: the All Tabs grid gets out of the way (TP15).
        useOverhaulStore.getState().setAllTabsOpen(false);
        activateTab(tab);
      } else if (choice === "discard") {
        discardParkedDraft(editorKey);
        close();
      }
    });
    return;
  }
  close();
}

/** Brings back the tab closed most recently (tab menu, Ctrl+Shift+T where the browser allows it). */
export function reopenClosedTab() {
  const tab = useOverhaulStore.getState().takeClosedTab();
  if (!tab) return false;
  markThingTried("KW3");
  // Back where it was in the strip (and in its group), as browsers do, not at the end (QC panel 3, p6-02).
  useOverhaulStore.getState().restoreClosedTab(tab);
  activateTab({ kind: tab.kind, id: tab.id });
  return true;
}

/**
 * Phones and tablets have no tab strip menu or Ctrl+Shift+T, so closing a tab from All Tabs offers a short Undo
 * (QC panel 3, p6-10). Undo puts the tab back where it was; it opens it only when All Tabs has been left meanwhile.
 */
export function offerReopenClosedTab(tab: OverhaulTab) {
  const key = overhaulTabKey(tab);
  toast(translate("ui.overhaul.text.tabClosed"), {
    id: `tab-closed:${key}`,
    action: {
      label: translate("ui.overhaul.text.undo"),
      onClick: () => {
        const closed = useOverhaulStore.getState().takeClosedTab(key);
        if (!closed) return;
        markThingTried("KW3");
        useOverhaulStore.getState().restoreClosedTab(closed);
        if (!useOverhaulStore.getState().allTabsOpen) activateTab({ kind: closed.kind, id: closed.id });
      },
    },
  });
}

/**
 * True while the window is fullscreen (F11 / the browser's fullscreen, or the page's own fullscreen).
 * Then the top bar slides away and comes back when the pointer reaches the top edge, like a browser.
 */
function useWindowFullscreen() {
  const [fullscreen, setFullscreen] = useState(false);
  useEffect(() => {
    const media = window.matchMedia("(display-mode: fullscreen)");
    // Touch screens (tablets in landscape) have no pointer to bring the bar back, so it never hides there.
    const touch = window.matchMedia("(hover: none)");
    const check = () =>
      setFullscreen(
        !touch.matches &&
          (Boolean(document.fullscreenElement) ||
            // Browser fullscreen (F11): no toolbars, so the page is the whole window and the whole screen.
            // Chrome on macOS also reports display-mode: fullscreen for a full-screen window that keeps its
            // toolbar ("Always Show Toolbar in Full Screen"). The page doesn't reach the screen's top edge
            // there, so the bar stays.
            ((media.matches ||
              (Math.abs(window.outerHeight - window.innerHeight) <= 1 &&
                Math.abs(window.outerWidth - window.innerWidth) <= 1)) &&
              window.innerHeight >= window.screen.height - 1)),
      );
    check();
    window.addEventListener("resize", check);
    document.addEventListener("fullscreenchange", check);
    media.addEventListener("change", check);
    touch.addEventListener("change", check);
    return () => {
      window.removeEventListener("resize", check);
      document.removeEventListener("fullscreenchange", check);
      media.removeEventListener("change", check);
      touch.removeEventListener("change", check);
    };
  }, []);
  return fullscreen;
}

/** Publishes --mari-top-bar-height on <html>: the bar's real height, desktop and phone (themes can make it taller),
 *  plus a tab group's row under it. */
export function usePublishTopBarHeight(barRef: { current: HTMLElement | null }) {
  useEffect(() => {
    const bar = barRef.current;
    if (!bar || typeof ResizeObserver === "undefined") return;
    const root = document.documentElement;
    // A tab group's row under the bar counts too (--ov-tabrow-height, 0 without one), so what a theme places
    // below the bar (a docked window, art masked to the page) starts below the row.
    const publish = () => {
      const height = Math.round(bar.offsetHeight);
      root.style.setProperty("--mari-top-bar-height", `calc(${height}px + var(--ov-tabrow-height, 0px))`);
      // The bar alone: the fullscreen bar slides a group's row in just under itself.
      root.style.setProperty("--ov-topbar-bar-h", `${height}px`);
    };
    publish();
    const observer = new ResizeObserver(publish);
    // Border box: a theme can trade the bar's height for its padding (the content box alone stays the same).
    observer.observe(bar, { box: "border-box" });
    return () => {
      observer.disconnect();
      root.style.removeProperty("--mari-top-bar-height");
      root.style.removeProperty("--ov-topbar-bar-h");
    };
  }, [barRef]);
}

const KEYS_ARIA = {
  back: "Alt+ArrowLeft",
  backApple: "Meta+BracketLeft",
  forward: "Alt+ArrowRight",
  forwardApple: "Meta+BracketRight",
} as const;

/** Back and Forward between the places visited (place-history.ts), beside the logo like a browser's arrows. */
function PlaceArrows() {
  const { t } = useTranslation();
  const canBack = usePlaceHistory((s) => s.canBack);
  const canForward = usePlaceHistory((s) => s.canForward);
  const apple = isApplePlatform();
  const backKeys = apple ? "⌘[" : "Alt+←";
  const forwardKeys = apple ? "⌘]" : "Alt+→";
  // ARIA key names, not words to translate.
  const backAria = apple ? KEYS_ARIA.backApple : KEYS_ARIA.back;
  const forwardAria = apple ? KEYS_ARIA.forwardApple : KEYS_ARIA.forward;
  return (
    <div className="ov-place-arrows" role="group" aria-label={t("ui.overhaul.places.group")}>
      <button
        type="button"
        className="ov-icon-btn ov-icon-btn--sm"
        disabled={!canBack}
        onClick={() => goBackPlace()}
        title={t("ui.overhaul.places.backWithKeys", { keys: backKeys })}
        aria-label={t("ui.overhaul.places.back")}
        aria-keyshortcuts={backAria}
        data-tour="place-back"
      >
        <ArrowLeft size={15} aria-hidden="true" />
      </button>
      <button
        type="button"
        className="ov-icon-btn ov-icon-btn--sm"
        disabled={!canForward}
        onClick={() => goForwardPlace()}
        title={t("ui.overhaul.places.forwardWithKeys", { keys: forwardKeys })}
        aria-label={t("ui.overhaul.places.forward")}
        aria-keyshortcuts={forwardAria}
      >
        <ArrowRight size={15} aria-hidden="true" />
      </button>
    </div>
  );
}

/**
 * `tabRowSlot`: where a tab group's own row goes, at the top of the main column (AppShell).
 * Memo: AppShell renders again for every chat it shows; the bar follows its own store reads instead.
 */
export const OverhaulTopBar = memo(function OverhaulTopBar({ tabRowSlot }: { tabRowSlot: HTMLElement | null }) {
  const localize = useLocalizedUiText();
  const { t } = useTranslation();
  useNavigationKeys();
  const mariEdgeGlow = useMariEdgeGlow();
  const autoHide = useWindowFullscreen();
  useEffect(() => {
    document.documentElement.toggleAttribute("data-ov-topbar-autohide", autoHide);
    return () => document.documentElement.removeAttribute("data-ov-topbar-autohide");
  }, [autoHide]);
  // --mari-top-bar-height: the bar's real height (themes can make it taller), for themes and for the
  // room the page makes while the fullscreen bar is pinned open.
  const barRef = useRef<HTMLElement | null>(null);
  // Fullscreen: when the bar and the tab row slide back in (overhaul.css, lib/root-flags.ts).
  useEffect(() => (autoHide ? trackTopBarReveal(barRef.current) : undefined), [autoHide]);
  usePublishTopBarHeight(barRef);
  const rightPanelOpen = useUIStore((s) => s.rightPanelOpen);
  const setOmnibarOpen = useUIStore((s) => s.setOmnibarOpen);
  const activeChatId = useChatStore((s) => s.activeChatId);
  const chatSettingsOpen = useFloatingWindowStore((s) => s.open[CHAT_SETTINGS_WINDOW_ID] === true);
  const { data: chats = [] } = useChats();
  // The game pane button's place is held only while a game is among the tabs: switching to it then doesn't resize
  // the tab strip (owner, Dec 3), and without one there is no empty gap before Docs (tester, Dec 5).
  const tabs = useOverhaulStore((s) => s.tabs);
  const gameTabOpen = useMemo(() => {
    const gameIds = new Set(chats.filter((chat) => chat.mode === "game").map((chat) => chat.id));
    return tabs.some((tab) => tab.kind === "chat" && gameIds.has(tab.id));
  }, [chats, tabs]);
  const current = useCurrentTab();
  const currentKey = current ? overhaulTabKey(current) : null;
  // Tabs keep their scroll place. Chats are left out: they manage their own scroll (stick to the newest message).
  useTabScrollMemory(current && current.kind !== "chat" ? currentKey : null);

  // The docked Chat settings pane and the Library pane share the right edge: opening one closes the other.
  const chatSettingsFloating = useOverhaulStore((s) => s.chatSettingsFloating);
  const sidePanesRef = useRef({ library: rightPanelOpen, settings: chatSettingsOpen });
  // Consistency audit H3: the sidebar Chat settings pushed aside comes back when Chat settings closes.
  const reopenLibraryRef = useRef(false);
  // Before paint: closed a frame after Chat settings showed, the chat widened under the pane and then narrowed again
  // as the pane made room, laying out every message twice (iPad sideways).
  useLayoutEffect(() => {
    const before = sidePanesRef.current;
    sidePanesRef.current = { library: rightPanelOpen, settings: chatSettingsOpen };
    if (before.settings && !chatSettingsOpen && reopenLibraryRef.current) {
      reopenLibraryRef.current = false;
      // A 3-pane page (a chat with its Tracker panel) in a narrow window keeps it folded until it is left.
      if (!rightPanelOpen && !holdSidebarForThreePane()) useUIStore.setState({ rightPanelOpen: true });
      return;
    }
    // The person opened the sidebar themselves: nothing to bring back later.
    if (rightPanelOpen && !before.library) reopenLibraryRef.current = false;
    // Docked windows (components/ui/window-dock) give Chat settings a column of its own beside the Library.
    if (chatSettingsFloating || chatSettingsUsesDock() || !rightPanelOpen || !chatSettingsOpen) return;
    if (!before.settings) {
      reopenLibraryRef.current = true;
      useUIStore.getState().closeRightPanel();
    } else if (!before.library) {
      // An editor page with unsaved edits asks first; keeping them keeps Chat settings and closes the Library again.
      void requestCloseChatSettings().then((closed) => {
        if (!closed) useUIStore.getState().closeRightPanel();
      });
    }
  }, [chatSettingsFloating, chatSettingsOpen, rightPanelOpen]);

  useTabBookkeeping(current, chats);

  const activeChat = activeChatId ? chats.find((chat) => chat.id === activeChatId) : undefined;
  const gamePaneToggleShown = useGamePaneToggleShown(activeChat);
  const chatOnScreen = current?.kind === "chat";
  // A narrow split main side shows its chat in its own frame (SplitMainFrame): Chat settings opens there.
  const mainFramed = useSplitMainFrameStore((s) => s.ready);
  const mainFrameChatSettingsOpen = useSplitMainFrameStore((s) => s.chatSettingsOpen);
  const chatSettingsOn = mainFramed ? mainFrameChatSettingsOpen : chatSettingsOpen;
  const toggleChatSettings = (button: HTMLButtonElement) => {
    if (toggleChatSettingsInMainFrame()) return;
    void preloadChatSettingsDrawer();
    toggleChatSettingsWindow(button);
  };
  // The Library button is on while the sidebar shows and names its view: "Chats" while it is on Chats (tester, Dec 11).
  const sidePane = useOverhaulStore((s) => s.sidePane);
  const libraryOpen = rightPanelOpen;
  const chatsShown = rightPanelOpen && sidePane === "chats";
  // With the sidebar docked left, its Library button moves left too, beside the logo (owner, Dec 6).
  const libraryLeft = useUIStore((s) => s.sidebarSide) === "left";
  const libraryButton = (
    <button
      type="button"
      className={cn("ov-text-btn ov-text-btn--library", libraryOpen && "is-on")}
      aria-pressed={libraryOpen}
      onClick={pressLibraryButton}
      title={localize(libraryOpen ? "Hide sidebar" : "Open Library")}
      data-tour="panel-buttons"
    >
      {chatsShown ? <MessageCircle size={15} aria-hidden="true" /> : <Layers size={15} aria-hidden="true" />}
      {/* Both names hold the width, so the buttons beside it don't move when it swaps. */}
      <span className="ov-text-btn__names">
        <span aria-hidden={chatsShown}>{localize("Library")}</span>
        <span aria-hidden={!chatsShown}>{localize("Chats")}</span>
      </span>
    </button>
  );
  const modeLabel = activeChat
    ? localize(activeChat.mode === "conversation" ? "Conversation" : activeChat.mode === "game" ? "Game" : "Roleplay")
    : "";

  return (
    <>
      {autoHide ? <div className="ov-topbar-hotzone" aria-hidden="true" /> : null}
      <header
        ref={barRef}
        data-component="TopBar"
        data-mari-part="top-bar"
        data-overhaul-topbar="true"
        className={cn("ov-topbar", autoHide && "is-autohide")}
      >
        <DocumentTitle tab={current} chats={chats} />
        {mariEdgeGlow ? <span aria-hidden="true" data-state={mariEdgeGlow} className="mari-topbar-edge-glow" /> : null}
        {/* The logo goes Home, like a site's logo, and replaces the Home tab (owner, Dec 6). It shows on while
            Home is on screen and drags into split view as the Home tab did. */}
        <button
          type="button"
          className={cn("ov-mark-btn", current === null && "is-on")}
          aria-current={current === null ? "page" : undefined}
          onClick={goHome}
          title={localize("Home")}
          aria-label={localize("Home")}
          data-tour="home-button"
          {...splitDragProps(() => HOME_PAGE)}
        >
          <img
            className="ov-mark"
            src="/favicon.png"
            srcSet="/favicon.png 1x, /icon-192.png 3x"
            alt=""
            aria-hidden="true"
          />
        </button>
        {libraryLeft ? (
          <>
            {libraryButton}
            <span className="ov-vsep" aria-hidden="true" />
          </>
        ) : null}
        <PlaceArrows />
        <Suspense fallback={<nav className="ov-tabs" aria-label={localize("Open tabs")} />}>
          <DesktopTabStrip chats={chats} current={current} currentKey={currentKey} rowSlot={tabRowSlot} />
        </Suspense>
        {/* Search (+), then AIO, then Docs (owner, Dec 12: no Settings gear here, too many buttons beside Docs). */}
        <button
          type="button"
          className="ov-icon-btn"
          onClick={() => setOmnibarOpen(true)}
          data-tour="omnibar-button"
          title={t("shortcuts.withKeys", {
            label: localize("New tab: search or open anything"),
            keys: buttonShortcut(["Mod", "K"]).label,
          })}
          aria-label={localize("New tab: search or open anything")}
          aria-keyshortcuts={buttonShortcut(["Mod", "K"]).aria}
        >
          {/* A "+" like the phone's New tab (owner, Dec 12): Search opens whatever you pick in a tab. */}
          <Plus size={16} aria-hidden="true" />
        </button>
        <button
          type="button"
          // Just the pancake (owner, Dec 12); the tooltip and the name read by screen readers spell AIO out.
          className={cn("ov-icon-btn", current?.kind === "prompt-viewer" && "is-on")}
          aria-pressed={current?.kind === "prompt-viewer"}
          onClick={() => openPromptViewerTab()}
          data-tour="prompt-viewer-button"
          title={localize("AIO: All-in-one prompt viewer")}
          aria-label={localize("AIO: All-in-one prompt viewer")}
        >
          <PancakeIcon size={15} aria-hidden="true" />
        </button>
        <div className="ov-topbar__right">
          <MariTopbarStatus state={mariEdgeGlow} />
          <button
            type="button"
            className={cn("ov-text-btn", current?.kind === "docs" && "is-on")}
            aria-pressed={current?.kind === "docs"}
            onClick={() => useUIStore.getState().openModal("docs-viewer")}
            title={localize("Docs")}
            data-tour="docs-button"
            {...splitDragProps(() => ({
              kind: "docs",
              id: "main",
              path: useOverhaulStore.getState().docsTabs.main ?? null,
            }))}
          >
            <CircleHelp size={15} aria-hidden="true" />
            <span>{localize("Docs")}</span>
          </button>
          <span className="ov-vsep" aria-hidden="true" />
          <PersonalExtensionTopbarButtons />
          <PersonalExtensionContributionsMenu />
          {/* Docs sits before Chat settings so Chat settings is beside the Library, which shares its column (owner, Dec 6). Chat settings keeps one width on every tab, so moving between a chat, AIO and Home never resizes
              the tab strip: the game pane button has a held place, and with no chat on screen the button stays,
              switched off (owner, Dec 3). Its "Mode · model" line moved to the tooltip: the tabs use that room
              (tester, Dec 5). */}
          <div className="ov-topbar__chat" data-chat-settings-slot="">
            {chatOnScreen && activeChat ? (
              <TopBarChatSettingsButton
                chat={activeChat}
                modeLabel={modeLabel}
                on={chatSettingsOn}
                onToggle={toggleChatSettings}
              />
            ) : (
              <button
                type="button"
                className="ov-text-btn"
                disabled
                title={localize("Open a chat to use Chat settings")}
              >
                <Settings2 size={15} aria-hidden="true" />
                <span>{localize("Chat settings")}</span>
              </button>
            )}
            {/* Roleplay with agents on: Trackers shows or hides the Tracker panel (QC panel 7, owner call 10). */}
            {chatOnScreen && activeChat && trackersButtonShown(activeChat) ? (
              <TrackersButton chatId={activeChat.id} />
            ) : null}
            {chatOnScreen && gamePaneToggleShown ? (
              <GamePaneToggle />
            ) : gameTabOpen ? (
              <span className="ov-icon-btn ov-topbar__chat-spacer" aria-hidden="true" />
            ) : null}
          </div>
          {libraryLeft ? null : libraryButton}
        </div>
      </header>
    </>
  );
});
