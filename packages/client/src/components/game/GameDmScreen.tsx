import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  Check,
  Circle,
  Dices,
  Flag,
  Gift,
  Heart,
  Maximize2,
  MapPin,
  Pencil,
  Search,
  Swords,
  UserPlus,
  X,
  Zap,
} from "lucide-react";
import {
  findGameDmAsides,
  gameDmFoesFromText,
  gameDmStorySteps,
  splitGameDmAsides,
  writeGameDmMove,
  type GameDmFightTracker,
  type GameDmFoe,
  type GameDmMove,
  type GameDmMoveKind,
} from "@marinara-engine/shared";
import { useChat, useUpdateChatMetadata } from "../../hooks/use-chats";
import { useUIStore } from "../../stores/ui.store";
import { cn } from "../../lib/utils";
import { scrollBehavior } from "../../lib/reduced-motion";
import { GameDmMoveForm, addGameDmMove, addGameDmNote, useGameDmDraft } from "./GameDmTools";

/** One party member as the DM screen shows it. */
export interface GameDmScreenMember {
  name: string;
  role?: string;
  hp?: { value: number; max: number } | null;
  status?: string;
  stats?: Array<{ name: string; value: number; max?: number }>;
  inventory?: Array<{ name: string; quantity?: number }>;
}

/** A fight the DM kept for later (metadata.gameDmFights). */
export interface GameDmFight {
  id: string;
  text: string;
}

/** What the DM screen shows, read from the running game. */
export interface GameDmScreenData {
  party: GameDmScreenMember[];
  people: Array<{ name: string; emoji?: string; location?: string; reputation?: number }>;
  place?: string | null;
  time?: string | null;
  weather?: string | null;
  /** The DM's story (setup config dmStory): its list lines are the story plan. */
  story?: string;
  /** The story plan step the game is at now (metadata.gameDmBeat). */
  beat?: number | null;
  fights?: GameDmFight[];
  /** An Experience's objectives, shown as the story plan when the DM wrote none. */
  objectives?: Array<{ title: string; text?: string; done: boolean; progress?: { at: number; goal: number } }>;
  /** An Experience's prepared fights. */
  moduleFights?: Array<{ id: string; name: string; text: string }>;
  /** The places the game knows. */
  places?: Array<{ name: string; emoji?: string; description?: string }>;
  /** Fights are told in the story (the Narrative combat style), so the DM keeps their own tracker. */
  narratedFights?: boolean;
  /** A told fight is going on now. */
  fightOn?: boolean;
  /** The DM's tracker (metadata.gameDmFight). */
  tracker?: GameDmFightTracker | null;
}

interface GameDmScreenProps {
  chatId: string;
  /** "full": the DM screen over the game. "pane": inside a side panel. */
  layout: "full" | "pane";
  /** A pane wide enough for two columns. */
  wide?: boolean;
  screen: GameDmScreenData;
  notes: string;
  onClose?: () => void;
  onOpenSettings?: () => void;
  onOpenFull?: () => void;
  /** Switch a side panel between its narrow and wide size. */
  onToggleWide?: () => void;
}

const BUTTON =
  "inline-flex min-h-8 items-center justify-center gap-1.5 rounded-lg bg-[var(--secondary)] px-2.5 text-xs font-medium text-[var(--foreground)] ring-1 ring-[var(--border)] transition-colors hover:ring-[var(--primary)]/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]/50 disabled:cursor-not-allowed disabled:opacity-40 max-sm:min-h-10";
const PRIMARY =
  "inline-flex min-h-8 items-center justify-center gap-1.5 rounded-lg bg-[var(--primary)] px-3 text-xs font-semibold text-[var(--primary-foreground)] transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]/60 max-sm:min-h-10";
const ICON_BUTTON =
  "inline-flex size-7 shrink-0 items-center justify-center rounded-md text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]/40 max-sm:size-9";
const CARD = "rounded-xl bg-[var(--secondary)]/60 p-3 ring-1 ring-[var(--border)]";
const TITLE = "text-[0.625rem] font-semibold uppercase tracking-wider text-[var(--muted-foreground)]";
const CHIP = "inline-flex h-5 items-center rounded-full px-2 text-[0.625rem] font-medium";

/** The steps of the DM's story (shared with the Game Master's prompt). */
export { gameDmStorySteps };

function stance(reputation: number | undefined): "hostile" | "unfriendly" | "neutral" | "friendly" | "close" {
  const value = reputation ?? 0;
  if (value <= -50) return "hostile";
  if (value < -10) return "unfriendly";
  if (value <= 10) return "neutral";
  if (value < 50) return "friendly";
  return "close";
}
const STANCE_COLOR: Record<ReturnType<typeof stance>, string> = {
  // Darker text on light themes, so each badge stays readable on both.
  hostile: "bg-[var(--destructive)]/15 text-[var(--destructive)]",
  unfriendly: "bg-[var(--warning)]/15 text-[var(--warning)]",
  neutral: "bg-[var(--accent)] text-[var(--muted-foreground)]",
  friendly: "bg-[var(--primary)]/10 text-[var(--primary)]",
  close: "bg-[var(--primary)]/25 text-[var(--foreground)]",
};

/** A place name as words: lowercase, punctuation gone, no leading "the". */
const placeWords = (name: string | null | undefined) =>
  ` ${(name ?? "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .replace(/^the /u, "")} `;
/** Whether two place names are the same place, or one is a part of the other ("Thrushwick" and "Thrushwick
 *  Market"). Whole words only: "Dock" is not "Dockside Warehouse". */
const same = (a: string | null | undefined, b: string | null | undefined) => {
  const x = placeWords(a);
  const y = placeWords(b);
  return x.trim() !== "" && y.trim() !== "" && (x.includes(y) || y.includes(x));
};

/** The DM screen: the party, the scene and story plan, the moves queued for the next message, the people met,
 *  fights kept for later and private notes. Over the game in full view, or inside a panel. */
