import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation as useUiTranslation } from "react-i18next";
import { Plus, RotateCcw, Trash2 } from "lucide-react";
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
import { HelpTooltip } from "../../ui/HelpTooltip";
import { Select } from "../../ui/Select";
import { SettingsButton } from "./SettingControls";

const IMAGE_STYLE_SUBJECT_KINDS: ImagePromptKind[] = [
  "avatar",
  "portrait",
  "selfie",
  "background",
  "illustration",
  "sprite",
];
const IMAGE_PROMPT_MODE_OPTIONS: Array<{ value: ImagePromptMode; label: string }> = [
  { value: "hybrid", label: "Hybrid" },
  { value: "danbooru", label: "Danbooru tags" },
  { value: "tagged", label: "Tags" },
  { value: "natural", label: "Natural language" },
];

/** Settings → Images & Video → Style Profiles. */
export function ImageStyleProfilesEditor({
  value,
  onChange,
}: {
  value: ImageStyleProfileSettings;
  onChange: (settings: ImageStyleProfileSettings) => void;
}) {
  const { t: localizeUi } = useUiTranslation();
  const settings = normalizeImageStyleProfileSettings(value);
  const [selectedId, setSelectedId] = useState(settings.defaultProfileId);
  const [previewKind, setPreviewKind] = useState<ImagePromptKind>("portrait");
  const [previewPrompt, setPreviewPrompt] = useState(
    "Create a portrait of Mira, anime style, best quality, high quality, detailed eyes. Avoid blurry, text, watermark. no extra fingers",
  );
  const selected = settings.profiles.find((profile) => profile.id === selectedId) ?? settings.profiles[0]!;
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
    const clone = { ...selected, id, name: `${selected.name} Custom`, builtIn: false };
    commit({ ...settings, profiles: [...settings.profiles, clone], defaultProfileId: id });
    setSelectedId(id);
  }, [commit, selected, settings]);

  const resetSelected = useCallback(() => {
    const builtIn = DEFAULT_IMAGE_STYLE_PROFILES.find((profile) => profile.id === selected.id);
    if (!builtIn) return;
    commit({
      ...settings,
      profiles: settings.profiles.map((profile) => (profile.id === selected.id ? { ...builtIn } : profile)),
    });
  }, [commit, selected.id, settings]);

  const deleteSelected = useCallback(() => {
    if (selected.builtIn || settings.profiles.length <= 1) return;
    const profiles = settings.profiles.filter((profile) => profile.id !== selected.id);
    const defaultProfileId = settings.defaultProfileId === selected.id ? profiles[0]!.id : settings.defaultProfileId;
    commit({ profiles, defaultProfileId });
    setSelectedId(defaultProfileId);
  }, [commit, selected.builtIn, selected.id, settings]);

  const setDefaultProfileId = useCallback(
    (defaultProfileId: string) => {
      commit({ ...settings, defaultProfileId });
    },
    [commit, settings],
  );

  return (
    <div className="rounded-lg bg-[var(--background)]/55 p-3 ring-1 ring-[var(--border)]">
      <div className="space-y-3">
        <div className="grid gap-2">
          <div className="min-w-0">
            <span className="mb-1 block text-[0.6875rem] font-medium text-[var(--muted-foreground)]">
              {localizeUi("ui.panels.imagestyleprofileseditor.defaultStyle")}
            </span>
            <Select
              value={settings.defaultProfileId}
              options={settings.profiles.map((profile) => ({ value: profile.id, label: profile.name }))}
              onChange={setDefaultProfileId}
              label={localizeUi("ui.panels.imagestyleprofileseditor.defaultStyle")}
              className="h-9 w-full rounded-md border border-[var(--border)] bg-[var(--secondary)] px-2.5 text-xs"
            />
          </div>

          <div className="min-w-0">
            <span className="mb-1 block text-[0.6875rem] font-medium text-[var(--muted-foreground)]">
              {localizeUi("ui.panels.imagestyleprofileseditor.editing")}
            </span>
            <Select
              value={selected.id}
              options={settings.profiles.map((profile) => ({ value: profile.id, label: profile.name }))}
              onChange={setSelectedId}
              label={localizeUi("ui.panels.imagestyleprofileseditor.editing")}
              className="h-9 w-full rounded-md border border-[var(--border)] bg-[var(--secondary)] px-2.5 text-xs"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          <SettingsButton onClick={cloneSelected}>
            <Plus size="0.75rem" />
            {localizeUi("ui.panels.imagestyleprofileseditor.clone")}
          </SettingsButton>
          <SettingsButton onClick={resetSelected} disabled={!selected.builtIn}>
            <RotateCcw size="0.75rem" />
            {localizeUi("ui.panels.imagestyleprofileseditor.reset")}
          </SettingsButton>
          <SettingsButton
            onClick={deleteSelected}
            disabled={selected.builtIn || settings.profiles.length <= 1}
            variant="danger"
          >
            <Trash2 size="0.75rem" />
            {localizeUi("lorebook.editor.batch.delete")}
          </SettingsButton>
        </div>
      </div>

      <div className="mt-4 grid gap-3">
        <label className="min-w-0">
          <span className="mb-1 block text-[0.6875rem] font-medium text-[var(--muted-foreground)]">
            {localizeUi("ui.panels.imagestyleprofileseditor.name")}
          </span>
          <input
            value={selected.name}
            onChange={(event) => updateSelected({ name: event.target.value })}
            className="h-9 w-full rounded-md border border-[var(--border)] bg-[var(--secondary)] px-2.5 text-xs"
          />
        </label>
        <div className="min-w-0">
          <span className="mb-1 inline-flex items-center gap-1.5 text-[0.6875rem] font-medium text-[var(--muted-foreground)]">
            {localizeUi("ui.panels.imagestyleprofileseditor.promptGrammar")}
            <HelpTooltip text={localizeUi("ui.panels.imagestyleprofileseditor.promptGrammarOffHelp")} />
          </span>
          <Select
            value={selected.promptMode}
            options={[
              { value: "off", label: localizeUi("ui.panels.imagestyleprofileseditor.promptGrammarOff") },
              ...IMAGE_PROMPT_MODE_OPTIONS,
            ]}
            onChange={(promptMode) => updateSelected({ promptMode })}
            label={localizeUi("ui.panels.imagestyleprofileseditor.promptGrammar")}
            className="h-9 w-full rounded-md border border-[var(--border)] bg-[var(--secondary)] px-2.5 text-xs"
          />
        </div>
      </div>

      <label className="mt-3 block">
        <span className="mb-1 block text-[0.6875rem] font-medium text-[var(--muted-foreground)]">
          {localizeUi("ui.panels.imagestyleprofileseditor.styleText")}
        </span>
        <textarea
          value={selected.styleText}
          onChange={(event) => updateSelected({ styleText: event.target.value })}
          className="min-h-20 w-full resize-y rounded-md border border-[var(--border)] bg-[var(--secondary)] px-2.5 py-2 text-xs leading-relaxed"
        />
      </label>

      <div className="mt-3 grid gap-3">
        <label className="block">
          <span className="mb-1 block text-[0.6875rem] font-medium text-[var(--muted-foreground)]">
            {localizeUi("ui.panels.imagestyleprofileseditor.positiveTags")}
          </span>
          <textarea
            value={selected.positiveTags}
            onChange={(event) => updateSelected({ positiveTags: event.target.value })}
            className="min-h-24 w-full resize-y rounded-md border border-[var(--border)] bg-[var(--secondary)] px-2.5 py-2 text-xs leading-relaxed"
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-[0.6875rem] font-medium text-[var(--muted-foreground)]">
            {localizeUi("ui.panels.imagestyleprofileseditor.negativeTags")}
          </span>
          <textarea
            value={selected.negativeTags}
            onChange={(event) => updateSelected({ negativeTags: event.target.value })}
            className="min-h-24 w-full resize-y rounded-md border border-[var(--border)] bg-[var(--secondary)] px-2.5 py-2 text-xs leading-relaxed"
          />
        </label>
      </div>

      <details className="mt-3 rounded-md bg-[var(--secondary)]/55 p-2.5 ring-1 ring-[var(--border)]">
        <summary className="cursor-pointer text-xs font-medium text-[var(--foreground)]">
          {localizeUi("ui.panels.imagestyleprofileseditor.perImageTags")}
        </summary>
        <div className="mt-2 grid gap-2">
          {IMAGE_STYLE_SUBJECT_KINDS.map((kind) => (
            <label key={kind} className="block">
              <span className="mb-1 block text-[0.625rem] font-medium capitalize text-[var(--muted-foreground)]">
                {kind}
              </span>
              <textarea
                value={selected.subjectTags[kind] ?? ""}
                onChange={(event) => updateSubjectTags(kind, event.target.value)}
                className="min-h-14 w-full resize-y rounded-md border border-[var(--border)] bg-[var(--background)] px-2.5 py-2 text-xs leading-relaxed"
              />
            </label>
          ))}
        </div>
      </details>

      <details className="mt-2 rounded-md bg-[var(--secondary)]/55 p-2 ring-1 ring-[var(--border)]">
        <summary className="cursor-pointer text-xs font-medium text-[var(--foreground)]">
          {localizeUi("ui.panels.imagestyleprofileseditor.testBench")}
        </summary>
        <div className="mt-2 grid gap-2 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
          <div className="space-y-2">
            <div className="block">
              <span className="mb-1 block text-[0.625rem] font-medium text-[var(--muted-foreground)]">
                {localizeUi("ui.panels.imagestyleprofileseditor.imageKind")}
              </span>
              <Select
                value={previewKind}
                options={IMAGE_STYLE_SUBJECT_KINDS.map((kind) => ({ value: kind, label: kind }))}
                onChange={setPreviewKind}
                label={localizeUi("ui.panels.imagestyleprofileseditor.imageKind")}
                className="w-full rounded-md border border-[var(--border)] bg-[var(--background)] px-2 py-1.5 text-xs"
              />
            </div>
            <label className="block">
              <span className="mb-1 block text-[0.625rem] font-medium text-[var(--muted-foreground)]">
                {localizeUi("ui.panels.imagestyleprofileseditor.sampleInput")}
              </span>
              <textarea
                value={previewPrompt}
                onChange={(event) => setPreviewPrompt(event.target.value)}
                className="min-h-32 w-full resize-y rounded-md border border-[var(--border)] bg-[var(--background)] px-2 py-1.5 font-mono text-xs"
                spellCheck={false}
              />
            </label>
            <div className="text-[0.625rem] text-[var(--muted-foreground)]">
              {cleanupCount > 0
                ? localizeUi("ui.panels.imagestyleprofileseditor.value1DuplicateOrMisplacedFragmentValue2Cleaned", {
                    value1: cleanupCount,
                    value2: cleanupCount === 1 ? "" : localizeUi("ui.noodle.stageprofileview.s"),
                  })
                : localizeUi("ui.panels.imagestyleprofileseditor.noCleanupNeededForThisSample")}
            </div>
          </div>
          <div className="grid gap-2">
            <label className="block">
              <span className="mb-1 block text-[0.625rem] font-medium text-[var(--muted-foreground)]">
                {localizeUi("ui.panels.imagestyleprofileseditor.finalPositivePrompt")}
              </span>
              <textarea
                value={preview.prompt}
                readOnly
                className="min-h-32 w-full resize-y rounded-md border border-[var(--border)] bg-[var(--background)] px-2 py-1.5 font-mono text-xs"
                spellCheck={false}
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-[0.625rem] font-medium text-[var(--muted-foreground)]">
                {localizeUi("ui.panels.imagestyleprofileseditor.finalNegativePrompt")}
              </span>
              <textarea
                value={preview.negativePrompt}
                readOnly
                className="min-h-20 w-full resize-y rounded-md border border-[var(--border)] bg-[var(--background)] px-2 py-1.5 font-mono text-xs"
                spellCheck={false}
              />
            </label>
          </div>
        </div>
      </details>
    </div>
  );
}
