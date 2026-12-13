// ──────────────────────────────────────────────
// Home "Things to try": the next three tasks in the Things to try widget, and the full list by trail
// (See all). Show me opens the spot; a task ticks itself when Marinara sees it done, or by hand.
// ──────────────────────────────────────────────
import { onRovingTabsKeyDown } from "../../hooks/roving-tabs";
import { useState, type ComponentType, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import {
  AudioLines,
  BookOpen,
  Check,
  ChevronDown,
  Dices,
  Drama,
  GitBranch,
  Images,
  Lock,
  MessageCircle,
  Paintbrush,
  Palette,
  PanelsTopLeft,
  SlidersHorizontal,
  Sparkles,
  Undo2,
  Users,
  X,
  type LucideProps,
} from "lucide-react";
import { DISCOVERY_TRAILS, type DiscoveryTrailId } from "@marinara-engine/shared";
import { cn } from "../../lib/utils";
import { isApplePlatform } from "../../lib/command-center";
import {
  THINGS_TO_TRY_BY_ID,
  THINGS_TO_TRY_TASKS,
  THINGS_TO_TRY_TRAIL_NAMES,
  isTaskUnlocked,
  taskFitsDevice,
  thingsToTryTaskKey,
  thingsToTryTrailKey,
  type ThingsToTryTask,
} from "../../lib/things-to-try";
import { skipThing, tickThing, unskipThing, untickThing } from "../../lib/things-to-try-progress";
import { useRunFeatureStep } from "../../hooks/use-feature-show";
import { useThingsToTry } from "../../hooks/use-things-to-try";
import { useGuideQuests } from "../../hooks/use-guide-quests";
import { AI_BASICS_QUESTS, type GuideQuest } from "../../lib/guide-quests";
import { markGuideQuestDone, skipGuideQuest } from "../../lib/guide-quests-progress";
import { startGuideQuest } from "../../stores/guide-card.store";
import { useUIStore } from "../../stores/ui.store";
import { useOverhaulLook } from "../../stores/overhaul.store";
import {
  AI_BASICS_ICON,
  AiBasicsList,
  DEEP_DIVE_GROUP_ICONS,
  DeepDiveList,
  useGuideQuestText,
} from "./HomeGuideQuests";

export const THINGS_TO_TRY_TRAIL_ICONS: Record<DiscoveryTrailId, ComponentType<LucideProps>> = {
  core: Sparkles,
  characters: Users,
  gallery: Images,
  conversation: MessageCircle,
  roleplay: Drama,
  lore: BookOpen,
  story: GitBranch,
  game: Dices,
  prompts: SlidersHorizontal,
  look: Palette,
  extras: AudioLines,
  workspace: PanelsTopLeft,
  themes: Paintbrush,
};

function useTaskText() {
  const { t } = useTranslation();
  // The search task names the shortcut this keyboard uses (⌘K on a Mac, iPad or iPhone).
  const keys = isApplePlatform() ? "⌘K" : "Ctrl+K";
  return {
    t,
    title: (task: ThingsToTryTask) => t(thingsToTryTaskKey(task.id), task.title, { keys }),
    trail: (trail: DiscoveryTrailId) => t(thingsToTryTrailKey(trail), THINGS_TO_TRY_TRAIL_NAMES[trail]),
  };
}

/** How long Show me's ring stays on a button. */
const RING_MS = 6000;

/**
 * Rings a visible button on the page (its data-tour name) and moves focus to it, as the first-chat tips ring theirs.
 * False when it isn't on screen, so Show me opens the guide instead.
 */
function ringButton(name: string): boolean {
  const button = [...document.querySelectorAll<HTMLElement>(`[data-tour="${CSS.escape(name)}"]`)].find(
    (element) => element.getClientRects().length > 0,
  );
  if (!button) return false;
  // After the See all window has closed and handed focus back.
  window.setTimeout(() => {
    button.setAttribute("data-ov-tip-target", "");
    button.focus({ preventScroll: true });
    button.scrollIntoView({ block: "nearest" });
    const clear = () => {
      button.removeAttribute("data-ov-tip-target");
      button.removeEventListener("click", clear);
    };
    button.addEventListener("click", clear);
    window.setTimeout(clear, RING_MS);
  }, 120);
  return true;
}

/** Show me: the task's own step, or its guide when it has none or the step can't run here. */
function useShowTask(beforeRun?: () => void) {
  const runStep = useRunFeatureStep();
  return (task: ThingsToTryTask) => {
    beforeRun?.();
    if (task.show?.kind === "search") {
      useUIStore.getState().setOmnibarOpen(true);
      return;
    }
    if (task.show?.kind === "ring") {
      if (ringButton(task.show.target)) return;
    } else if (task.show && runStep(task.show)) return;
    const touch = typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches;
    useUIStore.getState().openModal("docs-viewer", { initialDoc: (touch && task.touchGuide) || task.guide });
  };
}

const iconButton =
  "mari-things-to-try__icon-button grid h-7 w-7 shrink-0 place-items-center rounded-lg text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--home-module-accent,var(--marinara-app-accent-solid))] pointer-coarse:h-9 pointer-coarse:w-9";

type WidgetRow = { kind: "task"; task: ThingsToTryTask } | { kind: "quest"; quest: GuideQuest };

/**
 * The widget's rows. An AI basics tour that was started and not finished leads. Once Things to try's
 * Core trail is done, one deep dive (most relevant first) takes the last row, and deep dives fill any
 * rows Things to try has run out of.
 */
function useWidgetRows(): { ready: boolean; rows: WidgetRow[] } {
  const things = useThingsToTry();
  const quests = useGuideQuests();
  const rows: WidgetRow[] = [];
  if (quests.state.offer === "taught") {
    const basics = AI_BASICS_QUESTS.find((quest) => !quests.done.has(quest.id));
    if (basics) rows.push({ kind: "quest", quest: basics });
  }
  const deep = quests.coreDone ? quests.nextDeep : [];
  const taskRoom = 3 - rows.length - (deep.length && things.next.length >= 3 - rows.length ? 1 : 0);
  rows.push(...things.next.slice(0, Math.max(0, taskRoom)).map((task): WidgetRow => ({ kind: "task", task })));
  if (rows.length < 3 && quests.coreDone) {
    // pickDeepDives order: one per group, most relevant group first.
    for (const quest of quests.nextDeepMany) {
      if (rows.length >= 3) break;
      rows.push({ kind: "quest", quest });
    }
  }
  return { ready: things.ready, rows };
}

const rowButton =
  "mari-home-widget-shortcut flex h-full min-h-0 min-w-0 flex-1 items-center gap-2.5 rounded-xl px-2 text-left transition-colors hover:bg-[color-mix(in_srgb,var(--home-module-accent)_10%,var(--accent))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--home-module-accent)]";
const rowIcon =
  "mari-things-to-try__trail-icon grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-[color-mix(in_srgb,var(--home-module-accent)_14%,transparent)] text-[var(--home-module-accent-text,var(--home-module-accent))]";

/** The widget body: three rows, each one Show me, with Done and Skip beside it. */
export function ThingsToTryWidget({ fallback }: { fallback: ReactNode }) {
  const { t, title, trail } = useTaskText();
  const questText = useGuideQuestText();
  const { ready, rows } = useWidgetRows();
  const showTask = useShowTask();

  if (!ready) {
    return (
      <div className="grid h-full grid-rows-3 gap-1" aria-busy="true">
        {[0, 1, 2].map((index) => (
          <span key={index} className="rounded-xl bg-[color-mix(in_srgb,var(--home-module-accent)_5%,transparent)]" />
        ))}
      </div>
    );
  }
  // Everything done or skipped: the widget goes back to the guide links.
  if (!rows.length) return <>{fallback}</>;

  return (
    <div
      className="mari-home-widget-shortcut-list mari-things-to-try grid h-full grid-rows-3 gap-1"
      data-component="HomeThingsToTry.Widget"
    >
      {rows.map((row) => {
        if (row.kind === "quest") {
          const quest = row.quest;
          const basics = quest.set === "basics";
          const Icon = basics
            ? AI_BASICS_ICON
            : DEEP_DIVE_GROUP_ICONS[quest.group as keyof typeof DEEP_DIVE_GROUP_ICONS];
          const label = questText.title(quest);
          return (
            <div key={quest.id} className="flex min-h-0 items-center gap-1" data-guide-quest={quest.id}>
              <button
                type="button"
                onClick={() => startGuideQuest(quest.id)}
                title={t("guideQuests.openHint", "Open the guide at this passage")}
                className={rowButton}
              >
                <span className={rowIcon}>
                  <Icon size="0.95rem" aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <span className="mari-home-widget-shortcut__title line-clamp-1 text-xs font-bold max-md:line-clamp-2">
                    {label}
                  </span>
                  <span className="mari-home-widget-shortcut__description line-clamp-1 text-[0.65rem] text-[var(--muted-foreground)]">
                    {basics
                      ? t("guideQuests.tabBasics", "AI basics")
                      : t("guideQuests.card.deepEyebrow", "Deep dive · {{group}}", {
                          group: questText.group(quest.group as Parameters<typeof questText.group>[0]),
                        })}
                  </span>
                </span>
              </button>
              {/* A deep dive is ticked by Got it on its card (V-22); its row keeps Skip, in the same place. */}
              {basics ? (
                <button
                  type="button"
                  className={iconButton}
                  onClick={() => markGuideQuestDone(quest.id)}
                  aria-label={t("thingsToTry.markDoneNamed", "Mark done: {{task}}", { task: label })}
                  title={t("thingsToTry.markDone", "Mark done")}
                >
                  <Check size="0.9rem" aria-hidden="true" />
                </button>
              ) : (
                <span aria-hidden="true" className="h-7 w-7 shrink-0 pointer-coarse:h-9 pointer-coarse:w-9" />
              )}
              {basics ? (
                <span aria-hidden="true" className="h-7 w-7 shrink-0 pointer-coarse:h-9 pointer-coarse:w-9" />
              ) : (
                <button
                  type="button"
                  className={iconButton}
                  onClick={() => skipGuideQuest(quest.id)}
                  aria-label={t("thingsToTry.skipNamed", "Skip: {{task}}", { task: label })}
                  title={t("thingsToTry.skip", "Skip, don't show again")}
                >
                  <X size="0.9rem" aria-hidden="true" />
                </button>
              )}
            </div>
          );
        }
        const task = row.task;
        const Icon = THINGS_TO_TRY_TRAIL_ICONS[task.trail];
        return (
          <div key={task.id} className="flex min-h-0 items-center gap-1" data-things-to-try-task={task.id}>
            <button
              type="button"
              onClick={() => showTask(task)}
              title={t("thingsToTry.showMeHint", "Show me where")}
              className={rowButton}
            >
              <span className={rowIcon}>
                <Icon size="0.95rem" aria-hidden="true" />
              </span>
              <span className="min-w-0">
                {/* Phones: a long task wraps to two lines instead of being cut (PH-9). */}
                <span className="mari-home-widget-shortcut__title line-clamp-1 text-xs font-bold max-md:line-clamp-2">
                  {title(task)}
                </span>
                <span className="mari-home-widget-shortcut__description line-clamp-1 text-[0.65rem] text-[var(--muted-foreground)]">
                  {trail(task.trail)}
                </span>
              </span>
            </button>
            <button
              type="button"
              className={iconButton}
              onClick={() => tickThing(task.id)}
              aria-label={t("thingsToTry.markDoneNamed", "Mark done: {{task}}", { task: title(task) })}
              title={t("thingsToTry.markDone", "Mark done")}
            >
              <Check size="0.9rem" aria-hidden="true" />
            </button>
            <button
              type="button"
              className={iconButton}
              onClick={() => skipThing(task.id)}
              aria-label={t("thingsToTry.skipNamed", "Skip: {{task}}", { task: title(task) })}
              title={t("thingsToTry.skip", "Skip, don't show again")}
            >
              <X size="0.9rem" aria-hidden="true" />
            </button>
          </div>
        );
      })}
    </div>
  );
}

/** The header button: See all, with how many are done. */
export function ThingsToTrySeeAll({ onOpen }: { onOpen: () => void }) {
  const { t } = useTranslation();
  const things = useThingsToTry();
  return (
    <button
      type="button"
      onClick={onOpen}
      className="ov-hit-y relative z-[2] shrink-0 rounded-lg px-2 py-1 text-xs font-bold text-[var(--home-module-accent-text,var(--home-module-accent))] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--home-module-accent)]"
    >
      {/* No "0/127" before the first one is done: a long to-do count put newcomers off (QC panel Dec 1, p1-03).
          Until the core trail is finished it counts only that ("9/127" was still a scary number, p1-14). */}
      {things.ready && things.doneCount > 0
        ? things.coreFinished
          ? t("thingsToTry.seeAllCount", "See all ({{done}} of {{total}})", {
              done: things.doneCount,
              total: things.total,
            })
          : t("thingsToTry.seeAllCore", "See all ({{done}} of {{total}} to start)", {
              done: things.coreDoneCount,
              total: things.coreTotal,
            })
        : t("thingsToTry.seeAll", "See all")}
    </button>
  );
}

function TaskRow({
  task,
  done,
  skipped,
  ticked,
  locked,
  onShow,
}: {
  task: ThingsToTryTask;
  done: boolean;
  skipped: boolean;
  ticked: boolean;
  locked: boolean;
  onShow: (task: ThingsToTryTask) => void;
}) {
  const { t, title } = useTaskText();
  const after = task.after
    .map((group) =>
      group
        .map((id) => (THINGS_TO_TRY_BY_ID.get(id) ? title(THINGS_TO_TRY_BY_ID.get(id)!) : id))
        .join(t("thingsToTry.or", " or ")),
    )
    .join("; ");
  return (
    <li
      className={cn(
        // Phones: the actions go under the title, so a long title isn't squeezed into a narrow column (PH-9).
        "flex items-center gap-2 rounded-xl px-2 py-1.5 max-md:flex-wrap max-md:gap-y-0.5",
        (done || skipped) && "text-[var(--muted-foreground)]",
      )}
      data-things-to-try-task={task.id}
      data-state={done ? "done" : skipped ? "skipped" : locked ? "locked" : "open"}
    >
      <span
        className={cn(
          "grid h-5 w-5 shrink-0 place-items-center rounded-full border",
          done
            ? "border-transparent bg-[var(--marinara-app-accent-solid,var(--primary))] text-[var(--primary-foreground)]"
            : "border-[var(--border)]",
        )}
        aria-hidden="true"
      >
        {done ? <Check size="0.7rem" strokeWidth={3} /> : locked ? <Lock size="0.6rem" /> : null}
      </span>
      <span className="min-w-0 flex-1">
        <span className={cn("block text-sm", done && "line-through decoration-1", skipped && "italic")}>
          {title(task)}
        </span>
        {locked && !done ? (
          <span className="block text-[0.7rem] text-[var(--muted-foreground)]">
            {t("thingsToTry.after", "After: {{tasks}}", { tasks: after })}
          </span>
        ) : skipped ? (
          <span className="block text-[0.7rem]">{t("thingsToTry.skipped", "Skipped")}</span>
        ) : null}
      </span>
      <span className="flex shrink-0 items-center gap-1 max-md:basis-full max-md:pl-7 max-md:[[dir=rtl]_&]:pl-0 max-md:[[dir=rtl]_&]:pr-7">
        {!done ? (
          <button
            type="button"
            onClick={() => onShow(task)}
            aria-label={t("thingsToTry.showMeNamed", "Show me: {{task}}", { task: title(task) })}
            className="rounded-lg px-2 py-1 text-xs font-bold text-[var(--marinara-app-accent-text,var(--primary))] hover:bg-[var(--accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--marinara-app-accent-solid)] pointer-coarse:min-h-9"
          >
            {t("thingsToTry.showMe", "Show me")}
          </button>
        ) : null}
        {done ? (
          ticked ? (
            <button
              type="button"
              className={iconButton}
              onClick={() => untickThing(task.id)}
              aria-label={t("thingsToTry.undoNamed", "Undo done: {{task}}", { task: title(task) })}
              title={t("thingsToTry.undo", "Undo")}
            >
              <Undo2 size="0.9rem" aria-hidden="true" />
            </button>
          ) : null
        ) : (
          <>
            <button
              type="button"
              className={iconButton}
              onClick={() => tickThing(task.id)}
              aria-label={t("thingsToTry.markDoneNamed", "Mark done: {{task}}", { task: title(task) })}
              title={t("thingsToTry.markDone", "Mark done")}
            >
              <Check size="0.9rem" aria-hidden="true" />
            </button>
            {skipped ? (
              <button
                type="button"
                className={iconButton}
                onClick={() => unskipThing(task.id)}
                aria-label={t("thingsToTry.unskipNamed", "Show again: {{task}}", { task: title(task) })}
                title={t("thingsToTry.unskip", "Show again")}
              >
                <Undo2 size="0.9rem" aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                className={iconButton}
                onClick={() => skipThing(task.id)}
                aria-label={t("thingsToTry.skipNamed", "Skip: {{task}}", { task: title(task) })}
                title={t("thingsToTry.skip", "Skip, don't show again")}
              >
                <X size="0.9rem" aria-hidden="true" />
              </button>
            )}
          </>
        )}
      </span>
    </li>
  );
}

type SeeAllTab = "things" | "basics" | "deep";

/** See all: Things to try by trail, then AI basics and Deep dives as their own tabs. */
export function ThingsToTryList({ onClose, links }: { onClose: () => void; links: ReactNode }) {
  const { t } = useTranslation();
  const [tab, setTab] = useState<SeeAllTab>("things");
  const overhaulLook = useOverhaulLook();
  const tabs: { id: SeeAllTab; label: string }[] = [
    { id: "things", label: t("guideQuests.tabThings", "Things to try") },
    { id: "basics", label: t("guideQuests.tabBasics", "AI basics") },
    { id: "deep", label: t("guideQuests.tabDeep", "Deep dives") },
  ];
  return (
    <div className="space-y-4" data-component="HomeThingsToTry.SeeAll">
      <div
        role="tablist"
        aria-label={t("thingsToTry.windowTitle", "Things to try")}
        onKeyDown={(event) => onRovingTabsKeyDown(event)}
        // New layout: the overhaul's underline tabs (like Settings), not filled pills.
        className={
          overhaulLook ? "ov-linetabs" : "flex gap-1 rounded-xl border border-[var(--border)] bg-[var(--card)] p-1"
        }
      >
        {tabs.map((entry) => (
          <button
            key={entry.id}
            type="button"
            role="tab"
            aria-selected={tab === entry.id}
            tabIndex={tab === entry.id ? 0 : -1}
            data-see-all-tab={entry.id}
            onClick={() => setTab(entry.id)}
            className={
              overhaulLook
                ? cn("ov-linetabs__tab", tab === entry.id && "is-on")
                : cn(
                    "min-h-8 flex-1 rounded-lg px-2 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--marinara-app-accent-solid)] pointer-coarse:min-h-10",
                    tab === entry.id
                      ? "bg-[var(--marinara-app-accent-solid,var(--primary))] text-[var(--primary-foreground)]"
                      : "text-[var(--muted-foreground)] hover:bg-[var(--accent)] hover:text-[var(--foreground)]",
                  )
            }
          >
            {entry.label}
          </button>
        ))}
      </div>
      <div role="tabpanel">
        {tab === "things" ? (
          <ThingsToTryTrails onClose={onClose} links={links} />
        ) : tab === "basics" ? (
          <AiBasicsList onClose={onClose} />
        ) : (
          <DeepDiveList onClose={onClose} />
        )}
      </div>
    </div>
  );
}

/** Things to try tab: every trail with its tasks, Engine trails first, then the ones only this layout has. */
function ThingsToTryTrails({ onClose, links }: { onClose: () => void; links: ReactNode }) {
  const { t, trail } = useTaskText();
  const things = useThingsToTry(true, { reuse: true });
  const showTask = useShowTask(onClose);
  // Trails start folded, except the ones the widget is suggesting from, so the list opens quickly.
  const [openTrails, setOpenTrails] = useState<Set<DiscoveryTrailId>>(
    () => new Set(things.next.map((task) => task.trail)),
  );
  const toggleTrail = (trail: DiscoveryTrailId) =>
    setOpenTrails((current) => {
      const next = new Set(current);
      if (next.has(trail)) next.delete(trail);
      else next.add(trail);
      return next;
    });
  const parts = [
    { id: "engine", label: t("thingsToTry.partEngine", "Marinara Engine") },
    { id: "kolacheee", label: t("thingsToTry.partLayout", "Only in this layout") },
  ] as const;

  return (
    <div className="space-y-4" data-component="HomeThingsToTry.List">
      <p className="text-xs leading-relaxed text-[var(--muted-foreground)]">
        {t(
          "thingsToTry.intro",
          "Small things to try, one feature each. Most tick themselves when Marinara sees them done; tick the rest yourself. Finish a trail for an Explorer achievement. The Docs cover everything else.",
        )}
      </p>
      <div className="flex flex-wrap gap-2">{links}</div>
      {parts.map((part) => (
        <section key={part.id} className="space-y-3" aria-label={part.label}>
          <h3 className="px-1 text-xs font-bold uppercase tracking-wide text-[var(--muted-foreground)]">
            {part.label}
          </h3>
          {DISCOVERY_TRAILS.filter((entry) => entry.part === part.id).map((entry) => {
            const tasks = THINGS_TO_TRY_TASKS.filter(
              (task) => task.trail === entry.id && taskFitsDevice(task, things.touch),
            );
            // Counted as Home's "See all (n/N to start)" counts Core (QC panel 7, p1-11): optional tasks aren't part
            // of the total, and a Core task no longer needed counts as settled.
            const counted = tasks.filter((task) => !task.optional);
            const doneHere =
              entry.id === "core" ? things.coreDoneCount : counted.filter((task) => things.done.has(task.id)).length;
            const totalHere = entry.id === "core" ? things.coreTotal : counted.length;
            const Icon = THINGS_TO_TRY_TRAIL_ICONS[entry.id];
            const expanded = openTrails.has(entry.id);
            return (
              <section
                key={entry.id}
                className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-1.5"
                data-things-to-try-trail={entry.id}
              >
                <h4>
                  <button
                    type="button"
                    aria-expanded={expanded}
                    onClick={() => toggleTrail(entry.id)}
                    className="flex min-h-9 w-full items-center gap-2 rounded-xl px-2 text-left hover:bg-[var(--accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--marinara-app-accent-solid)]"
                  >
                    <Icon
                      size="1rem"
                      aria-hidden="true"
                      className="shrink-0 text-[var(--marinara-app-accent-text,var(--primary))]"
                    />
                    <span className="min-w-0 flex-1 truncate text-sm font-bold">{trail(entry.id)}</span>
                    <span className="shrink-0 text-xs tabular-nums text-[var(--muted-foreground)]">
                      {things.finished.includes(entry.id)
                        ? t("thingsToTry.trailDone", "Done")
                        : t("thingsToTry.trailCount", "{{done}} of {{total}}", { done: doneHere, total: totalHere })}
                    </span>
                    <ChevronDown
                      size="0.9rem"
                      aria-hidden="true"
                      className={cn(
                        "shrink-0 text-[var(--muted-foreground)] transition-transform",
                        expanded && "rotate-180",
                      )}
                    />
                  </button>
                </h4>
                {expanded ? (
                  <ul className="grid gap-0.5 pt-1">
                    {tasks.map((task) => (
                      <TaskRow
                        key={task.id}
                        task={task}
                        done={things.done.has(task.id)}
                        skipped={things.skipped.has(task.id)}
                        ticked={things.ticked.has(task.id)}
                        locked={!isTaskUnlocked(task, things.done)}
                        onShow={showTask}
                      />
                    ))}
                  </ul>
                ) : null}
              </section>
            );
          })}
        </section>
      ))}
    </div>
  );
}
