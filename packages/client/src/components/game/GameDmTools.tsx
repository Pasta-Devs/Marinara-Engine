import { useEffect, useState, type ReactNode } from "react";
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

export type GameDmAssistKind = "draft" | "polish" | "ideas" | "npc" | "encounter" | "recap";
/** One DM tool call: the text it wrote, or null when it failed (the caller says why). */
export type GameDmAssist = (kind: GameDmAssistKind, text: string) => Promise<string | null>;

/** Opens the DM's move form above the composer from elsewhere (the DM screen), with these fields filled in. */
export const GAME_DM_MOVE_EVENT = "marinara:game-dm-move";
/** A move asked for while the composer (and these tools) were not on screen, opened when they next are. */
let pendingMove: Partial<GameDmMove> | null = null;
export function openGameDmMove(move: Partial<GameDmMove> & { kind: GameDmMoveKind }) {
  pendingMove = move;
  window.dispatchEvent(new CustomEvent<Partial<GameDmMove>>(GAME_DM_MOVE_EVENT, { detail: move }));
}

interface GameDmToolsProps {
  dmMode: "co" | "player";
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
  onNote?: (text: string) => void;
  /** Open the DM screen. */
  onOpenScreen?: () => void;
}

const TOOL_BUTTON =
  "inline-flex min-h-7 items-center gap-1 rounded-lg px-2 text-[0.6875rem] font-medium text-foreground/60 transition-colors hover:bg-foreground/10 hover:text-foreground/85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground/30 disabled:cursor-not-allowed disabled:opacity-40 max-sm:min-h-9";
const FIELD =
  "min-h-8 w-full min-w-0 rounded-md bg-foreground/5 px-2 text-xs text-foreground/85 outline-none ring-1 ring-foreground/10 placeholder:text-foreground/35 focus:ring-foreground/30";
const PANEL = "relative rounded-lg border border-foreground/10 bg-foreground/5 p-2 pr-7 text-xs text-foreground/80";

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

/** The human DM's AI tools and moves above the game composer: nothing they write is sent until the DM sends it. */
export function GameDmTools({
  dmMode,
  text,
  partyNames = [],
  disabled,
  inline,
  onAssist,
  onText,
  onNote,
  onOpenScreen,
}: GameDmToolsProps) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState<GameDmAssistKind | null>(null);
  const [answer, setAnswer] = useState<{ kind: GameDmAssistKind; text: string } | null>(null);
  const [movesOpen, setMovesOpen] = useState(false);
  const [move, setMove] = useState<GameDmMove | null>(null);

  useEffect(() => {
    const show = (detail: Partial<GameDmMove> | null | undefined) => {
      pendingMove = null;
      if (!detail?.kind) return;
      setMovesOpen(true);
      setMove({
        kind: detail.kind,
        who: detail.who ?? "",
        what: detail.what ?? "",
        amount: detail.amount ?? "",
        detail: detail.detail ?? "",
      });
    };
    const open = (event: Event) => show((event as CustomEvent<Partial<GameDmMove>>).detail);
    if (pendingMove) show(pendingMove);
    window.addEventListener(GAME_DM_MOVE_EVENT, open);
    return () => window.removeEventListener(GAME_DM_MOVE_EVENT, open);
  }, []);

  const run = async (kind: GameDmAssistKind) => {
    if (busy) return;
    setBusy(kind);
    try {
      // Polish rewrites the scene only: the DM's ((secret notes)) stay as they were.
      const { text: scene, asides } = kind === "polish" ? splitGameDmAsides(text) : { text, asides: [] };
      const result = await onAssist(kind, kind === "polish" ? scene.trim() : text);
      if (!result) return;
      if (kind === "polish") onText([result.trim(), ...asides.map((aside) => `((${aside}))`)].join("\n"));
      else if (kind === "draft") onText(result);
      else setAnswer({ kind, text: result });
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
  const moveReady = move ? !!writeGameDmMove(move) : false;

  return (
    <div className={cn("flex flex-col gap-1", inline ? "px-0 pb-1" : "border-b border-foreground/10 px-3 py-1.5")}>
      {answer && (
        <div className={cn(PANEL, "leading-relaxed")} role="status">
          <p className="mb-1 text-[0.625rem] font-semibold uppercase tracking-wide text-foreground/50">
            {t(`game.dm.tools.${answer.kind}Title`)}
          </p>
          <p className="whitespace-pre-wrap">{answer.text}</p>
          <div className="mt-1.5 flex flex-wrap gap-1">
            {answer.kind === "ideas" && onNote && (
              <button
                type="button"
                className={TOOL_BUTTON}
                onClick={() => {
                  onNote(answer.text);
                  setAnswer(null);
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
                  // The secret stays with the DM: it goes to their notes, not to the GM.
                  const lines = answer.text.split("\n");
                  const secret = answerLine(answer.text, "Secret");
                  const rest = lines.filter((line) => !/^\s*(name|secret)\s*:/iu.test(line)).join("; ");
                  addMove({ kind: "npc", what: name, detail: rest });
                  if (secret && onNote) onNote(`${name}: ${secret}`);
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
          </div>
          <button
            type="button"
            aria-label={t("game.dm.tools.close")}
            className="absolute right-1 top-1 rounded p-1 text-foreground/40 hover:text-foreground/80"
            onClick={() => setAnswer(null)}
          >
            <X size={12} />
          </button>
        </div>
      )}

      {movesOpen && (
        <div className={PANEL}>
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
                  "rounded-md px-2 py-1 text-[0.6875rem] ring-1 transition-colors",
                  move?.kind === kind
                    ? "bg-foreground/15 text-foreground ring-foreground/30"
                    : "text-foreground/65 ring-foreground/10 hover:bg-foreground/10",
                )}
                onClick={() =>
                  setMove({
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
                addMove(move);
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
                        onChange={(event) => setMove({ ...move, who: event.target.value })}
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
                        onChange={(event) => setMove({ ...move, [field]: event.target.value })}
                      />
                    </label>
                  ),
                )}
              </div>
              <p className="text-[0.625rem] italic text-foreground/45">
                {moveReady ? t("game.dm.moves.preview", { text: writeGameDmMove(move) }) : t("game.dm.moves.needMore")}
              </p>
              <div className="flex gap-1">
                <button type="submit" className={TOOL_BUTTON} disabled={!moveReady}>
                  {t("game.dm.moves.add")}
                </button>
              </div>
            </form>
          )}
          <button
            type="button"
            aria-label={t("game.dm.moves.close")}
            className="absolute right-1 top-1 rounded p-1 text-foreground/40 hover:text-foreground/80"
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
        <span className="mr-1 text-[0.625rem] font-semibold uppercase tracking-wide text-foreground/45">
          {t(dmMode === "player" ? "game.dm.tools.titleDm" : "game.dm.tools.titleCoDm")}
        </span>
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
        <span className="ml-auto hidden text-[0.625rem] text-foreground/40 xl:inline">
          {t("game.dm.tools.asideHint")}
        </span>
      </div>
    </div>
  );
}
