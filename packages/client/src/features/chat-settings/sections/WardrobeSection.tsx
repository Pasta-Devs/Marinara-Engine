import { useMemo, useState, type CSSProperties } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ChevronDown, Shirt } from "lucide-react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  CHAT_WARDROBE_METADATA_KEY,
  cardEntityBelongsToChat,
  normalizeWardrobeItems,
  readChatWardrobePick,
  WARDROBE_OUTFIT_OFF,
  wardrobeFormReplacesAppearance,
  setChatWardrobePick,
  type Chat,
  type WardrobeEntityKind,
  type WardrobeItem,
} from "@marinara-engine/shared";
import { chatKeys, useUpdateChatMetadata } from "../../../hooks/use-chats";
import { Select } from "../../../components/ui/Select";
import { cn } from "../../../lib/utils";
import { useUIStore } from "../../../stores/ui.store";
import { ChatSettingsSection } from "../ChatSettingsSection";

type Entity = { kind: WardrobeEntityKind; id: string; name: string; items: WardrobeItem[] };

interface WardrobeSectionProps {
  chat: { id: string; metadata?: unknown };
  characters: Array<{ id: string; data: unknown }>;
  personas: Array<{ id: string; name: string; wardrobe?: unknown }>;
  /** Places the section in the drawer's flex order, like Card Field Alternatives. */
  style?: CSSProperties;
  /** Closes Chat Settings (false when the user stays) before a card editor opens, as the Characters section does. */
  requestClose: (force?: boolean) => Promise<boolean>;
  rememberSettingsReturn: () => void;
}

const SELECT_CLASS =
  "mari-preset-native-select min-w-0 flex-1 truncate rounded-lg bg-[var(--secondary)] px-3 py-2 text-xs text-[var(--foreground)] outline-none ring-1 ring-[var(--border)] transition-shadow focus:ring-[var(--primary)]/40";

function characterEntity(character: { id: string; data: unknown }): Entity {
  let data: Record<string, unknown> = {};
  try {
    const parsed = typeof character.data === "string" ? JSON.parse(character.data) : character.data;
    if (parsed && typeof parsed === "object") data = parsed as Record<string, unknown>;
  } catch {
    // An unreadable card simply has no wardrobe to offer.
  }
  const extensions = (data.extensions ?? {}) as Record<string, unknown>;
  return {
    kind: "character",
    id: character.id,
    name: typeof data.name === "string" ? data.name : character.id,
    items: normalizeWardrobeItems(extensions.wardrobe),
  };
}

/**
 * Picks what each character and the persona wear in this chat (#10061): one transformation (Form) and
 * one outfit. Unlike Card Field Alternatives the pick is saved on the chat, not the card. Precedent:
 * CardFieldAlternativesSection (layout, Select, persona row label).
 */
/**
 * Menu values (#10170): "" for no pick, OUTFIT_OFF_VALUE for "None" while the card has a default outfit, and
 * `item:<id>` for an item, so no stored id, whatever it holds, can be read as a command.
 */
const OUTFIT_OFF_VALUE = "off";
const itemValue = (id: string) => `item:${id}`;

