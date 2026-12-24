// The omnibar's own settings, in the omnibar, and since Q2 the home of every omnibar and
// Professor Mari setting. The app's Settings panel keeps one row that opens this view, and
// `settings-registry.ts` lists these controls under the `omnibar` section so search, the Settings
// panel's own search and Mari's links all land here, at the control (`omnibar-setting-<id>`).
//
// A view inside the omnibar card, like Mari's: it covers the list with its own back arrow, and
// Escape or the arrow returns to where you were. It is not a separate `Modal`, so the omnibar's
// dialog, focus and Escape handling stay in one place. Open/closed lives in `ui.store`
// (`omnibarSettings`) so the Settings panel and navigation targets can open it too.

import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { useTranslation } from "react-i18next";
import { Check, ChevronLeft, Lock, Settings2 } from "lucide-react";
import { toast } from "sonner";
import {
  DEFAULT_MARI_CONTEXT_DEPTH,
  DEFAULT_MARI_PERMISSIONS_MODE,
  DEFAULT_MARI_RUNTIME,
  LOCAL_SIDECAR_CONNECTION_ID,
  MAX_MARI_CONTEXT_DEPTH,
  MARI_PERMISSIONS_MODE_LABELS,
  MARI_PERMISSIONS_MODES,
  MARI_RUNTIMES,
  type MariPermissionsMode,
  type MariRuntime,
  type MariWorkspaceStatus,
} from "@marinara-engine/shared";

import { useInDialogFocusScope } from "../../../hooks/use-in-dialog-focus-scope";
import { useSidecarStore } from "../../../stores/sidecar.store";
import {
  MARI_WINDOW_HEIGHT_MIN_REM,
  MARI_WINDOW_HEIGHT_MAX_REM,
  MARI_WINDOW_WIDTH_MIN_REM,
  MARI_WINDOW_WIDTH_MAX_REM,
  OMNIBAR_WINDOW_HEIGHT_MIN_REM,
  OMNIBAR_WINDOW_HEIGHT_MAX_REM,
  OMNIBAR_WINDOW_WIDTH_MIN_REM,
  OMNIBAR_WINDOW_WIDTH_MAX_REM,
  shownMariAppearancePack,
  useUIStore,
} from "../../../stores/ui.store";
import { api } from "../../../lib/api-client";
import { enqueueMariPermissionsModeWrite } from "../../../lib/mari-permissions-write-chain";
import {
  isMariPackReleased,
  isMariPackUnlocked,
  MARI_APPEARANCE_PACKS,
  mariImgLoading,
  playHoursFromMs,
} from "../../../lib/mari-work-animations";
import { useUIStoreAtMinute } from "../../../hooks/use-seasonal-theme";
import { useActivityOverview } from "../../../hooks/use-chat-insights";
import { useFeatureModels, useSetFeatureModels } from "../../../hooks/use-connection-accounts";
import {
  MARI_QUICK_CONNECTION,
  OMNIBAR_ASIDE_DELAY_CHOICES_MS,
  marisConnectionFor,
} from "../../../lib/omnibar-aside-text";
import { useConnections } from "../../../hooks/use-connections";
import { isLanguageGenerationConnection } from "../../../lib/connection-filters";
import { clearOmnibarFrecencyHistory } from "../../../lib/omnibar-frecency";
import { readCommandRankingState, writeCommandRankingState } from "../../../lib/command-center";
import { useLocalizedUiText } from "../../../localization/use-localized-ui-text";
import { HAS_LOCAL_MODELS, RUNS_ON_PHONE } from "../../../lib/build-flags";
import { hasSetting } from "../../../lib/settings-registry";
import { cn } from "../../../lib/utils";
import { ConnectionSelect } from "../../connections/ConnectionSelect";
import { Switch } from "../../ui/Switch";
import { Select } from "../../ui/Select";

/** The anchor a search row, the Settings panel or one of Mari's links scrolls to. */
function anchorId(controlId: string) {
  return `omnibar-setting-${controlId}`;
}

/** One titled group of rows; `bare` skips the hairline group for content that brings its own cards. */
function Section({
  title,
  description,
  bare = false,
  className,
  children,
}: {
  title: string;
  description?: string;
  bare?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className={cn("omnibar-settings-section", className)}>
      <h3 id={headingId} className="omnibar-settings-menu__heading">
        {title}
      </h3>
      {description ? <p className="omnibar-settings-section__description">{description}</p> : null}
      {bare ? children : <div className="mari-edit omnibar-settings-group">{children}</div>}
    </section>
  );
}

