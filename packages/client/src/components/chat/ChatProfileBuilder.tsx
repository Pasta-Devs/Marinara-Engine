// Settings profile builder: fill a profile's slots by drag or click,
// then pick the chats that should use it.
import { useEffect, useId, useMemo, useRef, useState, type DragEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  BookOpen,
  Bot,
  Brain,
  FileText,
  Image as ImageIcon,
  Languages,
  Link,
  MessageSquare,
  Palette,
  Share2,
  SlidersHorizontal,
  VenetianMask,
  Wrench,
} from "lucide-react";
import {
  BACKGROUND_THUMBNAIL_WIDTH,
  BUILT_IN_TOOLS,
  TRANSLATOR_SETTINGS_KEYS,
  isAgentConfigDeleted,
  isAgentManifestAvailableInChatMode,
  isRetiredBuiltInAgentId,
  type ChatMode,
  type ChatPreset,
  type ChatPresetSettings,
} from "@marinara-engine/shared";
import { CharacterSelect } from "../characters/CharacterSelect";
import { LorebookListField, PresetPickerField } from "../ui/LibraryPickers";
import { Modal } from "../ui/Modal";
import { ConnectionSelect } from "../connections/ConnectionSelect";
import { PickerField, PickerListField, PickerTileArt } from "../ui/PickerField";
import { SHEET_BUTTON_PRIMARY } from "../ui/neutral-surface-styles";
import { EditorSaveButton } from "../ui/EditorHeader";
import { EditorSection, EditorShell } from "../ui/EditorShell";
import { EditorRevertButton, EditorSaveFailedBanner, EditorSaveStatus } from "../ui/EditorSaveState";
import type { EditorTabItem } from "../ui/EditorTabNavigation";
import { useEditorLeaveSave } from "../../hooks/use-editor-leave-save";
import { useEditorSaveState } from "../../hooks/use-editor-save-state";
import { useEditorSections } from "../../hooks/use-editor-sections";
import { profileApplyTargets } from "../../lib/chat-preset-apply";
import {
  getActiveChatResourceDrag,
  getActiveChatResourceMouseDrag,
  readChatResourceDragPayload,
  type ChatResourceDragPayload,
} from "../../lib/chat-resource-drag";
import { iconOf } from "../agents/organizer/organizer-model";
import { PROFILE_MODES } from "../presets/profile-detail-id";
import { api } from "../../lib/api-client";
import { cn } from "../../lib/utils";
import { chatBackgroundMetadataToUrl, chatBackgroundUrlToMetadata } from "../../lib/backgrounds";
import { parseChatMetadata } from "../../lib/chat-display";
import { useConnections } from "../../hooks/use-connections";
import { usePresets } from "../../hooks/use-presets";
import { usePersonas } from "../../hooks/use-characters";
import { useLorebooks } from "../../hooks/use-lorebooks";
import { useAgentConfigs } from "../../hooks/use-agents";
import { useLibraryFolders } from "../../hooks/use-library-folders";
import { isCustomToolSelectable, useCustomToolCapabilities, useCustomTools } from "../../hooks/use-custom-tools";
import { useCapabilityAgentRegistry, useCapabilityCatalog } from "../../hooks/use-capability-packages";
import { useChats } from "../../hooks/use-chats";
import {
  useApplyChatPreset,
  useChatPresets,
  useCreateChatPreset,
  useSaveChatPresetSettings,
  useSetActiveChatPreset,
  useUpdateChatPreset,
} from "../../hooks/use-chat-presets";
import { useUIStore } from "../../stores/ui.store";
import { Checkbox } from "../ui/Checkbox";
import { matchesMediaQuery } from "../../hooks/use-match-media";
import { backgroundKeys } from "../../lib/query-keys";

type SlotKey = "conn" | "preset" | "agent" | "tool" | "persona" | "bg" | "lore" | "img" | "params" | "mem" | "lang";
type Item = { id: string; name: string; image?: string | null };
type Meta = Record<string, unknown>;

/** Each slot keeps its library colour from the top bar (.mari-panel-gradient--<type>). */
const SLOT_META: Record<SlotKey, { type: string; icon: typeof Link; multi?: boolean; library?: boolean }> = {
  conn: { type: "connections", icon: Link, library: true },
  preset: { type: "presets", icon: FileText, library: true },
  agent: { type: "agents", icon: Bot, multi: true, library: true },
  tool: { type: "agents", icon: Wrench, multi: true },
  persona: { type: "personas", icon: VenetianMask, library: true },
  bg: { type: "backgrounds", icon: ImageIcon, library: true },
  lore: { type: "lorebooks", icon: BookOpen, multi: true, library: true },
  img: { type: "characters", icon: Palette },
  params: { type: "settings", icon: SlidersHorizontal },
  mem: { type: "settings", icon: Brain },
  lang: { type: "settings", icon: Languages },
};

/** Settings edited in Chat Settings, shown here as a summary the profile already holds. */
const isParamsKey = (key: string) =>
  ["chatParameters", "contextMessageLimit", "historyDropStep", "excludePastReasoning", "pastReasoningLimit"].includes(
    key,
  );
const isMemoryKey = (key: string) =>
  /^(enableMemoryRecall|advancedMemory|longTermMemory|summary|semanticSummary|dayRolloverHour)/.test(key);
const isTranslationKey = (key: string) =>
  (TRANSLATOR_SETTINGS_KEYS as readonly string[]).includes(key) ||
  /^(translat|autoTranslate|translateInput|showInputTranslateButton)/.test(key);
const SUMMARY_KEYS: Partial<Record<SlotKey, (key: string) => boolean>> = {
  params: isParamsKey,
  mem: isMemoryKey,
  lang: isTranslationKey,
};

