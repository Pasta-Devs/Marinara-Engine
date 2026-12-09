// Slice 74 / 87: what Professor Mari changed, as a card under her answer. Built only from the record on her
// message (`mariWorkspaceActionResults`), so it reads the same live, after Undo and after a reload: face and
// name, what changed in words, the changed fields (folded: one key field; opened: every field), her reason,
// and Undo while the undo copy lasts. No Keep: an applied change is already saved, and Undo is the way back.

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useTranslation as useUiTranslation } from "react-i18next";
import { AlertTriangle, Check, ChevronDown, ExternalLink, Undo2 } from "lucide-react";
import {
  MARI_RECEIPT_LIMITS,
  mariReceiptReviewIds,
  mariReceiptState,
  type MariChangeExcerpt,
  type MariReceiptState,
  type MariWorkspaceActionResult,
  type MariWorkspacePendingApproval,
} from "@marinara-engine/shared";

import { diffWordRuns, type DiffSegment } from "../../lib/word-diff";
import { fieldLabel } from "../../lib/mari-edit-diff";
import { cn } from "../../lib/utils";
import { useUIStore } from "../../stores/ui.store";

type Localize = (key: string, options?: Record<string, unknown>) => string;

/** The turn's Undo wiring. Absent where the transcript cannot answer reviews. */
export interface MariReceiptControls {
  /** Reviews of this chat still waiting for Undo, by id. */
  pending: ReadonlyMap<string, MariWorkspacePendingApproval>;
  /** Reviews answered in this session before the message caught up. */
  answered: ReadonlyMap<string, "kept" | "undone">;
  busy: boolean;
  /** The omnibar just jumped to this review. */
  isHighlighted?: (reviewId: string) => boolean;
  onAnswer: (approvals: MariWorkspacePendingApproval[], keep: boolean) => void;
  /** The raw command and row counts behind "Technical details". */
  renderRaw?: (approval: MariWorkspacePendingApproval) => ReactNode;
  /** Try again on a change that did not save: sends "try again" in her chat. */
  onRetry?: () => void;
  /** A failed change a later message saved after all (a retry, maybe with another model): no Try again. */
  isSuperseded?: (result: MariWorkspaceActionResult) => boolean;
}

/**
 * The failed records a later message saved after all: same kind of record and the same id (or, for a new one,
 * the same name). Their card then says so and drops Try again (panel 7 p10-08). `turns` is in chat order.
 */
/** A failed record's identity across re-reads of its message (each read makes new objects). */
export function mariFailureKey(result: MariWorkspaceActionResult): string {
  return [result.resource.kind, result.resource.id, result.resource.label ?? "", result.error ?? ""].join("\u0000");
}