/** One window dimension. Reports focus so the sheet can shrink to this slider while it is in use. */
function WindowSizeSlider({
  label,
  visibleLabel,
  min,
  max,
  value,
  onChange,
  anchor,
  action,
  unset = false,
}: {
  label: string;
  visibleLabel: string;
  min: number;
  max: number;
  value: number;
  onChange: (value: number) => void;
  anchor: string;
  action?: ReactNode;
  /** The size is "fit to results": the slider shows its last value, dimmed, until the reader sets one. */
  unset?: boolean;
}) {
  const inputId = useId();
  // The size in pixels at today's text size, like the app's other size sliders ("380 px"); none while it fits itself.
  const rootPx =
    typeof document === "undefined" ? 16 : parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  const valueText = unset ? undefined : `${Math.round(value * rootPx)} px`;
  return (
    <div id={anchor} className="omnibar-settings-size">
      <div className="omnibar-settings-size__head">
        <label htmlFor={inputId} className="omnibar-settings-menu__label">
          {visibleLabel}
        </label>
        {valueText ? (
          <output htmlFor={inputId} className="omnibar-settings-size__value">
            {valueText}
          </output>
        ) : null}
        {action}
      </div>
      <input
        id={inputId}
        type="range"
        aria-label={label}
        min={min}
        max={max}
        step={1}
        value={value}
        data-unset={unset || undefined}
        aria-valuetext={valueText}
        className="min-h-11 w-full accent-[var(--primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ring)]"
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </div>
  );
}

function SettingText({ label, description }: { label: string; description: string }) {
  return (
    <span className="min-w-0">
      <span className="omnibar-settings-menu__label">{label}</span>
      <span className="omnibar-settings-menu__description">{description}</span>
    </span>
  );
}

function SettingRow({
  controlId,
  label,
  description,
  checked,
  onChange,
}: {
  controlId: string;
  label: string;
  description: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <label id={anchorId(controlId)} className="omnibar-settings-menu__row">
      <SettingText label={label} description={description} />
      {/* Named by its row's label outright: WebKit left a switch inside a <label> nameless for VoiceOver (QC panel 6
          p11-18, as panel 3 p4-17 found for the Settings switches). */}
      <Switch checked={checked} onCheckedChange={onChange} aria-label={label} />
    </label>
  );
}

// #5725: Professor Mari's server-authoritative Permissions Mode, moved here from the Settings
// panel. Fetched on mount and written through the dedicated validated PUT; a change applies
// to Mari's next run (an in-flight turn is never aborted by a mode switch).
function PermissionsModeRow() {
  const { t } = useTranslation();
  const localize = useLocalizedUiText();
  const selectId = useId();
  const [mode, setMode] = useState<MariPermissionsMode | null>(null);
  // Sequence local writes so a stale GET (or a stale failure rollback) can never clobber a newer
  // selection. Mari's composer writes the same server setting, but this view mounts fresh on every
  // open, so the one read on mount is current.
  const writeSeqRef = useRef(0);
  useEffect(() => {
    let cancelled = false;
    const seqAtStart = writeSeqRef.current;
    api
      .get<{ mode: MariPermissionsMode }>("/professor-mari/workspace/permissions-mode")
      .then((response) => {
        if (!cancelled && writeSeqRef.current === seqAtStart) setMode(response.mode);
      })
      .catch(() => {
        if (!cancelled) setMode((current) => current ?? DEFAULT_MARI_PERMISSIONS_MODE);
      });
    return () => {
      cancelled = true;
    };
  }, []);
  const currentMode = mode ?? DEFAULT_MARI_PERMISSIONS_MODE;
  const change = async (next: MariPermissionsMode) => {
    const previous = currentMode;
    const writeSeq = ++writeSeqRef.current;
    setMode(next);
    try {
      // The shared chain serializes this against the Mari panel's per-chat writes AND against
      // runs, so a default change here can never race a prompt on an un-overridden chat.
      await enqueueMariPermissionsModeWrite(() =>
        api.put("/professor-mari/workspace/permissions-mode", { mode: next }),
      );
    } catch {
      if (writeSeqRef.current !== writeSeq) return;
      setMode(previous);
      toast.error(t("ui.chat.homeprofessormarichat.couldNotChangeThePermissionsMode"));
    }
  };
  return (
    <div
      id={anchorId("mari-permissions-mode")}
      className="omnibar-settings-menu__row omnibar-settings-menu__row--stacked"
    >
      <div className="min-w-0">
        <span className="omnibar-settings-menu__label">{t("ui.chat.homeprofessormarichat.permissionsMode")}</span>
        <span id={`${selectId}-description`} className="omnibar-settings-menu__description">
          {localize(MARI_PERMISSIONS_MODE_LABELS[currentMode].description)}
        </span>
      </div>
      <Select<MariPermissionsMode>
        id={selectId}
        label={t("ui.chat.homeprofessormarichat.permissionsMode")}
        aria-describedby={`${selectId}-description`}
        className="mari-chrome-field omnibar-settings-sheet__select"
        value={currentMode}
        options={MARI_PERMISSIONS_MODES.map((value) => ({
          value,
          label: localize(MARI_PERMISSIONS_MODE_LABELS[value].label),
        }))}
        onChange={(value) => void change(value)}
      />
    </div>
  );
}

const MARI_RUNTIME_LABEL_KEYS: Record<MariRuntime, string> = {
  classic: "omnibar.settings.mariRuntime.option.classic",
  pi: "omnibar.settings.mariRuntime.option.pi",
};

type MariRuntimeStatus = Pick<MariWorkspaceStatus, "runtimeSelected" | "runtimeActive">;

