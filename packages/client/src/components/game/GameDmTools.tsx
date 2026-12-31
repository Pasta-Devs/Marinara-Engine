import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { BookOpenText, Crown, Lightbulb, PenLine, Sparkles, Swords, UserPlus, Wand2, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  appendGameDmMove,
  splitGameDmAsides,
  writeGameDmMove,
  type GameDmMove,
  type GameDmMoveKind,
} from "@marinara-engine/shared";
import { cn } from "../../lib/utils";
import { Spinner } from "../ui/Spinner";

/** The DM's message as it stands in the composer, so the DM screen can show and change the moves queued in it. */
export interface GameDmDraft {
  /** The chat whose composer this is. */
  chatId: string | null;
  text: string;
  setText: (text: string) => void;
}
let dmDraft: GameDmDraft | null = null;
const dmDraftListeners = new Set<() => void>();
function publishDmDraft(next: GameDmDraft | null) {
  dmDraft = next;
  dmDraftListeners.forEach((listener) => listener());
}
const draftFor = (chatId: string) => (dmDraft && dmDraft.chatId === chatId ? dmDraft : null);
/** This chat's composer DM message, or null when its composer is not on screen. */
export function useGameDmDraft(chatId: string): GameDmDraft | null {
  return useSyncExternalStore(
    (listener) => {
      dmDraftListeners.add(listener);
      return () => dmDraftListeners.delete(listener);
    },
    () => draftFor(chatId),
  );
}
/** Adds a move to the DM's message in this chat: straight into the composer when it is on screen, else through its
 *  move form once this chat's composer opens. */
export function addGameDmMove(move: GameDmMove, chatId: string): boolean {
  if (!writeGameDmMove(move)) return false;
  const draft = draftFor(chatId);
  if (draft) {
    draft.setText(appendGameDmMove(draft.text, move));
    return true;
  }
  openGameDmMove(move, chatId);
  return true;
}

/** Adds a plain secret note for the GM to this chat's composer. False when that composer is closed. */
export function addGameDmNote(text: string, chatId: string): boolean {
  const note = text.replace(/\(\(|\)\)/gu, "").trim();
  const draft = draftFor(chatId);
  if (!note || !draft) return false;
  const current = draft.text.trimEnd();
  draft.setText(`${current}${current ? "\n" : ""}((${note}))`);
  return true;
}

export type GameDmAssistKind = "draft" | "polish" | "ideas" | "npc" | "encounter" | "recap";
/** One DM tool call: the text it wrote, or null when it failed (the caller says why). */
export type GameDmAssist = (kind: GameDmAssistKind, text: string) => Promise<string | null>;

/** Opens the DM's move form above the composer from elsewhere (the DM screen), with these fields filled in. */
export const GAME_DM_MOVE_EVENT = "marinara:game-dm-move";
/** A move asked for while a chat's composer (and these tools) were not on screen, opened when that chat's next are. */
let pendingMove: { chatId: string; move: Partial<GameDmMove> } | null = null;
export function openGameDmMove(move: Partial<GameDmMove> & { kind: GameDmMoveKind }, chatId: string) {
  pendingMove = { chatId, move };
  window.dispatchEvent(
    new CustomEvent<{ chatId: string; move: Partial<GameDmMove> }>(GAME_DM_MOVE_EVENT, { detail: pendingMove }),
  );
}

interface GameDmToolsProps {
  dmMode: "co" | "player";
  /** The chat whose composer these tools sit above. */
  chatId: string | null;
  /** Keep the tools mounted (the DM screen still reaches the composer) but show nothing. */
  hidden?: boolean;
  /** What the composer holds: the notes for a draft, the scene to polish. */
  text: string;
  /** The party members a move can name. */
  partyNames?: string[];
  disabled?: boolean;
  inline?: boolean;
  onAssist: GameDmAssist;
  /** Put text into the composer, where the DM changes it before sending. */
  onText: (text: string) => void;
  /** Add text to the DM's private notes (never sent to the GM). */
  onNote?: (text: string) => void | Promise<boolean>;
  /** Open the DM screen. */
  onOpenScreen?: () => void;
  /** Keep a fight the Fight tool designed for the DM screen's "Fights ready". */
  onKeepFight?: (text: string) => void | Promise<boolean>;
}

