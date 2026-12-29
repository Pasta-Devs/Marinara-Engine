import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { useTranslation as useUiTranslation } from "react-i18next";
import { Check, Plus, RotateCcw, Trash2 } from "lucide-react";
import {
  DEFAULT_IMAGE_STYLE_PROFILES,
  compileImagePrompt,
  createImageStyleProfileId,
  normalizeImageStyleProfileSettings,
  type ImagePromptKind,
  type ImagePromptMode,
  type ImageStyleProfile,
  type ImageStyleProfileSettings,
} from "@marinara-engine/shared";
import { showConfirmDialog } from "../../../lib/app-dialogs";
import { cn } from "../../../lib/utils";
import { HelpTooltip } from "../../ui/HelpTooltip";
import { SearchInput } from "../../ui/SearchInput";
import { Select } from "../../ui/Select";
import { Tabs } from "../../ui/Tabs";
import { SettingsButton } from "./SettingControls";

const IMAGE_STYLE_SUBJECT_KINDS: Array<{ kind: ImagePromptKind; labelKey: string }> = [
  { kind: "avatar", labelKey: "ui.panels.imagestyleprofileseditor.kinds.avatar" },
  { kind: "portrait", labelKey: "ui.panels.imagestyleprofileseditor.kinds.portrait" },
  { kind: "selfie", labelKey: "ui.panels.imagestyleprofileseditor.kinds.selfie" },
  { kind: "background", labelKey: "ui.panels.imagestyleprofileseditor.kinds.background" },
  { kind: "illustration", labelKey: "ui.panels.imagestyleprofileseditor.kinds.illustration" },
  { kind: "sprite", labelKey: "ui.panels.imagestyleprofileseditor.kinds.sprite" },
];
const IMAGE_PROMPT_MODE_OPTIONS: Array<{ value: ImagePromptMode; labelKey: string }> = [
  { value: "hybrid", labelKey: "ui.panels.imagestyleprofileseditor.grammar.hybrid" },
  { value: "danbooru", labelKey: "ui.panels.imagestyleprofileseditor.grammar.danbooru" },
  { value: "tagged", labelKey: "ui.panels.imagestyleprofileseditor.grammar.tagged" },
  { value: "natural", labelKey: "ui.panels.imagestyleprofileseditor.grammar.natural" },
];

const LABEL_CLASS = "mb-1 block text-[0.6875rem] font-medium text-[var(--muted-foreground)]";
const FIELD_CLASS = "h-9 w-full rounded-md border border-[var(--border)] bg-[var(--secondary)] px-2.5 text-xs";
const TEXTAREA_CLASS =
  "w-full resize-y rounded-md border border-[var(--border)] bg-[var(--secondary)] px-2.5 py-2 text-xs leading-relaxed";

type EditorPart = "general" | "perImage" | "preview";
type TagSide = "positive" | "negative";

/** One box for a Positive | Negative pair of tags. A dot marks a side that has tags, so the hidden one isn't missed. */
function TagPairField({
  label,
  positive,
  negative,
  onChange,
}: {
  label: string;
  positive: string;
  negative: string;
  onChange: (side: TagSide, tags: string) => void;
}) {
  const { t: localizeUi } = useUiTranslation();
  const idPrefix = useId();
  const [side, setSide] = useState<TagSide>("positive");
  const tags = { positive, negative };
  const sideLabels = {
    positive: localizeUi("ui.panels.imagestyleprofileseditor.positive"),
    negative: localizeUi("ui.panels.imagestyleprofileseditor.negative"),
  };
  const item = (id: TagSide) => ({
    id,
    label: sideLabels[id],
    badge: tags[id].trim() ? (
      <span
        aria-label={localizeUi("ui.cards.appearanceImageTags.inUse")}
        className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--primary)]"
      />
    ) : undefined,
  });
  return (
    <div className="min-w-0">
      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-x-4">
        <span className="text-[0.6875rem] font-medium text-[var(--muted-foreground)]">{label}</span>
        <Tabs
          variant="underline"
          label={label}
          idPrefix={idPrefix}
          value={side}
          onChange={setSide}
          items={[item("positive"), item("negative")]}
        />
      </div>
      <div role="tabpanel" id={`${idPrefix}-panel-${side}`} aria-labelledby={`${idPrefix}-tab-${side}`}>
        <textarea
          // A new element per side, so undo can't put one side's text into the other.
          key={side}
          aria-label={localizeUi("ui.panels.imagestyleprofileseditor.tagSideLabel", { label, side: sideLabels[side] })}
          value={tags[side]}
          onChange={(event) => onChange(side, event.target.value)}
          className={cn(TEXTAREA_CLASS, "min-h-28")}
        />
      </div>
    </div>
  );
}