// #7949: the "read the handbook before the first write" gate. Server-authoritative like the runtime
// below, so Mari cannot lift it; on until the server says otherwise.
function SkillGateRow() {
  const { t } = useTranslation();
  const [enabled, setEnabled] = useState(true);
  const writeSeqRef = useRef(0);
  useEffect(() => {
    let cancelled = false;
    const seqAtStart = writeSeqRef.current;
    api
      .get<{ enabled: boolean }>("/professor-mari/workspace/skill-gate")
      .then((response) => {
        if (!cancelled && writeSeqRef.current === seqAtStart) setEnabled(response.enabled);
      })
      .catch(() => {
        // The toggle keeps the default; a failed read is not worth a toast in a settings view.
      });
    return () => {
      cancelled = true;
    };
  }, []);
  const change = async (next: boolean) => {
    const writeSeq = ++writeSeqRef.current;
    setEnabled(next);
    try {
      await enqueueMariPermissionsModeWrite(() => api.put("/professor-mari/workspace/skill-gate", { enabled: next }));
    } catch {
      if (writeSeqRef.current !== writeSeq) return;
      setEnabled(!next);
      toast.error(t("omnibar.settings.mariSkillGate.couldNotChange"));
    }
  };
  return (
    <SettingRow
      controlId="mari-skill-gate"
      label={t("omnibar.settings.mariSkillGate.label")}
      description={t("omnibar.settings.mariSkillGate.description")}
      checked={enabled}
      onChange={(next) => void change(next)}
    />
  );
}

// Where her per-turn context (the time, attached chats, @ links, notes from earlier turns) goes: that many
// messages before the end of the chat. Server-authoritative like the rows around it; read fresh on each run.
function ContextDepthRow() {
  const { t } = useTranslation();
  const selectId = useId();
  const helpId = useId();
  const [depth, setDepth] = useState(DEFAULT_MARI_CONTEXT_DEPTH);
  const writeSeqRef = useRef(0);
  // What the server holds: a failed write goes back to it, not to a choice that was never saved.
  const savedDepthRef = useRef(DEFAULT_MARI_CONTEXT_DEPTH);
  // Counts successful saves, so a read that answers after a save cannot replace the value that save stored.
  const savedSeqRef = useRef(0);
  useEffect(() => {
    let cancelled = false;
    const seqAtStart = writeSeqRef.current;
    const savedSeqAtStart = savedSeqRef.current;
    api
      .get<{ depth: number }>("/professor-mari/workspace/context-depth")
      .then((response) => {
        if (cancelled) return;
        if (savedSeqRef.current === savedSeqAtStart) savedDepthRef.current = response.depth;
        if (writeSeqRef.current === seqAtStart) setDepth(response.depth);
      })
      .catch(() => {
        // The select keeps the default; a failed read is not worth a toast in a settings view.
      });
    return () => {
      cancelled = true;
    };
  }, []);
  const change = async (next: number) => {
    const writeSeq = ++writeSeqRef.current;
    setDepth(next);
    try {
      await enqueueMariPermissionsModeWrite(() => api.put("/professor-mari/workspace/context-depth", { depth: next }));
      savedDepthRef.current = next;
      savedSeqRef.current += 1;
    } catch {
      if (writeSeqRef.current !== writeSeq) return;
      setDepth(savedDepthRef.current);
      toast.error(t("omnibar.settings.mariContextDepth.couldNotChange"));
    }
  };
  const optionLabel = (value: number) => {
    const label =
      value === 0
        ? t("omnibar.settings.mariContextDepth.option.end")
        : t("omnibar.settings.mariContextDepth.option.back", { count: value });
    return value === DEFAULT_MARI_CONTEXT_DEPTH
      ? t("omnibar.settings.mariContextDepth.option.default", { label })
      : label;
  };
  return (
    <div id={anchorId("mari-context-depth")} className="omnibar-settings-menu__row omnibar-settings-menu__row--stacked">
      <div className="omnibar-settings-menu__label">{t("omnibar.settings.mariContextDepth.label")}</div>
      <Select<string>
        id={selectId}
        label={t("omnibar.settings.mariContextDepth.label")}
        aria-describedby={helpId}
        className="mari-chrome-field omnibar-settings-sheet__select"
        value={String(depth)}
        options={Array.from({ length: MAX_MARI_CONTEXT_DEPTH + 1 }, (_, value) => ({
          value: String(value),
          label: optionLabel(value),
        }))}
        onChange={(value) => void change(Number(value))}
      />
      <span id={helpId} className="omnibar-settings-menu__description">
        {t("omnibar.settings.mariContextDepth.help")}
      </span>
    </div>
  );
}

