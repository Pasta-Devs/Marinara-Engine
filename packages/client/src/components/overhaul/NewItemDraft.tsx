// ──────────────────────────────────────────────
// UI overhaul: "New" on a Library page opens a draft editor, never a create window
//
// Owner's call on QC panel 7 (p2-04, p9-01): every Library section's New opens a draft editor, like Regex scripts,
// Custom tools, Chat setups and Agents already did. Characters, Personas, Lorebooks and Presets open this page with
// the item's detail id set to "__new__": the shared editor header (Library › Section › name, Save) over the fields
// the item starts with. Nothing is saved until Save. Save creates the item and its full editor takes over in the
// same place, so the rest (greetings, entries, prompt order…) is filled in there. Leaving with typed edits asks
// first, like any editor without a tab of its own.
// ──────────────────────────────────────────────
import { useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type { LorebookCategory, LorebookScope, SourceRectAvatarCrop } from "@marinara-engine/shared";
import { api } from "../../lib/api-client";
import {
  useCreateCharacter,
  useCreatePersona,
  useUploadAvatar,
  useUploadPersonaAvatar,
} from "../../hooks/use-characters";
import { lorebookKeys } from "../../hooks/use-lorebooks";
import { presetKeys } from "../../hooks/use-presets";
import { useFeatureEnabled, useFeatureSettings } from "../../hooks/use-feature-settings";
import { useEditorLeaveSave } from "../../hooks/use-editor-leave-save";
import { leaveWithoutSaving } from "../../lib/editor-leave";
import { defaultAvatarCropFor } from "../../lib/avatar-default-crop";
import { getAvatarCropStyle } from "../../lib/utils";
import { useUIStore } from "../../stores/ui.store";
import { CreateCardAvatarPicker } from "../modals/CreateCardAvatarPicker";
import { EmbeddingModelNote, useHasEmbeddingModel } from "../lorebooks/EmbeddingModelNote";
import { OvEditorHead, OvEyebrow, OvRow } from "./EditorChrome";
import { OvToggle } from "./LoreEntryParts";

export const NEW_DRAFT_ID = "__new__";
export type NewDraftKind = "character" | "persona" | "lorebook" | "preset";

const SECTION = {
  character: { section: "characters", label: "Characters" },
  persona: { section: "personas", label: "Personas" },
  lorebook: { section: "lorebooks", label: "Lorebooks" },
  preset: { section: "presets", label: "Presets" },
} as const;

const LOREBOOK_CATEGORIES: LorebookCategory[] = ["world", "character", "npc", "spellbook", "uncategorized"];

/** Same starting parameters as the classic Create preset window. */
const DEFAULT_PRESET_PARAMS = {
  temperature: 0.9,
  maxTokens: 8192,
  topP: 0.95,
  frequencyPenalty: 0,
  presencePenalty: 0,
  serviceTier: null,
  assistantPrefill: "",
  customParameters: {},
};

/** The kind whose draft is open, from the UI store's detail ids. */
export function useNewDraftKind(): NewDraftKind | null {
  return useUIStore((s) =>
    s.characterDetailId === NEW_DRAFT_ID
      ? "character"
      : s.personaDetailId === NEW_DRAFT_ID
        ? "persona"
        : s.lorebookDetailId === NEW_DRAFT_ID
          ? "lorebook"
          : s.presetDetailId === NEW_DRAFT_ID
            ? "preset"
            : null,
  );
}

const DETAIL_FIELD = {
  character: "characterDetailId",
  persona: "personaDetailId",
  lorebook: "lorebookDetailId",
  preset: "presetDetailId",
} as const;

export function NewItemDraft({ kind }: { kind: NewDraftKind }) {
  // A fresh form each time New is pressed (the props can name a starting name or category).
  const props = useUIStore((s) => s.newDraftProps);
  return <NewItemDraftForm key={`${kind}:${props?.openedAt ?? ""}`} kind={kind} props={props ?? {}} />;
}

function NewItemDraftForm({ kind, props }: { kind: NewDraftKind; props: Record<string, unknown> }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const nameId = useId();
  const startName = typeof props.defaultName === "string" ? props.defaultName : "";
  const startCategory = (typeof props.defaultCategory === "string" ? props.defaultCategory : "uncategorized") as
    LorebookCategory | string;
  const [name, setName] = useState(startName);
  const [description, setDescription] = useState("");
  const [firstMessage, setFirstMessage] = useState("");
  const [category, setCategory] = useState<string>(startCategory);
  const [avatar, setAvatar] = useState<string | null>(null);
  const [avatarCrop, setAvatarCrop] = useState<SourceRectAvatarCrop | null>(null);
  const pickedRef = useRef<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [vectorsChoice, setVectorsChoice] = useState<boolean | null>(null);
  const newLorebookVectors = useFeatureEnabled("newLorebookVectors");
  const featureSettingsLoaded = useFeatureSettings().data !== undefined;
  const vectors = vectorsChoice ?? newLorebookVectors;
  const hasEmbeddingModel = useHasEmbeddingModel();
  const [error, setError] = useState<string | null>(null);

  const createCharacter = useCreateCharacter();
  const createPersona = useCreatePersona();
  const uploadAvatar = useUploadAvatar();
  const uploadPersonaAvatar = useUploadPersonaAvatar();
  const createLorebook = useMutation({
    mutationFn: (data: Record<string, unknown>) => api.post<{ id: string }>("/lorebooks", data),
    onSuccess: () => qc.invalidateQueries({ queryKey: lorebookKeys.all }),
  });
  const createPreset = useMutation({
    mutationFn: (data: Record<string, unknown>) => api.post<{ id: string }>("/prompts", data),
    onSuccess: () => qc.invalidateQueries({ queryKey: presetKeys.all }),
  });
  const saving =
    createCharacter.isPending || createPersona.isPending || createLorebook.isPending || createPreset.isPending;

  const dirty =
    name.trim() !== startName.trim() ||
    description.trim() !== "" ||
    firstMessage.trim() !== "" ||
    avatar !== null ||
    category !== startCategory ||
    vectorsChoice !== null;

  const pickAvatar = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result as string;
      setAvatar(dataUrl);
      setAvatarCrop(null);
      pickedRef.current = dataUrl;
      // A tall picture starts framed near its top, as in the old Create character window (QC panel 5, p3-14).
      if (kind === "character")
        void defaultAvatarCropFor(dataUrl).then((crop) => {
          if (pickedRef.current === dataUrl) setAvatarCrop(crop);
        });
    };
    reader.readAsDataURL(file);
  };

  /** The full editor takes the draft's place: no "unsaved" question, the edits are saved now. */
  const openSaved = (id: string) =>
    leaveWithoutSaving(() => {
      const ui = useUIStore.getState();
      useUIStore.setState({ newDraftProps: null });
      if (kind === "character") ui.openCharacterDetail(id);
      else if (kind === "persona") ui.openPersonaDetail(id);
      else if (kind === "lorebook") ui.openLorebookDetail(id);
      else ui.openPresetDetail(id);
    });

  const save = async (): Promise<boolean> => {
    const trimmed = name.trim();
    if (!trimmed || saving) {
      if (!trimmed) setError(t("ui.overhaul.newDraft.nameNeeded"));
      return false;
    }
    setError(null);
    try {
      let id: string | undefined;
      if (kind === "character") {
        const result = await createCharacter.mutateAsync({
          name: trimmed,
          data: {
            name: trimmed,
            description,
            personality: "",
            first_mes: firstMessage,
            scenario: "",
            system_prompt: "",
            mes_example: "",
            creator_notes: "",
            tags: [],
            creator: "",
            character_version: "1.0",
            extensions: {},
            alternate_greetings: [],
            character_book: undefined,
            post_history_instructions: "",
          },
          format: "chara_card_v2" as const,
        });
        id = (result as { id?: string } | null)?.id;
        if (id && avatar) {
          await uploadAvatar
            .mutateAsync({ id, avatar, ...(avatarCrop ? { data: { extensions: { avatarCrop } } } : {}) })
            .catch(() => toast.error(t("ui.overhaul.newDraft.avatarFailed")));
        }
      } else if (kind === "persona") {
        const result = await createPersona.mutateAsync({ name: trimmed, description });
        id = (result as { id?: string } | null)?.id;
        if (id && avatar) {
          await uploadPersonaAvatar
            .mutateAsync({ id, avatar })
            .catch(() => toast.error(t("ui.overhaul.newDraft.avatarFailed")));
        }
      } else if (kind === "lorebook") {
        const characterId = typeof props.characterId === "string" ? props.characterId : null;
        const personaId = typeof props.personaId === "string" ? props.personaId : null;
        const scope = (typeof props.defaultScope === "string" ? props.defaultScope : null) as LorebookScope | null;
        const result = await createLorebook.mutateAsync({
          name: trimmed,
          description,
          category,
          // Send what the switch shows; only while the default has not loaded yet does the server pick it.
          ...(vectorsChoice === null && !featureSettingsLoaded ? {} : { excludeFromVectorization: !vectors }),
          ...(characterId ? { characterIds: [characterId] } : {}),
          ...(personaId ? { personaIds: [personaId] } : {}),
          ...(scope ? { scope } : {}),
          entries: [],
        });
        id = result?.id;
      } else {
        const result = await createPreset.mutateAsync({
          name: trimmed,
          description,
          parameters: { ...DEFAULT_PRESET_PARAMS },
        });
        id = result?.id;
      }
      if (!id) throw new Error(t("ui.overhaul.newDraft.saveFailed"));
      openSaved(id);
      return true;
    } catch (cause) {
      setError(cause instanceof Error && cause.message ? cause.message : t("ui.overhaul.newDraft.saveFailed"));
      return false;
    }
  };

  useEditorLeaveSave(`${DETAIL_FIELD[kind]}:${NEW_DRAFT_ID}`, dirty, save, saving);

  // The name field takes focus, as the create window's did.
  const nameRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    nameRef.current?.focus({ preventScroll: true });
  }, []);

  const { section, label } = SECTION[kind];
  const titlePlaceholder = t(`ui.overhaul.newDraft.title.${kind}`);
  const explain = t(`ui.overhaul.newDraft.explain.${kind}`);
  return (
    <div
      className="mari-editor-shell flex flex-1 flex-col overflow-hidden"
      data-component="NewItemDraft"
      data-draft-kind={kind}
    >
      <div className="ov-ed">
        <OvEditorHead
          section={section}
          sectionLabel={label}
          title={name}
          titlePlaceholder={titlePlaceholder}
          meta={t("ui.overhaul.newDraft.notSaved")}
          save={{ dirty: true, saving, disabled: !name.trim(), onSave: () => void save() }}
        />
        {error ? (
          <div className="ov-ed__banner is-error" role="alert">
            <span>{error}</span>
          </div>
        ) : null}
        <div className="ov-ed__cols ov-newdraft">
          <div className="ov-ed__col" data-draft-fields="">
            <OvEyebrow>{t("ui.overhaul.newDraft.start")}</OvEyebrow>
            <p className="ov-newdraft__note">{explain}</p>
            {kind === "character" || kind === "persona" ? (
              <OvRow label={t("ui.overhaul.newDraft.avatar")} top>
                <div className="ov-newdraft__avatar">
                  <CreateCardAvatarPicker
                    avatarDataUrl={avatar}
                    imageStyle={getAvatarCropStyle(avatarCrop)}
                    onChoose={() => fileRef.current?.click()}
                  />
                  <input ref={fileRef} type="file" accept="image/*" hidden onChange={pickAvatar} />
                </div>
              </OvRow>
            ) : null}
            <OvRow label={<label htmlFor={nameId}>{t("ui.overhaul.newDraft.name")}</label>}>
              <input
                id={nameId}
                ref={nameRef}
                data-tour={`${kind}-name`}
                value={name}
                onChange={(event) => setName(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") void save();
                }}
                placeholder={titlePlaceholder}
              />
            </OvRow>
            <OvRow label={t("ui.overhaul.newDraft.description")} top>
              <textarea
                rows={kind === "character" ? 6 : 3}
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                aria-label={t("ui.overhaul.newDraft.description")}
              />
            </OvRow>
            {kind === "character" ? (
              <OvRow label={t("ui.overhaul.newDraft.firstMessage")} top>
                <textarea
                  rows={4}
                  value={firstMessage}
                  onChange={(event) => setFirstMessage(event.target.value)}
                  aria-label={t("ui.overhaul.newDraft.firstMessage")}
                />
              </OvRow>
            ) : null}
            {kind === "lorebook" ? (
              <>
                <OvRow label={t("ui.lorebooks.lorebookeditor.category")}>
                  <select
                    value={category}
                    aria-label={t("ui.lorebooks.lorebookeditor.category")}
                    onChange={(event) => setCategory(event.target.value)}
                  >
                    {LOREBOOK_CATEGORIES.map((each) => (
                      <option key={each} value={each}>
                        {t(`ui.overhaul.newDraft.category.${each}`)}
                      </option>
                    ))}
                  </select>
                </OvRow>
                <OvRow
                  label={t("ui.lorebooks.lorebookeditor.vectors")}
                  hint={t("ui.modals.createlorebookmodal.vectorsHelp")}
                >
                  <OvToggle label="" on={vectors} onChange={setVectorsChoice} />
                </OvRow>
                {vectors && !hasEmbeddingModel ? <EmbeddingModelNote className="ov-newdraft__note" /> : null}
              </>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
