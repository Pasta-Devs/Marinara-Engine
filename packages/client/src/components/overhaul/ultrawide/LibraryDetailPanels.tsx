// ──────────────────────────────────────────────
// Ultrawide: what the Library's side panel shows for the picked item
//
// Characters and Personas: portrait, facts, description, first message, the chats with them, their lorebooks and
// the token budget. Lorebooks: the facts and the entries as a dense table with a preview of the picked entry.
// Presets: the key facts and the chats that use it. Each one has its full page's button and Open beside.
// Everything here reads data the app already loads (the same queries as the editors), only for the picked item.
// ──────────────────────────────────────────────
import { useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { MessageCircle, Pencil } from "lucide-react";
import {
  estimateTextTokens,
  type Character,
  type Chat,
  type Lorebook,
  type LorebookEntry,
} from "@marinara-engine/shared";
import { useCharacter, usePersona } from "../../../hooks/use-characters";
import { useChats } from "../../../hooks/use-chats";
import { useLorebook, useLorebookEntries, useLorebooks } from "../../../hooks/use-lorebooks";
import { useLocalizedUiText } from "../../../localization/use-localized-ui-text";
import { formatRelativeContact } from "../../../lib/relative-time";
import { avatarInitial } from "../../../lib/avatar-initial";
import { avatarPreviewSrc } from "../../../lib/avatar-preview";
import { openChatAtMessage } from "../../../lib/chat-insights";
import { cn } from "../../../lib/utils";
import { AvatarImage } from "../../characters/AvatarImage";
import { UwOpenBeside, UwSection } from "./UwPanel";

/** What the gallery already knows about a card (picture, name, tags), so the panel's head shows at once. */
export type UwCardSummary = {
  id: string;
  name: string;
  avatarPath: string | null;
  avatarStyle?: CSSProperties;
  placeholder: string;
  tags: string[];
  tokens: string;
};

const MODE_LABEL: Record<string, string> = { roleplay: "Roleplay", conversation: "Conversation", game: "Game" };

function parseCardData(raw: unknown): Partial<Character["data"]> | null {
  try {
    const value = typeof raw === "string" ? JSON.parse(raw) : raw;
    return value && typeof value === "object" ? (value as Partial<Character["data"]>) : null;
  } catch {
    return null;
  }
}

const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");

function newestFirst(chats: Chat[]) {
  const at = (chat: Chat) => chat.lastMessageAt ?? chat.updatedAt ?? "";
  return [...chats].sort((a, b) => at(b).localeCompare(at(a)));
}

/** The head: picture (or initial), name, a facts line, tags and the actions. */
function Hero({ card, meta, actions }: { card: UwCardSummary; meta: ReactNode; actions: ReactNode }) {
  return (
    <div className="uw-hero">
      <span className="uw-hero__art" style={card.avatarPath ? undefined : { background: card.placeholder }}>
        {card.avatarPath ? (
          <AvatarImage
            src={avatarPreviewSrc(card.avatarPath, "card")}
            alt=""
            className="h-full w-full object-cover"
            style={card.avatarStyle}
          />
        ) : (
          avatarInitial(card.name)
        )}
      </span>
      <div>
        <h2>{card.name}</h2>
        <p className="uw-hero__meta">{meta}</p>
        {card.tags.length ? (
          <div className="uw-tags">
            {card.tags.slice(0, 8).map((tag) => (
              <span key={tag} className="uw-tag">
                {tag}
              </span>
            ))}
          </div>
        ) : null}
        <div className="uw-actions">{actions}</div>
      </div>
    </div>
  );
}

function ChatRows({ chats, empty }: { chats: Chat[]; empty: string }) {
  const localize = useLocalizedUiText();
  if (!chats.length) return <p className="uw-empty">{empty}</p>;
  return (
    <div className="uw-rows">
      {chats.slice(0, 6).map((chat) => (
        <button key={chat.id} type="button" className="uw-row" onClick={() => openChatAtMessage(chat.id)}>
          <span
            className="uw-thumb"
            aria-hidden="true"
            style={{ background: `var(--ov-mode-${chat.mode}, var(--ov-line))` }}
          >
            <MessageCircle size={13} />
          </span>
          <span className="uw-row__name">{chat.name}</span>
          <span className="uw-row__end">
            {[
              localize(MODE_LABEL[chat.mode] ?? chat.mode),
              chat.characterIds.length > 1 ? localize("Group") : null,
              formatRelativeContact(chat.lastMessageAt ?? chat.updatedAt),
            ]
              .filter(Boolean)
              .join(" · ")}
          </span>
        </button>
      ))}
    </div>
  );
}

function LorebookRows({ books, empty, onOpen }: { books: Lorebook[]; empty: string; onOpen: (id: string) => void }) {
  const { t } = useTranslation();
  if (!books.length) return <p className="uw-empty">{empty}</p>;
  return (
    <div className="uw-rows">
      {books.map((book) => (
        <button key={book.id} type="button" className="uw-row" onClick={() => onOpen(book.id)}>
          <span className="uw-thumb" aria-hidden="true" style={{ background: "var(--ov-line)" }}>
            {book.imagePath ? <img src={book.imagePath} alt="" /> : avatarInitial(book.name)}
          </span>
          <span className="uw-row__name">{book.name}</span>
          <span className="uw-row__end">
            {t("ui.overhaul.ultrawide.entryCount", { count: book.entryCount ?? 0 })}
            {book.enabled
              ? ""
              : t("ui.characters.characterversionhistorypanel.value1", { value1: t("ui.overhaul.ultrawide.off") })}
          </span>
        </button>
      ))}
    </div>
  );
}

type BudgetPart = { label: string; tokens: number };

/** One bar, a part per field, and the numbers under it. */
function TokenBudget({ parts, total }: { parts: BudgetPart[]; total: number }) {
  const { t } = useTranslation();
  const shown = parts.filter((part) => part.tokens > 0);
  const sum = shown.reduce((all, part) => all + part.tokens, 0) || 1;
  return (
    <UwSection
      title={t("ui.overhaul.ultrawide.tokenBudget")}
      aside={t("ui.overhaul.ultrawide.tokensTotal", { count: total })}
    >
      <div className="uw-bar" role="img" aria-label={shown.map((part) => `${part.label} ${part.tokens}`).join(", ")}>
        {shown.map((part, index) => (
          <i
            key={part.label}
            style={{ width: `${(part.tokens / sum) * 100}%`, background: `var(--uw-seg-${(index % 6) + 1})` }}
          />
        ))}
      </div>
      <ul className="uw-budget">
        {shown.map((part, index) => (
          <li key={part.label} style={{ "--uw-dot": `var(--uw-seg-${(index % 6) + 1})` } as CSSProperties}>
            {part.label} {part.tokens.toLocaleString()}
          </li>
        ))}
      </ul>
    </UwSection>
  );
}

function useLinkedLorebooks(match: (book: Lorebook) => boolean) {
  const lorebooks = useLorebooks(undefined, { includeHidden: true });
  return useMemo(() => (lorebooks.data ?? []).filter(match), [lorebooks.data, match]);
}

/** Characters: the picked card. */
export function CharacterDetail({
  card,
  onOpen,
  onChat,
  onOpenLorebook,
}: {
  card: UwCardSummary;
  onOpen: () => void;
  onChat?: () => void;
  onOpenLorebook: (id: string) => void;
}) {
  const { t } = useTranslation();
  const localize = useLocalizedUiText();
  const character = useCharacter(card.id);
  const data = parseCardData((character.data as { data?: unknown } | undefined)?.data);
  const chats = useChats();
  const withThem = useMemo(
    () => newestFirst((chats.data ?? []).filter((chat) => chat.characterIds.includes(card.id))),
    [card.id, chats.data],
  );
  const matchBook = useMemo(
    () => (book: Lorebook) => book.characterId === card.id || (book.characterIds ?? []).includes(card.id),
    [card.id],
  );
  const books = useLinkedLorebooks(matchBook);
  const greetings = Array.isArray(data?.alternate_greetings) ? data.alternate_greetings.filter(Boolean) : [];
  const extensions = (data?.extensions ?? {}) as Record<string, unknown>;
  const parts: BudgetPart[] = [
    { label: localize("Description"), tokens: estimateTextTokens(text(data?.description)) },
    { label: localize("Personality"), tokens: estimateTextTokens(text(data?.personality)) },
    { label: localize("Scenario"), tokens: estimateTextTokens(text(data?.scenario)) },
    {
      label: t("ui.overhaul.ultrawide.greetings"),
      tokens: estimateTextTokens([text(data?.first_mes), ...greetings.map(text)].join("\n")),
    },
    { label: t("ui.overhaul.ultrawide.examples"), tokens: estimateTextTokens(text(data?.mes_example)) },
    {
      label: t("ui.overhaul.ultrawide.otherFields"),
      tokens: estimateTextTokens(
        [
          text(data?.system_prompt),
          text(data?.post_history_instructions),
          text(extensions.backstory),
          text(extensions.appearance),
        ].join("\n"),
      ),
    },
  ];
  const meta = [
    text(data?.creator) ? t("ui.overhaul.ultrawide.byCreator", { creator: text(data?.creator) }) : null,
    text(data?.character_version) ? `v${text(data?.character_version).replace(/^v/i, "")}` : null,
    t("ui.overhaul.ultrawide.tokensTotal", { count: Number(card.tokens.replace(/\D/g, "")) || 0 }),
  ]
    .filter(Boolean)
    .join(" · ");
  const firstMessage = text(data?.first_mes);
  const description = text(data?.description);
  return (
    <>
      <Hero
        card={card}
        meta={meta}
        actions={
          <>
            {onChat ? (
              <button type="button" className="ov-btn ov-btn--primary" onClick={onChat}>
                <MessageCircle size={14} aria-hidden="true" />
                {localize("Chat")}
              </button>
            ) : null}
            <button type="button" className="ov-btn" onClick={onOpen}>
              <Pencil size={14} aria-hidden="true" />
              {localize("Edit")}
            </button>
            <UwOpenBeside page={{ kind: "character", id: card.id }} />
          </>
        }
      />
      {character.isLoading ? <p className="uw-empty">{localize("Loading…")}</p> : null}
      {description ? (
        <UwSection title={localize("Description")}>
          <p className="uw-text">{description}</p>
        </UwSection>
      ) : null}
      {firstMessage ? (
        <UwSection
          title={localize("First message")}
          aside={greetings.length ? t("ui.overhaul.ultrawide.moreGreetings", { count: greetings.length }) : undefined}
        >
          <p className="uw-text uw-quote">{firstMessage}</p>
        </UwSection>
      ) : null}
      <UwSection title={t("ui.overhaul.ultrawide.chatsWith", { name: card.name })}>
        <ChatRows chats={withThem} empty={t("ui.overhaul.ultrawide.noChatsYet")} />
      </UwSection>
      <UwSection title={localize("Lorebooks")}>
        <LorebookRows books={books} empty={t("ui.overhaul.ultrawide.noLinkedLorebooks")} onOpen={onOpenLorebook} />
      </UwSection>
      {data ? <TokenBudget parts={parts} total={parts.reduce((sum, part) => sum + part.tokens, 0)} /> : null}
    </>
  );
}

/** Personas: the picked card. */
export function PersonaDetail({
  card,
  onOpen,
  onOpenLorebook,
}: {
  card: UwCardSummary;
  onOpen: () => void;
  onOpenLorebook: (id: string) => void;
}) {
  const { t } = useTranslation();
  const localize = useLocalizedUiText();
  const persona = usePersona(card.id);
  const data = persona.data;
  const chats = useChats();
  const asThem = useMemo(
    () => newestFirst((chats.data ?? []).filter((chat) => chat.personaId === card.id)),
    [card.id, chats.data],
  );
  const matchBook = useMemo(
    () => (book: Lorebook) => book.personaId === card.id || (book.personaIds ?? []).includes(card.id),
    [card.id],
  );
  const books = useLinkedLorebooks(matchBook);
  const parts: BudgetPart[] = [
    { label: localize("Description"), tokens: estimateTextTokens(text(data?.description)) },
    { label: localize("Personality"), tokens: estimateTextTokens(text(data?.personality)) },
    { label: localize("Scenario"), tokens: estimateTextTokens(text(data?.scenario)) },
    { label: localize("Backstory"), tokens: estimateTextTokens(text(data?.backstory)) },
    { label: localize("Appearance"), tokens: estimateTextTokens(text(data?.appearance)) },
    { label: t("ui.overhaul.ultrawide.examples"), tokens: estimateTextTokens(text(data?.mes_example)) },
  ];
  const meta = [
    text(data?.comment) || null,
    text(data?.creator) ? t("ui.overhaul.ultrawide.byCreator", { creator: text(data?.creator) }) : null,
    t("ui.overhaul.ultrawide.tokensTotal", { count: Number(card.tokens.replace(/\D/g, "")) || 0 }),
  ]
    .filter(Boolean)
    .join(" · ");
  const description = text(data?.description);
  return (
    <>
      <Hero
        card={card}
        meta={meta}
        actions={
          <>
            <button type="button" className="ov-btn ov-btn--primary" onClick={onOpen}>
              <Pencil size={14} aria-hidden="true" />
              {localize("Edit")}
            </button>
            <UwOpenBeside page={{ kind: "persona", id: card.id }} />
          </>
        }
      />
      {persona.isLoading ? <p className="uw-empty">{localize("Loading…")}</p> : null}
      {description ? (
        <UwSection title={localize("Description")}>
          <p className="uw-text">{description}</p>
        </UwSection>
      ) : null}
      {text(data?.personality) ? (
        <UwSection title={localize("Personality")}>
          <p className="uw-text">{text(data?.personality)}</p>
        </UwSection>
      ) : null}
      <UwSection title={t("ui.overhaul.ultrawide.chatsAs", { name: card.name })}>
        <ChatRows chats={asThem} empty={t("ui.overhaul.ultrawide.noChatsYet")} />
      </UwSection>
      <UwSection title={localize("Lorebooks")}>
        <LorebookRows books={books} empty={t("ui.overhaul.ultrawide.noLinkedLorebooks")} onOpen={onOpenLorebook} />
      </UwSection>
      {data ? <TokenBudget parts={parts} total={parts.reduce((sum, part) => sum + part.tokens, 0)} /> : null}
    </>
  );
}

function entryFires(entry: LorebookEntry): "always" | "keyword" | "off" {
  if (!entry.enabled) return "off";
  return entry.constant ? "always" : "keyword";
}

/** Lorebooks: the picked book, its entries as a dense table and the picked entry's text. */
export function LorebookDetail({
  book,
  category,
  activeIn,
  onOpen,
}: {
  book: Lorebook;
  category: string;
  activeIn: string;
  onOpen: () => void;
}) {
  const { t } = useTranslation();
  const localize = useLocalizedUiText();
  const full = useLorebook(book.id);
  const entries = useLorebookEntries(book.id);
  const list = useMemo(
    () => [...(entries.data ?? [])].sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.name.localeCompare(b.name)),
    [entries.data],
  );
  const [pickedEntry, setPickedEntry] = useState<string | null>(null);
  const entry = list.find((item) => item.id === pickedEntry) ?? list[0] ?? null;
  const description = text(full.data?.description ?? book.description);
  const fires = {
    always: t("ui.overhaul.ultrawide.firesAlways"),
    keyword: t("ui.overhaul.ultrawide.firesKeyword"),
    off: t("ui.overhaul.ultrawide.off"),
  };
  const tokens = book.tokenEstimate ?? list.reduce((sum, item) => sum + estimateTextTokens(item.content ?? ""), 0);
  return (
    <>
      <div className="uw-hero uw-hero--icon">
        <span className="uw-hero__art" style={book.imagePath ? undefined : { background: "var(--ov-line)" }}>
          {book.imagePath ? <img src={book.imagePath} alt="" /> : avatarInitial(book.name)}
        </span>
        <div>
          <h2>{book.name}</h2>
          <p className="uw-hero__meta">
            {[
              category,
              t("ui.overhaul.ultrawide.entryCount", { count: book.entryCount ?? list.length }),
              t("ui.overhaul.ultrawide.tokensTotal", { count: tokens }),
              book.enabled ? activeIn : t("ui.overhaul.ultrawide.off"),
            ]
              .filter((part) => part && part !== "—")
              .join(" · ")}
          </p>
        </div>
      </div>
      <div className="uw-actions">
        <button type="button" className="ov-btn ov-btn--primary" onClick={onOpen}>
          <Pencil size={14} aria-hidden="true" />
          {t("ui.overhaul.ultrawide.openEditor")}
        </button>
        <UwOpenBeside page={{ kind: "lorebook", id: book.id }} />
      </div>
      {description ? (
        <UwSection title={localize("Description")}>
          <p className="uw-text">{description}</p>
        </UwSection>
      ) : null}
      <UwSection title={localize("Entries")} aside={list.length ? list.length.toLocaleString() : undefined}>
        {entries.isLoading ? (
          <p className="uw-empty">{localize("Loading…")}</p>
        ) : list.length === 0 ? (
          <p className="uw-empty">{t("ui.overhaul.ultrawide.noEntries")}</p>
        ) : (
          <div className="ov-table-wrap">
            <table className="ov-table">
              <thead>
                <tr>
                  <th className="ov-table__name">{t("ui.overhaul.ultrawide.entry")}</th>
                  <th>{t("ui.overhaul.ultrawide.keywords")}</th>
                  <th className="ov-table__num">{localize("Tokens")}</th>
                  <th className="uw-col-wide">{t("ui.overhaul.ultrawide.fires")}</th>
                </tr>
              </thead>
              <tbody>
                {list.map((item) => {
                  const state = entryFires(item);
                  return (
                    <tr
                      key={item.id}
                      tabIndex={0}
                      className={cn(entry?.id === item.id && "uw-picked")}
                      aria-selected={entry?.id === item.id}
                      onClick={() => setPickedEntry(item.id)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          setPickedEntry(item.id);
                        }
                      }}
                    >
                      <td className="ov-table__name">
                        <span className="uw-clip" title={item.name}>
                          {item.name || t("ui.overhaul.ultrawide.untitledEntry")}
                        </span>
                      </td>
                      <td>
                        <span className="uw-clip uw-muted" title={item.keys.join(", ")}>
                          {item.keys.join(", ") || "—"}
                        </span>
                      </td>
                      <td className="ov-table__num">{estimateTextTokens(item.content ?? "").toLocaleString()}</td>
                      <td className="uw-col-wide">
                        <span className={cn("uw-entry-state", state !== "off" && "is-on")}>{fires[state]}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </UwSection>
      {entry ? (
        <UwSection
          title={t("ui.overhaul.ultrawide.entryPreview", {
            name: entry.name || t("ui.overhaul.ultrawide.untitledEntry"),
          })}
        >
          <p className="uw-text">{text(entry.content) || "—"}</p>
        </UwSection>
      ) : null}
    </>
  );
}

/** Presets: the key facts and the chats that use it. */
export function PresetDetail({
  preset,
  art,
  sections,
  isDefault,
  tags,
  onOpen,
}: {
  preset: { id: string; name: string; description?: string | null; author?: string | null; updatedAt?: string };
  art: string | null;
  sections: number;
  isDefault: boolean;
  tags: string[];
  onOpen: () => void;
}) {
  const { t } = useTranslation();
  const localize = useLocalizedUiText();
  const chats = useChats();
  const using = useMemo(
    () => newestFirst((chats.data ?? []).filter((chat) => chat.promptPresetId === preset.id)),
    [chats.data, preset.id],
  );
  return (
    <>
      <div className="uw-hero uw-hero--icon">
        <span className="uw-hero__art" style={art ? undefined : { background: "var(--ov-line)" }}>
          {art ? <img src={art} alt="" /> : avatarInitial(preset.name)}
        </span>
        <div>
          <h2>{preset.name}</h2>
          <p className="uw-hero__meta">
            {[
              t("ui.overhaul.ultrawide.sectionCount", { count: sections }),
              isDefault ? localize("Default") : null,
              preset.author ? t("ui.overhaul.ultrawide.byCreator", { creator: preset.author }) : null,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
      </div>
      <div className="uw-actions">
        <button type="button" className="ov-btn ov-btn--primary" onClick={onOpen}>
          <Pencil size={14} aria-hidden="true" />
          {t("ui.overhaul.ultrawide.openEditor")}
        </button>
        <UwOpenBeside page={{ kind: "preset", id: preset.id }} />
      </div>
      {text(preset.description) ? (
        <UwSection title={localize("Description")}>
          <p className="uw-text">{text(preset.description)}</p>
        </UwSection>
      ) : null}
      <UwSection title={t("ui.overhaul.ultrawide.facts")}>
        <dl className="uw-facts">
          <dt>{localize("Sections")}</dt>
          <dd>{sections.toLocaleString()}</dd>
          <dt>{localize("Author")}</dt>
          <dd>{preset.author || "—"}</dd>
          <dt>{localize("Tags")}</dt>
          <dd>{tags.length ? tags.map((tag) => `#${tag}`).join(" ") : "—"}</dd>
          <dt>{localize("Updated")}</dt>
          <dd>{(preset.updatedAt && formatRelativeContact(preset.updatedAt)) || "—"}</dd>
        </dl>
      </UwSection>
      <UwSection title={t("ui.overhaul.ultrawide.usedInChats")}>
        <ChatRows chats={using} empty={t("ui.overhaul.ultrawide.noChatsUsePreset")} />
      </UwSection>
    </>
  );
}