// Professor Mari's runtime ("classic" or "pi"), the same server-authoritative pattern as the
// Permissions Mode row above. The workspace status answers for her connection, so it also says
// when "pi" is selected but the next run falls back to "classic" there.
function RuntimeRow() {
  const { t } = useTranslation();
  const selectId = useId();
  const helpId = useId();
  const connectionId = useFeatureModels().data?.mariConnectionId ?? null;
  const [status, setStatus] = useState<MariRuntimeStatus | null>(null);
  const writeSeqRef = useRef(0);
  const statusPath = `/professor-mari/workspace/status${
    connectionId ? `?connectionId=${encodeURIComponent(connectionId)}` : ""
  }`;
  useEffect(() => {
    let cancelled = false;
    const seqAtStart = writeSeqRef.current;
    api
      .get<MariWorkspaceStatus>(statusPath)
      .then((response) => {
        if (!cancelled && writeSeqRef.current === seqAtStart) setStatus(response);
      })
      .catch(() => {
        // The select keeps the default; a failed read is not worth a toast in a settings view.
      });
    return () => {
      cancelled = true;
    };
  }, [statusPath]);
  const selected = status?.runtimeSelected ?? DEFAULT_MARI_RUNTIME;
  const fellBack = status !== null && status.runtimeActive !== selected;
  const change = async (next: MariRuntime) => {
    const previous = status;
    const writeSeq = ++writeSeqRef.current;
    setStatus({ runtimeSelected: next, runtimeActive: next });
    try {
      // The Permissions Mode chain is the one a run awaits before it posts a prompt, so a runtime
      // change made here also lands before her next run.
      await enqueueMariPermissionsModeWrite(() => api.put("/professor-mari/workspace/runtime", { runtime: next }));
    } catch {
      if (writeSeqRef.current !== writeSeq) return;
      setStatus(previous);
      toast.error(t("omnibar.settings.mariRuntime.couldNotChange"));
      return;
    }
    // Only the server knows whether this connection can run the choice.
    const fresh = await api.get<MariWorkspaceStatus>(statusPath).catch(() => null);
    if (fresh && writeSeqRef.current === writeSeq) setStatus(fresh);
  };
  return (
    <div id={anchorId("mari-runtime")} className="omnibar-settings-menu__row omnibar-settings-menu__row--stacked">
      <div className="omnibar-settings-menu__label">{t("omnibar.settings.mariRuntime.label")}</div>
      <Select<MariRuntime>
        id={selectId}
        label={t("omnibar.settings.mariRuntime.label")}
        aria-describedby={helpId}
        className="mari-chrome-field omnibar-settings-sheet__select"
        value={selected}
        options={MARI_RUNTIMES.map((value) => ({ value, label: t(MARI_RUNTIME_LABEL_KEYS[value]) }))}
        onChange={(value) => void change(value)}
      />
      <span id={helpId} aria-live="polite" className="omnibar-settings-menu__description">
        {t("omnibar.settings.mariRuntime.help")}
        {fellBack ? (
          <span className="mt-1 block text-[var(--foreground)]">{t("omnibar.settings.mariRuntime.fallback")}</span>
        ) : null}
      </span>
    </div>
  );
}

/**
 * Presets pair the voice with the portraits and stories. A grid of cards,
 * one native radio each: Tab reaches the cards, arrow keys move and select like any radio group,
 * Space or Enter selects, and screen readers hear "radio, checked". The app prefetches only the
 * selected portrait at idle. The grid requests previews once it comes within 200 px of
 * the visible part of this view. The browser's own `loading="lazy"` margin is far larger than this
 * view, so it alone would fetch every preview the moment the view opens.
 *
 * A pack with a play-time rule stays locked (a disabled radio, a lock instead of its preview, so
 * none of its art loads) until Activity's play time reaches the rule. The checked card is the pack
 * that renders, so a stored locked pick shows Basic checked while the pick itself is kept.
 */
function MariPresets() {
  const { t } = useTranslation();
  const baseId = useId();
  const unlockedIds = useUIStore((state) => state.mariUnlockedPackIds);
  const selectPack = useUIStore((state) => state.setMariAppearancePack);
  const now = useUIStoreAtMinute((_, date) => date);
  const packs = MARI_APPEARANCE_PACKS.filter((pack) => isMariPackReleased(pack, unlockedIds, now.getTime()));
  const anyLocked = packs.some((pack) => !isMariPackUnlocked(pack, unlockedIds));
  const playHours = playHoursFromMs(useActivityOverview(anyLocked).data?.playTime.totalMs);
  const selected = useUIStore((state) => shownMariAppearancePack(state, playHours, now).id);
  const gridRef = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const grid = gridRef.current;
    if (!grid || near) return;
    const observer = new IntersectionObserver(
      (entries) => entries.some((entry) => entry.isIntersecting) && setNear(true),
      {
        root: grid.closest(".omnibar-settings-sheet__card"),
        rootMargin: "200px 0px",
      },
    );
    observer.observe(grid);
    return () => observer.disconnect();
  }, [near]);
  return (
    <div
      ref={gridRef}
      id={anchorId("mari-appearance-pack")}
      className="omnibar-settings-packs"
      role="radiogroup"
      aria-label={t("mari.appearancePacks.heading")}
    >
      {packs.map((pack) => {
        const nameId = `${baseId}-${pack.id}-name`;
        const descriptionId = `${baseId}-${pack.id}-description`;
        const locked = !isMariPackUnlocked(pack, unlockedIds, playHours);
        const requirement = pack.unlock
          ? t("mari.appearancePacks.lockedRequirement", { total: pack.unlock.playHours })
          : "";
        return (
          <label
            key={pack.id}
            className="omnibar-settings-pack"
            data-pack={pack.id}
            data-locked={locked || undefined}
            title={locked ? requirement : undefined}
          >
            <input
              type="radio"
              name="mari-appearance-pack"
              className="sr-only"
              disabled={locked}
              checked={selected === pack.id}
              onChange={() => selectPack(pack.id)}
              onKeyDown={(event: KeyboardEvent<HTMLInputElement>) => {
                // A native radio selects on Space and arrows; Enter selects here too.
                if (event.key !== "Enter") return;
                event.preventDefault();
                selectPack(pack.id);
              }}
              aria-labelledby={nameId}
              aria-describedby={descriptionId}
            />
            <span className="omnibar-settings-pack__stage" aria-hidden="true">
              {locked ? (
                <Lock size={28} className="omnibar-settings-pack__lock" />
              ) : (
                <img
                  className="omnibar-settings-pack__sprite"
                  src={near ? pack.poses.profile : undefined}
                  {...mariImgLoading(3)}
                  width={128}
                  height={128}
                  alt=""
                />
              )}
            </span>
            <span id={nameId} className="omnibar-settings-pack__name">
              {t(`mari.appearancePacks.${pack.id}.label`, pack.label)}
            </span>
            <span id={descriptionId} className="omnibar-settings-pack__description">
              {!locked
                ? t(`mari.appearancePacks.${pack.id}.description`, pack.description)
                : playHours === null
                  ? requirement
                  : t("mari.appearancePacks.lockedProgress", {
                      hours: playHours,
                      total: pack.unlock!.playHours,
                    })}
            </span>
            {locked && playHours !== null ? (
              <span className="omnibar-settings-pack__progress" aria-hidden="true">
                <span style={{ width: `${Math.min(100, (playHours / pack.unlock!.playHours) * 100)}%` }} />
              </span>
            ) : null}
            <span className="omnibar-settings-pack__check" aria-hidden="true">
              <Check size={12} strokeWidth={3} />
              {t("mari.appearancePacks.inUse", "In use")}
            </span>
          </label>
        );
      })}
    </div>
  );
}