const GROUPS: Array<{ label: string; rows: SlotKey[][] }> = [
  {
    label: "chat.settingsProfile.builder.group.chat",
    rows: [
      ["conn", "preset"],
      ["agent", "tool"],
    ],
  },
  { label: "chat.settingsProfile.builder.group.story", rows: [["persona", "bg"], ["lore"]] },
  { label: "chat.settingsProfile.builder.group.pictures", rows: [["img"]] },
  { label: "chat.settingsProfile.builder.group.behind", rows: [["params"], ["mem", "lang"]] },
];

/** The page's sections: one per group, then where the profile applies. */
const SECTIONS = [
  { id: "chat", label: "Chat", labelKey: GROUPS[0]!.label, icon: MessageSquare },
  { id: "story", label: "Story", labelKey: GROUPS[1]!.label, icon: BookOpen },
  { id: "pictures", label: "Pictures", labelKey: GROUPS[2]!.label, icon: Palette },
  { id: "behind", label: "Behind the scenes", labelKey: GROUPS[3]!.label, icon: Brain },
  { id: "where", label: "Where it applies", labelKey: "chat.settingsProfile.builder.where", icon: Share2 },
] as const satisfies readonly EditorTabItem<string>[];
type SectionId = (typeof SECTIONS)[number]["id"];

/** Lets the builder split the dialog into scrolling fields and a fixed footer. */
const CONTENT_CLASS = "flex flex-col overflow-hidden! p-0!";

const readIds = (value: unknown) =>
  Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];
const readId = (value: unknown) => (typeof value === "string" && value ? [value] : []);

/** The ids a slot holds in the profile settings. */
function slotIds(key: SlotKey, settings: ChatPresetSettings): string[] {
  const meta = (settings.metadata ?? {}) as Meta;
  switch (key) {
    case "conn":
      return readId(settings.connectionId);
    case "preset":
      return readId(settings.promptPresetId);
    case "persona":
      return readId(settings.personaId);
    case "lore":
      return readIds(settings.lorebookIds);
    case "bg":
      return readId(meta.background);
    case "agent":
      return readIds(meta.activeAgentIds);
    case "tool":
      return readIds(meta.activeToolIds);
    case "img":
      return readId(meta.imageStyleProfileId);
    default:
      return Object.keys(meta).some(SUMMARY_KEYS[key]!) ? ["saved"] : [];
  }
}

/** A copy of the settings with one slot set to these ids (empty clears it). */
function withSlot(key: SlotKey, settings: ChatPresetSettings, ids: string[]): ChatPresetSettings {
  const next: ChatPresetSettings = { ...settings };
  const meta: Meta = { ...((settings.metadata ?? {}) as Meta) };
  const one = ids[0] ?? undefined;
  const setMeta = (name: string, value: unknown) => {
    if (value === undefined) delete meta[name];
    else meta[name] = value;
  };
  if (key === "conn") next.connectionId = one;
  else if (key === "preset") next.promptPresetId = one;
  else if (key === "persona") next.personaId = one;
  else if (key === "lore") next.lorebookIds = ids.length ? ids : undefined;
  else if (key === "bg") setMeta("background", one);
  else if (key === "agent") setMeta("activeAgentIds", ids.length ? ids : undefined);
  else if (key === "tool") {
    setMeta("activeToolIds", ids.length ? ids : undefined);
    setMeta("enableTools", ids.length ? true : undefined);
  } else if (key === "img") setMeta("imageStyleProfileId", one);
  else if (!ids.length) for (const name of Object.keys(meta)) if (SUMMARY_KEYS[key]!(name)) delete meta[name];
  for (const name of ["connectionId", "promptPresetId", "personaId", "lorebookIds"] as const) {
    if (next[name] === undefined) delete next[name];
  }
  next.metadata = meta as ChatPresetSettings["metadata"];
  return next;
}

interface ChatProfileBuilderProps {
  open: boolean;
  onClose: () => void;
  mode: ChatMode;
  /** The profile to edit; leave out to create a new one. */
  profile?: ChatPreset | null;
  /** Starting slots and name for a new profile (for example, copied from a chat). */
  initialSettings?: ChatPresetSettings;
  initialName?: string;
  /** Chat to tick in step 2. */
  currentChatId?: string;
  /** Save and close without step 2 (the new chat wizard applies the profile itself). */
  saveOnly?: boolean;
  onSaved?: (profile: ChatPreset) => void;
  /**
   * `page` renders the editor as a full-page surface (the Presets panel's Profiles tab) on the shared editor shell
   * instead of a dialog, with "Where it applies" as its last section instead of step 2. A new profile can pick its
   * chat mode there.
   */
  variant?: "modal" | "page";
  /** The page's editor-leave key (`profileDetailId:<id>`), so leaving saves first like the other editors. */
  leaveKey?: string;
}

/** Saves on leave and reports dirty state, like the other center editors. Only mounted by the page variant. */
function PageLeaveGuard({
  leaveKey,
  dirty,
  save,
  busy,
}: {
  leaveKey: string;
  dirty: boolean;
  save: () => Promise<boolean>;
  busy: boolean;
}) {
  const setEditorDirty = useUIStore((s) => s.setEditorDirty);
  useEditorLeaveSave(leaveKey, dirty, save, busy);
  useEffect(() => {
    setEditorDirty(dirty);
  }, [dirty, setEditorDirty]);
  useEffect(() => () => setEditorDirty(false), [setEditorDirty]);
  return null;
}

export function ChatProfileBuilder(props: ChatProfileBuilderProps) {
  if (!props.open) return null;
  return (
    <ChatProfileBuilderBody key={`${props.mode}:${props.currentChatId ?? ""}:${props.profile?.id ?? ""}`} {...props} />
  );
}

