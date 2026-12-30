import { useQuery } from "@tanstack/react-query";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ChevronRight, Plus, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import {
  assignCardFieldAlternative,
  CARD_FIELD_ALTERNATIVE_LABEL_MAX,
  type CardFieldAlternative,
  type CardFieldGenerationDraft,
  type CardFieldKey,
} from "@marinara-engine/shared";
import { useCardFieldGeneration } from "../../hooks/use-card-field-generation";
import { api } from "../../lib/api-client";
import { showConfirmDialog } from "../../lib/app-dialogs";
import { cn, generateClientId } from "../../lib/utils";
import {
  AppearanceTabHint,
  AppearanceTabs,
  NegativeImageTagsField,
  shouldAutoTick,
  type AppearanceImageTagsState,
  type AppearanceTab,
} from "../cards/AppearanceImageTags";
import { useUIStore } from "../../stores/ui.store";
import { MacroTextarea } from "../ui/MacroTextarea";
import { HelpTooltip } from "../ui/HelpTooltip";
import { CardFieldWand } from "./CardFieldWand";
import { Checkbox } from "../ui/Checkbox";
import { characterKeys } from "../../hooks/use-characters";

type ChatChoice = { id: string; name: string };
type Props = {
  kind: "character" | "persona";
  entityId: string | null;
  field: CardFieldKey;
  label: string;
  card: CardFieldGenerationDraft;
  alternatives: CardFieldAlternative[];
  onChange: (alternatives: CardFieldAlternative[]) => void;
  /** Appearance only: the card's image tags, copied into a new alternative with its prose (#9605). */
  imageAppearance?: Pick<AppearanceImageTagsState, "enabled" | "value" | "negative">;
};

/** An alternative's author-given name, or "{field} alternative {n}" counted among that field's alternatives. */
export function cardFieldAlternativeName(
  t: TFunction,
  alternatives: CardFieldAlternative[],
  alternative: CardFieldAlternative,
  fieldLabel: string,
) {
  if (alternative.label) return alternative.label;
  const index = alternatives.filter((entry) => entry.field === alternative.field).indexOf(alternative) + 1;
  return t("ui.cardFields.alternativeTitle", { field: fieldLabel, index });
}

/** Alternatives remain part of the editor draft until the author saves the card. */
export function CardFieldAlternatives(props: Props) {
  const { t } = useTranslation();
  const own = props.alternatives.filter((alternative) => alternative.field === props.field);
  const chats = useQuery({
    queryKey: characterKeys.cardFieldChats(props.kind, props.entityId),
    queryFn: ({ signal }) =>
      api.get<ChatChoice[]>(
        `/characters/${props.kind === "persona" ? "personas/" : ""}${encodeURIComponent(props.entityId!)}/card-field-chats`,
        { signal },
      ),
    enabled: !!props.entityId && own.length > 0,
    staleTime: 0,
    refetchOnMount: "always",
  });
  return (
    <div className="space-y-3">
      {own.map((alternative, index) => (
        <AlternativeField
          key={alternative.id}
          {...props}
          alternative={alternative}
          index={index + 1}
          chats={chats.data ?? []}
          loading={chats.isPending}
          failed={chats.isError}
          retry={() => void chats.refetch()}
        />
      ))}
      <button
        type="button"
        className="mari-editor-action inline-flex min-h-10 items-center gap-1.5 rounded-lg px-3 py-2 text-xs"
        title={t("ui.cardFields.alternativeAddHelp")}
        onClick={() =>
          props.onChange([
            ...props.alternatives,
            {
              id: generateClientId(),
              field: props.field,
              value: props.card[props.field],
              chatIds: [],
              ...(props.imageAppearance && (props.imageAppearance.value.trim() || props.imageAppearance.negative.trim())
                ? {
                    imageAppearance: props.imageAppearance.value,
                    imageAppearanceEnabled: props.imageAppearance.enabled,
                    ...(props.imageAppearance.negative.trim()
                      ? { imageNegativeTags: props.imageAppearance.negative }
                      : {}),
                  }
                : {}),
            },
          ])
        }
      >
        {/* The Plus glyph has blank space on each side; the negative margin keeps the icon and label centred. */}
        <Plus size="0.875rem" className="-ms-0.5" aria-hidden />
        {t("ui.cardFields.alternativeAdd")}
      </button>
    </div>
  );
}