export function OmnibarSettingsButton({ open, onOpen }: { open: boolean; onOpen: () => void }) {
  const { t } = useTranslation();
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-expanded={open}
      aria-label={t("omnibar.settings.label", "Search and Professor Mari settings")}
      title={t("omnibar.settings.label", "Search and Professor Mari settings")}
      className={cn("omnibar-settings-menu__trigger", open && "omnibar-settings-menu__trigger--open")}
    >
      <Settings2 size={14} />
    </button>
  );
}

export function OmnibarSettingsSheet({
  onClose,
  focusControlId,
  marisConnectionName,
  onClearSearchHistory,
  onSetUpLocalModel,
}: {
  onClose: () => void;
  /** Scrolls to and focuses this setting on open (a search row, the Settings panel, Mari's link). */
  focusControlId: string | null;
  /** The connection Mari uses, which "Same as Mari" follows. Absent when she has none. */
  marisConnectionName?: string | null;
  /** O2: forgets the local frecency history (which results you run most, per surface). */
  onClearSearchHistory: () => void;
  /** Opens the local model setup. Absent where no local model can run. */
  onSetUpLocalModel?: () => void;
}) {
  const { t } = useTranslation();
  const cardRef = useRef<HTMLDivElement>(null);
  // Which window's sliders have focus. While one does, the sheet shrinks to that slider and the window resizes behind it.
  const [sizingGroup, setSizingGroup] = useState<"search" | "mari" | null>(null);

  // Focus moves in on open and back to whatever opened the sheet on close; Escape and Tab stay here.
  const onKeyDown = useInDialogFocusScope(cardRef, onClose);

  // A jump to one setting lands on it: scrolled into view, its control focused. Runs after the
  // focus scope's own effect (declared above), so it wins over the default first-control focus.
  useEffect(() => {
    if (!focusControlId) return;
    const target = cardRef.current?.querySelector<HTMLElement>(`#${anchorId(focusControlId)}`);
    if (!target) return;
    target.scrollIntoView({ block: "center" });
    target
      .querySelector<HTMLElement>("input:checked, input:not([type='radio']), select, button:not([disabled])")
      ?.focus({ preventScroll: true });
  }, [focusControlId]);

  return (
    <div
      className="omnibar-settings-sheet"
      data-component="GlobalOmnibar.Settings"
      data-sizing={sizingGroup ?? undefined}
      onKeyDown={onKeyDown}
    >
      <div
        ref={cardRef}
        role="region"
        aria-labelledby="omnibar-settings-title"
        className="omnibar-settings-sheet__card"
      >
        <header className="omnibar-settings-sheet__header">
          <button
            type="button"
            onClick={onClose}
            aria-label={t("omnibar.settings.back", "Back")}
            className="omnibar-settings-menu__trigger"
          >
            <ChevronLeft size={16} />
          </button>
          <h2 id="omnibar-settings-title">{t("omnibar.settings.label", "Search and Professor Mari settings")}</h2>
        </header>

        <OmnibarSettingsControls
          marisConnectionName={marisConnectionName}
          onClearSearchHistory={onClearSearchHistory}
          onSetUpLocalModel={onSetUpLocalModel}
          onSizingGroupChange={setSizingGroup}
        />
      </div>
    </div>
  );
}

/**
 * Every Search and Professor Mari setting, as rows. The classic layout shows them in the omnibar's own
 * settings view (the sheet above); the new layout shows them in Settings › General.
 */
