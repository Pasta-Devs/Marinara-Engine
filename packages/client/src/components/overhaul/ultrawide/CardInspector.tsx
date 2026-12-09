// ──────────────────────────────────────────────
// Editor Inspector (ultrawide)
//
// Beside the character and persona editors when the main area is wide (120rem and up): Preview (how the card
// reads, greetings resolved for your persona), Tokens (each prompt field's estimate), Versions (the card's version
// list, the same one Details shows) and Lorebooks (the lorebooks linked to the card, plus its embedded one). The
// panel is part of the page; below wide it isn't there and the editor is unchanged.
// ──────────────────────────────────────────────
import { useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { BookOpen, ChevronLeft, ChevronRight, Columns2, ExternalLink, User } from "lucide-react";
import type { Lorebook } from "@marinara-engine/shared";
import { useLocalizedUiText } from "../../../localization/use-localized-ui-text";
import { usePersonas } from "../../../hooks/use-characters";
import { useChats } from "../../../hooks/use-chats";
import { useLorebooks } from "../../../hooks/use-lorebooks";
import { resolveGreetingPreview } from "../../../lib/chat-macros";
import { renderMarkdownBlocks } from "../../../lib/markdown";
import {
  cardTokenTotal,
  characterTokenRows,
  largestGreetingTokens,
  personaTokenRows,
  type CardTokenRow,
} from "../../../lib/card-inspector";
import { useUIStore } from "../../../stores/ui.store";
import { openInSplit } from "../split-view";
import { UwPanel, UwShowPanel } from "./UwPanel";

type InspectorTab = "preview" | "tokens" | "versions" | "lorebooks";
const TABS: Array<{ id: InspectorTab; label: string }> = [
  { id: "preview", label: "Preview" },
  { id: "tokens", label: "Tokens" },
  { id: "versions", label: "Versions" },
  { id: "lorebooks", label: "Lorebooks" },
];

/** One "Hide panel" choice for both card editors. */
export const CARD_INSPECTOR_PAGE_KEY = "card-editor";

export type CardInspectorProps = {
  kind: "character" | "persona";
  ownerId: string | null;
  name: string;
  avatarUrl: string | null;
  avatarStyle?: CSSProperties;
  /** The card as it is being edited (unsaved changes included). */
  data: Record<string, unknown>;
  /** The card's version list, the same component as in Details. */
  versions: ReactNode;
  /** Scrolls the editor to one of its sections, such as "lorebook". */
  onJump: (section: string) => void;
};

export function CardInspector(props: CardInspectorProps) {
  const localize = useLocalizedUiText();
  const [tab, setTab] = useState<InspectorTab>("preview");
  return (
    <>
      <UwShowPanel pageKey={CARD_INSPECTOR_PAGE_KEY} />
      <UwPanel
        pageKey={CARD_INSPECTOR_PAGE_KEY}
        className="uw-ins"
        title={localize("Inspector")}
        actions={
          <div className="uw-ins__tabs" role="tablist" aria-label={localize("Inspector")}>
            {TABS.map((entry) => (
              <button
                key={entry.id}
                type="button"
                role="tab"
                aria-selected={tab === entry.id}
                className="uw-ins__tab"
                onClick={() => setTab(entry.id)}
              >
                {localize(entry.label)}
              </button>
            ))}
          </div>
        }
      >
        <div role="tabpanel" className="uw-ins__body" data-uw-ins-tab={tab}>
          {tab === "preview" ? <PreviewTab {...props} /> : null}
          {tab === "tokens" ? <CardTokenBreakdown kind={props.kind} data={props.data} /> : null}
          {tab === "versions" ? <div className="uw-ins__versions">{props.versions}</div> : null}
          {tab === "lorebooks" ? <LorebooksTab {...props} /> : null}
        </div>
      </UwPanel>
    </>
  );
}

// ── Preview ──

function PreviewTab({ kind, ownerId, name, avatarUrl, avatarStyle, data }: CardInspectorProps) {
  const localize = useLocalizedUiText();
  const { data: personas } = usePersonas();
  const [greetingIndex, setGreetingIndex] = useState(0);
  const character = kind === "character";
  const shownName = name.trim() || localize(character ? "Unnamed character" : "Unnamed persona");

  // A character's text reads as a chat shows it: {{char}} is this card, {{user}} your active persona.
  const resolve = (value: unknown) => {
    const raw = typeof value === "string" ? value.trim() : "";
    if (!raw) return null;
    if (!character) return { text: raw.replace(/\{\{user\}\}/giu, shownName), cut: false };
    const activePersonaId = personas?.find((row) => row.isActive)?.id;
    return resolveGreetingPreview(raw, {
      character: { id: ownerId ?? "draft", data },
      chat: activePersonaId ? { personaId: activePersonaId } : null,
      characters: undefined,
      personas,
      chatVariables: {},
    });
  };

  const greetings = character
    ? [data.first_mes, ...(Array.isArray(data.alternate_greetings) ? data.alternate_greetings : [])].filter(
        (greeting): greeting is string => typeof greeting === "string" && greeting.trim().length > 0,
      )
    : [];
  const shownGreeting = Math.min(greetingIndex, Math.max(0, greetings.length - 1));
  const greeting = greetings.length ? resolve(greetings[shownGreeting]) : null;
  const extensions = (data.extensions && typeof data.extensions === "object" ? data.extensions : {}) as Record<
    string,
    unknown
  >;
  const fields: Array<[string, unknown]> = character
    ? [
        ["Description", data.description],
        ["Personality", data.personality],
        ["Scenario", data.scenario],
        ["Appearance", extensions.appearance],
      ]
    : [
        ["Description", data.description],
        ["Personality", data.personality],
        ["Appearance", data.appearance],
        ["Backstory", data.backstory],
      ];
  const portrait = avatarUrl ? (
    // The frame holds the picture: a crop places the img absolutely, so it needs a clipped, positioned box.
    <span className="uw-ins__avatar uw-ins__avatar--frame">
      <img src={avatarUrl} alt="" style={avatarStyle} />
    </span>
  ) : (
    <span className="uw-ins__avatar uw-ins__avatar--empty" aria-hidden="true">
      <User size="1rem" />
    </span>
  );

  return (
    <>
      {character ? (
        <section className="uw-ins__section">
          <h3 className="uw-ins__h">{localize("First message")}</h3>
          {greeting ? (
            <>
              <div className="uw-ins__msg">
                {portrait}
                <div className="uw-ins__bubble">
                  <b className="uw-ins__speaker">{shownName}</b>
                  <div className="uw-ins__prose">
                    {renderMarkdownBlocks(greeting.text + (greeting.cut ? "…" : ""), undefined, "uw-greeting")}
                  </div>
                </div>
              </div>
              {greetings.length > 1 ? (
                <div className="uw-ins__pager">
                  <button
                    type="button"
                    className="uw-ins__icon"
                    disabled={shownGreeting === 0}
                    onClick={() => setGreetingIndex(shownGreeting - 1)}
                    aria-label={localize("Previous greeting")}
                  >
                    <ChevronLeft size="0.875rem" />
                  </button>
                  <span>
                    {shownGreeting + 1} / {greetings.length}
                  </span>
                  <button
                    type="button"
                    className="uw-ins__icon"
                    disabled={shownGreeting >= greetings.length - 1}
                    onClick={() => setGreetingIndex(shownGreeting + 1)}
                    aria-label={localize("Next greeting")}
                  >
                    <ChevronRight size="0.875rem" />
                  </button>
                </div>
              ) : null}
            </>
          ) : (
            <p className="uw-ins__muted">{localize("No greeting yet.")}</p>
          )}
        </section>
      ) : (
        <section className="uw-ins__hero">
          {portrait}
          <b>{shownName}</b>
        </section>
      )}
      {fields.map(([label, value]) => {
        const resolved = resolve(value);
        if (!resolved) return null;
        return (
          <section key={label} className="uw-ins__section">
            <h3 className="uw-ins__h">{localize(label)}</h3>
            <div className="uw-ins__prose uw-ins__prose--clamp">
              {renderMarkdownBlocks(resolved.text + (resolved.cut ? "…" : ""), undefined, `uw-${label}`)}
            </div>
          </section>
        );
      })}
      {ownerId ? <ChatsWith kind={kind} ownerId={ownerId} /> : null}
    </>
  );
}

function ChatsWith({ kind, ownerId }: { kind: "character" | "persona"; ownerId: string }) {
  const localize = useLocalizedUiText();
  const { data: chats } = useChats();
  const recent = useMemo(
    () =>
      (chats ?? [])
        .filter((chat) => (kind === "character" ? chat.characterIds?.includes(ownerId) : chat.personaId === ownerId))
        .sort((a, b) => (b.lastMessageAt ?? b.updatedAt).localeCompare(a.lastMessageAt ?? a.updatedAt))
        .slice(0, 5),
    [chats, kind, ownerId],
  );
  if (!recent.length) return null;
  return (
    <section className="uw-ins__section">
      <h3 className="uw-ins__h">
        {localize(kind === "character" ? "Chats with this character" : "Chats with this persona")}
      </h3>
      <ul className="uw-ins__rows">
        {recent.map((chat) => (
          <li key={chat.id} className="uw-ins__row">
            <span className="uw-ins__name">{chat.name}</span>
            <button
              type="button"
              className="uw-ins__link"
              onClick={() => openInSplit({ kind: "chat", id: chat.id })}
              title={localize("Open beside")}
            >
              <Columns2 size="0.75rem" aria-hidden="true" />
              {localize("Open beside")}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

// ── Tokens ──

/** The card's token budget, field by field: the Inspector's Tokens tab, and the editor header's total on every size. */
export function CardTokenBreakdown({ kind, data }: Pick<CardInspectorProps, "kind" | "data">) {
  const localize = useLocalizedUiText();
  const rows: CardTokenRow[] = useMemo(
    () => (kind === "character" ? characterTokenRows(data) : personaTokenRows(data)),
    [kind, data],
  );
  const largest = kind === "character" ? largestGreetingTokens(data) : 0;
  const total = cardTokenTotal(rows, largest);
  const barTotal = rows.reduce((sum, entry) => sum + entry.tokens, 0) || 1;
  // What a token is, under the figure: the total alone never said why it matters (panel 7 p1-13).
  const whatTokensAre = <p className="uw-ins__muted">{localize("Tokens are how the AI measures text; a word is one or two. The more a card has, the less room is left for the chat, and the more each reply can cost.")}</p>;
  if (!rows.length)
    return (
      <>
        <p className="uw-ins__muted">{localize("This card has no text yet.")}</p>
        {whatTokensAre}
      </>
    );
  return (
    <section className="uw-ins__section">
      <h3 className="uw-ins__h">
        {localize("Token budget")} · ~{total.toLocaleString()}
      </h3>
      <div className="uw-ins__bar" aria-hidden="true">
        {rows.map((entry, index) => (
          <i key={entry.id} style={{ width: `${(entry.tokens / barTotal) * 100}%` }} data-uw-shade={index % 6} />
        ))}
      </div>
      <ul className="uw-ins__rows">
        {rows.map((entry, index) => (
          <li key={entry.id} className="uw-ins__row">
            <i className="uw-ins__dot" data-uw-shade={index % 6} aria-hidden="true" />
            <span className="uw-ins__name">
              {localize(entry.label)}
              {entry.count && entry.count > 1 ? <> ({entry.count})</> : null}
            </span>
            <span className="uw-ins__num">~{entry.tokens.toLocaleString()}</span>
          </li>
        ))}
      </ul>
      <p className="uw-ins__muted">
        {kind === "character"
          ? localize("A chat starts with one greeting, so the total counts the longest one.")
          : localize("Estimated tokens, the same estimate as under each field.")}
      </p>
      {whatTokensAre}
    </section>
  );
}

// ── Lorebooks ──

function linkedTo(lorebook: Lorebook, kind: "character" | "persona", ownerId: string) {
  return kind === "character"
    ? lorebook.characterIds?.includes(ownerId) || lorebook.characterId === ownerId
    : lorebook.personaIds?.includes(ownerId) || lorebook.personaId === ownerId;
}

function LorebooksTab({ kind, ownerId, data, onJump }: CardInspectorProps) {
  const localize = useLocalizedUiText();
  const { data: lorebooks } = useLorebooks(undefined, { includeHidden: true });
  const openLorebookDetail = useUIStore((s) => s.openLorebookDetail);
  const linked = useMemo(
    () => (ownerId ? ((lorebooks ?? []) as Lorebook[]).filter((book) => linkedTo(book, kind, ownerId)) : []),
    [lorebooks, kind, ownerId],
  );
  const book = data.character_book as { entries?: unknown[] } | null | undefined;
  const embeddedEntries = kind === "character" && Array.isArray(book?.entries) ? book.entries.length : 0;
  return (
    <section className="uw-ins__section">
      <h3 className="uw-ins__h">{localize("Linked lorebooks")}</h3>
      {linked.length ? (
        <ul className="uw-ins__rows">
          {linked.map((lorebook) => (
            <li key={lorebook.id} className="uw-ins__row">
              <BookOpen size="0.875rem" className="uw-ins__glyph" aria-hidden="true" />
              <span className="uw-ins__name">{lorebook.name}</span>
              <span className="uw-ins__num">
                {localize("Entries")}: {lorebook.entryCount ?? 0}
              </span>
              <button type="button" className="uw-ins__link" onClick={() => openLorebookDetail(lorebook.id)}>
                <ExternalLink size="0.75rem" aria-hidden="true" />
                {localize("Open")}
              </button>
              <button
                type="button"
                className="uw-ins__link"
                onClick={() => openInSplit({ kind: "lorebook", id: lorebook.id })}
              >
                <Columns2 size="0.75rem" aria-hidden="true" />
                {localize("Open beside")}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="uw-ins__muted">{localize("No lorebooks are linked to this card.")}</p>
      )}
      {embeddedEntries > 0 ? (
        <p className="uw-ins__muted">
          {localize("Embedded lorebook entries")}: {embeddedEntries}
        </p>
      ) : null}
      <button type="button" className="uw-ins__link uw-ins__link--block" onClick={() => onJump("lorebook")}>
        {localize("Manage lorebooks")}
      </button>
    </section>
  );
}