function AlternativeField({
  alternative,
  index,
  chats,
  loading,
  failed,
  retry,
  ...props
}: Props & {
  alternative: CardFieldAlternative;
  index: number;
  chats: ChatChoice[];
  loading: boolean;
  failed: boolean;
  retry: () => void;
}) {
  const { t } = useTranslation();
  const latest = useRef(props);
  useLayoutEffect(() => {
    latest.current = props;
  });
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const defaultTitle = t("ui.cardFields.alternativeTitle", { field: props.label, index });
  const title = alternative.label || defaultTitle;
  // The saved name is trimmed, so the input keeps its own text while typing a space between words.
  const [nameDraft, setNameDraft] = useState(alternative.label ?? "");
  if (nameDraft.trim().slice(0, CARD_FIELD_ALTERNATIVE_LABEL_MAX).trim() !== (alternative.label ?? ""))
    setNameDraft(alternative.label ?? "");
  const update = (patch: Partial<CardFieldAlternative>) =>
    props.onChange(props.alternatives.map((entry) => (entry.id === alternative.id ? { ...entry, ...patch } : entry)));
  const changeValue = (value: string) => update({ value });
  const changeName = (name: string) => {
    setNameDraft(name);
    update({ label: name.trim() || undefined });
  };
  // The alternative's own prose and image tags are the draft; the Image tags wand writes the tags (#9640).
  const generation = useCardFieldGeneration<CardFieldKey | "imageAppearance">(
    props.kind,
    props.entityId,
    { ...props.card, [props.field]: alternative.value, imageAppearance: alternative.imageAppearance ?? "" },
    (field, text) => (field === "imageAppearance" ? changeTags(text) : changeValue(text)),
  );
  // A named version is written to its name. One with neither name nor text has to differ from what the card already has.
  const generateValue = () => {
    const otherVersions =
      alternative.label || alternative.value.trim()
        ? []
        : [
            props.card[props.field],
            ...props.alternatives
              .filter((entry) => entry.field === props.field && entry.id !== alternative.id)
              .map((entry) => entry.value),
          ].filter((text) => text.trim());
    void generation.generate(
      props.field,
      {
        ...(alternative.label ? { variantLabel: alternative.label } : {}),
        ...(otherVersions.length ? { otherVersions } : {}),
      },
      title,
    );
  };
  // A chat uses one alternative for a field. Selecting it here moves an existing assignment.
  const selectChat = (chatId: string, checked: boolean) =>
    props.onChange(
      assignCardFieldAlternative(props.alternatives, props.field, chatId, checked ? alternative.id : null),
    );
  const remove = async () => {
    if (
      await showConfirmDialog({
        title: t("ui.cardFields.alternativeDeleteTitle"),
        message: t("ui.cardFields.alternativeDeleteMessage", { name: title, field: props.label, index }),
        confirmLabel: t("ui.cardFields.alternativeDelete"),
        tone: "destructive",
      })
    ) {
      const current = latest.current;
      const ui = useUIStore.getState();
      if (
        !mounted.current ||
        current.entityId !== props.entityId ||
        (props.kind === "character" ? ui.characterDetailId : ui.personaDetailId) !== props.entityId
      )
        return;
      current.onChange(current.alternatives.filter((entry) => entry.id !== alternative.id));
    }
  };
  const selected = chats.filter((chat) => alternative.chatIds.includes(chat.id)).length;
  // Appearance alternatives get the card's Prose | Image tags pair, with their own tags (#9605).
  const [tab, setTab] = useState<AppearanceTab>("prose");
  const imageTags: AppearanceImageTagsState | null =
    props.field === "appearance"
      ? {
          enabled: alternative.imageAppearanceEnabled === true,
          value: alternative.imageAppearance ?? "",
          onToggle: (enabled) => update({ imageAppearanceEnabled: enabled }),
          onChange: (value) => update({ imageAppearance: value }),
          negative: alternative.imageNegativeTags ?? "",
          onNegativeChange: (value) => update({ imageNegativeTags: value }),
        }
      : null;
  // One write: two `update`s in a row map the same list, so the second would drop the first.
  const changeTags = (value: string) =>
    update({
      imageAppearance: value,
      ...(imageTags && shouldAutoTick(imageTags, value) ? { imageAppearanceEnabled: true } : {}),
    });
  const changeNegative = (value: string) =>
    update({
      imageNegativeTags: value,
      ...(imageTags && shouldAutoTick(imageTags, value) ? { imageAppearanceEnabled: true } : {}),
    });
  const showImageTags = imageTags !== null && tab === "imageTags";
  return (
    <section
      aria-label={title}
      className="space-y-3 rounded-xl border border-[var(--border)] bg-[var(--secondary)]/40 p-3"
    >
      <div className="flex items-center justify-between gap-2">
        <h4 className="inline-flex min-w-0 flex-1 items-center gap-1.5 text-xs font-semibold">
          <input
            value={nameDraft}
            onChange={(event) => changeName(event.target.value)}
            placeholder={defaultTitle}
            maxLength={CARD_FIELD_ALTERNATIVE_LABEL_MAX}
            aria-label={t("ui.cardFields.alternativeName", { name: defaultTitle })}
            title={t("ui.cardFields.alternativeNameHelp")}
            className="min-h-8 min-w-0 flex-1 rounded-md border border-transparent bg-transparent px-1.5 py-1 font-semibold outline-none placeholder:text-[var(--foreground)] hover:border-[var(--border)] focus:border-[var(--primary)]/40 focus:bg-[var(--secondary)]"
          />
          <HelpTooltip text={t("ui.cardFields.alternativeHelp")} wide />
        </h4>
        <div className="flex shrink-0 items-center gap-1">
          {/* Each tab has its own wand: the prose wand would write the prose this tab hides. */}
          {showImageTags ? (
            <CardFieldWand
              label={t("ui.cards.appearanceImageTags.alternativeTextareaLabel", { name: title })}
              field="imageAppearance"
              onGenerate={() => void generation.generate("imageAppearance")}
              disabled={!props.entityId || generation.isPending}
              loading={generation.isPending}
            />
          ) : (
            <CardFieldWand
              label={title}
              field={props.field}
              onGenerate={generateValue}
              disabled={!props.entityId || generation.isPending}
              loading={generation.isPending}
            />
          )}
          <button
            type="button"
            onClick={() => void remove()}
            aria-label={t("ui.cardFields.alternativeDeleteLabel", { name: title, field: props.label, index })}
            title={t("ui.cardFields.alternativeDeleteTitle")}
            className="mari-editor-action mari-editor-action--danger inline-flex h-10 w-10 items-center justify-center rounded-lg"
          >
            <Trash2 size="0.875rem" aria-hidden />
          </button>
        </div>
      </div>
      {imageTags && <AppearanceTabs tab={tab} onTabChange={setTab} state={imageTags} />}
      <MacroTextarea
        key={showImageTags ? "image-tags" : "prose"}
        value={showImageTags ? imageTags.value : alternative.value}
        onChange={showImageTags ? changeTags : changeValue}
        rows={5}
        title={title}
        ariaLabel={showImageTags ? t("ui.cards.appearanceImageTags.alternativeTextareaLabel", { name: title }) : title}
        placeholder={
          showImageTags
            ? t("ui.characters.charactercardtab.imageAppearancePlaceholder")
            : t("ui.cardFields.seedPlaceholder")
        }
        showMarkdownPreview
        showTokenCount
        tokenCountFooter={imageTags ? <AppearanceTabHint tab={tab} state={imageTags} inFooter /> : undefined}
        tokenCountAlign="start"
        selfCharacterId={props.kind === "character" ? props.entityId : undefined}
        className={cn(
          "w-full resize-y rounded-xl border border-[var(--border)] bg-[var(--secondary)] p-3 text-sm leading-relaxed outline-none placeholder:text-[var(--muted-foreground)]/40 focus:border-[var(--primary)]/40 focus:ring-1 focus:ring-[var(--primary)]/20",
          showImageTags && !imageTags.enabled && "opacity-60",
        )}
      />
      {showImageTags && (
        <NegativeImageTagsField
          enabled={imageTags.enabled}
          value={imageTags.negative}
          onChange={changeNegative}
          label={t("ui.cards.appearanceImageTags.alternativeNegativeTextareaLabel", { name: title })}
        />
      )}
      <details
        className="group/chats rounded-lg border border-[var(--border)] text-xs"
        onToggle={(event) => {
          if (event.currentTarget.open) retry();
        }}
      >
        <summary className="flex min-h-10 cursor-pointer list-none items-center gap-2 px-3 py-2.5 [&::-webkit-details-marker]:hidden">
          <ChevronRight
            size="0.75rem"
            className="shrink-0 transition-transform group-open/chats:rotate-90"
            aria-hidden
          />
          <span>
            {loading
              ? t("ui.cardFields.alternativeChatsLoading")
              : failed
                ? t("ui.cardFields.alternativeChatsUnknown")
                : t("ui.cardFields.alternativeChats", { count: selected })}
          </span>
        </summary>
        <div className="space-y-2 border-t border-[var(--border)] p-3">
          <p className="text-[var(--muted-foreground)]">{t("ui.cardFields.alternativeChatHelp")}</p>
          {loading ? (
            <p role="status">{t("ui.cardFields.alternativeChatsLoading")}</p>
          ) : failed ? (
            <div role="alert">
              <p>{t("ui.cardFields.alternativeChatsFailed")}</p>
              <button type="button" className="mari-editor-action mt-2 rounded-lg px-3 py-2" onClick={retry}>
                {t("ui.cardFields.alternativeChatsRetry")}
              </button>
            </div>
          ) : chats.length === 0 ? (
            <p>{t("ui.cardFields.alternativeChatsEmpty")}</p>
          ) : (
            <div className="max-h-56 overflow-y-auto">
              {chats.map((chat) => (
                <label
                  key={chat.id}
                  className="flex min-h-10 cursor-pointer items-center gap-2 rounded-lg px-2 py-2 hover:bg-[var(--secondary)]"
                >
                  <Checkbox
                    className="h-4 w-4 shrink-0 accent-[var(--primary)]"
                    checked={alternative.chatIds.includes(chat.id)}
                    onChange={(event) => selectChat(chat.id, event.target.checked)}
                  />
                  <span className="min-w-0 break-words">{chat.name}</span>
                </label>
              ))}
            </div>
          )}
        </div>
      </details>
    </section>
  );
}