export function OmnibarSettingsControls({
  marisConnectionName,
  onClearSearchHistory,
  onSetUpLocalModel,
  onSizingGroupChange,
}: {
  /** The connection Mari uses, which "Same as Mari" follows. Absent when she has none. */
  marisConnectionName?: string | null;
  /** O2: forgets the local frecency history (which results you run most, per surface). */
  onClearSearchHistory: () => void;
  /** Opens the local model setup. Absent where no local model can run. */
  onSetUpLocalModel?: () => void;
  /** The sheet shrinks to the window-size sliders while one has focus, so the window behind shows. */
  onSizingGroupChange?: (group: "search" | "mari" | null) => void;
}) {
  const { t } = useTranslation();
  const connectionSelectId = useId();
  const windowHeightRem = useUIStore((state) => state.mariWindowHeightRem);
  const setWindowHeightRem = useUIStore((state) => state.setMariWindowHeightRem);
  const windowWidthRem = useUIStore((state) => state.mariWindowWidthRem);
  const setWindowWidthRem = useUIStore((state) => state.setMariWindowWidthRem);
  const searchWindowHeightRem = useUIStore((state) => state.omnibarWindowHeightRem);
  const setSearchWindowHeightRem = useUIStore((state) => state.setOmnibarWindowHeightRem);
  const searchWindowWidthRem = useUIStore((state) => state.omnibarWindowWidthRem);
  const setSearchWindowWidthRem = useUIStore((state) => state.setOmnibarWindowWidthRem);
  // Focus can move between a group's sliders and its Automatic button; the group stays active until focus leaves it.
  const sizingFocus = (group: "search" | "mari") => ({
    onFocus: () => onSizingGroupChange?.(group),
    onBlur: (event: FocusEvent<HTMLDivElement>) => {
      if (!event.currentTarget.contains(event.relatedTarget)) onSizingGroupChange?.(null);
    },
  });

  const suggestionsEnabled = useUIStore((state) => state.omnibarSuggestionsEnabled);
  const setSuggestionsEnabled = useUIStore((state) => state.setOmnibarSuggestionsEnabled);
  const asideEnabled = useUIStore((state) => state.omnibarAsideEnabled);
  const setAsideEnabled = useUIStore((state) => state.setOmnibarAsideEnabled);
  const { data: featureModels } = useFeatureModels();
  const setFeatureModels = useSetFeatureModels();
  const asideConnectionId = featureModels?.omnibarAsideConnectionId ?? LOCAL_SIDECAR_CONNECTION_ID;
  const setAsideConnectionId = (id: string) => {
    setFeatureModels.mutate({ omnibarAsideConnectionId: id });
  };
  const asideDelayMs = useUIStore((state) => state.omnibarAsideDelayMs);
  const setAsideDelayMs = useUIStore((state) => state.setOmnibarAsideDelayMs);
  const editViewMode = useUIStore((state) => state.mariEditViewMode);
  const setEditViewMode = useUIStore((state) => state.setMariEditViewMode);
  const mariSuggestionsEnabled = useUIStore((state) => state.professorMariSuggestionsEnabled);
  const setMariSuggestionsEnabled = useUIStore((state) => state.setProfessorMariSuggestionsEnabled);
  const enterToSendMari = useUIStore((state) => state.enterToSendProfessorMari);
  const setEnterToSendMari = useUIStore((state) => state.setEnterToSendProfessorMari);
  const miniMariEnabled = useUIStore((state) => state.chibiProfessorMariEnabled);
  const setMiniMariEnabled = useUIStore((state) => state.setChibiProfessorMariEnabled);
  const localModelDownloaded = useSidecarStore((state) => state.modelDownloaded);

  const usesLocalModel = asideConnectionId === LOCAL_SIDECAR_CONNECTION_ID;

  return (
    <>
      <Section title={t("omnibar.settings.search.heading", "Search")}>
        <SettingRow
          controlId="omnibar-suggestions"
          label={t("omnibar.settings.suggestions.label", "Offer to improve a field")}
          description={t(
            "omnibar.settings.suggestions.description",
            "While you edit a field, Search offers to have Professor Mari improve it.",
          )}
          checked={suggestionsEnabled}
          onChange={setSuggestionsEnabled}
        />
        <div id={anchorId("omnibar-search-history")} className="omnibar-settings-menu__row">
          <SettingText
            label={t("omnibar.settings.history.clear.label", "Search history")}
            description={t(
              "omnibar.settings.history.clear.description",
              "Search lists the results you pick most first. Kept on this device only.",
            )}
          />
          <button
            type="button"
            className="mari-chrome-control mari-chrome-control--compact"
            aria-label={t("omnibar.settings.history.clear.action", "Clear search history")}
            onClick={onClearSearchHistory}
          >
            {t("omnibar.settings.history.clear.button", "Clear")}
          </button>
        </div>
      </Section>

      <Section title={t("omnibar.settings.quickAnswers.heading", "Quick answers")}>
        <SettingRow
          controlId="quick-answers"
          label={t("omnibar.settings.aside.label", "Quick answers in Search")}
          description={t(
            "omnibar.settings.aside.description",
            "When you type a question, Professor Mari answers in up to three sentences from the docs. She sees only what you typed and changes nothing.",
          )}
          checked={asideEnabled}
          onChange={setAsideEnabled}
        />
        <div
          id={anchorId("quick-answer-model")}
          className="omnibar-settings-menu__row omnibar-settings-menu__row--stacked"
        >
          <label htmlFor={connectionSelectId} className="min-w-0">
            <span className="omnibar-settings-menu__label">
              {t("omnibar.settings.aside.connection.label", "Answer with")}
            </span>
            <span className="omnibar-settings-menu__description">
              {t(
                "omnibar.settings.aside.connection.description",
                "Gets only your search text, never your chats, memories or the field you edit.",
              )}
              {/* A disabled control says why (QC panel 7, p3-22). */}
              {asideEnabled ? null : (
                <span className="ml-1">
                  {t("omnibar.settings.aside.connection.offReason", "Turn on Quick answers in Search to choose.")}
                </span>
              )}
            </span>
          </label>
          <ConnectionSelect
            job={t("connections.picker.job.search")}
            id={connectionSelectId}
            // A phone has no local model to fall back to, so nothing is chosen until the user picks one.
            value={RUNS_ON_PHONE && usesLocalModel ? null : asideConnectionId}
            defaultLabel={RUNS_ON_PHONE ? t("connections.defaults.chooseModel") : undefined}
            disabled={!asideEnabled}
            onChange={(id) => setAsideConnectionId(id ?? LOCAL_SIDECAR_CONNECTION_ID)}
            includeLocalSidecar
            extraOptions={
              marisConnectionName
                ? [
                    {
                      value: MARI_QUICK_CONNECTION,
                      label: t("omnibar.settings.aside.connection.mari", "Same as Professor Mari ({{name}})", {
                        name: marisConnectionName,
                      }),
                    },
                  ]
                : []
            }
          />
          {asideEnabled && usesLocalModel && !localModelDownloaded ? (
            <p className="omnibar-settings-sheet__note">
              {RUNS_ON_PHONE
                ? t("omnibar.aside.needsModel")
                : t(
                    "omnibar.settings.aside.localMissingNote",
                    "No local model is downloaded, so quick answers are off. Download one or choose a connection.",
                  )}
              {onSetUpLocalModel ? (
                <button
                  type="button"
                  onClick={onSetUpLocalModel}
                  className="font-semibold underline underline-offset-2"
                >
                  {t("omnibar.aside.setUpLocalModel", "Set up a local model")}
                </button>
              ) : null}
            </p>
          ) : null}
          {asideEnabled && !usesLocalModel ? (
            <p className="omnibar-settings-sheet__note">
              {t(
                "omnibar.settings.aside.remoteNote",
                "Each quick answer is one request to this connection and may cost money.",
              )}
            </p>
          ) : null}
        </div>
        <div id={anchorId("quick-answer-delay")} className="omnibar-settings-menu__row">
          <SettingText
            label={t("omnibar.settings.aside.delay.label", "Wait after typing")}
            description={t(
              "omnibar.settings.aside.delay.description",
              "How long Search waits before Professor Mari writes a quick answer.",
            )}
          />
          <span className="omnibar-settings-menu__segmented">
            {OMNIBAR_ASIDE_DELAY_CHOICES_MS.map((delayMs) => (
              <button
                key={delayMs}
                type="button"
                aria-pressed={asideDelayMs === delayMs}
                disabled={!asideEnabled}
                onClick={() => setAsideDelayMs(delayMs)}
              >
                {t("omnibar.settings.aside.delay.seconds", "{{seconds}} s", { seconds: delayMs / 1_000 })}
              </button>
            ))}
          </span>
        </div>
      </Section>

      <Section title={t("omnibar.settings.searchWindow.heading", "Search window")} className="hidden sm:block">
        <div className="omnibar-settings-size-row" data-size-group="search" {...sizingFocus("search")}>
          <WindowSizeSlider
            anchor={anchorId("omnibar-window-height")}
            label={t("omnibar.settings.searchWindowHeight.label", "Search window height")}
            visibleLabel={t("omnibar.settings.windowSize.height", "Height")}
            min={OMNIBAR_WINDOW_HEIGHT_MIN_REM}
            max={OMNIBAR_WINDOW_HEIGHT_MAX_REM}
            value={searchWindowHeightRem ?? OMNIBAR_WINDOW_HEIGHT_MIN_REM}
            onChange={setSearchWindowHeightRem}
            unset={searchWindowHeightRem === null}
            action={
              <button
                type="button"
                aria-pressed={searchWindowHeightRem === null}
                onClick={() => setSearchWindowHeightRem(null)}
                className="omnibar-settings-size__fit"
              >
                {t("omnibar.settings.windowSize.automatic", "Automatic")}
              </button>
            }
          />
          <WindowSizeSlider
            anchor={anchorId("omnibar-window-width")}
            label={t("omnibar.settings.searchWindowWidth.label", "Search window width")}
            visibleLabel={t("omnibar.settings.windowSize.width", "Width")}
            min={OMNIBAR_WINDOW_WIDTH_MIN_REM}
            max={OMNIBAR_WINDOW_WIDTH_MAX_REM}
            value={searchWindowWidthRem}
            onChange={setSearchWindowWidthRem}
          />
        </div>
      </Section>

      <Section title={t("omnibar.settings.mariWindow.heading", "Professor Mari window")} className="hidden sm:block">
        <div className="omnibar-settings-size-row" data-size-group="mari" {...sizingFocus("mari")}>
          <WindowSizeSlider
            anchor={anchorId("mari-window-height")}
            label={t("omnibar.settings.windowHeight.label", "Professor Mari window height")}
            visibleLabel={t("omnibar.settings.windowSize.height", "Height")}
            min={MARI_WINDOW_HEIGHT_MIN_REM}
            max={MARI_WINDOW_HEIGHT_MAX_REM}
            value={windowHeightRem}
            onChange={setWindowHeightRem}
          />
          <WindowSizeSlider
            anchor={anchorId("mari-window-width")}
            label={t("omnibar.settings.windowWidth.label", "Professor Mari window width")}
            visibleLabel={t("omnibar.settings.windowSize.width", "Width")}
            min={MARI_WINDOW_WIDTH_MIN_REM}
            max={MARI_WINDOW_WIDTH_MAX_REM}
            value={windowWidthRem}
            onChange={setWindowWidthRem}
          />
        </div>
      </Section>

      <Section title={t("omnibar.settings.mari.heading", "Professor Mari")}>
        <PermissionsModeRow />
        {hasSetting("mari-runtime") && <RuntimeRow />}
        <ContextDepthRow />
        <SkillGateRow />
        <SettingRow
          controlId="professor-mari-suggestions"
          label={t("settings.controls.professorMariSuggestions.label")}
          description={t("settings.controls.professorMariSuggestions.help")}
          checked={mariSuggestionsEnabled}
          onChange={setMariSuggestionsEnabled}
        />
        <div id={anchorId("mari-edit-view")} className="omnibar-settings-menu__row">
          <SettingText
            label={t("omnibar.settings.editView.label", "Change cards open in")}
            description={t("omnibar.settings.editView.description", "Easy shows a summary. Raw shows every field.")}
          />
          <span className="omnibar-settings-menu__segmented">
            {(["easy", "raw"] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                aria-pressed={editViewMode === mode}
                onClick={() => setEditViewMode(mode)}
              >
                {mode === "easy"
                  ? t("ui.chat.databaseworkspaceapprovalcard.easyView")
                  : t("ui.chat.databaseworkspaceapprovalcard.rawView")}
              </button>
            ))}
          </span>
        </div>
        <SettingRow
          controlId="mari-send-on-enter"
          label={t("omnibar.settings.sendOnEnter.label", "Enter sends to Professor Mari")}
          description={t(
            "omnibar.settings.sendOnEnter.description",
            "When off, Enter adds a new line and Ctrl/Command+Enter sends. Saved on this device only.",
          )}
          checked={enterToSendMari}
          onChange={setEnterToSendMari}
        />
      </Section>

      <Section title={t("omnibar.settings.around.heading", "Around the app")}>
        <SettingRow
          controlId="mini-mari"
          label={t("settings.controls.miniMari.label")}
          description={t("settings.controls.miniMari.help")}
          checked={miniMariEnabled}
          onChange={setMiniMariEnabled}
        />
      </Section>

      <Section
        bare
        title={t("omnibar.settings.appearance.heading", "Professor Mari presets")}
        description={t(
          "omnibar.settings.appearance.description",
          "Pick how Mari looks and talks in her chat, Search, Home and the top bar.",
        )}
      >
        <MariPresets />
      </Section>
    </>
  );
}