export function GameDmScreen({
  chatId,
  layout,
  wide,
  screen,
  notes,
  onClose,
  onOpenSettings,
  onOpenFull,
  onToggleWide,
}: GameDmScreenProps) {
  const { t } = useTranslation();
  const updateChatMetadata = useUpdateChatMetadata();
  const draft = useGameDmDraft(chatId);
  const [tab, setTab] = useState<"scene" | "party" | "people" | "notes">("scene");
  const [move, setMove] = useState<GameDmMove | null>(null);
  const [notesDraft, setNotesDraft] = useState(notes);
  // Notes the DM is still typing (or that failed to save) are never replaced: only a clean copy follows the game.
  const lastNotes = useRef(notes);
  const savingNotes = useRef(false);
  useEffect(() => {
    const before = lastNotes.current;
    lastNotes.current = notes;
    if (!savingNotes.current) setNotesDraft((current) => (current === before ? notes : current));
  }, [notes]);
  const notesDraftRef = useRef(notesDraft);
  notesDraftRef.current = notesDraft;
  const [query, setQuery] = useState("");
  const [placeQuery, setPlaceQuery] = useState("");
  const [fightQuery, setFightQuery] = useState("");
  const [roll, setRoll] = useState<number | null>(null);
  const [person, setPerson] = useState<{
    name: string;
    place: string;
    about: string;
    secret: string;
    bring: boolean;
  } | null>(null);
  const chat = useChat(chatId).data;

  const partyNames = useMemo(() => screen.party.map((member) => member.name), [screen.party]);
  const steps = useMemo(() => gameDmStorySteps(screen.story), [screen.story]);
  const queued = useMemo(() => (draft ? splitGameDmAsides(draft.text).asides : []), [draft]);
  const bags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const member of screen.party)
      for (const item of member.inventory ?? [])
        counts.set(item.name, (counts.get(item.name) ?? 0) + Math.max(1, item.quantity ?? 1));
    return [...counts].map(([name, count]) => (count > 1 ? `${count} × ${name}` : name));
  }, [screen.party]);
  const people = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = screen.people.filter(
      (person) => !q || person.name.toLowerCase().includes(q) || (person.location ?? "").toLowerCase().includes(q),
    );
    // One group per place: the party's place pinned first, then the busiest places, then people with no place.
    type Group = { key: string; label: string | null; party: boolean; people: typeof list };
    const party: Group | null = screen.place ? { key: "@party", label: screen.place, party: true, people: [] } : null;
    const byPlace = new Map<string, Group>();
    const unknown: Group = { key: "@unknown", label: null, party: false, people: [] };
    for (const person of list) {
      const where = person.location?.trim();
      if (party && same(where, screen.place)) party.people.push(person);
      else if (!where) unknown.people.push(person);
      else {
        const key = where.toLowerCase();
        const group = byPlace.get(key) ?? { key, label: where, party: false, people: [] };
        group.people.push(person);
        byPlace.set(key, group);
      }
    }
    const others = [...byPlace.values()].sort(
      (a, b) => b.people.length - a.people.length || (a.label ?? "").localeCompare(b.label ?? ""),
    );
    return [...(party ? [party] : []), ...others, ...(unknown.people.length ? [unknown] : [])];
  }, [query, screen.people, screen.place]);
  const [peopleView, setPeopleView] = useState("@all");
  // A picked place that has dropped out (after a search, say) shows everyone again.
  const picked = people.filter((group) => group.key === peopleView);
  const shownGroups = peopleView === "@all" || picked.length === 0 ? people : picked;
  const shownCount = shownGroups.reduce((sum, group) => sum + group.people.length, 0);

  // What the game set up in advance (an Experience's quests and fights, the AI's story arc, the people) is
  // changed in the game data editor, opened on the right part.
  const editData = (section: "storyScript" | "story" | "npcs") => {
    if (layout === "full") onClose?.();
    useUIStore.getState().openModal("game-data-editor", { chatId, section });
  };
  const editLink = (label: string, section: "storyScript" | "story" | "npcs") => (
    <button
      type="button"
      className="inline-flex min-h-7 items-center gap-1 text-[0.6875rem] text-[var(--primary)] hover:underline max-sm:min-h-10"
      onClick={() => editData(section)}
    >
      <Pencil size={11} aria-hidden="true" />
      {label}
    </button>
  );

  /** Saves to the game; false (after saying why) when the save failed. */
  const save = (patch: Record<string, unknown>): Promise<boolean> =>
    updateChatMetadata.mutateAsync({ id: chatId, ...patch }).then(
      () => true,
      (error: unknown) => {
        toast.error(error instanceof Error ? error.message : t("game.dm.panel.saveFailed"));
        return false;
      },
    );
  const saveNotes = async (text: string) => {
    savingNotes.current = true;
    await save({ gameDmNotes: text });
    requestAnimationFrame(() => {
      savingNotes.current = false;
    });
  };
  // Closing the screen (Esc, the close button) saves notes typed since the last save.
  const saveNotesRef = useRef(saveNotes);
  saveNotesRef.current = saveNotes;
  useEffect(
    () => () => {
      if (notesDraftRef.current !== lastNotes.current) void saveNotesRef.current(notesDraftRef.current);
    },
    [],
  );
  const queue = (next: GameDmMove) => {
    if (!addGameDmMove(next, chatId)) return;
    setMove(null);
    if (draft) toast.success(t("game.dm.screen.queuedToast"));
  };
  // A person the DM makes up goes into the game's people (the Game Master knows them from then on); "bring them in"
  // also queues the move, with the secret as a note only the Game Master reads.
  const addPerson = async () => {
    if (!person?.name.trim()) return;
    const raw = chat?.metadata as unknown;
    const meta = (typeof raw === "string" ? JSON.parse(raw || "{}") : (raw ?? {})) as Record<string, unknown>;
    const current = Array.isArray(meta.gameNpcs) ? (meta.gameNpcs as Array<Record<string, unknown>>) : [];
    const name = person.name.trim();
    const place = person.place.trim();
    const about = person.about.trim();
    const secret = person.secret.trim();
    const entry = {
      id: `dm-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
      name,
      emoji: "👤",
      description: about,
      descriptionSource: "user",
      dmAdded: true,
      ...(secret ? { secret } : {}),
      gender: null,
      pronouns: null,
      location: place,
      reputation: 0,
      notes: [],
    };
    // Added beside anyone of the same name: the GM tells people apart by id, and nobody saved is lost.
    if (!(await save({ gameNpcs: [...current, entry] }))) return;
    if (person.bring) {
      const detail = [
        about.replace(/[.!?]?$/u, "."),
        secret ? `Their secret, kept until the story reveals it: ${secret}` : "",
      ]
        .filter((part) => part && part !== ".")
        .join(" ");
      queue({ kind: "npc", what: name, detail });
    } else toast.success(t("game.dm.screen.personAdded", { name }));
    setPerson(null);
  };

  // A move picked anywhere (a party card, a person) opens its form with the moves: on a phone that is the Scene
  // tab, and the form scrolls into view wherever it is.
  const movesRef = useRef<HTMLElement>(null);
  const pick = (kind: GameDmMoveKind, fields: Partial<GameDmMove> = {}) => {
    setMove({ kind, who: "", what: "", amount: "", detail: "", ...fields });
    setTab("scene");
    requestAnimationFrame(() => movesRef.current?.scrollIntoView({ block: "nearest", behavior: scrollBehavior() }));
  };
  const unqueue = (aside: string) => {
    if (!draft) return;
    // The same notes the queue lists (nested and unclosed ones too); only the first that matches goes.
    const note = findGameDmAsides(draft.text).find((found) => found.inner.trim() === aside);
    if (!note) return;
    const text = draft.text.slice(0, note.start) + draft.text.slice(note.end);
    draft.setText(text.replace(/\n{3,}/gu, "\n\n").trim());
  };
  const fights = screen.fights ?? [];
  const objectives = screen.objectives ?? [];
  const moduleFights = useMemo(() => {
    const q = fightQuery.trim().toLowerCase();
    return (screen.moduleFights ?? []).filter(
      (fight) => !q || fight.name.toLowerCase().includes(q) || fight.text.toLowerCase().includes(q),
    );
  }, [fightQuery, screen.moduleFights]);
  const places = useMemo(() => {
    const q = placeQuery.trim().toLowerCase();
    return (screen.places ?? []).filter(
      (place) => !q || place.name.toLowerCase().includes(q) || (place.description ?? "").toLowerCase().includes(q),
    );
  }, [placeQuery, screen.places]);
  /** Whether a fight is already in the moves sent with the next message. */
  const isQueued = (what: string) => {
    // The direction exactly as the fight move writes it (brackets and line breaks taken out).
    const key = writeGameDmMove({ kind: "fight", who: "", what, amount: "", detail: "" }).replace(/\s+/gu, " ");
    return queued.some((aside) => aside.replace(/\s+/gu, " ").includes(key));
  };
  // The fight tracker of a told fight: the DM's own numbers, which the AI GM narrates from every turn.
  const tracker = screen.tracker ?? null;
  const saveTracker = (next: GameDmFightTracker | null) => save({ gameDmFight: next });
  const seedTracker = (text: string) => {
    if (!screen.narratedFights || tracker?.foes.length) return;
    const foes = gameDmFoesFromText(text);
    if (foes.length) void saveTracker({ round: 1, foes });
  };
  const setFoe = (id: string, patch: Partial<GameDmFoe> | null) => {
    if (!tracker) return;
    const foes = patch
      ? tracker.foes.map((foe) => (foe.id === id ? { ...foe, ...patch } : foe))
      : tracker.foes.filter((foe) => foe.id !== id);
    void saveTracker({ ...tracker, foes });
  };
  const [newFoe, setNewFoe] = useState("");
  const addFoe = async () => {
    const typed = newFoe;
    const foes = gameDmFoesFromText(typed);
    if (!foes.length) return;
    const base = tracker ?? { round: 1, foes: [] };
    const taken = new Set(base.foes.map((foe) => foe.id));
    const saved = await saveTracker({
      ...base,
      foes: [
        ...base.foes,
        ...foes.map((foe, i) => (taken.has(foe.id) ? { ...foe, id: `${foe.id}-${Date.now()}-${i}` } : foe)),
      ],
    });
    // Clear only what was saved: newer words typed while the save was out stay.
    if (saved) setNewFoe((current) => (current === typed ? "" : current));
  };
  // The tracker is cleared first: the fight is only told as over once the game has saved that.
  const endFight = async (how: "won" | "fled" | "yielded" | "lost") => {
    if (!draft) {
      toast.error(t("game.dm.screen.noComposer"));
      return;
    }
    const before = tracker;
    if (!(await saveTracker(null))) return;
    if (!addGameDmNote(t(`game.dm.fight.endNote.${how}`), chatId)) {
      // The message box went away during the save: the fight is not over until the GM can be told.
      void saveTracker(before);
      toast.error(t("game.dm.screen.noComposer"));
      return;
    }
    toast.success(t("game.dm.screen.queuedToast"));
  };

  const dropFight = (id: string) => void save({ gameDmFights: fights.filter((fight) => fight.id !== id) });

  const section = (id: typeof tab, node: ReactNode, className?: string) => (
    <div className={cn("flex min-h-0 flex-col gap-3", layout === "full" && tab !== id && "max-lg:hidden", className)}>
      {node}
    </div>
  );

  const party = (
    <section className="flex flex-col gap-2" aria-labelledby={`${chatId}-dm-party`}>
      <h3 id={`${chatId}-dm-party`} className={TITLE}>
        {t("game.dm.screen.party")}
      </h3>
      {screen.party.length === 0 && (
        <p className="text-xs text-[var(--muted-foreground)]">{t("game.dm.screen.noParty")}</p>
      )}
      {screen.party.map((member) => {
        const low = member.hp && member.hp.max > 0 && member.hp.value / member.hp.max < 0.35;
        return (
          <div key={member.name} className={cn(CARD, "@container flex flex-col gap-2")}>
            <div className="flex items-start gap-2">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-[var(--foreground)]">{member.name}</p>
                {member.role && (
                  <p className="truncate text-[0.6875rem] text-[var(--muted-foreground)]">{member.role}</p>
                )}
              </div>
              {member.status && (
                <span className={cn(CHIP, "max-w-[45%] truncate bg-[var(--primary)]/15 text-[var(--primary)]")}>
                  {member.status}
                </span>
              )}
            </div>
            {member.hp && member.hp.max > 0 ? (
              <div className="flex items-center gap-2">
                <span className="text-[0.625rem] font-semibold text-[var(--muted-foreground)]">
                  {t("game.dm.screen.hp")}
                </span>
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-black/30" aria-hidden="true">
                  <div
                    className={cn("h-full rounded-full", low ? "bg-[var(--warning)]" : "bg-[var(--primary)]")}
                    style={{ width: `${Math.max(0, Math.min(100, (member.hp.value / member.hp.max) * 100))}%` }}
                  />
                </div>
                <span
                  className={cn(
                    "text-xs font-semibold tabular-nums",
                    low ? "text-[var(--warning)]" : "text-[var(--primary)]",
                  )}
                >
                  {t("game.dm.screen.hpValue", { value: member.hp.value, max: member.hp.max })}
                </span>
              </div>
            ) : member.stats?.length ? (
              <p className="truncate text-[0.6875rem] text-[var(--muted-foreground)]">
                {member.stats
                  .slice(0, 3)
                  .map((stat) =>
                    t("game.dm.screen.stat", {
                      name: stat.name,
                      value: stat.max != null ? `${stat.value}/${stat.max}` : stat.value,
                    }),
                  )
                  .join(" · ")}
              </p>
            ) : null}
            <div className="grid grid-cols-2 gap-1 @[17rem]:grid-cols-4">
              {(
                [
                  ["check", Dices],
                  ["heal", Heart],
                  ["hurt", Zap],
                  ["give", Gift],
                ] as const
              ).map(([kind, Icon]) => (
                <button
                  key={kind}
                  type="button"
                  className={cn(BUTTON, "px-1")}
                  aria-label={t("game.dm.moves.forWho", { move: t(`game.dm.moves.kind.${kind}`), name: member.name })}
                  onClick={() => pick(kind, { who: member.name })}
                >
                  <Icon size={12} aria-hidden="true" />
                  <span className="truncate">{t(`game.dm.screen.short.${kind}`)}</span>
                </button>
              ))}
            </div>
          </div>
        );
      })}
      {bags.length > 0 && (
        <div className={CARD}>
          <p className={cn(TITLE, "mb-1")}>{t("game.dm.screen.bags")}</p>
          <p className="text-xs leading-relaxed text-[var(--foreground)]">{bags.join(" · ")}</p>
        </div>
      )}
      <div className="flex items-center gap-2">
        <button type="button" className={BUTTON} onClick={() => setRoll(1 + Math.floor(Math.random() * 20))}>
          <Dices size={12} aria-hidden="true" />
          {t("game.dm.screen.secretRoll")}
        </button>
        {roll != null && (
          <span className="text-xs text-[var(--muted-foreground)]" role="status">
            {t("game.dm.screen.secretRollResult", { value: roll })}
          </span>
        )}
      </div>
    </section>
  );

  const scene = (
    <div className={cn(CARD, "flex flex-col gap-1")}>
      <p className={TITLE}>{t("game.dm.screen.now")}</p>
      <p className="flex items-center gap-1.5 text-sm font-semibold text-[var(--foreground)]">
        <MapPin size={13} className="shrink-0 text-[var(--muted-foreground)]" aria-hidden="true" />
        {screen.place || t("game.dm.screen.noPlace")}
      </p>
      {(screen.time || screen.weather) && (
        <p className="text-xs text-[var(--muted-foreground)]">
          {[
            screen.time && t("game.dm.screen.time", { value: screen.time }),
            screen.weather && t("game.dm.screen.weather", { value: screen.weather }),
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
      )}
    </div>
  );

  const plan = (
    <section className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className={TITLE}>{t("game.dm.screen.plan")}</h3>
        {onOpenSettings && (
          <button type="button" className="text-xs text-[var(--primary)] hover:underline" onClick={onOpenSettings}>
            {t("game.dm.screen.editPlan")}
          </button>
        )}
      </div>
      {steps.length === 0 && objectives.length > 0 ? (
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[0.625rem] text-[var(--muted-foreground)]">{t("game.dm.screen.fromExperience")}</p>
            {editLink(t("game.dm.screen.editQuests"), "storyScript")}
          </div>
          <ul className="flex flex-col gap-1">
            {objectives.map((objective) => (
              <li key={objective.title} className="flex items-start gap-2 px-1.5 py-1 text-xs">
                {objective.done ? (
                  <Check size={13} className="mt-px shrink-0 text-[var(--muted-foreground)]" aria-hidden="true" />
                ) : (
                  <Circle size={13} className="mt-px shrink-0" aria-hidden="true" />
                )}
                <span className={cn("min-w-0 flex-1", objective.done && "text-[var(--muted-foreground)]")}>
                  <span className="font-medium text-[var(--foreground)]">{objective.title}</span>
                  {objective.text && (
                    <span className="block text-[0.6875rem] text-[var(--muted-foreground)]">{objective.text}</span>
                  )}
                </span>
                {objective.progress && (
                  <span className="shrink-0 text-[0.6875rem] tabular-nums text-[var(--muted-foreground)]">
                    {t("game.dm.screen.progress", { at: objective.progress.at, goal: objective.progress.goal })}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>
      ) : steps.length === 0 ? (
        <p className="text-xs leading-relaxed text-[var(--muted-foreground)]">{t("game.dm.screen.noPlan")}</p>
      ) : (
        <ol className="flex flex-col gap-0.5">
          {steps.map((step, index) => {
            // A step from before the story was shortened marks nothing.
            const at = (screen.beat ?? -1) < steps.length ? (screen.beat ?? -1) : -1;
            const done = index < at;
            const now = index === at;
            return (
              <li key={`${index}-${step}`}>
                <button
                  type="button"
                  aria-pressed={now}
                  title={t("game.dm.screen.setNow")}
                  onClick={() => void save({ gameDmBeat: now ? null : index })}
                  className={cn(
                    "flex w-full items-start gap-2 rounded-md px-1.5 py-1 text-left text-xs transition-colors hover:bg-[var(--accent)]",
                    done && "text-[var(--muted-foreground)]",
                    now && "font-semibold text-[var(--foreground)]",
                  )}
                >
                  {done ? (
                    <Check size={13} className="mt-px shrink-0" aria-hidden="true" />
                  ) : (
                    <Circle
                      size={13}
                      className={cn("mt-px shrink-0", now && "fill-[var(--primary)] text-[var(--primary)]")}
                      aria-hidden="true"
                    />
                  )}
                  <span className="min-w-0 flex-1">{step}</span>
                  {now && (
                    <span className={cn(CHIP, "bg-[var(--primary)]/15 text-[var(--primary)]")}>
                      {t("game.dm.screen.nowChip")}
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ol>
      )}
      <div>{editLink(t("game.dm.screen.editArc"), "story")}</div>
    </section>
  );

  const queueBox = (
    <section className="flex flex-col gap-1.5 rounded-xl border border-dashed border-[var(--primary)]/45 bg-[var(--primary)]/5 p-3">
      <h3 className={cn(TITLE, "text-[var(--primary)]")}>{t("game.dm.screen.queued")}</h3>
      {!draft ? (
        <p className="text-xs text-[var(--muted-foreground)]">{t("game.dm.screen.noComposer")}</p>
      ) : queued.length === 0 ? (
        <p className="text-xs text-[var(--muted-foreground)]">{t("game.dm.screen.queueEmpty")}</p>
      ) : (
        <ul className="flex flex-col gap-1">
          {queued.map((aside, index) => (
            <li
              key={`${index}-${aside}`}
              className="flex items-start gap-2 rounded-lg bg-[var(--background)]/50 px-2 py-1.5 text-xs text-[var(--foreground)]"
            >
              <span className="min-w-0 flex-1 leading-relaxed">{aside}</span>
              <button
                type="button"
                className={ICON_BUTTON}
                aria-label={t("game.dm.screen.unqueue")}
                onClick={() => unqueue(aside)}
              >
                <X size={12} />
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="text-[0.625rem] text-[var(--muted-foreground)]">{t("game.dm.screen.queuedHelp")}</p>
    </section>
  );

  const moves = (
    <section ref={movesRef} className="@container flex scroll-mt-4 flex-col gap-2">
      <h3 className={TITLE}>{t("game.dm.screen.quick")}</h3>
      <div className="grid grid-cols-2 gap-1.5 @[28rem]:grid-cols-3">
        {(
          [
            ["check", Dices],
            ["fight", Swords],
            ["npc", UserPlus],
            ["scene", MapPin],
            ["give", Gift],
            ["end", Flag],
          ] as const
        ).map(([kind, Icon]) => (
          <button
            key={kind}
            type="button"
            className={cn(BUTTON, "min-h-9")}
            aria-pressed={move?.kind === kind}
            onClick={() => pick(kind)}
          >
            <Icon size={12} aria-hidden="true" />
            <span className="truncate">{t(`game.dm.moves.kind.${kind}`)}</span>
          </button>
        ))}
      </div>
      {move && (
        <div className="relative rounded-xl bg-[var(--secondary)]/60 p-3 pr-8 text-xs text-[var(--foreground)] ring-1 ring-[var(--border)]">
          <GameDmMoveForm
            move={move}
            partyNames={partyNames}
            onChange={setMove}
            onAdd={queue}
            addClassName={cn(PRIMARY, "disabled:opacity-40")}
          />
          <button
            type="button"
            className={cn(ICON_BUTTON, "absolute right-1 top-1")}
            aria-label={t("game.dm.moves.close")}
            onClick={() => setMove(null)}
          >
            <X size={12} />
          </button>
        </div>
      )}
    </section>
  );

  const searchField = (value: string, onChange: (value: string) => void, label: string) => (
    <label className="flex items-center gap-2 rounded-lg bg-[var(--secondary)] px-2.5 ring-1 ring-[var(--border)] focus-within:ring-[var(--primary)]/40">
      <Search size={12} className="text-[var(--muted-foreground)]" aria-hidden="true" />
      <span className="sr-only">{label}</span>
      <input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={label}
        className="min-h-8 w-full bg-transparent text-xs text-[var(--foreground)] outline-none placeholder:text-[var(--muted-foreground)]"
      />
    </label>
  );

  const personRow = (person: GameDmScreenData["people"][number]) => (
    <li key={person.name} className="flex items-center gap-2 px-2.5 py-1.5">
      <span aria-hidden="true" className="w-4 text-center">
        {person.emoji || "•"}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-xs font-medium text-[var(--foreground)]">{person.name}</p>
        {person.location && (
          <p className="truncate text-[0.625rem] text-[var(--muted-foreground)]">{person.location}</p>
        )}
      </div>
      <span className={cn(CHIP, STANCE_COLOR[stance(person.reputation)])}>
        {t(`game.dm.screen.stance.${stance(person.reputation)}`)}
      </span>
      <button
        type="button"
        className={ICON_BUTTON}
        title={t("game.dm.moves.kind.npc")}
        aria-label={t("game.dm.moves.forWho", { move: t("game.dm.moves.kind.npc"), name: person.name })}
        onClick={() => queue({ kind: "npc", what: person.name })}
      >
        <UserPlus size={13} />
      </button>
    </li>
  );

  const peopleBox = (
    <section className="flex min-h-0 flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <h3 className={TITLE}>
          {t("game.dm.screen.people")}
          {screen.people.length > 0 && (
            <span className="ml-1 font-normal normal-case tracking-normal">
              {t("game.dm.screen.count", { count: screen.people.length })}
            </span>
          )}
        </h3>
        <div className="flex items-center gap-2">
          {screen.people.length > 0 && editLink(t("game.dm.screen.editPeople"), "npcs")}
          <button
            type="button"
            className={cn(BUTTON, "min-h-7 px-2")}
            onClick={() =>
              setPerson((open) =>
                open ? null : { name: "", place: screen.place ?? "", about: "", secret: "", bring: true },
              )
            }
          >
            <UserPlus size={12} aria-hidden="true" />
            {t("game.dm.screen.addPerson")}
          </button>
        </div>
      </div>
      {person && (
        <form
          className={cn(CARD, "flex flex-col gap-1.5")}
          onSubmit={(event) => {
            event.preventDefault();
            void addPerson();
          }}
        >
          {(
            [
              ["name", "personName"],
              ["place", "personPlace"],
              ["about", "personAbout"],
              ["secret", "personSecret"],
            ] as const
          ).map(([field, label]) => (
            <label key={field} className="flex flex-col gap-0.5 text-[0.625rem] text-[var(--muted-foreground)]">
              {t(`game.dm.screen.${label}`)}
              <input
                className="min-h-8 rounded-md bg-[var(--background)] px-2 text-xs text-[var(--foreground)] outline-none ring-1 ring-[var(--border)] focus:ring-[var(--primary)]/40"
                value={person[field]}
                required={field === "name"}
                onChange={(event) => setPerson({ ...person, [field]: event.target.value })}
              />
            </label>
          ))}
          <label className="flex items-center gap-1.5 text-[0.6875rem] text-[var(--foreground)]">
            <input
              type="checkbox"
              checked={person.bring}
              onChange={(event) => setPerson({ ...person, bring: event.target.checked })}
            />
            {t("game.dm.screen.personBring")}
          </label>
          <p className="text-[0.625rem] text-[var(--muted-foreground)]">{t("game.dm.screen.personHelp")}</p>
          <div className="flex gap-1.5">
            <button type="submit" className={PRIMARY} disabled={!person.name.trim()}>
              {t("game.dm.screen.personSave")}
            </button>
            <button type="button" className={BUTTON} onClick={() => setPerson(null)}>
              {t("game.dm.tools.close")}
            </button>
          </div>
        </form>
      )}
      {screen.people.length > 6 && searchField(query, setQuery, t("game.dm.screen.findPerson"))}
      {people.length > 1 && (
        <div className="flex flex-wrap gap-1" role="group" aria-label={t("game.dm.screen.showPlace")}>
          {[
            { key: "@all", label: t("game.dm.screen.everywhere"), party: false, count: screen.people.length },
            ...people.map((group) => ({
              key: group.key,
              label: group.label ?? t("game.dm.screen.placeUnknown"),
              party: group.party,
              count: group.people.length,
            })),
          ].map((chip) => (
            <button
              key={chip.key}
              type="button"
              aria-pressed={(shownGroups === people ? "@all" : peopleView) === chip.key}
              onClick={() => setPeopleView(chip.key)}
              className={cn(
                "inline-flex min-h-7 max-w-full items-center gap-1 rounded-full px-2.5 text-[0.6875rem] ring-1 transition-colors max-sm:min-h-9",
                (shownGroups === people ? "@all" : peopleView) === chip.key
                  ? "bg-[var(--primary)]/15 text-[var(--primary)] ring-[var(--primary)]/40"
                  : "text-[var(--muted-foreground)] ring-[var(--border)] hover:text-[var(--foreground)]",
              )}
            >
              {chip.party && <MapPin size={11} aria-hidden="true" />}
              <span className="truncate">{chip.label}</span>
              <span className="tabular-nums opacity-70">{chip.count}</span>
            </button>
          ))}
        </div>
      )}
      {screen.people.length === 0 ? (
        <p className="text-xs text-[var(--muted-foreground)]">{t("game.dm.screen.noPeople")}</p>
      ) : (
        <div
          className={cn(
            "flex flex-col gap-2 overflow-y-auto",
            layout === "full" ? "min-h-0 lg:max-h-[38vh]" : "max-h-72",
          )}
        >
          {shownGroups.map((group) => (
            <div key={group.key}>
              {(shownGroups.length > 1 || group.party) && (
                <p
                  className={cn(
                    "mb-1 flex items-center gap-1 text-[0.625rem] font-medium",
                    group.party ? "text-[var(--primary)]" : "text-[var(--muted-foreground)]",
                  )}
                >
                  {group.party && <MapPin size={11} aria-hidden="true" />}
                  {group.label ?? t("game.dm.screen.placeUnknown")}
                  {group.party && <span className="font-normal">· {t("game.dm.screen.partyHere")}</span>}
                </p>
              )}
              {group.people.length === 0 ? (
                <p className="rounded-xl px-2.5 py-1.5 text-xs text-[var(--muted-foreground)] ring-1 ring-[var(--border)]">
                  {t("game.dm.screen.nobodyHere")}
                </p>
              ) : (
                <ul className="flex flex-col divide-y divide-[var(--border)] rounded-xl ring-1 ring-[var(--border)]">
                  {group.people.map(personRow)}
                </ul>
              )}
            </div>
          ))}
          {shownCount === 0 && query.trim() && (
            <p className="text-xs text-[var(--muted-foreground)]">{t("game.dm.screen.noMatch")}</p>
          )}
        </div>
      )}
    </section>
  );

  const placesBox =
    (screen.places?.length ?? 0) > 0 ? (
      <section className="flex min-h-0 flex-col gap-2">
        <h3 className={TITLE}>
          {t("game.dm.screen.places")}
          <span className="ml-1 font-normal normal-case tracking-normal">
            {t("game.dm.screen.count", { count: screen.places!.length })}
          </span>
        </h3>
        {screen.places!.length > 6 && searchField(placeQuery, setPlaceQuery, t("game.dm.screen.findPlace"))}
        <ul
          className={cn(
            "flex flex-col divide-y divide-[var(--border)] overflow-y-auto rounded-xl ring-1 ring-[var(--border)]",
            layout === "full" ? "lg:max-h-[30vh]" : "max-h-60",
          )}
        >
          {places.map((place) => {
            const here = same(place.name, screen.place);
            return (
              <li key={place.name} className="flex items-center gap-2 px-2.5 py-1.5">
                <span aria-hidden="true" className="w-4 text-center">
                  {place.emoji || "•"}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-medium text-[var(--foreground)]">{place.name}</p>
                  {place.description && (
                    <p className="truncate text-[0.625rem] text-[var(--muted-foreground)]">{place.description}</p>
                  )}
                </div>
                {here ? (
                  <span className={cn(CHIP, "bg-[var(--primary)]/15 text-[var(--primary)]")}>
                    {t("game.dm.screen.here")}
                  </span>
                ) : (
                  <button
                    type="button"
                    className={ICON_BUTTON}
                    title={t("game.dm.screen.goThere")}
                    aria-label={t("game.dm.moves.forWho", { move: t("game.dm.moves.kind.scene"), name: place.name })}
                    onClick={() => queue({ kind: "scene", what: place.name })}
                  >
                    <MapPin size={13} />
                  </button>
                )}
              </li>
            );
          })}
          {places.length === 0 && (
            <li className="px-2.5 py-1.5 text-xs text-[var(--muted-foreground)]">{t("game.dm.screen.noMatch")}</li>
          )}
        </ul>
      </section>
    ) : null;

  const moduleFightsList =
    (screen.moduleFights?.length ?? 0) > 0 ? (
      <div className="flex flex-col gap-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[0.625rem] font-medium text-[var(--muted-foreground)]">
            {t("game.dm.screen.moduleFights", { count: screen.moduleFights!.length })}
          </p>
          {editLink(t("game.dm.screen.editFights"), "storyScript")}
        </div>
        {screen.moduleFights!.length > 6 && searchField(fightQuery, setFightQuery, t("game.dm.screen.findFight"))}
        <ul
          className={cn(
            "flex flex-col divide-y divide-[var(--border)] overflow-y-auto rounded-xl ring-1 ring-[var(--border)]",
            layout === "full" ? "lg:max-h-[30vh]" : "max-h-60",
          )}
        >
          {moduleFights.map((fight) => (
            <li key={fight.id} className="flex items-start gap-2 px-2.5 py-1.5">
              <div className="min-w-0 flex-1">
                <p className="text-xs font-medium text-[var(--foreground)]">{fight.name}</p>
                <p className="line-clamp-2 text-[0.625rem] leading-relaxed text-[var(--muted-foreground)]">
                  {fight.text}
                </p>
              </div>
              <button
                type="button"
                className={cn(BUTTON, "min-h-7 shrink-0 px-2")}
                disabled={isQueued(`${fight.name}: ${fight.text}`)}
                onClick={() => {
                  queue({ kind: "fight", what: `${fight.name}: ${fight.text}` });
                  seedTracker(fight.text);
                }}
              >
                <Swords size={12} aria-hidden="true" />
                {isQueued(`${fight.name}: ${fight.text}`)
                  ? t("game.dm.screen.fightQueued")
                  : t("game.dm.screen.startFight")}
              </button>
            </li>
          ))}
          {moduleFights.length === 0 && (
            <li className="px-2.5 py-1.5 text-xs text-[var(--muted-foreground)]">{t("game.dm.screen.noMatch")}</li>
          )}
        </ul>
      </div>
    ) : null;

  const showTracker = !!screen.narratedFights && (screen.fightOn || !!tracker);
  const numberField =
    "h-8 w-12 rounded-md bg-[var(--background)] px-1 text-center text-xs tabular-nums text-[var(--foreground)] outline-none ring-1 ring-[var(--border)] focus:ring-[var(--primary)]/40";
  const trackerBox = showTracker ? (
    <section className={cn(CARD, "flex flex-col gap-2 ring-[var(--primary)]/40")} aria-label={t("game.dm.fight.title")}>
      <div className="flex flex-wrap items-center gap-2">
        <h3 className={cn(TITLE, "flex-1")}>
          <Swords size={11} className="mr-1 inline" aria-hidden="true" />
          {t("game.dm.fight.title")}
          {tracker && (
            <span className="ml-1 font-normal normal-case tracking-normal">
              {t("game.dm.fight.round", { round: tracker.round })}
            </span>
          )}
        </h3>
        {tracker && (
          <button
            type="button"
            className={cn(BUTTON, "min-h-7 px-2")}
            onClick={() => void saveTracker({ ...tracker, round: tracker.round + 1 })}
          >
            {t("game.dm.fight.nextRound")}
          </button>
        )}
      </div>
      <p className="text-[0.625rem] text-[var(--muted-foreground)]">{t("game.dm.fight.help")}</p>
      {tracker?.foes.length ? (
        <ul className="flex flex-col divide-y divide-[var(--border)] rounded-lg ring-1 ring-[var(--border)]">
          {tracker.foes.map((foe) => (
            <li key={foe.id} className={cn("flex flex-wrap items-center gap-1.5 px-2 py-1.5", foe.out && "opacity-55")}>
              <span className={cn("min-w-0 flex-1 truncate text-xs font-medium", foe.out && "line-through")}>
                {foe.name}
              </span>
              <button
                type="button"
                className={ICON_BUTTON}
                aria-label={t("game.dm.fight.less", { name: foe.name })}
                disabled={foe.hp === undefined}
                onClick={() => setFoe(foe.id, { hp: Math.max(0, (foe.hp ?? 0) - 1) })}
              >
                −
              </button>
              <input
                className={numberField}
                inputMode="numeric"
                aria-label={t("game.dm.fight.hp", { name: foe.name })}
                defaultValue={foe.hp ?? ""}
                key={`hp-${foe.id}-${foe.hp ?? ""}`}
                placeholder={t("game.dm.fight.hpShort")}
                onBlur={(event) => {
                  const value = event.target.value.trim();
                  const hp = value === "" ? undefined : Number(value);
                  if (hp === undefined || Number.isFinite(hp)) setFoe(foe.id, { hp });
                }}
              />
              <span className="text-[0.625rem] text-[var(--muted-foreground)]">/</span>
              <input
                className={numberField}
                inputMode="numeric"
                aria-label={t("game.dm.fight.max", { name: foe.name })}
                defaultValue={foe.max ?? ""}
                key={`max-${foe.id}-${foe.max ?? ""}`}
                placeholder={t("game.dm.fight.maxShort")}
                onBlur={(event) => {
                  const value = event.target.value.trim();
                  const max = value === "" ? undefined : Number(value);
                  if (max === undefined || Number.isFinite(max)) setFoe(foe.id, { max });
                }}
              />
              <button
                type="button"
                className={ICON_BUTTON}
                aria-label={t("game.dm.fight.more", { name: foe.name })}
                disabled={foe.hp === undefined}
                onClick={() => setFoe(foe.id, { hp: (foe.hp ?? 0) + 1 })}
              >
                +
              </button>
              <input
                className="h-8 w-24 min-w-0 rounded-md bg-[var(--background)] px-2 text-xs text-[var(--foreground)] outline-none ring-1 ring-[var(--border)] focus:ring-[var(--primary)]/40"
                aria-label={t("game.dm.fight.status", { name: foe.name })}
                placeholder={t("game.dm.fight.statusShort")}
                defaultValue={foe.status ?? ""}
                key={`st-${foe.id}-${foe.status ?? ""}`}
                onBlur={(event) => setFoe(foe.id, { status: event.target.value.trim() || undefined })}
              />
              <button
                type="button"
                className={cn(BUTTON, "min-h-7 px-2")}
                aria-pressed={!!foe.out}
                onClick={() => setFoe(foe.id, { out: !foe.out })}
              >
                {foe.out ? t("game.dm.fight.back") : t("game.dm.fight.out")}
              </button>
              <button
                type="button"
                className={ICON_BUTTON}
                aria-label={t("game.dm.fight.remove", { name: foe.name })}
                onClick={() => setFoe(foe.id, null)}
              >
                <X size={12} />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-xs text-[var(--muted-foreground)]">{t("game.dm.fight.empty")}</p>
      )}
      <form
        className="flex gap-1.5"
        onSubmit={(event) => {
          event.preventDefault();
          void addFoe();
        }}
      >
        <input
          className="min-h-8 min-w-0 flex-1 rounded-md bg-[var(--background)] px-2 text-xs text-[var(--foreground)] outline-none ring-1 ring-[var(--border)] focus:ring-[var(--primary)]/40"
          value={newFoe}
          onChange={(event) => setNewFoe(event.target.value)}
          placeholder={t("game.dm.fight.addPlaceholder")}
          aria-label={t("game.dm.fight.add")}
        />
        <button type="submit" className={cn(BUTTON, "min-h-8 px-2")} disabled={!newFoe.trim()}>
          {t("game.dm.fight.add")}
        </button>
      </form>
      {(tracker || screen.fightOn) && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[0.625rem] text-[var(--muted-foreground)]">{t("game.dm.fight.end")}</span>
          {(["won", "yielded", "fled", "lost"] as const).map((how) => (
            <button key={how} type="button" className={cn(BUTTON, "min-h-7 px-2")} onClick={() => void endFight(how)}>
              {t(`game.dm.fight.endButton.${how}`)}
            </button>
          ))}
        </div>
      )}
    </section>
  ) : null;

  const fightsBox = (
    <section className="flex flex-col gap-2">
      <h3 className={TITLE}>{t("game.dm.screen.fights")}</h3>
      {moduleFightsList}
      {fights.length === 0 && moduleFightsList ? null : fights.length === 0 ? (
        <p className="text-xs leading-relaxed text-[var(--muted-foreground)]">{t("game.dm.screen.noFights")}</p>
      ) : (
        fights.map((fight) => (
          <div key={fight.id} className={cn(CARD, "flex flex-col gap-2")}>
            <p className="line-clamp-4 whitespace-pre-line text-xs leading-relaxed text-[var(--foreground)]">
              {fight.text}
            </p>
            <div className="flex gap-1.5">
              <button
                type="button"
                className={PRIMARY}
                // The fight stays saved until the DM removes it: a queued line can still be taken back.
                disabled={isQueued(fight.text.split("\n").join("; "))}
                onClick={() => {
                  queue({ kind: "fight", what: fight.text.split("\n").join("; ") });
                  seedTracker(fight.text);
                }}
              >
                <Swords size={12} aria-hidden="true" />
                {isQueued(fight.text.split("\n").join("; "))
                  ? t("game.dm.screen.fightQueued")
                  : t("game.dm.screen.startFight")}
              </button>
              <button type="button" className={BUTTON} onClick={() => dropFight(fight.id)}>
                {t("game.dm.screen.dropFight")}
              </button>
            </div>
          </div>
        ))
      )}
    </section>
  );

  const notesBox = (
    <section className="flex min-h-0 flex-1 flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={`${chatId}-dm-notes`} className={TITLE}>
          {t("game.dm.screen.notes")}
        </label>
        <span className="text-[0.625rem] text-[var(--muted-foreground)]">{t("game.dm.screen.notesShort")}</span>
      </div>
      <textarea
        id={`${chatId}-dm-notes`}
        value={notesDraft}
        onChange={(event) => setNotesDraft(event.target.value)}
        onBlur={() => {
          if (notesDraft !== notes) void saveNotes(notesDraft);
        }}
        maxLength={12000}
        placeholder={t("game.dm.screen.notesPlaceholder")}
        className={cn(
          "w-full flex-1 resize-none rounded-xl bg-[var(--secondary)] px-3 py-2 text-xs leading-relaxed text-[var(--foreground)] outline-none ring-1 ring-[var(--border)] placeholder:text-[var(--muted-foreground)] focus:ring-[var(--primary)]/40",
          layout === "full" ? "min-h-32" : "min-h-28",
        )}
      />
    </section>
  );

  const difficulty = (
    <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--muted-foreground)]">
      <span className={TITLE}>{t("game.dm.screen.dcTitle")}</span>
      {(
        [
          ["easy", 10],
          ["medium", 15],
          ["hard", 20],
          ["veryHard", 25],
        ] as const
      ).map(([level, dc]) => (
        <span key={dc}>
          {t(`game.dm.screen.dc.${level}`)} <b className="text-[var(--foreground)]">{dc}</b>
        </span>
      ))}
    </p>
  );

  if (layout === "pane") {
    return (
      <div className="@container flex flex-col gap-3">
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">{scene}</div>
          {onToggleWide && (
            <button type="button" className={cn(BUTTON, "shrink-0")} aria-pressed={!!wide} onClick={onToggleWide}>
              {t(wide ? "game.dm.screen.narrow" : "game.dm.screen.wide")}
            </button>
          )}
          {onOpenFull && (
            <button type="button" className={cn(BUTTON, "shrink-0")} onClick={onOpenFull}>
              <Maximize2 size={12} aria-hidden="true" />
              {t("game.dm.screen.fullView")}
            </button>
          )}
        </div>
        <div className={cn("grid gap-4", wide && "@[40rem]:grid-cols-2")}>
          <div className="flex min-w-0 flex-col gap-4">
            {trackerBox}
            {party}
            {queueBox}
            {moves}
          </div>
          <div className="flex min-w-0 flex-col gap-4">
            {plan}
            {peopleBox}
            {placesBox}
            {fightsBox}
            {notesBox}
          </div>
        </div>
        {difficulty}
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-[var(--border)] px-4 py-3">
        <h2 className="text-lg font-semibold text-[var(--foreground)]">{t("game.dm.screen.title")}</h2>
        <p className="min-w-0 flex-1 truncate text-xs text-[var(--muted-foreground)]">
          {[screen.place, screen.time, screen.weather].filter(Boolean).join(" · ")}
        </p>
        {onOpenSettings && (
          <button type="button" className={BUTTON} onClick={onOpenSettings}>
            {t("game.dm.screen.settings")}
          </button>
        )}
        <button type="button" className={BUTTON} onClick={onClose} aria-keyshortcuts="Escape">
          <X size={12} aria-hidden="true" />
          {t("game.dm.screen.close")}
        </button>
        <nav
          className="flex w-full gap-1 rounded-lg bg-[var(--secondary)] p-1 lg:hidden"
          aria-label={t("game.dm.screen.title")}
        >
          {(["scene", "party", "people", "notes"] as const).map((id) => (
            <button
              key={id}
              type="button"
              aria-pressed={tab === id}
              onClick={() => setTab(id)}
              className={cn(
                "min-h-9 flex-1 rounded-md text-xs font-medium transition-colors",
                tab === id
                  ? "bg-[var(--primary)] text-[var(--primary-foreground)]"
                  : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]",
              )}
            >
              {t(`game.dm.screen.tab.${id}`)}
            </button>
          ))}
        </nav>
      </header>
      <div className="grid min-h-0 flex-1 gap-4 overflow-y-auto p-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)_minmax(0,1fr)] lg:overflow-hidden">
        {section("party", party, "lg:overflow-y-auto")}
        {section(
          "scene",
          <>
            {scene}
            {trackerBox}
            {plan}
            {queueBox}
            {moves}
          </>,
          "lg:overflow-y-auto",
        )}
        <div
          className={cn(
            "flex min-h-0 flex-col gap-4 lg:overflow-y-auto",
            tab !== "people" && tab !== "notes" && "max-lg:hidden",
          )}
        >
          <div className={cn("flex flex-col gap-4", tab !== "people" && "max-lg:hidden")}>
            {peopleBox}
            {placesBox}
            {fightsBox}
          </div>
          <div className={cn("flex min-h-0 flex-1 flex-col", tab !== "notes" && "max-lg:hidden")}>{notesBox}</div>
        </div>
      </div>
      <footer className="flex flex-wrap items-center gap-3 border-t border-[var(--border)] px-4 py-2.5">
        <div className="min-w-0 flex-1 max-sm:hidden">{difficulty}</div>
        <span className="text-[0.625rem] text-[var(--muted-foreground)] max-lg:hidden">{t("game.dm.screen.keys")}</span>
        <button type="button" className={cn(PRIMARY, "max-sm:flex-1")} onClick={onClose}>
          {t("game.dm.screen.back")}
        </button>
      </footer>
    </div>
  );
}
