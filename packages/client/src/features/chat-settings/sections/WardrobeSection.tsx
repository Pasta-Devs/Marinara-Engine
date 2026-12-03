import { useMemo } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Shirt } from "lucide-react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  CHAT_WARDROBE_METADATA_KEY,
  cardEntityBelongsToChat,
  normalizeWardrobeItems,
  readChatWardrobePick,
  setChatWardrobePick,
  type Chat,
  type WardrobeEntityKind,
  type WardrobeItem,
} from "@marinara-engine/shared";
import { chatKeys, useUpdateChatMetadata } from "../../../hooks/use-chats";
import { Select } from "../../../components/ui/Select";
import { ChatSettingsSection } from "../ChatSettingsSection";

type Entity = { kind: WardrobeEntityKind; id: string; name: string; items: WardrobeItem[] };

interface WardrobeSectionProps {
  chat: { id: string; metadata?: unknown };
  characters: Array<{ id: string; data: unknown }>;
  personas: Array<{ id: string; name: string; wardrobe?: unknown }>;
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
export function WardrobeSection({ chat, characters, personas }: WardrobeSectionProps) {
  const { t } = useTranslation();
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

  const choose = (entity: Entity, slot: "form" | "outfit", itemId: string) => {
    const metadata = qc.getQueryData<Chat>(chatKeys.detail(chat.id))?.metadata ?? chat.metadata;
    const next = setChatWardrobePick(metadata, entity.kind, entity.id, slot, itemId || null);
    updateMetadata.mutate(
      { id: chat.id, [CHAT_WARDROBE_METADATA_KEY]: next[CHAT_WARDROBE_METADATA_KEY] ?? null },
      { onError: () => toast.error(t("ui.chatSettings.wardrobe.saveFailed", { name: entity.name })) },
    );
  };

  return (
    <ChatSettingsSection
      id="wardrobe"
      label={t("ui.chatSettings.wardrobe.title")}
      icon={<Shirt size="0.875rem" />}
      help={t("ui.chatSettings.wardrobe.help")}
    >
      <div className="space-y-3">
        {entities.map((entity) => {
          const pick = readChatWardrobePick(chat.metadata, entity.kind, entity.id);
          const forms = entity.items.filter((item) => item.mode === "transformation");
          const outfits = entity.items.filter((item) => item.mode === "outfit");
          const slots = [
            ...(forms.length > 0
              ? [{ slot: "form" as const, items: forms, saved: pick?.formId ?? "", empty: "original" }]
              : []),
            ...(outfits.length > 0
              ? [{ slot: "outfit" as const, items: outfits, saved: pick?.outfitId ?? "", empty: "none" }]
              : []),
          ];
          return (
            <div key={`${entity.kind}:${entity.id}`} className="space-y-1.5">
              <p className="mari-chrome-text-strong truncate text-xs font-semibold">{entity.name}</p>
              {slots.map(({ slot, items, saved, empty }) => {
                const slotLabel = t(`ui.chatSettings.wardrobe.${slot}`);
                const description = items.find((item) => item.id === saved)?.description?.trim();
                return (
                  <div key={slot} className="space-y-1">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="w-24 shrink-0 truncate text-[var(--muted-foreground)]">{slotLabel}</span>
                      <Select
                        // A pick whose item was deleted from the card reads as nothing picked.
                        value={items.some((item) => item.id === saved) ? saved : ""}
                        options={[
                          { value: "", label: t(`ui.chatSettings.wardrobe.${empty}`) },
                          ...items.map((item, index) => ({
                            value: item.id,
                            label:
                              item.name ||
                              t(
                                slot === "form"
                                  ? "ui.cards.wardrobe.defaultTransformationName"
                                  : "ui.cards.wardrobe.defaultOutfitName",
                                { index: index + 1 },
                              ),
                            // Each item's one line under its name, like the language menu's English names.
                            description: item.description?.trim() || undefined,
                          })),
                        ]}
                        onChange={(value) => choose(entity, slot, value)}
                        label={t("ui.chatSettings.wardrobe.selectLabel", { slot: slotLabel, name: entity.name })}
                        className={SELECT_CLASS}
                      />
                    </div>
                    {/* The worn item's one line (#10155), lined up under its menu. */}
                    {description && <p className="pl-[6.5rem] text-xs text-[var(--muted-foreground)]">{description}</p>}
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
    </ChatSettingsSection>
  );
}