/**
 * Settings → Images & Video → Style Profiles. Its layout follows its own width, not the screen's: one column with a
 * profile dropdown in the sidebar, the profiles as a list beside the editor where the Settings window has room.
 */
export function ImageStyleProfilesEditor({
  value,
  onChange,
}: {
  value: ImageStyleProfileSettings;
  onChange: (settings: ImageStyleProfileSettings) => void;
}) {
  const { t: localizeUi } = useUiTranslation();
  const idPrefix = useId();
  const settings = normalizeImageStyleProfileSettings(value);
  const [selectedId, setSelectedId] = useState(settings.defaultProfileId);
  const [part, setPart] = useState<EditorPart>("general");
  const [profileSearch, setProfileSearch] = useState("");
  const listRef = useRef<HTMLDivElement>(null);
  const [previewKind, setPreviewKind] = useState<ImagePromptKind>("portrait");
  const [previewPrompt, setPreviewPrompt] = useState(
    "Create a portrait of Mira, anime style, best quality, high quality, detailed eyes. Avoid blurry, text, watermark. no extra fingers",
  );
  const selected = settings.profiles.find((profile) => profile.id === selectedId) ?? settings.profiles[0]!;
  const isDefault = selected.id === settings.defaultProfileId;
  const query = profileSearch.trim().toLocaleLowerCase();
  const listedProfiles = settings.profiles.filter((profile) => profile.name.toLocaleLowerCase().includes(query));
  const preview = useMemo(
    () =>
      compileImagePrompt({
        kind: previewKind,
        prompt: previewPrompt,
        styleProfiles: { ...settings, defaultProfileId: selected.id },
        styleProfileId: selected.id,
      }),
    [previewKind, previewPrompt, selected.id, settings],
  );
  const cleanupCount =
    preview.diagnostics.removedPositiveDuplicates.length +
    preview.diagnostics.removedNegativeDuplicates.length +
    preview.diagnostics.movedNegativeFragments.length;

  useEffect(() => {
    if (!settings.profiles.some((profile) => profile.id === selectedId)) {
      setSelectedId(settings.defaultProfileId);
    }
  }, [selectedId, settings.defaultProfileId, settings.profiles]);

  // Keep the open profile in view in a long list: a clone is added at the end, and the default can be there too. The
  // observer covers a list that is hidden at first (another topic, a narrow window) and has no size yet.
  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const reveal = () => {
      const row = list.querySelector<HTMLElement>('[aria-current="true"]');
      if (!row) return;
      if (row.offsetTop < list.scrollTop) list.scrollTop = row.offsetTop;
      else if (row.offsetTop + row.offsetHeight > list.scrollTop + list.clientHeight)
        list.scrollTop = row.offsetTop + row.offsetHeight - list.clientHeight;
    };
    reveal();
    const observer = new ResizeObserver(reveal);
    observer.observe(list);
    return () => observer.disconnect();
  }, [selected.id]);

  const commit = useCallback(
    (next: ImageStyleProfileSettings) => {
      onChange(normalizeImageStyleProfileSettings(next));
    },
    [onChange],
  );

  const updateSelected = useCallback(
    (patch: Partial<ImageStyleProfile>) => {
      commit({
        ...settings,
        profiles: settings.profiles.map((profile) =>
          profile.id === selected.id ? { ...profile, ...patch, id: selected.id } : profile,
        ),
      });
    },
    [commit, selected.id, settings],
  );

  const updateSubjectTags = useCallback(
    (kind: ImagePromptKind, tags: string) => {
      updateSelected({ subjectTags: { ...selected.subjectTags, [kind]: tags } });
    },
    [selected.subjectTags, updateSelected],
  );

  const cloneSelected = useCallback(() => {
    const id = createImageStyleProfileId(selected.id, settings.profiles);
    const clone = {
      ...selected,
      id,
      name: localizeUi("ui.panels.imagestyleprofileseditor.customCopyName", { name: selected.name }),
      builtIn: false,
    };
    commit({ ...settings, profiles: [...settings.profiles, clone] });
    setSelectedId(id);
    setProfileSearch("");
  }, [commit, selected, settings, localizeUi]);

  const resetSelected = useCallback(() => {
    const builtIn = DEFAULT_IMAGE_STYLE_PROFILES.find((profile) => profile.id === selected.id);
    if (!builtIn) return;
    commit({
      ...settings,
      profiles: settings.profiles.map((profile) => (profile.id === selected.id ? { ...builtIn } : profile)),
    });
  }, [commit, selected.id, settings]);

  // The confirmation can stay open while saved settings load, so the delete starts from the newest list.
  const settingsRef = useRef(settings);
  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  const deleteSelected = useCallback(async () => {
    if (selected.builtIn || settings.profiles.length <= 1) return;
    const confirmed = await showConfirmDialog({
      title: localizeUi("ui.panels.imagestyleprofileseditor.deleteProfile"),
      message: localizeUi("ui.panels.imagestyleprofileseditor.deleteProfileConfirm", { name: selected.name }),
      confirmLabel: localizeUi("lorebook.editor.batch.delete"),
      tone: "destructive",
    });
    if (!confirmed) return;
    const latest = settingsRef.current;
    const profiles = latest.profiles.filter((profile) => profile.id !== selected.id);
    if (profiles.length === 0) return;
    const defaultProfileId = latest.defaultProfileId === selected.id ? profiles[0]!.id : latest.defaultProfileId;
    commit({ profiles, defaultProfileId });
    setSelectedId(defaultProfileId);
  }, [commit, localizeUi, selected.builtIn, selected.id, selected.name, settings.profiles.length]);

  const parts: Array<{ id: EditorPart; label: string }> = [
    { id: "general", label: localizeUi("ui.panels.imagestyleprofileseditor.general") },
    { id: "perImage", label: localizeUi("ui.panels.imagestyleprofileseditor.perImageTags") },
    { id: "preview", label: localizeUi("ui.panels.imagestyleprofileseditor.testBench") },
  ];

  return (
    <div className="@container">
      <div className="grid gap-3 @2xl:grid-cols-[13rem_minmax(0,1fr)] @2xl:gap-4">
        <div className="min-w-0 @2xl:hidden">
          <span className={cn(LABEL_CLASS, "flex items-center gap-1")}>
            {localizeUi("ui.panels.imagestyleprofileseditor.profile")}
            <HelpTooltip
              text={localizeUi(
                "ui.panels.imagegenerationsettings.definesWhatAnimeDanbooruRealisticAndCustomStylesMean",
              )}
            />
          </span>
          <Select
            value={selected.id}
            options={settings.profiles.map((profile) => ({
              value: profile.id,
              label: profile.name,
              description:
                profile.id === settings.defaultProfileId
                  ? localizeUi("ui.panels.imagestyleprofileseditor.defaultStyle")
                  : undefined,
            }))}
            onChange={setSelectedId}
            label={localizeUi("ui.panels.imagestyleprofileseditor.profile")}
            className={FIELD_CLASS}
          />
        </div>

        <nav
          aria-label={localizeUi("ui.panels.imagegenerationsettings.styleProfiles")}
          className="hidden min-w-0 flex-col gap-1.5 @2xl:flex"
        >
          <SearchInput
            size="compact"
            value={profileSearch}
            onChange={setProfileSearch}
            label={localizeUi("search.panels.profiles")}
            placeholder={localizeUi("search.panels.profiles")}
          />
          <div ref={listRef} className="relative flex max-h-96 flex-col gap-0.5 overflow-y-auto">
            {listedProfiles.map((profile) => {
              const current = profile.id === selected.id;
              return (
                <button
                  key={profile.id}
                  type="button"
                  aria-current={current ? "true" : undefined}
                  title={profile.name}
                  onClick={() => setSelectedId(profile.id)}
                  className={cn(
                    "flex min-h-9 shrink-0 items-center gap-2 rounded-md px-2.5 text-start text-xs transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--primary)] [@media(pointer:coarse)]:min-h-11",
                    current
                      ? "bg-[var(--marinara-chat-chrome-button-bg-active)] text-[var(--foreground)]"
                      : "text-[var(--muted-foreground)] hover:bg-[var(--mari-hover)] hover:text-[var(--foreground)]",
                  )}
                >
                  <span className="min-w-0 flex-1 truncate">{profile.name}</span>
                  {profile.id === settings.defaultProfileId && (
                    <span className="shrink-0 text-[0.625rem] text-[var(--primary)]">
                      {localizeUi("ui.panels.imagestyleprofileseditor.default")}
                    </span>
                  )}
                </button>
              );
            })}
            {listedProfiles.length === 0 && (
              <p className="px-2.5 py-2 text-xs text-[var(--muted-foreground)]">
                {localizeUi("ui.panels.imagestyleprofileseditor.noMatchingProfiles")}
              </p>
            )}
          </div>
        </nav>

        <div className="@container flex min-w-0 flex-col gap-3">
          <div className="flex flex-wrap gap-1.5">
            <SettingsButton
              onClick={() => commit({ ...settings, defaultProfileId: selected.id })}
              disabled={isDefault}
              data-style-profile-default=""
            >
              <Check size="0.75rem" />
              {isDefault
                ? localizeUi("ui.panels.imagestyleprofileseditor.defaultStyle")
                : localizeUi("ui.panels.imagestyleprofileseditor.useAsDefault")}
            </SettingsButton>
            <SettingsButton onClick={cloneSelected}>
              <Plus size="0.75rem" />
              {localizeUi("ui.panels.imagestyleprofileseditor.clone")}
            </SettingsButton>
            <SettingsButton onClick={resetSelected} disabled={!selected.builtIn}>
              <RotateCcw size="0.75rem" />
              {localizeUi("ui.panels.imagestyleprofileseditor.reset")}
            </SettingsButton>
            <SettingsButton
              onClick={() => void deleteSelected()}
              disabled={selected.builtIn || settings.profiles.length <= 1}
              variant="danger"
              className="[--destructive:var(--marinara-app-accent-static)]"
            >
              <Trash2 size="0.75rem" />
              {localizeUi("lorebook.editor.batch.delete")}
            </SettingsButton>
          </div>

          <Tabs
            variant="underline"
            label={localizeUi("ui.panels.imagestyleprofileseditor.parts")}
            idPrefix={idPrefix}
            value={part}
            onChange={setPart}
            // Settings search focuses the open tab: the first field can be the hidden profile search.
            items={parts.map((item) => ({
              ...item,
              buttonProps: item.id === part ? { "data-settings-focus": "" } : undefined,
            }))}
          />

          <div role="tabpanel" id={`${idPrefix}-panel-${part}`} aria-labelledby={`${idPrefix}-tab-${part}`}>
            {part === "general" && (
              <div className="grid gap-3">
                <div className="grid gap-3 @md:grid-cols-2">
                  <label className="min-w-0">
                    <span className={LABEL_CLASS}>{localizeUi("ui.panels.imagestyleprofileseditor.name")}</span>
                    <input
                      value={selected.name}
                      onChange={(event) => updateSelected({ name: event.target.value })}
                      className={FIELD_CLASS}
                    />
                  </label>
                  <div className="min-w-0">
                    <span className={cn(LABEL_CLASS, "flex items-center gap-1")}>
                      {localizeUi("ui.panels.imagestyleprofileseditor.promptGrammar")}
                      <HelpTooltip text={localizeUi("ui.panels.imagestyleprofileseditor.promptGrammarOffHelp")} />
                    </span>
                    <Select
                      value={selected.promptMode}
                      options={[
                        { value: "off", label: localizeUi("ui.panels.imagestyleprofileseditor.promptGrammarOff") },
                        ...IMAGE_PROMPT_MODE_OPTIONS.map(({ value, labelKey }) => ({
                          value,
                          label: localizeUi(labelKey),
                        })),
                      ]}
                      onChange={(promptMode) => updateSelected({ promptMode })}
                      label={localizeUi("ui.panels.imagestyleprofileseditor.promptGrammar")}
                      className={FIELD_CLASS}
                    />
                  </div>
                </div>
                <label className="block">
                  <span className={LABEL_CLASS}>{localizeUi("ui.panels.imagestyleprofileseditor.styleText")}</span>
                  <textarea
                    value={selected.styleText}
                    onChange={(event) => updateSelected({ styleText: event.target.value })}
                    className={cn(TEXTAREA_CLASS, "min-h-20")}
                  />
                </label>
                <TagPairField
                  label={localizeUi("ui.panels.imagestyleprofileseditor.baseTags")}
                  positive={selected.positiveTags}
                  negative={selected.negativeTags}
                  onChange={(side, tags) =>
                    updateSelected(side === "positive" ? { positiveTags: tags } : { negativeTags: tags })
                  }
                />
              </div>
            )}

            {part === "perImage" && (
              <div className="grid gap-3 @md:grid-cols-2">
                {IMAGE_STYLE_SUBJECT_KINDS.map(({ kind, labelKey }) => (
                  <label key={kind} className="block min-w-0">
                    <span className={LABEL_CLASS}>{localizeUi(labelKey)}</span>
                    <textarea
                      value={selected.subjectTags[kind] ?? ""}
                      onChange={(event) => updateSubjectTags(kind, event.target.value)}
                      className={cn(TEXTAREA_CLASS, "min-h-20")}
                    />
                  </label>
                ))}
              </div>
            )}

            {part === "preview" && (
              <div className="grid gap-3 @lg:grid-cols-2">
                <div className="min-w-0 space-y-3">
                  <div>
                    <span className={LABEL_CLASS}>{localizeUi("ui.panels.imagestyleprofileseditor.imageKind")}</span>
                    <Select
                      value={previewKind}
                      options={IMAGE_STYLE_SUBJECT_KINDS.map(({ kind, labelKey }) => ({
                        value: kind,
                        label: localizeUi(labelKey),
                      }))}
                      onChange={setPreviewKind}
                      label={localizeUi("ui.panels.imagestyleprofileseditor.imageKind")}
                      className={FIELD_CLASS}
                    />
                  </div>
                  <label className="block">
                    <span className={LABEL_CLASS}>{localizeUi("ui.panels.imagestyleprofileseditor.sampleInput")}</span>
                    <textarea
                      value={previewPrompt}
                      onChange={(event) => setPreviewPrompt(event.target.value)}
                      className={cn(TEXTAREA_CLASS, "min-h-32 font-mono")}
                      spellCheck={false}
                    />
                  </label>
                  <div className="text-[0.625rem] text-[var(--muted-foreground)]">
                    {cleanupCount > 0
                      ? localizeUi(
                          "ui.panels.imagestyleprofileseditor.value1DuplicateOrMisplacedFragmentValue2Cleaned",
                          {
                            value1: cleanupCount,
                            value2: cleanupCount === 1 ? "" : localizeUi("ui.noodle.stageprofileview.s"),
                          },
                        )
                      : localizeUi("ui.panels.imagestyleprofileseditor.noCleanupNeededForThisSample")}
                  </div>
                </div>
                <div className="min-w-0 space-y-3">
                  <label className="block">
                    <span className={LABEL_CLASS}>
                      {localizeUi("ui.panels.imagestyleprofileseditor.finalPositivePrompt")}
                    </span>
                    <textarea
                      value={preview.prompt}
                      readOnly
                      className={cn(TEXTAREA_CLASS, "min-h-32 font-mono")}
                      spellCheck={false}
                    />
                  </label>
                  <label className="block">
                    <span className={LABEL_CLASS}>
                      {localizeUi("ui.panels.imagestyleprofileseditor.finalNegativePrompt")}
                    </span>
                    <textarea
                      value={preview.negativePrompt}
                      readOnly
                      className={cn(TEXTAREA_CLASS, "min-h-20 font-mono")}
                      spellCheck={false}
                    />
                  </label>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