const TOOL_BUTTON =
  "inline-flex min-h-7 items-center gap-1 rounded-lg px-2 text-[0.6875rem] font-medium text-foreground/60 transition-colors hover:bg-foreground/10 hover:text-foreground/85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground/30 disabled:cursor-not-allowed disabled:opacity-40 max-sm:min-h-9";
const FIELD =
  "min-h-8 w-full min-w-0 rounded-md bg-foreground/5 px-2 text-xs text-foreground/85 outline-none ring-1 ring-foreground/10 placeholder:text-foreground/35 focus:ring-foreground/30";
const PANEL =
  "relative rounded-lg border border-foreground/10 bg-foreground/5 p-2 pr-7 text-xs text-foreground/80 max-sm:pr-11";

type MoveField = "who" | "what" | "amount" | "detail";
/** Each move's fields, with the label key of each and whether the move needs it. */
const MOVE_FIELDS: Record<GameDmMoveKind, Array<{ field: MoveField; label: string; required?: boolean }>> = {
  check: [
    { field: "what", label: "skill", required: true },
    { field: "amount", label: "dc" },
    { field: "who", label: "who" },
  ],
  fight: [{ field: "what", label: "foes" }],
  give: [
    { field: "who", label: "who" },
    { field: "what", label: "item", required: true },
    { field: "amount", label: "count" },
  ],
  take: [
    { field: "who", label: "who" },
    { field: "what", label: "item", required: true },
    { field: "amount", label: "count" },
  ],
  heal: [
    { field: "who", label: "who" },
    { field: "amount", label: "amount" },
  ],
  hurt: [
    { field: "who", label: "who" },
    { field: "amount", label: "amount" },
    { field: "what", label: "cause" },
  ],
  reward: [
    { field: "who", label: "who" },
    { field: "what", label: "reward", required: true },
  ],
  scene: [
    { field: "what", label: "place" },
    { field: "detail", label: "sceneDetail" },
  ],
  npc: [
    { field: "what", label: "name", required: true },
    { field: "detail", label: "npcNote" },
  ],
  end: [{ field: "detail", label: "reason" }],
};
const MOVE_KINDS = Object.keys(MOVE_FIELDS) as GameDmMoveKind[];

/** The first "Label: value" line of a tool's answer. */
function answerLine(text: string, label: string): string {
  const match = new RegExp(`^\\s*${label}\\s*:\\s*(.+)$`, "imu").exec(text);
  return match?.[1]?.trim() ?? "";
}