/**
 * New layout: the same rows inside Settings › General, with what the omnibar used to hand the sheet worked
 * out here (Mari's connection for "Same as Mari", clearing the search history, the local model setup).
 */
export function OmnibarSettingsInline() {
  const connections = useConnections();
  const { data: featureModels } = useFeatureModels();
  const languageConnections = useMemo(
    () =>
      (connections.data ?? []).flatMap((value) => {
        if (!value || typeof value !== "object" || Array.isArray(value)) return [];
        const record = value as Record<string, unknown>;
        if (typeof record.id !== "string" || typeof record.name !== "string") return [];
        if (!isLanguageGenerationConnection({ provider: typeof record.provider === "string" ? record.provider : null }))
          return [];
        // `/connections` sends these as "true"/"false" strings.
        return [
          {
            id: record.id,
            name: record.name,
            isDefault: String(record.isDefault) === "true",
            defaultForAgents: String(record.defaultForAgents) === "true",
          },
        ];
      }),
    [connections.data],
  );
  const marisConnection = marisConnectionFor(languageConnections, featureModels?.mariConnectionId ?? null);
  return (
    <div className="omnibar-settings-inline" data-component="Settings.OmnibarSettings">
      <OmnibarSettingsControls
        marisConnectionName={marisConnection?.name ?? null}
        onClearSearchHistory={() => {
          clearOmnibarFrecencyHistory();
          // The older ranking store (the "Recent" group) records the same uses, so both are cleared.
          writeCommandRankingState({ ...readCommandRankingState(), recent: [] });
        }}
        onSetUpLocalModel={!HAS_LOCAL_MODELS ? undefined : () => useSidecarStore.getState().setShowDownloadModal(true)}
      />
    </div>
  );
}