export function WardrobeSection({
  chat,
  characters,
  personas,
  requestClose,
  rememberSettingsReturn,
  style,
}: WardrobeSectionProps) {
  const { t } = useTranslation();
  // The worn item the expand button shows in full (#10155), opened inline under its menu (the overhaul keeps settings
  // out of pop-up windows); editing it happens in the card. It belongs to the chat it was
  // opened in, so switching chats under it closes it.
  const [opened, setViewing] = useState<{ chatId: string; entity: Entity; item: WardrobeItem; title: string } | null>(
    null,
  );
  // Cleared, not just hidden: coming back to the first chat must not reopen it.
  if (opened && opened.chatId !== chat.id) setViewing(null);
  const viewing = opened?.chatId === chat.id ? opened : null;
  // Each pick sends the whole map. Serialized keeps the requests in order; building the map from the cache,
  // which already holds the previous pick's optimistic update, keeps Outfit-then-Form from dropping the Outfit.
  const qc = useQueryClient();
  const updateMetadata = useUpdateChatMetadata({ serialize: true });

  const entities = useMemo(() => {
    const persona = personas.find((entry) => cardEntityBelongsToChat(chat, "persona", entry.id));
    return [
      ...(persona
        ? [
            {
              kind: "persona" as const,
              id: persona.id,
              name: t("ui.chatSettings.cardFieldAlternatives.persona", { name: persona.name }),
              items: normalizeWardrobeItems(persona.wardrobe),
            },
          ]
        : []),
      ...characters.filter((entry) => cardEntityBelongsToChat(chat, "character", entry.id)).map(characterEntity),
    ].filter((entity) => entity.items.length > 0);
  }, [chat, characters, personas, t]);

  if (entities.length === 0) return null;

  const choose = (entity: Entity, slot: "form" | "outfit", value: string) => {
    const metadata = qc.getQueryData<Chat>(chatKeys.detail(chat.id))?.metadata ?? chat.metadata;
    const next = setChatWardrobePick(
      metadata,
      entity.kind,
      entity.id,
      slot,
      value === OUTFIT_OFF_VALUE ? WARDROBE_OUTFIT_OFF : value.startsWith("item:") ? value.slice(5) : null,
    );
    updateMetadata.mutate(
      { id: chat.id, [CHAT_WARDROBE_METADATA_KEY]: next[CHAT_WARDROBE_METADATA_KEY] ?? null },
      { onError: () => toast.error(t("ui.chatSettings.wardrobe.saveFailed", { name: entity.name })) },
    );
  };

  const editInCard = () => {
    if (!viewing) return;
    const { entity, item } = viewing;
    setViewing(null);
    void requestClose(false).then((closed) => {
      if (!closed) return;
      rememberSettingsReturn();
      const ui = useUIStore.getState();
      ui.revealWardrobeItem({ entityId: entity.id, itemId: item.id });
      if (entity.kind === "persona") ui.openPersonaDetail(entity.id, { initialTab: "card" });
      else ui.openCharacterDetail(entity.id, { initialTab: "card" });
    });
  };

  return (
    <>
      <ChatSettingsSection
        id="wardrobe"
        style={style}
        label={t("ui.chatSettings.wardrobe.title")}
        icon={<Shirt size="0.875rem" />}
        help={t("ui.chatSettings.wardrobe.help")}
      >
        <div className="space-y-3">
          {entities.map((entity) => {
            const pick = readChatWardrobePick(chat.metadata, entity.kind, entity.id);
            const forms = entity.items.filter((item) => item.mode === "transformation");
            // With no outfit picked, or a pick of a deleted one, the card's default outfit (#10170) is what the chat
            // wears, unless a Form with its own text is on (#10255). There a pick of it is a real pick, so it is listed.
            const pickedForm = forms.find((item) => item.id === pick?.formId);
            const outfits = entity.items.filter((item) => item.mode === "outfit");
            const fallback = wardrobeFormReplacesAppearance(pickedForm)
              ? undefined
              : outfits.find((item) => item.default === true);
            const slots = [
              ...(forms.length > 0
                ? [
                    {
                      slot: "form" as const,
                      all: forms,
                      items: forms,
                      saved: pick?.formId ? itemValue(pick.formId) : "",
                      empty: "original",
                    },
                  ]
                : []),
              ...(outfits.length > 0
                ? [
                    {
                      slot: "outfit" as const,
                      all: outfits,
                      // Listed once: as "Default (…)", not again under its own name.
                      items: outfits.filter((item) => item !== fallback),
                      // A pick of the default where it is worn anyway reads as the default.
                      saved: pick?.outfitOff
                        ? OUTFIT_OFF_VALUE
                        : pick?.outfitId && pick.outfitId !== fallback?.id
                          ? itemValue(pick.outfitId)
                          : "",
                      empty: "none",
                    },
                  ]
                : []),
            ];
            return (
              <div key={`${entity.kind}:${entity.id}`} className="space-y-1.5">
                <p className="mari-chrome-text-strong truncate text-xs font-semibold">{entity.name}</p>
                {slots.map(({ slot, all, items, saved, empty }) => {
                  const slotLabel = t(`ui.chatSettings.wardrobe.${slot}`);
                  // None wears nothing, the default included.
                  const slotFallback = slot === "outfit" ? fallback : undefined;
                  // Unnamed items are numbered by their place among all of this kind, listed or not.
                  const numbered = (item: WardrobeItem) =>
                    item.name ||
                    t(
                      slot === "form"
                        ? "ui.cards.wardrobe.defaultTransformationName"
                        : "ui.cards.wardrobe.defaultOutfitName",
                      { index: all.indexOf(item) + 1 },
                    );
                  const worn =
                    items.find((item) => itemValue(item.id) === saved) ??
                    (saved === OUTFIT_OFF_VALUE ? undefined : slotFallback);
                  const description = worn?.description?.trim();
                  const wornTitle = worn ? numbered(worn) : "";
                  const isOpen =
                    !!worn &&
                    viewing?.entity.id === entity.id &&
                    viewing.entity.kind === entity.kind &&
                    viewing.item.id === worn.id;
                  return (
                    <div key={slot} className="space-y-1">
                      <div className="flex items-center gap-2 text-xs">
                        <span className="w-24 shrink-0 truncate text-[var(--muted-foreground)]">{slotLabel}</span>
                        <Select
                          // A pick whose item was deleted from the card reads as nothing picked.
                          value={
                            items.some((item) => itemValue(item.id) === saved) ||
                            (slotFallback && saved === OUTFIT_OFF_VALUE)
                              ? saved
                              : ""
                          }
                          options={[
                            {
                              value: "",
                              label: slotFallback
                                ? t("ui.chatSettings.wardrobe.defaultOutfit", { name: numbered(slotFallback) })
                                : t(`ui.chatSettings.wardrobe.${empty}`),
                              // The default's one line stays with it, now that it is listed only here.
                              description: slotFallback?.description?.trim() || undefined,
                            },
                            // With a default, "None" is its own choice: no outfit at all, the card as written.
                            ...(slotFallback
                              ? [{ value: OUTFIT_OFF_VALUE, label: t("ui.chatSettings.wardrobe.none") }]
                              : []),
                            ...items.map((item) => ({
                              value: itemValue(item.id),
                              label: numbered(item),
                              // Each item's one line under its name, like the language menu's English names.
                              description: item.description?.trim() || undefined,
                            })),
                          ]}
                          onChange={(value) => choose(entity, slot, value)}
                          label={t("ui.chatSettings.wardrobe.selectLabel", { slot: slotLabel, name: entity.name })}
                          className={SELECT_CLASS}
                        />
                        {/* The worn item in full, without leaving the chat (Ylli, #10157): it opens under the menu. */}
                        {worn && (
                          <button
                            type="button"
                            aria-expanded={isOpen}
                            onClick={() =>
                              setViewing(isOpen ? null : { chatId: chat.id, entity, item: worn, title: wornTitle })
                            }
                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)]"
                            title={t("ui.chatSettings.wardrobe.viewItem", { item: wornTitle })}
                            aria-label={t("ui.chatSettings.wardrobe.viewItem", { item: wornTitle })}
                          >
                            <ChevronDown
                              size="0.875rem"
                              className={cn("transition-transform", isOpen && "rotate-180")}
                              aria-hidden="true"
                            />
                          </button>
                        )}
                      </div>
                      {/* The worn item's one line (#10155), lined up under its menu. */}
                      {description && !isOpen && (
                        <p className="pl-[6.5rem] text-xs text-[var(--muted-foreground)]">{description}</p>
                      )}
                      {isOpen && viewing && <WardrobeItemView viewing={viewing} onEdit={editInCard} />}
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      </ChatSettingsSection>
    </>
  );
}

/** The worn item read-only: what the narrator and image prompts get from it. */
function WardrobeItemView({
  viewing,
  onEdit,
}: {
  viewing: { entity: Entity; item: WardrobeItem; title: string };
  onEdit: () => void;
}) {
  const { t } = useTranslation();
  const { entity, item } = viewing;
  const tags = item.imageTagsEnabled ? item.imageTags?.trim() : "";
  const negative = item.imageTagsEnabled ? item.imageNegativeTags?.trim() : "";
  const kind = t(item.mode === "outfit" ? "ui.cards.wardrobe.modeOutfit" : "ui.cards.wardrobe.modeTransformation");
  return (
    <div
      className="space-y-3 sm:ml-[6.5rem] rounded-lg border border-[var(--border)] p-3 text-xs"
      data-component="WardrobeItemView"
    >
      <p className="text-[var(--muted-foreground)]">
        {t("ui.chatSettings.wardrobe.itemOf", { kind, name: entity.name })}
      </p>
      {item.description?.trim() && <p className="text-[var(--foreground)]">{item.description.trim()}</p>}
      <div className="space-y-1">
        <p className="font-semibold text-[var(--muted-foreground)]">{t("ui.cards.appearanceImageTags.prose")}</p>
        <p className="whitespace-pre-wrap leading-relaxed text-[var(--foreground)]">
          {item.prose.trim() || t("ui.chatSettings.wardrobe.noProse")}
        </p>
      </div>
      {tags && (
        <div className="space-y-1">
          <p className="font-semibold text-[var(--muted-foreground)]">{t("ui.cards.appearanceImageTags.imageTags")}</p>
          <p className="whitespace-pre-wrap text-[var(--foreground)]">{tags}</p>
        </div>
      )}
      {negative && (
        <div className="space-y-1">
          <p className="font-semibold text-[var(--muted-foreground)]">
            {t("ui.cards.appearanceImageTags.negativeTags")}
          </p>
          <p className="whitespace-pre-wrap text-[var(--foreground)]">{negative}</p>
        </div>
      )}
      <button
        type="button"
        onClick={onEdit}
        className="text-[0.75rem] font-medium text-[var(--primary)] hover:underline"
      >
        {t("ui.chatSettings.wardrobe.editInCard")}
      </button>
    </div>
  );
}