function ChatProfileBuilderBody({
  onClose,
  mode: initialMode,
  profile,
  initialSettings,
  initialName,
  currentChatId,
  saveOnly = false,
  onSaved,
  variant = "modal",
  leaveKey,
}: ChatProfileBuilderProps) {
  const { t } = useTranslation();
  const fieldId = useId();
  const canDrag = !matchesMediaQuery("(pointer: coarse), (max-width: 639px)");
  const imageStyleProfiles = useUIStore((s) => s.imageStyleProfiles.profiles);
  const { data: connections } = useConnections();
  const { data: presets } = usePresets();
  const { data: personas } = usePersonas();
  const { data: lorebooks } = useLorebooks();
  const { data: agentConfigs } = useAgentConfigs();
  const { data: agentManifests } = useCapabilityAgentRegistry();
  const { data: catalog } = useCapabilityCatalog();
  const { data: customTools } = useCustomTools();
  const { data: customToolCapabilities } = useCustomToolCapabilities();
  const { data: backgrounds } = useQuery({
    queryKey: backgroundKeys.all,
    queryFn: () => api.get<Array<{ filename: string; url: string }>>("/backgrounds"),
  });
  const { data: agentFolders } = useLibraryFolders("agents");
  const createPreset = useCreateChatPreset();
  const saveSettings = useSaveChatPresetSettings();
  const renamePreset = useUpdateChatPreset();
  const setActive = useSetActiveChatPreset();
  const applyPreset = useApplyChatPreset();
  const { data: profileList } = useChatPresets();
  const [activeSection, setActiveSection] = useState<SectionId>("chat");
  // Fixed for this builder's life: a new page's key changes when its first save swaps in the real id, and a changed
  // key would scroll the page back to the top.
  const [sectionsKey] = useState(leaveKey ?? null);
  const { contentRef, scrollToSection } = useEditorSections(
    sectionsKey,
    variant === "page",
    "chat",
    activeSection,
    setActiveSection,
  );

  // Only a new profile on the page can change mode; a saved profile's mode is fixed.
  const [mode, setMode] = useState<ChatMode>(initialMode);
  const { data: chats, isPending: chatsPending } = useChats({ mode });
  const [name, setName] = useState(profile?.name ?? initialName ?? t("chat.settingsProfile.builder.defaultName"));
  const [settings, setSettings] = useState<ChatPresetSettings>(profile?.settings ?? initialSettings ?? {});
  // On the page this is a pending request, saved with the profile; the modal's step 2 starts from the current state.
  const [makeDefault, setMakeDefault] = useState(variant === "page" ? false : (profile?.isActive ?? false));
  const snapshotOf = (wantsDefault: boolean) => JSON.stringify([name.trim(), mode, settings, wantsDefault]);
  const snapshot = snapshotOf(makeDefault);
  const savedSnapshot = useRef(snapshot);
  const dirty = snapshot !== savedSnapshot.current;
  const [overSlot, setOverSlot] = useState<SlotKey | null>(null);
  const [saved, setSaved] = useState<ChatPreset | null>(null);
  const [checkedChats, setCheckedChats] = useState<Set<string>>(() => new Set(currentChatId ? [currentChatId] : []));
  const [busy, setBusy] = useState(false);

  const library = useMemo((): Record<SlotKey, Item[]> => {
    const artworkById = new Map((catalog?.packages ?? []).map((entry) => [entry.manifest.id, iconOf(entry) ?? null]));
    const configByType = new Map((agentConfigs ?? []).map((config) => [config.type, config]));
    const agents: Item[] = [];
    for (const manifest of agentManifests ?? []) {
      if (manifest.libraryHidden || !isAgentManifestAvailableInChatMode(mode, manifest)) continue;
      const config = configByType.get(manifest.id);
      if (config && isAgentConfigDeleted(config.settings)) continue;
      agents.push({ id: manifest.id, name: manifest.name, image: config?.imagePath || artworkById.get(manifest.id) });
    }
    const builtInIds = new Set(agents.map((agent) => agent.id));
    for (const config of agentConfigs ?? []) {
      if (builtInIds.has(config.type) || isAgentConfigDeleted(config.settings) || isRetiredBuiltInAgentId(config.type))
        continue;
      if ((agentManifests ?? []).some((manifest) => manifest.id === config.type)) continue;
      agents.push({ id: config.type, name: config.name, image: config.imagePath });
    }
    return {
      conn: ((connections ?? []) as Array<{ id: string; name: string }>).map(({ id, name }) => ({ id, name })),
      preset: mode === "roleplay" ? (presets ?? []).map(({ id, name }) => ({ id, name })) : [],
      agent: agents,
      tool: [
        ...BUILT_IN_TOOLS.filter((tool) => tool.name !== "update_about_me" || mode === "conversation").map((tool) => ({
          id: tool.name,
          name: tool.name,
        })),
        ...(customTools ?? [])
          .filter((tool) => isCustomToolSelectable(tool, customToolCapabilities))
          .map((tool) => ({ id: tool.name, name: tool.name })),
      ],
      persona: (personas ?? []).map((persona) => ({ id: persona.id, name: persona.name, image: persona.avatarPath })),
      bg: (backgrounds ?? []).map((bg) => ({
        id: chatBackgroundUrlToMetadata(bg.url) ?? bg.filename,
        name: bg.filename.replace(/\.[^.]+$/, ""),
        image: chatBackgroundMetadataToUrl(chatBackgroundUrlToMetadata(bg.url), BACKGROUND_THUMBNAIL_WIDTH),
      })),
      lore: (lorebooks ?? []).map(({ id, name }) => ({ id, name })),
      img: (imageStyleProfiles ?? []).map(({ id, name }) => ({ id, name })),
      params: [],
      mem: [],
      lang: [],
    };
  }, [
    agentConfigs,
    agentManifests,
    backgrounds,
    catalog,
    connections,
    customToolCapabilities,
    customTools,
    imageStyleProfiles,
    lorebooks,
    mode,
    personas,
    presets,
  ]);

  const slots = GROUPS.flatMap((group) => group.rows.flat()).filter((key) => key !== "preset" || mode === "roleplay");
  const filled = slots.filter((key) => slotIds(key, settings).length > 0).length;
  const label = (key: SlotKey) => t(`chat.settingsProfile.builder.slot.${key}`);
  const resourceIds = (key: SlotKey, payload: ChatResourceDragPayload | null) => {
    const kinds: Partial<Record<SlotKey, ChatResourceDragPayload["kind"]>> = {
      conn: "connection",
      preset: "preset",
      agent: "agent",
      persona: "persona",
      bg: "background",
      lore: "lorebook",
    };
    if (!payload || payload.unsupported || kinds[key] !== payload.kind) return [];
    return payload.ids
      .map((id) => (key === "bg" ? (chatBackgroundUrlToMetadata(id) ?? id) : id))
      .filter((id) => library[key].some((item) => item.id === id));
  };

  const dropResource = (key: SlotKey, payload: ChatResourceDragPayload | null) => {
    const dropped = resourceIds(key, payload);
    if (dropped.length)
      setSettings((prev) =>
        withSlot(
          key,
          prev,
          SLOT_META[key].multi ? Array.from(new Set([...slotIds(key, prev), ...dropped])) : dropped.slice(0, 1),
        ),
      );
    setOverSlot(null);
  };

  const trimmedName = name.trim();
  // The profile as this builder last saved it. A new profile is created once; a later save (a save on leave, or
  // another Save on the page) updates that one, and a rename compares against its last saved name.
  const persistedRef = useRef<ChatPreset | null>(null);
  // The saved profile the page works on, as the list holds it now (a star in the panel changes its isActive).
  const savedProfile = saved ?? profile ?? null;
  const liveProfile = savedProfile
    ? ((profileList ?? []).find((item) => item.id === savedProfile.id) ?? savedProfile)
    : null;
  const isActiveNow = variant === "page" && !!liveProfile?.isActive;
  // Back can save while a Save click is still running (or the other way round); both share one request, so a
  // new profile is never created twice.
  const inFlightRef = useRef<Promise<ChatPreset> | null>(null);
  const persist = (): Promise<ChatPreset> =>
    (inFlightRef.current ??= persistNow().finally(() => {
      inFlightRef.current = null;
    }));
  const persistNow = async (): Promise<ChatPreset> => {
    const target = persistedRef.current ?? profile;
    let result: ChatPreset;
    if (target) {
      result = await saveSettings.mutateAsync({ id: target.id, settings });
      if (trimmedName !== target.name) {
        // The settings are saved even if the rename then fails: keep them as saved, under the name the server still
        // has, so a retry renames and Revert keeps the saved settings.
        persistedRef.current = result;
        savedSnapshot.current = JSON.stringify([target.name, mode, settings, variant === "page" ? false : makeDefault]);
        result = await renamePreset.mutateAsync({ id: target.id, name: trimmedName });
      }
    } else {
      // A new profile starts from the open chat's settings, so its masked secrets are that chat's.
      result = await createPreset.mutateAsync({
        name: trimmedName.slice(0, 120),
        mode,
        settings,
        fromChatId: initialSettings ? currentChatId : null,
      });
    }
    persistedRef.current = result;
    // The name, mode and settings are saved now. On the page a pending "Use for new chats" request stays unsaved
    // until it succeeds, so a failed one leaves only that request to retry or revert.
    savedSnapshot.current = variant === "page" ? snapshotOf(false) : snapshot;
    if (variant === "page" && makeDefault) {
      if (!isActiveNow) {
        try {
          await setActive.mutateAsync(result.id);
        } catch (error) {
          // The profile itself is saved; say which part failed, and savePage keeps this one toast.
          toast.error(t("chat.settingsProfile.builder.defaultFailed"));
          reportedRef.current = true;
          throw error;
        }
      }
      // The request is done: from here "Use for new chats" shows the profile's own state.
      setMakeDefault(false);
    }
    return result;
  };
  const reportedRef = useRef(false);
  /**
   * The page's save, also run on leave (which leaves `notify` off: the page is closing, so the host must not swap
   * the open profile under that leave). Resolves the profile's id on success, so the save state can name it.
   */
  const savePage = async (notify = true): Promise<string | false> => {
    if (!trimmedName) {
      // Stay on the page, but say why: a silent refusal looks like a dead Back button.
      toast.error(t("chat.settingsProfile.builder.nameRequired"));
      return false;
    }
    try {
      // Not `onSaved?.(await persist())`: an absent onSaved would skip the save itself.
      const result = await persist();
      setSaved(result);
      if (notify) onSaved?.(result);
      return result.id;
    } catch {
      if (!reportedRef.current) toast.error(t("chat.settingsProfile.saveFailed"));
      reportedRef.current = false;
      return false;
    }
  };
  // Set while a leave runs its save through the shared save state, which calls `savePage` without arguments.
  const leavingRef = useRef(false);
  const saving = createPreset.isPending || saveSettings.isPending || renamePreset.isPending || setActive.isPending;
  const revertDraft = () => {
    const [savedName, savedMode, savedSettings, savedDefault] = JSON.parse(savedSnapshot.current) as [
      string,
      ChatMode,
      ChatPresetSettings,
      boolean,
    ];
    setName(savedName);
    setMode(savedMode);
    setSettings(savedSettings);
    setMakeDefault(savedDefault);
  };
  const applyHintId = useId();
  const saveState = useEditorSaveState({
    itemId: savedProfile?.id ?? leaveKey ?? null,
    // A profile that was never saved counts as unsaved, so Save and Ctrl+S create it. Leaving still goes by `dirty`.
    dirty: dirty || (variant === "page" && !liveProfile),
    saving: saving || busy,
    save: () => savePage(!leavingRef.current),
    revert: revertDraft,
    enabled: variant === "page",
  });
  // Through the shared save state, so a failed leave shows "Not saved" and the retry banner like a failed Save.
  const saveOnLeave = async () => {
    leavingRef.current = true;
    try {
      const saved = await saveState.requestSave();
      // `undefined`: a Save is already running. `persist` joins that request instead of starting another.
      return saved ?? (await savePage(false)) !== false;
    } finally {
      leavingRef.current = false;
    }
  };
  const handleSave = async () => {
    if (!trimmedName || busy) return;
    setBusy(true);
    try {
      const result = await persist();
      onSaved?.(result);
      if (saveOnly) onClose();
      else setSaved(result);
    } catch {
      toast.error(t("chat.settingsProfile.saveFailed"));
    } finally {
      setBusy(false);
    }
  };

  const modeChats = useMemo(
    () => (chats ?? []).filter((chat) => parseChatMetadata(chat.metadata).multiplayer == null),
    [chats],
  );
  const modeChatIds = modeChats.map((chat) => chat.id);
  /** Applies a saved profile to these chats and says how it went. */
  const applyToChats = async (presetId: string, ids: string[]) => {
    const results = await Promise.allSettled(ids.map((chatId) => applyPreset.mutateAsync({ presetId, chatId })));
    const failed = results.filter((result) => result.status === "rejected").length;
    if (failed > 0) toast.error(t("chat.settingsProfile.builder.applyFailed", { count: failed }));
    else if (ids.length > 0) toast.success(t("chat.settingsProfile.builder.applied", { count: ids.length }));
  };
  // The page applies the saved profile when asked, and only while nothing is unsaved: never a draft.
  const pageApplyIds = profileApplyTargets(liveProfile?.id, dirty, checkedChats, modeChatIds);
  const handleApplyPage = async () => {
    if (!liveProfile || !pageApplyIds.length || busy || saving) return;
    setBusy(true);
    try {
      await applyToChats(liveProfile.id, pageApplyIds);
    } finally {
      setBusy(false);
    }
  };
  const handleApply = async () => {
    if (!saved || busy) return;
    setBusy(true);
    try {
      if (makeDefault && !saved.isActive) await setActive.mutateAsync(saved.id);
      await applyToChats(saved.id, profileApplyTargets(saved.id, false, checkedChats, modeChatIds));
      onClose();
    } catch {
      // Chat applies are settled above, so only the default switch can throw here.
      toast.error(t("chat.settingsProfile.builder.defaultFailed"));
    } finally {
      setBusy(false);
    }
  };

  // The Agents panel files custom agents by their config id, while a profile stores their type.
  const agentFolderList = useMemo(() => {
    const typeById = new Map((agentConfigs ?? []).map((config) => [config.id, config.type]));
    return (agentFolders ?? []).map((folder) => ({
      ...folder,
      itemIds: folder.itemIds.map((id) => typeById.get(id) ?? id),
    }));
  }, [agentConfigs, agentFolders]);

  const setSlot = (key: SlotKey, ids: string[]) => setSettings((prev) => withSlot(key, prev, ids));
  /** A new profile's slots after a mode switch: the same filters the `library` memo applies to that mode. */
  const keepForMode = (prev: ChatPresetSettings, next: ChatMode): ChatPresetSettings => {
    let out = next === "roleplay" ? prev : withSlot("preset", prev, []);
    const manifests = new Map((agentManifests ?? []).map((manifest) => [manifest.id, manifest]));
    out = withSlot(
      "agent",
      out,
      slotIds("agent", out).filter((id) => {
        const manifest = manifests.get(id);
        return !manifest || isAgentManifestAvailableInChatMode(next, manifest);
      }),
    );
    if (next !== "conversation") {
      out = withSlot(
        "tool",
        out,
        slotIds("tool", out).filter((id) => id !== "update_about_me"),
      );
    }
    return out;
  };
  const toggleInSlot = (key: SlotKey, id: string) =>
    setSettings((prev) => {
      const current = slotIds(key, prev);
      return withSlot(key, prev, current.includes(id) ? current.filter((x) => x !== id) : [...current, id]);
    });
  const addToSlot = (key: SlotKey, add: string[]) =>
    setSettings((prev) => withSlot(key, prev, Array.from(new Set([...slotIds(key, prev), ...add]))));

  // A slot's field: the shared picker window (#9077) instead of a native select. Presets, lorebooks
  // and personas use their shared fields; the rest show their picture or their library's gradient tile.
  const renderPicker = (key: SlotKey, ids: string[]) => {
    const meta = SLOT_META[key];
    const ariaLabel = label(key);
    const pickOne = (id: string) => setSlot(key, id ? [id] : []);
    const fieldClass =
      "min-h-11 w-full min-w-0 rounded-lg border border-[var(--border)] bg-[var(--secondary)] px-3 py-2 text-sm font-normal text-[var(--foreground)] outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]";
    if (key === "preset")
      return (
        <PresetPickerField
          value={ids[0] ?? ""}
          presets={presets ?? []}
          ariaLabel={ariaLabel}
          noneLabel={t("chat.settingsProfile.builder.none")}
          missingLabel={ids[0]}
          triggerClassName={fieldClass}
          onChange={pickOne}
        />
      );
    if (key === "lore")
      return (
        <LorebookListField
          lorebooks={lorebooks ?? []}
          selectedIds={ids}
          onToggle={(id) => toggleInSlot(key, id)}
          onAdd={(add) => addToSlot(key, add)}
          ariaLabel={ariaLabel}
          keepMissing
          triggerClassName={fieldClass}
        />
      );
    if (key === "persona")
      return (
        <CharacterSelect
          kind="persona"
          allowNone
          withCharacters={false}
          value={ids[0] ? { persona: ids[0] } : null}
          onChange={(next) => pickOne(next && "persona" in next ? next.persona : "")}
          aria-label={ariaLabel}
          title={ariaLabel}
          className={fieldClass}
        />
      );
    if (key === "conn")
      return (
        <ConnectionSelect
          kind="chat"
          value={ids[0] ?? null}
          onChange={(next) => pickOne(next ?? "")}
          defaultLabel={t("chat.settingsProfile.builder.none")}
          aria-label={ariaLabel}
          title={ariaLabel}
          className={fieldClass}
        />
      );
    const items = library[key].map((item) => ({
      id: item.id,
      label: item.name,
      icon: <PickerTileArt src={item.image} type={meta.type} icon={meta.icon} />,
      smallIcon: <PickerTileArt src={item.image} type={meta.type} icon={meta.icon} className="h-6 w-6 rounded-md" />,
    }));
    const texts = {
      searchLabel: t("chat.wizard.select.search"),
      emptyLabel: t("chat.settingsProfile.builder.noItems"),
      noMatchesLabel: t("ui.lorebooks.linkedresourcepicker.noMatches"),
    };
    if (meta.multi)
      return (
        <PickerListField
          items={items}
          folders={key === "agent" ? agentFolderList : undefined}
          selectedIds={ids}
          onToggle={(id) => toggleInSlot(key, id)}
          onAdd={(add) => addToSlot(key, add)}
          title={ariaLabel}
          triggerLabel={t(
            key === "tool" ? "chat.settingsProfile.builder.chooseTools" : "chat.settingsProfile.builder.chooseAgents",
          )}
          triggerIcon={
            key === "tool" ? (
              <Wrench size="0.875rem" aria-hidden="true" className="shrink-0 text-[var(--muted-foreground)]" />
            ) : (
              <Bot size="0.875rem" aria-hidden="true" className="shrink-0 text-[var(--muted-foreground)]" />
            )
          }
          triggerClassName={fieldClass}
          ariaLabel={ariaLabel}
          removeLabel={(name) => t("chat.settingsProfile.builder.remove", { name })}
          keepMissing
          {...texts}
          searchLabel={t(
            key === "tool"
              ? "ui.chatSettings.functioncallingsection.searchFunctions"
              : "ui.agents.agentcatalogview.searchAgents",
          )}
        />
      );
    return (
      <PickerField
        value={ids[0] ?? ""}
        items={items}
        ariaLabel={ariaLabel}
        noneLabel={t("chat.settingsProfile.builder.none")}
        missingLabel={ids[0]}
        triggerClassName={fieldClass}
        onChange={pickOne}
        {...texts}
      />
    );
  };

  const renderSlot = (key: SlotKey) => {
    const meta = SLOT_META[key];
    const Icon = meta.icon;
    const ids = slotIds(key, settings);
    const isFilled = ids.length > 0;
    const summary = !!SUMMARY_KEYS[key];
    const items = library[key];
    return (
      <div
        key={key}
        onDragOver={(event: DragEvent) => {
          if (!resourceIds(key, getActiveChatResourceDrag()).length) return;
          event.preventDefault();
          event.stopPropagation();
          event.dataTransfer.dropEffect = "copy";
          setOverSlot(key);
        }}
        onDragLeave={() => setOverSlot(null)}
        onDrop={(event: DragEvent) => {
          event.preventDefault();
          event.stopPropagation();
          dropResource(key, readChatResourceDragPayload(event.dataTransfer));
        }}
        onMouseMove={() => {
          if (resourceIds(key, getActiveChatResourceMouseDrag()).length) setOverSlot(key);
        }}
        onMouseLeave={() => setOverSlot(null)}
        onMouseUp={(event) => {
          if (event.button !== 0) return;
          const payload = getActiveChatResourceMouseDrag();
          if (!resourceIds(key, payload).length) return;
          event.preventDefault();
          // Let the library's window-level mouseup handler clean up its drag preview.
          dropResource(key, payload);
        }}
        className={cn(
          `mari-panel-gradient--${meta.type}`,
          "flex min-w-0 flex-col gap-2 rounded-xl border-[1.5px] p-3 transition-[border-color,background-color] duration-150",
          isFilled
            ? "border-solid border-[var(--border)] bg-[var(--card)]"
            : "border-dashed border-[color-mix(in_srgb,var(--mari-panel-gradient-start)_40%,var(--border))]",
          overSlot === key &&
            "border-dashed border-[var(--mari-panel-gradient-start)] bg-[color-mix(in_srgb,var(--mari-panel-gradient-start)_16%,var(--card))]",
        )}
      >
        <div className="flex min-w-0 flex-col gap-2">
          <span className="flex items-center gap-2 text-[0.8125rem] font-semibold text-[var(--foreground)]">
            <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-[color-mix(in_srgb,var(--mari-panel-gradient-start)_16%,transparent)] text-[var(--mari-panel-gradient-start)]">
              <Icon size="0.875rem" aria-hidden />
            </span>
            <span className="flex min-w-0 flex-col items-start gap-0.5">
              <span id={`${fieldId}-${key}`}>{label(key)}</span>
              {!isFilled && !summary && meta.library && (
                <span className="text-xs font-normal text-[var(--muted-foreground)]">
                  {t(canDrag ? "chat.settingsProfile.builder.hintDrop" : "chat.settingsProfile.builder.hintPick")}
                </span>
              )}
            </span>
          </span>
          {summary ? (
            <span className="text-xs font-normal text-[var(--muted-foreground)]">
              {t(
                ids.length ? "chat.settingsProfile.builder.savedSettings" : "chat.settingsProfile.builder.summaryHelp",
              )}
            </span>
          ) : (
            renderPicker(key, ids)
          )}
        </div>
        {!summary && items.length === 0 && (
          <span className="text-xs text-[var(--muted-foreground)]">{t("chat.settingsProfile.builder.noItems")}</span>
        )}
        {ids.length > 0 && (summary || meta.multi) && (
          <button
            type="button"
            aria-describedby={`${fieldId}-${key}`}
            onClick={() => setSettings((prev) => withSlot(key, prev, []))}
            className="min-h-11 self-start rounded px-2 text-xs text-[var(--muted-foreground)] hover:bg-[var(--accent)] focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
          >
            {t("chat.settingsProfile.builder.clear")}
          </button>
        )}
      </div>
    );
  };

  const bodyClass = "flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain px-5 py-4 text-left";
  const buttonClass =
    "min-h-9 rounded-lg border border-[var(--border)] bg-[var(--secondary)] px-3 text-xs font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--accent)] focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus-visible:outline-none disabled:opacity-50";
  const primaryClass =
    "min-h-9 rounded-lg bg-[var(--primary)] px-3 text-xs font-semibold text-[var(--primary-foreground)] transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus-visible:outline-none disabled:opacity-50";
  const checkClass = "h-4 w-4 shrink-0 accent-[var(--primary)]";

  const count = profileApplyTargets(saved?.id, false, checkedChats, modeChatIds).length;
  const makeDefaultField = (
    <label className="flex min-h-11 items-center gap-3 rounded-lg bg-[var(--secondary)] px-3 py-2">
      <Checkbox
        autoFocus={variant === "modal"}
        className={checkClass}
        checked={makeDefault || isActiveNow}
        disabled={isActiveNow}
        onChange={(event) => setMakeDefault(event.target.checked)}
      />
      <span className="flex flex-col">
        <span className="text-sm text-[var(--foreground)]">{t(`chat.settingsProfile.builder.newChats.${mode}`)}</span>
        <span className="text-xs text-[var(--muted-foreground)]">
          {t(isActiveNow ? "chat.settingsProfile.default.current" : "chat.settingsProfile.builder.makeDefault")}
        </span>
      </span>
    </label>
  );
  const existingChats = (
    <>
      <span className="text-[0.6875rem] font-semibold tracking-wider text-[var(--muted-foreground)] uppercase">
        {t("chat.settingsProfile.builder.existingChats")}
      </span>
      {modeChats.length === 0 ? (
        !chatsPending && (
          <span className="text-xs text-[var(--muted-foreground)]">{t("chat.settingsProfile.builder.noChats")}</span>
        )
      ) : (
        <div className="flex max-h-72 flex-col gap-1 overflow-y-auto">
          {modeChats.map((chat) => (
            <label
              key={chat.id}
              className="flex min-h-10 items-center gap-3 rounded-lg px-3 py-1.5 hover:bg-[var(--accent)]"
            >
              <Checkbox
                className={checkClass}
                checked={checkedChats.has(chat.id)}
                onChange={(event) =>
                  setCheckedChats((prev) => {
                    const next = new Set(prev);
                    if (event.target.checked) next.add(chat.id);
                    else next.delete(chat.id);
                    return next;
                  })
                }
              />
              <span className="truncate text-sm text-[var(--foreground)]">{chat.name}</span>
            </label>
          ))}
        </div>
      )}
    </>
  );
  const stepTwo = saved && variant === "modal" && (
    <Modal
      open
      onClose={onClose}
      title={t("chat.settingsProfile.builder.useTitle", { name: saved.name })}
      width="max-w-lg"
      contentClassName={CONTENT_CLASS}
      footer={
        <>
          <button type="button" className={SHEET_BUTTON_PRIMARY} disabled={busy} onClick={handleApply}>
            {count > 0 ? t("chat.settingsProfile.builder.applyTo", { count }) : t("chat.settingsProfile.builder.done")}
          </button>
          <span className="text-center text-xs text-[var(--muted-foreground)]">
            {t("chat.settingsProfile.builder.stepTwoHint")}
          </span>
        </>
      }
    >
      <div className={bodyClass}>
        {makeDefaultField}
        {existingChats}
      </div>
    </Modal>
  );
  if (stepTwo) return stepTwo;

  const nameInput = (className: string) => (
    <input
      value={name}
      onChange={(event) => setName(event.target.value)}
      maxLength={120}
      aria-label={t("chat.settingsProfile.builder.nameLabel")}
      className={className}
    />
  );
  const modeBadge = (
    <span className="shrink-0 rounded-md border border-[var(--border)] px-2 py-1 text-xs text-[var(--muted-foreground)]">
      {t(`chat.settingsProfile.builder.mode.${mode}`)}
    </span>
  );
  // The pills of the Profiles tab's mode filter (agents/AgentModeFilter.tsx), without All.
  const modePicker = (
    <div className="flex flex-wrap gap-1" role="group" aria-label={t("chat.settingsProfile.builder.modeLabel")}>
      {PROFILE_MODES.map((value) => (
        <button
          key={value}
          type="button"
          className={cn(
            "mari-chrome-control h-8 min-h-8 flex-auto px-3 text-[0.625rem]",
            mode === value && "mari-chrome-control--selected",
          )}
          aria-pressed={mode === value}
          disabled={busy || saving}
          onClick={() => {
            if (value === mode) return;
            // Keep the slots both modes share; drop only what the new mode can't hold.
            setMode(value);
            setSettings((prev) => keepForMode(prev, value));
          }}
        >
          {t(`chat.settingsProfile.builder.mode.${value}`)}
        </button>
      ))}
    </div>
  );
  const groupRows = (group: (typeof GROUPS)[number]) =>
    group.rows
      .map((row) => row.filter((key) => slots.includes(key)))
      .filter((row) => row.length > 0)
      .map((row) => (
        <div key={row.join()} className={cn("grid gap-2", row.length > 1 && "sm:grid-cols-2")}>
          {row.map(renderSlot)}
        </div>
      ));
  const fields = GROUPS.map((group) => (
    <section key={group.label} className="flex flex-col gap-2">
      <h3 className="pl-0.5 text-[0.6875rem] font-semibold tracking-wider text-[var(--muted-foreground)] uppercase">
        {t(group.label)}
      </h3>
      {groupRows(group)}
    </section>
  ));
  const footer = (
    <div className="flex flex-wrap items-center gap-2 px-5 py-3">
      <span className="min-w-40 flex-1 text-xs text-[var(--muted-foreground)]">
        {t("chat.settingsProfile.builder.filled", { filled, total: slots.length })}
      </span>
      <div className="ml-auto flex gap-2">
        <button type="button" className={buttonClass} onClick={onClose}>
          {t("chat.settingsProfile.saveChoice.cancel")}
        </button>
        <button type="button" className={primaryClass} disabled={!trimmedName || busy} onClick={handleSave}>
          {t(saveOnly ? "chat.settingsProfile.builder.save" : "chat.settingsProfile.builder.saveAndChoose")}
        </button>
      </div>
    </div>
  );

  if (variant === "page") {
    const applyBlocked = !liveProfile || dirty;
    // Once the profile exists its mode is fixed, even when a failed default request kept it out of `saved`.
    const modeFixed = !!savedProfile || !!persistedRef.current;
    const sectionStatus = (id: SectionId) => {
      const group = GROUPS[SECTIONS.findIndex((section) => section.id === id)];
      if (!group) return null;
      const keys = group.rows.flat().filter((key) => slots.includes(key));
      const filledHere = keys.filter((key) => slotIds(key, settings).length > 0).length;
      return {
        text: t("chat.settingsProfile.builder.sectionStatus", { filled: filledHere, total: keys.length }),
        ...(filledHere === 0 && { tone: "todo" as const }),
      };
    };
    return (
      <div data-settings-profile-editor className="mari-editor-shell flex min-h-0 flex-1 flex-col overflow-hidden">
        {leaveKey && <PageLeaveGuard leaveKey={leaveKey} dirty={dirty} save={saveOnLeave} busy={busy || saving} />}
        <EditorShell
          sections={SECTIONS}
          activeSection={activeSection}
          onSectionChange={scrollToSection}
          getSectionStatus={sectionStatus}
          banner={<EditorSaveFailedBanner state={saveState} />}
          contentRef={contentRef}
          contentInnerClassName="space-y-6"
          busy={busy || saving}
          icon={<SlidersHorizontal size="1.125rem" className="max-md:!h-[0.875rem] max-md:!w-[0.875rem]" />}
          iconClassName="mari-panel-gradient-surface mari-panel-gradient--settings"
          title={nameInput("mari-editor-title-input min-w-0 flex-1 placeholder:text-[var(--marinara-editor-muted)]")}
          meta={modeFixed ? modeBadge : undefined}
          actions={
            <>
              <EditorSaveStatus status={saveState.status} />
              <EditorRevertButton state={{ ...saveState, canRevert: saveState.canRevert && dirty }} />
              <EditorSaveButton
                label={t("chat.settingsProfile.builder.save")}
                onClick={() => void saveState.requestSave()}
                justSaved={saveState.justSaved}
                disabled={!saveState.canSave || !trimmedName}
              />
            </>
          }
        >
          {!modeFixed && modePicker}
          {GROUPS.map((group, index) => (
            <EditorSection key={group.label} id={SECTIONS[index]!.id} className="flex flex-col gap-2">
              {groupRows(group)}
            </EditorSection>
          ))}
          <EditorSection id="where" className="flex flex-col gap-3">
            {makeDefaultField}
            {existingChats}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                className={primaryClass}
                disabled={busy || saving || pageApplyIds.length === 0}
                aria-describedby={applyHintId}
                onClick={() => void handleApplyPage()}
              >
                {pageApplyIds.length > 0
                  ? t("chat.settingsProfile.builder.applyTo", { count: pageApplyIds.length })
                  : t("chat.settingsProfile.builder.apply")}
              </button>
              <span id={applyHintId} className="min-w-40 flex-1 text-xs text-[var(--muted-foreground)]">
                {t(
                  applyBlocked
                    ? "chat.settingsProfile.builder.applyNeedsSave"
                    : "chat.settingsProfile.builder.stepTwoHint",
                )}
              </span>
            </div>
          </EditorSection>
        </EditorShell>
      </div>
    );
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={t(profile ? "chat.settingsProfile.builder.editTitle" : "chat.settingsProfile.builder.newTitle")}
      closeButtonClassName="max-sm:hidden"
      width="max-w-3xl"
      mobileFullscreen
      modeless
      contentClassName={CONTENT_CLASS}
    >
      <div className={cn(bodyClass, "gap-4")}>
        <div className="flex items-center gap-2">
          {nameInput(
            "min-h-9 min-w-0 flex-1 rounded-lg bg-[var(--secondary)] px-3 text-sm font-semibold text-[var(--foreground)] ring-1 ring-transparent outline-none focus:ring-[var(--ring)]",
          )}
          {modeBadge}
        </div>
        {fields}
      </div>
      <div className="flex flex-col border-t border-[var(--border)]">{footer}</div>
    </Modal>
  );
}