export function supersededMariFailures(
  turns: ReadonlyArray<readonly MariWorkspaceActionResult[]>,
): ReadonlySet<string> {
  const name = (result: MariWorkspaceActionResult) => result.resource.label?.trim().toLocaleLowerCase() ?? "";
  const same = (failed: MariWorkspaceActionResult, saved: MariWorkspaceActionResult) =>
    failed.resource.kind === saved.resource.kind &&
    ((failed.resource.id !== "new" && failed.resource.id === saved.resource.id) ||
      (name(failed) !== "" && name(failed) === name(saved)));
  const superseded = new Set<string>();
  turns.forEach((results, index) => {
    for (const failed of results) {
      if (failed.status !== "failed") continue;
      const later = turns.slice(index + 1).some((turn) =>
        turn.some((saved) => saved.status !== "failed" && saved.outcome !== "undone" && same(failed, saved)),
      );
      if (later) superseded.add(mariFailureKey(failed));
    }
  });
  return superseded;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** "parameters.maxTokens" reads as "Parameters · Max tokens"; a deeper path keeps every segment. */
function label(field: string) {
  return field
    .split(".")
    .map((part) => fieldLabel(part))
    .join(" · ");
}

function words(text: string) {
  return text.split(/\s+/u).filter(Boolean);
}

/** The share of old words still in the new text, as whole words. Most kept is an edit, else a rewrite. */
function keptShare(before: string, after: string) {
  const now = new Set(words(after));
  const old = words(before);
  return old.length ? old.filter((word) => now.has(word)).length / old.length : 0;
}

// An old message saved every column a row write touched, ids and timestamps too; they say nothing.
const OLD_NOISE = /^(?:id|.+Id|.+_id|(?:created|updated)(?:At|_at)|embedding)$/u;
const oldFields = (result: MariWorkspaceActionResult) => result.changedFields.filter((field) => !OLD_NOISE.test(field));

/**
 * A lorebook's list of entries (its items), not a tag or greeting list. A plain list's items carry only a name
 * (older records kept them for tags too), so an entry list is one named "entries" or whose items have keys or
 * text (panel 7 p10-08: "14 fields · 5 entries" counted five tags).
 */
const isEntryList = (change: MariChangeExcerpt): change is Extract<MariChangeExcerpt, { kind: "list" }> =>
  change.kind === "list" &&
  change.items !== undefined &&
  (change.field.split(".").at(-1) === "entries" ||
    change.items.some((item) => (item.keys?.length ?? 0) > 0 || item.text !== undefined));

/** "New character · 13 fields", or "Changed description, personality, scenario and 6 more". */
export function receiptSummary(result: MariWorkspaceActionResult, t: Localize, lang: string): string {
  const list = (items: string[]) => new Intl.ListFormat(lang, { type: "conjunction" }).format(items);
  if (!result.changes) {
    const fields = oldFields(result).map((field) => label(field).toLocaleLowerCase(lang));
    return fields.length > 3
      ? t("ui.chat.marichangereceipt.oldFieldsMore", { fields: list(fields.slice(0, 3)), count: fields.length - 3 })
      : t("ui.chat.homeprofessormarichat.changedFields", { fields: list(fields) });
  }
  const count = result.changes.length + (result.moreChanges ?? 0);
  if (result.status === "created") {
    const thing = t(`ui.chat.marichangereceipt.kind.${result.resource.kind}`);
    // A lorebook's entries count apart from its fields: "New lorebook · 3 fields · 3 entries".
    const entries = result.changes.filter(isEntryList);
    const entryCount = entries.reduce((total, { count: n }) => total + n.added + n.edited + n.removed, 0);
    const fieldCount = receiptFieldCount(result);
    return [
      t("ui.chat.marichangereceipt.newRecord", { thing }),
      t("ui.chat.marichangereceipt.fieldCount", { count: fieldCount }),
      ...(entryCount > 0 ? [t("ui.chat.marichangereceipt.entryCount", { count: entryCount })] : []),
    ].join(" · ");
  }
  // A nested setting names its parent once: "Parameters" for max tokens and temperature together.
  // A whole nested object names the thing itself ("onboarding"), not the container it sits in.
  const part = (change: MariChangeExcerpt) => {
    const segments = change.field.split(".");
    return change.kind === "nested" ? segments.at(-1)! : segments[0]!;
  };
  const parts = [...new Set(result.changes.map(part))];
  // A change the card cannot name (a list that only re-ordered) still says how many changed.
  if (parts.length === 0) return t("ui.chat.marichangereceipt.labelMany", { count: Math.max(count, 1) });
  const shown = parts.slice(0, 3).map((field) => fieldLabel(field).toLocaleLowerCase(lang));
  return count > shown.length
    ? t("ui.chat.marichangereceipt.changedMore", { fields: shown.join(", "), count: count - shown.length })
    : t("ui.chat.marichangereceipt.changed", { fields: list(shown) });
}

/**
 * How many fields a receipt names, for its head and its "Show all N fields" alike (QC panel 6 p11-02): a new
 * record's entry lists count as entries, not fields.
 */
export function receiptFieldCount(result: MariWorkspaceActionResult): number {
  const changes = result.changes ?? [];
  const entryLists = result.status === "created" ? changes.filter(isEntryList).length : 0;
  return changes.length - entryLists + (result.moreChanges ?? 0);
}

/** "Undo until 19:05" when it ends today, "Undo until tomorrow, 19:05" next day, nothing while it is more than a day away. */
export function undoLabel(iso: string | undefined, t: Localize, lang: string): string | null {
  const until = iso ? Date.parse(iso) : NaN;
  const now = Date.now();
  if (!Number.isFinite(until) || until <= now || until - now >= DAY_MS) return null;
  const time = new Intl.DateTimeFormat(lang, { hour: "numeric", minute: "2-digit" }).format(until);
  const sameDay = new Date(until).toDateString() === new Date(now).toDateString();
  return t(sameDay ? "ui.chat.marichangereceipt.undoUntilToday" : "ui.chat.marichangereceipt.undoUntilTomorrow", {
    time,
  });
}

/** Field label over a box. Box text: old words struck, new words marked; both marks, not colour only. */
export function Field({ label: name, children, folded }: { label: string; children: ReactNode; folded?: boolean }) {
  return (
    <div className={cn("mari-receipt__field", folded && "mari-receipt__field--folded")}>
      <span className="mari-receipt__label">{name}</span>
      {children}
    </div>
  );
}

export function TextBody({ change }: { change: Extract<MariChangeExcerpt, { kind: "text" }> }) {
  if (!change.before || !change.after) {
    return (
      <div className={cn("mari-receipt__box", !change.after && "mari-receipt__box--old")}>
        {change.after || change.before}
      </div>
    );
  }
  if (keptShare(change.before, change.after) >= 0.4) {
    return (
      <div className="mari-receipt__box">
        {diffWordRuns(change.before, change.after).map((part, index) =>
          part.type === "removed" ? (
            <del key={index}>{part.value}</del>
          ) : part.type === "added" ? (
            <ins key={index}>{part.value}</ins>
          ) : (
            <span key={index}>{part.value}</span>
          ),
        )}
      </div>
    );
  }
  // A rewrite: the old text struck in its own quiet box, the new text in a marked box under it.
  return (
    <>
      <div className="mari-receipt__box mari-receipt__box--old">
        <del>{change.before}</del>
      </div>
      <div className="mari-receipt__box mari-receipt__box--new">
        <ins>{change.after}</ins>
      </div>
    </>
  );
}

/** An excerpt cut around the change starts or ends with "…". */
const clipped = (...texts: string[]) => texts.some((text) => text.startsWith("…") || text.endsWith("…"));

// A kept stretch longer than this folds to its first and last few words in the "Changes" view.
const GAP_FOLD_WORDS = 40;
const GAP_CONTEXT_WORDS = 12;
/** Below this many characters (both sides) a text change is short enough to read whole: no view switch. */
const LONG_TEXT_CHARS = 700;

type Piece = { type: DiffSegment["type"]; value: string } | { type: "gap"; id: number; words: number; value: string };

/**
 * The word diff as pieces, each long kept stretch split into its first words, a fold, and its last words.
 * The text's own start and end keep only the words next to the change.
 */
function foldPieces(segments: readonly DiffSegment[]): Piece[] {
  const out: Piece[] = [];
  segments.forEach((segment, index) => {
    if (segment.type !== "equal") return void out.push(segment);
    const tokens = segment.value.match(/\s+|\S+/gu) ?? [];
    const wordAt: number[] = [];
    tokens.forEach((token, at) => {
      if (/\S/u.test(token)) wordAt.push(at);
    });
    const first = index === 0;
    const last = index === segments.length - 1;
    const keepHead = first ? 0 : GAP_CONTEXT_WORDS;
    const keepTail = last ? 0 : GAP_CONTEXT_WORDS;
    if (wordAt.length <= GAP_FOLD_WORDS || wordAt.length - keepHead - keepTail < 8) {
      return void out.push(segment);
    }
    const foldFrom = keepHead ? wordAt[keepHead]! : 0;
    const foldTo = keepTail ? wordAt[wordAt.length - keepTail]! : tokens.length;
    const head = tokens.slice(0, foldFrom).join("");
    const middle = tokens.slice(foldFrom, foldTo).join("");
    const tail = tokens.slice(foldTo).join("");
    if (head) out.push({ type: "equal", value: head });
    out.push({ type: "gap", id: index, words: wordAt.length - keepHead - keepTail, value: middle });
    if (tail) out.push({ type: "equal", value: tail });
  });
  return out;
}

function DiffRuns({
  pieces,
  open,
  onOpen,
}: {
  pieces: readonly Piece[];
  open?: ReadonlySet<number>;
  onOpen?: (id: number) => void;
}) {
  const { t } = useUiTranslation();
  return (
    <>
      {pieces.map((piece, index) =>
        piece.type === "removed" ? (
          <del key={index}>{piece.value}</del>
        ) : piece.type === "added" ? (
          <ins key={index}>{piece.value}</ins>
        ) : piece.type === "gap" ? (
          open?.has(piece.id) ? (
            <span key={index}>{piece.value}</span>
          ) : (
            <button
              key={index}
              type="button"
              className="mari-receipt__gap"
              onClick={() => onOpen?.(piece.id)}
              disabled={!onOpen}
            >
              {t("ui.chat.marichangereceipt.unchangedWords", { count: piece.words })}
            </button>
          )
        ) : (
          <span key={index}>{piece.value}</span>
        ),
      )}
    </>
  );
}

/**
 * Slice 74 follow-up: a text change you can read in full. "Changes" is the word diff with long unchanged
 * stretches folded to their edges (a fold opens in place); "Full text" is the whole text, as one marked diff
 * for an edit or the old text struck over the new text for a rewrite. Folded on the card it is the
 * same view, clamped to a few lines, so the first lines show the first change, not the field's start.
 */
export function TextChange({
  before,
  after,
  folded,
  partial,
}: {
  before: string;
  after: string;
  folded?: boolean;
  /** Only the part around the change was kept (an older message, or a very long field). */
  partial?: boolean;
}) {
  const { t } = useUiTranslation();
  const edit = keptShare(before, after) >= 0.4;
  const segments = useMemo(() => diffWordRuns(before, after), [before, after]);
  const pieces = useMemo(() => foldPieces(segments), [segments]);
  const folds = pieces.some((piece) => piece.type === "gap");
  const long = folds || before.length + after.length > LONG_TEXT_CHARS;
  const [view, setView] = useState<"changes" | "full">(edit ? "changes" : "full");
  const [openGaps, setOpenGaps] = useState<ReadonlySet<number>>(() => new Set());
  const shown = folded ? (edit ? "changes" : "full") : long ? view : "full";
  const body =
    shown === "changes" ? (
      <div className="mari-receipt__box" data-view="changes">
        <DiffRuns
          pieces={pieces}
          open={openGaps}
          onOpen={folded ? undefined : (id) => setOpenGaps((current) => new Set(current).add(id))}
        />
      </div>
    ) : edit ? (
      <div className="mari-receipt__box" data-view="full">
        <DiffRuns pieces={segments} />
      </div>
    ) : (
      <>
        <div className="mari-receipt__box mari-receipt__box--old">
          <del>{before}</del>
        </div>
        <div className="mari-receipt__box mari-receipt__box--new">
          <ins>{after}</ins>
        </div>
      </>
    );
  if (folded || !long) {
    return (
      <>
        {body}
        {partial && !folded ? (
          <span className="mari-receipt__muted">{t("ui.chat.marichangereceipt.partialText")}</span>
        ) : null}
      </>
    );
  }
  return (
    <>
      <div className="mari-receipt__views" role="group" aria-label={t("ui.chat.marichangereceipt.viewLabel")}>
        {(["changes", "full"] as const).map((option) => (
          <button
            key={option}
            type="button"
            className="mari-receipt__view"
            aria-pressed={view === option}
            onClick={() => setView(option)}
          >
            {t(option === "changes" ? "ui.chat.marichangereceipt.viewChanges" : "ui.chat.marichangereceipt.viewFull")}
          </button>
        ))}
      </div>
      {body}
      {partial ? <span className="mari-receipt__muted">{t("ui.chat.marichangereceipt.partialText")}</span> : null}
    </>
  );
}

function ListBody({ change, folded }: { change: Extract<MariChangeExcerpt, { kind: "list" }>; folded?: boolean }) {
  const { t } = useUiTranslation();
  const hidden =
    change.count.added +
    change.count.edited +
    change.count.removed -
    (change.added.length + change.edited.length + change.removed.length);
  if (change.items?.length) {
    // The entries drawn are the items: everything else counts as "+N more", so the head's entry count adds up.
    const hiddenItems = change.count.added + change.count.edited + change.count.removed - change.items.length;
    return (
      <div className="mari-receipt__entries">
        {change.items.map((item) => (
          <div key={item.name} className="mari-receipt__entry">
            <span className="mari-receipt__entry-name">
              {item.name}
              {change.added.includes(item.name) ? (
                <span className="mari-new-badge">{t("ui.chat.mariediteasyviewer.actionNew")}</span>
              ) : null}
            </span>
            {item.keys?.length ? (
              <span className="mari-receipt__chips">
                {item.keys.map((key) => (
                  <span key={key} className="mari-receipt__chip">
                    {key}
                  </span>
                ))}
              </span>
            ) : null}
            {!folded && item.before !== undefined && (item.text || item.before) ? (
              <div className="mari-receipt__entry-diff">
                <TextChange
                  before={item.before}
                  after={item.text ?? ""}
                  partial={!item.full && clipped(item.before, item.text ?? "")}
                />
              </div>
            ) : item.text ? (
              <>
                <span className="mari-receipt__entry-text">{item.text}</span>
                {!folded && !item.full && clipped(item.text) ? (
                  <span className="mari-receipt__muted">{t("ui.chat.marichangereceipt.partialText")}</span>
                ) : null}
              </>
            ) : null}
          </div>
        ))}
        {hiddenItems > 0 ? (
          <span className="mari-receipt__muted">{t("ui.chat.marichangereceipt.more", { count: hiddenItems })}</span>
        ) : null}
      </div>
    );
  }
  return (
    <div className="mari-receipt__chips">
      {change.added.map((name) => (
        <span key={`+${name}`} className="mari-receipt__chip mari-receipt__chip--ins">
          {name}
        </span>
      ))}
      {change.edited.map((name) => (
        <span key={`~${name}`} className="mari-receipt__chip">
          {name}
        </span>
      ))}
      {change.removed.map((name) => (
        <span key={`-${name}`} className="mari-receipt__chip mari-receipt__chip--del">
          {name}
        </span>
      ))}
      {hidden > 0 ? (
        <span className="mari-receipt__muted">{t("ui.chat.marichangereceipt.more", { count: hidden })}</span>
      ) : null}
    </div>
  );
}

/**
 * A nested object the card cannot draw in full. Interactive onboarding says what it is the player's
 * way ("On · 5 persona questions"); any other nested object lists the keys that changed.
 */
function NestedBody({ change }: { change: Extract<MariChangeExcerpt, { kind: "nested" }> }) {
  const { t } = useUiTranslation();
  const onboarding = change.onboarding;
  // Both question counts always show, zero included: "On · 0 persona questions" says the onboarding is
  // empty, which omitting them would hide.
  const facts = onboarding
    ? [
        t(onboarding.enabled ? "ui.chat.marichangereceipt.onboardingOn" : "ui.chat.marichangereceipt.onboardingOff"),
        t("ui.chat.marichangereceipt.onboardingPersonaQuestions", { count: onboarding.personaQuestions }),
        t("ui.chat.marichangereceipt.onboardingCharacterQuestions", { count: onboarding.characterQuestions }),
      ]
    : [];
  // The receipt keeps every changed key so merges stay exact; the card shows the first few and counts the rest.
  const shownKeys = change.keys.slice(0, MARI_RECEIPT_LIMITS.nestedKeys);
  const hidden = Math.max(0, change.count - shownKeys.length);
  // The onboarding question arrays are the player's "persona questions" and "character questions".
  const keyLabel = (key: string) => {
    if (!onboarding) return label(key);
    if (key === "variables") return t("ui.chat.marichangereceipt.onboardingPersonaQuestionsLabel");
    if (key === "cardVariables") return t("ui.chat.marichangereceipt.onboardingCharacterQuestionsLabel");
    return label(key);
  };
  return (
    <div className="mari-receipt__entries">
      {facts.length ? <span className="mari-receipt__entry-text">{facts.join(" · ")}</span> : null}
      <div className="mari-receipt__chips">
        {shownKeys.map((key) => (
          <span key={key} className="mari-receipt__chip">
            {keyLabel(key)}
          </span>
        ))}
        {hidden > 0 ? (
          <span className="mari-receipt__muted">{t("ui.chat.marichangereceipt.more", { count: hidden })}</span>
        ) : null}
      </div>
    </div>
  );
}

/** One changed field. A created record's switches are grouped by the caller, not shown here. */
function FieldView({ change, folded }: { change: MariChangeExcerpt; folded?: boolean }) {
  const { t } = useUiTranslation();
  const name = label(change.field);
  if (change.kind === "list") {
    return (
      <Field label={name} folded={folded}>
        <ListBody change={change} folded={folded} />
      </Field>
    );
  }
  if (change.kind === "nested") {
    return (
      <Field label={name} folded={folded}>
        <NestedBody change={change} />
      </Field>
    );
  }
  if (change.kind === "value") {
    return (
      <Field label={name} folded={folded}>
        <div className="mari-receipt__value">
          {change.before ? <del>{change.before}</del> : null}
          {change.before && change.after ? (
            <span className="mari-receipt__arrow" aria-hidden="true">
              →
            </span>
          ) : null}
          {change.after ? <ins>{change.after}</ins> : null}
        </div>
      </Field>
    );
  }
  return (
    <Field label={name} folded={folded}>
      {change.before && change.after ? (
        <TextChange
          before={change.before}
          after={change.after}
          folded={folded}
          partial={!change.full && clipped(change.before, change.after)}
        />
      ) : (
        <>
          <TextBody change={change} />
          {!folded && !change.full && clipped(change.before, change.after) ? (
            <span className="mari-receipt__muted">{t("ui.chat.marichangereceipt.partialText")}</span>
          ) : null}
        </>
      )}
    </Field>
  );
}

/** Whether a folded card hides anything of its one field: long or multi-line text, a list's entries. */
function foldHides(change: MariChangeExcerpt | undefined): boolean {
  if (!change) return false;
  if (change.kind === "value") return false;
  if (change.kind === "text")
    return change.before.length + change.after.length > 160 || /\n/u.test(change.before + change.after);
  return true;
}

/** Opened: every changed field. A created record's switches and numbers go to one Settings field of chips. */
function Fields({ result }: { result: MariWorkspaceActionResult }) {
  const { t } = useUiTranslation();
  if (!result.changes) {
    return (
      <>
        <p className="mari-receipt__muted">{t("ui.chat.marichangereceipt.oldNote")}</p>
        <div className="mari-receipt__chips">
          {oldFields(result).map((field) => (
            <span key={field} className="mari-receipt__chip">
              {label(field)}
            </span>
          ))}
        </div>
      </>
    );
  }
  const created = result.status === "created";
  const settings = created
    ? result.changes.filter(
        (change): change is Extract<MariChangeExcerpt, { kind: "value" }> => change.kind === "value",
      )
    : [];
  return (
    <>
      {result.changes
        .filter((change) => !created || change.kind !== "value")
        .map((change) => (
          <FieldView key={`${change.kind}:${change.field}`} change={change} />
        ))}
      {settings.length ? (
        <Field label={t("ui.chat.marichangereceipt.settings")}>
          <span className="mari-receipt__chips">
            {settings.map((change) => (
              <span key={change.field} className="mari-receipt__chip">
                {label(change.field)} {change.after}
              </span>
            ))}
          </span>
        </Field>
      ) : null}
      {result.moreChanges ? (
        <p className="mari-receipt__muted">
          {t("ui.chat.marichangereceipt.moreFields", { count: result.moreChanges })}
        </p>
      ) : null}
    </>
  );
}

/** Folded: one key field - a lorebook's entries, else the first rewritten text, else the first field. */
function keyChange(result: MariWorkspaceActionResult): MariChangeExcerpt | undefined {
  const changes = result.changes ?? [];
  return (
    changes.find(
      (change) => change.kind === "list" && !!change.items?.some((item) => item.keys?.length || item.text),
    ) ??
    changes.find((change) => change.kind === "text" && !!change.before && !!change.after) ??
    changes.find((change) => change.kind === "text" && change.field !== "name" && change.field !== "title") ??
    changes.find((change) => change.kind === "text") ??
    changes[0]
  );
}

function StateMark({ state }: { state: MariReceiptState }) {
  const { t } = useUiTranslation();
  if (state === "old") return null;
  if (state === "undone") {
    return (
      <span className="mari-receipt__state" data-tone="muted">
        <Undo2 aria-hidden="true" />
        {t("ui.chat.mariappliededit.undone")}
      </span>
    );
  }
  return (
    <span className="mari-receipt__state" data-tone="ok">
      <Check aria-hidden="true" />
      {t("ui.chat.marichangereceipt.applied")}
    </span>
  );
}

/** "Created 3 characters" when every record is new and of one kind; "Changed 3 things" otherwise. */
function groupLabel(results: readonly MariWorkspaceActionResult[], t: Localize) {
  const kinds = new Set(results.map((result) => result.resource.kind));
  if (results.every((result) => result.status === "created") && kinds.size === 1) {
    const kind = [...kinds][0]!;
    return t("ui.chat.marichangereceipt.createdMany", {
      count: results.length,
      things: t(`ui.chat.marichangereceipt.kindPlural.${kind}`, { count: results.length }),
    });
  }
  return t("ui.chat.marichangereceipt.labelMany", { count: results.length });
}

/** A change that did not save: "Not saved", her error in plain words, and Try again. */
function FailedReceipt({
  result,
  faceOf,
  name,
  busy,
  onRetry,
  superseded = false,
}: {
  result: MariWorkspaceActionResult;
  faceOf: (result: MariWorkspaceActionResult) => ReactNode;
  name: string;
  busy: boolean;
  onRetry?: () => void;
  /** A later message saved it: the card folds to one line, with no error and no Try again. */
  superseded?: boolean;
}) {
  const { t } = useUiTranslation();
  // A record that was never found has no name: the server summary ("Not saved character.") is no title.
  const title =
    name && name !== result.summary
      ? name
      : t("ui.chat.marichangereceipt.failedTitle", {
          thing: t(`ui.chat.marichangereceipt.kind.${result.resource.kind}`),
        });
  return (
    <section
      className="mari-list mari-receipt"
      data-state={superseded ? "superseded" : "failed"}
      aria-label={t(
        superseded ? "ui.chat.marichangereceipt.supersededLabel" : "ui.chat.marichangereceipt.failedLabel",
        { name: title },
      )}
    >
      <div className="mari-receipt__head">
        <span className="mari-receipt__face">{faceOf(result)}</span>
        <span className="mari-receipt__text">
          <span className="mari-receipt__name">
            <span>{title}</span>
          </span>
        </span>
      </div>
      {superseded ? null : (
        <p className="mari-receipt__error">
          <AlertTriangle aria-hidden="true" />
          <span>{result.error}</span>
        </p>
      )}
      <div className="mari-receipt__foot">
        <span className="mari-receipt__actions">
          {superseded ? (
            <span className="mari-receipt__state" data-tone="muted" title={result.error}>
              <Check aria-hidden="true" />
              {t("ui.chat.marichangereceipt.savedLater")}
            </span>
          ) : (
            <span className="mari-receipt__state" data-tone="bad">
              <AlertTriangle aria-hidden="true" />
              {t("ui.chat.marichangereceipt.notSaved")}
            </span>
          )}
          {onRetry && !superseded ? (
            <button type="button" className="mari-btn" disabled={busy} onClick={onRetry}>
              {t("ui.chat.marichangereceipt.tryAgain")}
            </button>
          ) : null}
        </span>
      </div>
    </section>
  );
}

export function MariChangeReceipt({
  results,
  faceOf,
  nameOf,
  fallbackWhy,
  controls,
  onOpen,
}: {
  results: readonly MariWorkspaceActionResult[];
  faceOf: (result: MariWorkspaceActionResult) => ReactNode;
  /** The record's current name (it may have been renamed since). */
  nameOf: (result: MariWorkspaceActionResult) => string;
  /** Her answer's first "Why" point, used when a change carries no reason. */
  fallbackWhy?: string;
  controls?: MariReceiptControls;
  onOpen: (result: MariWorkspaceActionResult) => void;
}) {
  // The editor showing this item already: no "Open" for it (QC panel 6, p3-13: the phone sheet offered "Open Pip
  // Harrow" in Pip's own editor).
  const editing = {
    character: useUIStore((state) => state.characterDetailId),
    persona: useUIStore((state) => state.personaDetailId),
    lorebook: useUIStore((state) => state.lorebookDetailId),
    preset: useUIStore((state) => state.presetDetailId),
    agent: useUIStore((state) => state.agentDetailId),
  };
  const openHere = (result: MariWorkspaceActionResult) => editing[result.resource.kind] === result.resource.id;
  const { t, i18n } = useUiTranslation();
  const lang = i18n.resolvedLanguage ?? "en";
  const [openRecords, setOpenRecords] = useState<ReadonlySet<number>>(() => new Set());
  const [dragX, setDragX] = useState(0);
  const drag = useRef<{ id: number; x: number; y: number; moved: boolean } | null>(null);
  const swiped = useRef(false);
  const pendingIds = new Set(controls?.pending.keys() ?? []);
  const states = results.map((result) => mariReceiptState(result, pendingIds, controls?.answered));
  const ids = results.flatMap(mariReceiptReviewIds);
  const pending = ids.flatMap((id) => {
    const approval = controls?.pending.get(id);
    return approval ? [approval] : [];
  });
  // A "kept" answer is an applied change with its undo copy gone: it reads as applied, with no action.
  const state = states.includes("open")
    ? "open"
    : states.every((value) => value === states[0])
      ? states[0]!
      : states.includes("undone")
        ? "undone"
        : "kept";
  const multi = results.length > 1;
  const swipeable = state === "open" && !(controls?.busy ?? false);
  useEffect(() => {
    // The handlers detach while the card is closed or busy; drop any half-finished drag.
    if (swipeable) return;
    drag.current = null;
    setDragX(0);
  }, [swipeable]);
  if (!multi && results[0]!.status === "failed") {
    return (
      <FailedReceipt
        result={results[0]!}
        faceOf={faceOf}
        name={nameOf(results[0]!)}
        busy={controls?.busy ?? false}
        onRetry={controls?.onRetry}
        superseded={controls?.isSuperseded?.(results[0]!) ?? false}
      />
    );
  }
  const why = (multi ? results.find((result) => result.reason)?.reason : results[0]?.reason) ?? fallbackWhy;
  const undoUntil = results
    .map((result) => result.undoUntil)
    .filter(Boolean)
    .sort()[0];
  const deadline = state === "open" ? undoLabel(undoUntil, t, lang) : null;
  const busy = controls?.busy ?? false;
  const name = nameOf;
  const [firstId, ...otherIds] = pending.map((approval) => approval.id);
  const undoAll = (approvals = pending) =>
    // Undo newest first, so each restore finds the rows as the next-newer change left them.
    controls?.onAnswer(
      [...approvals].sort((a, b) => Date.parse(b.requestedAt) - Date.parse(a.requestedAt)),
      false,
    );
  // Mail-style swipe on an open card, beside the buttons: left closes Undo, right undoes.
  const swipe =
    state === "open" && !busy
      ? {
          onPointerDown: (event: React.PointerEvent<HTMLElement>) => {
            swiped.current = false;
            if (event.button === 0 && event.isPrimary && !drag.current?.moved)
              drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
          },
          onPointerMove: (event: React.PointerEvent<HTMLElement>) => {
            const start = drag.current;
            if (!start || start.id !== event.pointerId) return;
            if (event.buttons === 0) {
              // Released outside the card: disarm the swipe.
              drag.current = null;
              setDragX(0);
              return;
            }
            const dx = event.clientX - start.x;
            if (!start.moved) {
              if (Math.abs(dx) < 8) return;
              if (Math.abs(event.clientY - start.y) > Math.abs(dx)) {
                drag.current = null;
                return;
              }
              start.moved = true;
              event.currentTarget.setPointerCapture(event.pointerId);
            }
            setDragX(dx);
          },
          onPointerUp: (event: React.PointerEvent<HTMLElement>) => {
            const start = drag.current;
            if (!start || start.id !== event.pointerId) return;
            drag.current = null;
            if (!start.moved) {
              setDragX(0);
              return;
            }
            swiped.current = true;
            setDragX(0);
            const dx = event.clientX - start.x;
            if (Math.abs(dx) < event.currentTarget.offsetWidth / 3) return;
            if (dx < 0) controls?.onAnswer(pending, true);
            else undoAll(pending);
          },
          onPointerCancel: () => {
            drag.current = null;
            setDragX(0);
          },
          // A swipe that ends on a button must not also press it.
          onClickCapture: (event: React.MouseEvent) => {
            if (!swiped.current) return;
            swiped.current = false;
            event.preventDefault();
            event.stopPropagation();
          },
        }
      : undefined;
  const toggle = (index: number) =>
    setOpenRecords((current) => {
      const next = new Set(current);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });

  return (
    <section
      id={firstId ? `mari-workspace-review-${firstId}` : undefined}
      data-review-id={firstId}
      className={cn(
        "mari-list mari-receipt",
        ids.some((id) => controls?.isHighlighted?.(id)) && "mari-inline-review--jump",
      )}
      data-state={state}
      data-multi={multi || undefined}
      data-dragging={(swipe && dragX !== 0) || undefined}
      style={
        swipe && dragX
          ? { transform: `translateX(${dragX}px)`, opacity: Math.max(0.4, 1 - Math.abs(dragX) / 400) }
          : undefined
      }
      {...swipe}
      aria-label={
        multi
          ? t("ui.chat.marichangereceipt.labelMany", { count: results.length })
          : t("ui.chat.marichangereceipt.label", { name: name(results[0]!) })
      }
    >
      {/* The omnibar jumps to a review by id; a merged record answers for all of its reviews. */}
      {otherIds.map((id) => (
        <span key={id} id={`mari-workspace-review-${id}`} data-review-id={id} hidden />
      ))}
      {multi ? (
        <div className="mari-receipt__group">
          <span className="mari-receipt__faces">
            {results.slice(0, 3).map((result) => (
              <span key={`${result.resource.kind}:${result.resource.id}`}>{faceOf(result)}</span>
            ))}
          </span>
          <span>{groupLabel(results, t)}</span>
        </div>
      ) : null}
      {results.map((result, index) => {
        const open = openRecords.has(index);
        const changes = result.changes ?? [];
        const total = receiptFieldCount(result);
        const changeCount = changes.length + (result.moreChanges ?? 0);
        const recordPending = mariReceiptReviewIds(result).flatMap((id) => {
          const approval = controls?.pending.get(id);
          return approval ? [approval] : [];
        });
        const key = multi ? undefined : keyChange(result);
        return (
          <div key={`${result.resource.kind}:${result.resource.id}`} className="mari-receipt__record" data-open={open}>
            <div className="mari-receipt__head">
              <span className="mari-receipt__face">{faceOf(result)}</span>
              <span className="mari-receipt__text">
                <span className="mari-receipt__name">
                  <span>{name(result)}</span>
                  {result.status === "created" ? (
                    <span className="mari-new-badge">{t("ui.chat.mariediteasyviewer.actionNew")}</span>
                  ) : null}
                </span>
                <span className="mari-receipt__what">{receiptSummary(result, t, lang)}</span>
              </span>
              {openHere(result) ? null : (
                <button
                  type="button"
                  className="mari-receipt__open"
                  aria-label={t("ui.chat.marichangereceipt.open", { name: name(result) })}
                  title={t("ui.chat.marichangereceipt.open", { name: name(result) })}
                  onClick={() => onOpen(result)}
                >
                  <ExternalLink aria-hidden="true" />
                </button>
              )}
            </div>
            {!open && key ? (
              <div className="mari-receipt__folded">
                <FieldView change={key} folded />
              </div>
            ) : null}
            {open ? (
              <div className="mari-receipt__body">
                <Fields result={result} />
                {multi && result.reason && result.reason !== why ? (
                  <p className="mari-receipt__why">
                    <b>{t("ui.chat.homeprofessormarichat.why")}</b> {result.reason}
                  </p>
                ) : null}
                <div className="mari-receipt__links">
                  {openHere(result) ? null : (
                    <button type="button" className="mari-link" onClick={() => onOpen(result)}>
                      {t("ui.chat.marichangereceipt.open", { name: name(result) })}
                      <ExternalLink aria-hidden="true" />
                    </button>
                  )}
                  {multi && recordPending.length > 0 ? (
                    <button type="button" className="mari-link" disabled={busy} onClick={() => undoAll(recordPending)}>
                      <Undo2 aria-hidden="true" />
                      {t("ui.chat.marichangereceipt.undoOnly", { name: name(result) })}
                    </button>
                  ) : null}
                  {controls?.renderRaw && recordPending.length > 0 ? (
                    <details className="mari-receipt__details">
                      <summary className="mari-link">{t("ui.chat.mariapprovalcard.technicalDetails")}</summary>
                      {recordPending.map((approval) => (
                        <div key={approval.id}>{controls.renderRaw?.(approval)}</div>
                      ))}
                    </details>
                  ) : null}
                </div>
              </div>
            ) : null}
            {(multi ? changeCount > 0 : changeCount > 1 || foldHides(key)) ? (
              <button type="button" className="mari-receipt__more" aria-expanded={open} onClick={() => toggle(index)}>
                {open
                  ? t("ui.chat.marichangereceipt.showLess")
                  : total > 1
                    ? t("ui.chat.marichangereceipt.showAll", { count: total })
                    : t("ui.chat.marichangereceipt.showWhole")}
                <ChevronDown className="mari-receipt__chev" aria-hidden="true" />
              </button>
            ) : null}
          </div>
        );
      })}
      <div className="mari-receipt__foot">
        {why && state !== "old" ? (
          <p className="mari-receipt__why">
            <b>{t("ui.chat.homeprofessormarichat.why")}</b> {why}
          </p>
        ) : null}
        <span className="mari-receipt__actions">
          {state === "undone" ? (
            <>
              <StateMark state="undone" />
              <span className="mari-receipt__muted">{t("ui.chat.marichangereceipt.restored")}</span>
            </>
          ) : state === "old" ? (
            multi || openHere(results[0]!) ? null : (
              <button type="button" className="mari-link" onClick={() => onOpen(results[0]!)}>
                {t("ui.chat.marichangereceipt.open", { name: name(results[0]!) })}
                <ExternalLink aria-hidden="true" />
              </button>
            )
          ) : (
            <>
              <StateMark state={state === "open" || state === "kept" || state === "saved" ? "kept" : state} />
              {state === "closed" ? (
                <span className="mari-receipt__muted">
                  {undoUntil && Date.parse(undoUntil) < Date.now()
                    ? t("ui.chat.marichangereceipt.undoClosedOn", {
                        date: new Intl.DateTimeFormat(lang, { month: "short", day: "numeric" }).format(
                          new Date(undoUntil),
                        ),
                      })
                    : t("ui.chat.marichangereceipt.undoClosed")}
                </span>
              ) : null}
              {state === "saved" ? (
                <span className="mari-receipt__muted">{t("ui.chat.marichangereceipt.noUndo")}</span>
              ) : null}
              {deadline ? <span className="mari-receipt__muted">{deadline}</span> : null}
              {state === "open" ? (
                <button type="button" className="mari-btn" disabled={busy} onClick={() => undoAll()}>
                  <Undo2 aria-hidden="true" />
                  {t(multi ? "ui.chat.marichangereceipt.undoAll" : "ui.chat.mariappliededit.undo")}
                </button>
              ) : null}
            </>
          )}
        </span>
      </div>
    </section>
  );
}