/** The move picker and its fields: above the composer, and on the DM screen. */
export function GameDmMoveForm({
  move,
  partyNames,
  onChange,
  onAdd,
  addClassName,
}: {
  move: GameDmMove | null;
  partyNames: string[];
  onChange: (move: GameDmMove) => void;
  onAdd: (move: GameDmMove) => void;
  /** The add button's look, where the form sits on the DM screen. */
  addClassName?: string;
}) {
  const { t } = useTranslation();
  const moveReady = move ? !!writeGameDmMove(move) : false;
  return (
    <>
      <p className="mb-1.5 text-[0.625rem] font-semibold uppercase tracking-wide text-foreground/50">
        {t("game.dm.moves.title")}
      </p>
      <div className="flex flex-wrap gap-1" role="radiogroup" aria-label={t("game.dm.moves.title")}>
        {MOVE_KINDS.map((kind) => (
          <button
            key={kind}
            type="button"
            role="radio"
            aria-checked={move?.kind === kind}
            className={cn(
              "rounded-md px-2 py-1 text-[0.6875rem] ring-1 transition-colors max-sm:min-h-10 max-sm:px-3",
              move?.kind === kind
                ? "bg-foreground/15 text-foreground ring-foreground/30"
                : "text-foreground/65 ring-foreground/10 hover:bg-foreground/10",
            )}
            onClick={() =>
              onChange({
                kind,
                who: "",
                what: "",
                amount: "",
                detail: "",
              })
            }
          >
            {t(`game.dm.moves.kind.${kind}`)}
          </button>
        ))}
      </div>
      {move && (
        <form
          className="mt-2 flex flex-col gap-1.5"
          onSubmit={(event) => {
            event.preventDefault();
            onAdd(move);
          }}
        >
          <div className="grid gap-1.5 sm:grid-cols-3">
            {MOVE_FIELDS[move.kind].map(({ field, label, required }) =>
              field === "who" ? (
                <label key={field} className="flex min-w-0 flex-col gap-0.5 text-[0.625rem] text-foreground/55">
                  {t("game.dm.moves.field.who")}
                  <select
                    className={FIELD}
                    value={move.who ?? ""}
                    onChange={(event) => onChange({ ...move, who: event.target.value })}
                  >
                    <option value="">{t("game.dm.moves.field.party")}</option>
                    {partyNames.map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </select>
                </label>
              ) : (
                <label key={field} className="flex min-w-0 flex-col gap-0.5 text-[0.625rem] text-foreground/55">
                  {t(`game.dm.moves.field.${label}`)}
                  <input
                    className={FIELD}
                    value={move[field] ?? ""}
                    required={required}
                    inputMode={field === "amount" && label !== "amount" ? "numeric" : undefined}
                    onChange={(event) => onChange({ ...move, [field]: event.target.value })}
                  />
                </label>
              ),
            )}
          </div>
          {move.kind === "check" && (
            <label className="flex items-center gap-1.5 text-[0.6875rem] text-foreground/70">
              <input
                type="checkbox"
                checked={!!move.hidden}
                onChange={(event) => onChange({ ...move, hidden: event.target.checked })}
              />
              {t("game.dm.moves.hidden")}
            </label>
          )}
          <p className="text-[0.625rem] italic text-foreground/45">
            {moveReady ? t("game.dm.moves.preview", { text: writeGameDmMove(move) }) : t("game.dm.moves.needMore")}
          </p>
          <div className="flex gap-1">
            <button type="submit" className={addClassName ?? TOOL_BUTTON} disabled={!moveReady}>
              {t("game.dm.moves.add")}
            </button>
          </div>
        </form>
      )}
    </>
  );
}

/** The human DM's AI tools and moves above the game composer: nothing they write is sent until the DM sends it. */
export function GameDmTools({
  dmMode,
  chatId,
  hidden,
  text,
  partyNames = [],
  disabled,
  inline,
  onAssist,
  onText,
  onNote,
  onOpenScreen,
  onKeepFight,
}: GameDmToolsProps) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState<GameDmAssistKind | null>(null);
  const [answer, setAnswer] = useState<{ kind: GameDmAssistKind; text: string } | null>(null);
  const [movesOpen, setMovesOpen] = useState(false);
  const [move, setMove] = useState<GameDmMove | null>(null);
  const onTextRef = useRef(onText);
  onTextRef.current = onText;
  const textRef = useRef(text);
  textRef.current = text;
  useEffect(() => {
    publishDmDraft({ chatId, text, setText: (next) => onTextRef.current(next) });
  }, [chatId, text]);
  // A result that comes back after these tools closed (the game left DM mode, or another game opened) is dropped.
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      publishDmDraft(null);
    };
  }, []);

  useEffect(() => {
    // A move left for another chat waits for that chat; it is never opened here.
    const show = (pending: { chatId: string; move: Partial<GameDmMove> } | null | undefined) => {
      if (!pending || pending.chatId !== chatId) return;
      pendingMove = null;
      const detail = pending.move;
      if (!detail?.kind) return;
      setMovesOpen(true);
      setMove({
        kind: detail.kind,
        who: detail.who ?? "",
        what: detail.what ?? "",
        amount: detail.amount ?? "",
        detail: detail.detail ?? "",
        ...(detail.hidden ? { hidden: true } : {}),
      });
    };
    const open = (event: Event) => show((event as CustomEvent<{ chatId: string; move: Partial<GameDmMove> }>).detail);
    if (pendingMove) show(pendingMove);
    window.addEventListener(GAME_DM_MOVE_EVENT, open);
    return () => window.removeEventListener(GAME_DM_MOVE_EVENT, open);
  }, [chatId]);

  const run = async (kind: GameDmAssistKind) => {
    if (busy) return;
    setBusy(kind);
    try {
      // Polish rewrites the scene only: the DM's ((secret notes)) stay as they were.
      const { text: scene, asides } = kind === "polish" ? splitGameDmAsides(text) : { text, asides: [] };
      const result = await onAssist(kind, kind === "polish" ? scene.trim() : text);
      if (!result || !mounted.current) return;
      const next = kind === "polish" ? [result.trim(), ...asides.map((aside) => `((${aside}))`)].join("\n") : result;
      // Text typed while the AI wrote is never thrown away: the result is shown to use by choice instead.
      if ((kind === "polish" || kind === "draft") && textRef.current === text) onText(next);
      else setAnswer({ kind, text: next });
    } finally {
      setBusy(null);
    }
  };
  const addMove = (next: GameDmMove) => {
    if (!writeGameDmMove(next)) return;
    onText(appendGameDmMove(text, next));
    setMove(null);
    setMovesOpen(false);
  };
  const icon = (kind: GameDmAssistKind, node: ReactNode) => (busy === kind ? <Spinner size="sm" /> : node);
  const tool = (kind: GameDmAssistKind, node: ReactNode, needsText = false) => (
    <button
      type="button"
      className={TOOL_BUTTON}
      disabled={disabled || !!busy || (needsText && !text.trim())}
      title={t(`game.dm.tools.${kind}Hint`)}
      onClick={() => void run(kind)}
    >
      {icon(kind, node)}
      {t(`game.dm.tools.${kind}`)}
    </button>
  );
  return (
    <div
      className={cn(
        hidden ? "hidden" : "flex flex-col gap-1",
        inline ? "px-0 pb-1" : "border-b border-foreground/10 px-3 py-1.5",
      )}
    >
      {answer && (
        <div className={cn(PANEL, "leading-relaxed")} role="status">
          <p className="mb-1 text-[0.625rem] font-semibold uppercase tracking-wide text-foreground/50">
            {t(`game.dm.tools.${answer.kind}Title`)}
          </p>
          <p className="whitespace-pre-wrap">{answer.text}</p>
          <div className="mt-1.5 flex flex-wrap gap-1">
            {(answer.kind === "draft" || answer.kind === "polish") && (
              <button
                type="button"
                className={TOOL_BUTTON}
                onClick={() => {
                  onText(answer.text);
                  setAnswer(null);
                }}
              >
                {t("game.dm.tools.useText")}
              </button>
            )}
            {answer.kind === "ideas" && onNote && (
              <button
                type="button"
                className={TOOL_BUTTON}
                onClick={async () => {
                  // The answer stays until it is saved, so a failed save can be tried again.
                  if ((await onNote(answer.text)) !== false) {
                    setAnswer((current) => (current === answer ? null : current));
                  }
                }}
              >
                {t("game.dm.tools.useIdeas")}
              </button>
            )}
            {answer.kind === "npc" && (
              <button
                type="button"
                className={TOOL_BUTTON}
                onClick={() => {
                  const name = answerLine(answer.text, "Name") || answer.text.split("\n")[0] || "";
                  // The secret goes to the GM in the move (a note the players never see) and to the DM's notes.
                  const lines = answer.text.split("\n");
                  const secret = answerLine(answer.text, "Secret");
                  const rest = lines.filter((line) => !/^\s*(name|secret)\s*:/iu.test(line)).join("; ");
                  const detail = [rest, secret ? `Their secret, kept until the story reveals it: ${secret}` : ""]
                    .filter(Boolean)
                    .join(". ");
                  addMove({ kind: "npc", what: name, detail });
                  // The move already carries the secret; the note copy only says so if it fails to save.
                  if (secret && onNote) void onNote(`${name}: ${secret}`);
                  setAnswer(null);
                }}
              >
                <UserPlus size={12} />
                {t("game.dm.tools.bringIn")}
              </button>
            )}
            {answer.kind === "encounter" && (
              <button
                type="button"
                className={TOOL_BUTTON}
                onClick={() => {
                  addMove({ kind: "fight", what: answer.text.split("\n").join("; ") });
                  setAnswer(null);
                }}
              >
                <Swords size={12} />
                {t("game.dm.tools.startFight")}
              </button>
            )}
            {answer.kind === "encounter" && onKeepFight && (
              <button
                type="button"
                className={TOOL_BUTTON}
                onClick={async () => {
                  if ((await onKeepFight(answer.text)) !== false) {
                    setAnswer((current) => (current === answer ? null : current));
                  }
                }}
              >
                {t("game.dm.tools.keepFight")}
              </button>
            )}
          </div>
          <button
            type="button"
            aria-label={t("game.dm.tools.close")}
            className="absolute right-1 top-1 rounded p-1 text-foreground/40 hover:text-foreground/80 max-sm:p-2.5"
            onClick={() => setAnswer(null)}
          >
            <X size={12} />
          </button>
        </div>
      )}

      {movesOpen && (
        <div className={PANEL}>
          <GameDmMoveForm move={move} partyNames={partyNames} onChange={setMove} onAdd={addMove} />
          <button
            type="button"
            aria-label={t("game.dm.moves.close")}
            className="absolute right-1 top-1 rounded p-1 text-foreground/40 hover:text-foreground/80 max-sm:p-2.5"
            onClick={() => {
              setMovesOpen(false);
              setMove(null);
            }}
          >
            <X size={12} />
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-1" role="toolbar" aria-label={t("game.dm.tools.label")}>
        {/* Not spans: a span here would take the story text's size. */}
        <div className="mr-1 text-[0.625rem] font-semibold uppercase tracking-wide text-foreground/45">
          {t(dmMode === "player" ? "game.dm.tools.titleDm" : "game.dm.tools.titleCoDm")}
        </div>
        <button
          type="button"
          className={cn(TOOL_BUTTON, movesOpen && "bg-foreground/10 text-foreground/85")}
          disabled={disabled}
          aria-expanded={movesOpen}
          title={t("game.dm.moves.hint")}
          onClick={() => setMovesOpen((open) => !open)}
        >
          <Wand2 size={12} />
          {t("game.dm.moves.button")}
        </button>
        {dmMode === "player" && (
          <>
            {tool("draft", <Sparkles size={12} />)}
            {tool("polish", <PenLine size={12} />, true)}
          </>
        )}
        {tool("ideas", <Lightbulb size={12} />)}
        {tool("npc", <UserPlus size={12} />)}
        {tool("encounter", <Swords size={12} />)}
        {tool("recap", <BookOpenText size={12} />)}
        {onOpenScreen && (
          <button type="button" className={TOOL_BUTTON} title={t("game.dm.tools.screenHint")} onClick={onOpenScreen}>
            <Crown size={12} />
            {t("game.dm.tools.screen")}
          </button>
        )}
        <div className="ml-auto hidden text-[0.625rem] text-foreground/40 xl:block">{t("game.dm.tools.asideHint")}</div>
      </div>
    </div>
  );
}
