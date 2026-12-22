/**
 * One place that looks after every model Marinara runs on this machine.
 *
 * Each built-in model keeps its own process and its own start and stop code: the chat
 * model (main sidecar), the utility model, the embedding model and the decision model.
 * What they did not have was anything looking across them. This adds two things:
 *
 * 1. Unload when unused. One setting for all of them, like Ollama's keep-alive: a model
 *    nobody has asked anything for that long stops and frees its memory, and starts
 *    again on its next request. Every slot already starts on demand, so nothing else
 *    changes for the caller.
 *
 * 2. A memory check before a model loads. The model's expected size is weighed against
 *    what the machine has free (graphics memory on NVIDIA, unified memory on Apple
 *    silicon, system memory for anything on the CPU). When it does not fit, other
 *    built-in models that are not working on anything are unloaded, least recently used
 *    first. When it still does not fit, the model starts anyway (estimates can be wrong,
 *    and llama.cpp falls back to the CPU) and the slot carries a warning the page shows.
 *
 * Slots register a small handle; nothing here imports a slot's service, so a slot's
 * file can depend on this one without a cycle.
 */
import {
  LOCAL_MODEL_IDLE_UNLOAD_CHOICES,
  LOCAL_MODEL_DEFAULT_SETTINGS,
  type LocalModelMemoryReading,
  type LocalModelSettings,
  type LocalModelSlotId,
  type LocalModelSlotStatus,
  type LocalModelsStatus,
} from "@marinara-engine/shared";
import { logger } from "../../lib/logger.js";
import {
  isAppleSilicon,
  readLocalModelSettingsText,
  readMemoryFor,
  readMemoryNow,
  writeLocalModelSettingsText,
} from "../../platform/local-models/local-model-memory.js";

export { isAppleSilicon, parseVmStat, readMemoryFor } from "../../platform/local-models/local-model-memory.js";

/** Left free beside a model: the OS, the browser and Marinara itself need room too. */
const RAM_HEADROOM_BYTES = 1_500_000_000;
const GPU_HEADROOM_BYTES = 500_000_000;

/** Where a model's weights live, which decides which memory it is weighed against. */
export type LocalModelPlacement = "gpu" | "cpu" | "unknown";

export interface LocalModelSlotHandle {
  id: LocalModelSlotId;
  label: () => string;
  /** The process is up (or starting) and holding memory. */
  isLoaded: () => boolean;
  /** Bytes the loaded model holds (measured when possible), or what it is expected to want. */
  footprintBytes: () => number | null;
  placement: () => LocalModelPlacement;
  /** Stop the process. The next request starts it again. */
  unload: (reason: "idle" | "memory") => Promise<void>;
}

type SlotState = {
  handle: LocalModelSlotHandle;
  active: number;
  lastUsedAt: number | null;
  idleTimer: ReturnType<typeof setTimeout> | null;
  unloadedForIdleAt: number | null;
  unloadedForMemoryAt: number | null;
  memoryWarning: string | null;
};

function formatGb(bytes: number): string {
  return `${(bytes / 1_000_000_000).toFixed(1)} GB`;
}

function readSettings(): LocalModelSettings {
  try {
    const text = readLocalModelSettingsText();
    if (text === null) return { ...LOCAL_MODEL_DEFAULT_SETTINGS };
    const raw = JSON.parse(text) as Partial<LocalModelSettings>;
    return normalizeSettings(raw);
  } catch (error) {
    logger.warn(error, "[local-models] Unreadable settings; using defaults");
    return { ...LOCAL_MODEL_DEFAULT_SETTINGS };
  }
}

export function normalizeSettings(raw: Partial<LocalModelSettings>): LocalModelSettings {
  const minutes = raw.idleUnloadMinutes;
  return {
    idleUnloadMinutes:
      typeof minutes === "number" && (LOCAL_MODEL_IDLE_UNLOAD_CHOICES as readonly number[]).includes(minutes)
        ? minutes
        : LOCAL_MODEL_DEFAULT_SETTINGS.idleUnloadMinutes,
  };
}

/** Two placements compete for the same memory. */
function sharesMemory(left: LocalModelPlacement, right: LocalModelPlacement): boolean {
  if (left === "unknown" || right === "unknown") return false;
  // On Apple silicon the graphics card and the CPU use one pool of memory.
  if (isAppleSilicon()) return true;
  return left === right;
}

// the manager

class LocalModelManager {
  private slots = new Map<LocalModelSlotId, SlotState>();
  private loadedSettings: LocalModelSettings | null = null;
  /** Replaced by regressions so the memory check can be driven without a real machine's numbers. */
  private readMemory: (placement: LocalModelPlacement) => Promise<LocalModelMemoryReading | null> = readMemoryFor;
  /** Replaced by regressions so the idle timer can run in milliseconds. */
  private minuteMs = 60_000;

  setTestHooks(hooks: {
    readMemory?: (placement: LocalModelPlacement) => Promise<LocalModelMemoryReading | null>;
    minuteMs?: number;
  }): void {
    if (hooks.readMemory) this.readMemory = hooks.readMemory;
    if (hooks.minuteMs) this.minuteMs = hooks.minuteMs;
  }

  /** Read on first use, so importing this module does no disk work. */
  private get settings(): LocalModelSettings {
    return (this.loadedSettings ??= readSettings());
  }

  private set settings(next: LocalModelSettings) {
    this.loadedSettings = next;
  }

  register(handle: LocalModelSlotHandle): void {
    const existing = this.slots.get(handle.id);
    if (existing) {
      existing.handle = handle;
      return;
    }
    this.slots.set(handle.id, {
      handle,
      active: 0,
      lastUsedAt: null,
      idleTimer: null,
      unloadedForIdleAt: null,
      unloadedForMemoryAt: null,
      memoryWarning: null,
    });
  }

  private state(id: LocalModelSlotId): SlotState | null {
    return this.slots.get(id) ?? null;
  }

  getSettings(): LocalModelSettings {
    return { ...this.settings };
  }

  updateSettings(patch: Partial<LocalModelSettings>): LocalModelSettings {
    const next = normalizeSettings({ ...this.settings, ...patch });
    // Saved first: a write that fails or is refused (a phone keeps no settings file, #11270) leaves the old value.
    writeLocalModelSettingsText(`${JSON.stringify(next, null, 2)}\n`);
    this.settings = next;
    // A new limit counts from now for every model that is up.
    for (const slot of this.slots.values()) {
      if (slot.handle.isLoaded() && slot.active === 0) this.armIdleTimer(slot);
      else this.clearIdleTimer(slot);
    }
    return this.getSettings();
  }

  /**
   * Mark a request as started on `id`. Returns the call that marks it finished; that
   * call is safe to make more than once.
   */
  begin(id: LocalModelSlotId): () => void {
    const slot = this.state(id);
    if (!slot) return () => {};
    slot.active += 1;
    slot.lastUsedAt = Date.now();
    slot.unloadedForIdleAt = null;
    slot.unloadedForMemoryAt = null;
    this.clearIdleTimer(slot);
    let finished = false;
    return () => {
      if (finished) return;
      finished = true;
      slot.active = Math.max(0, slot.active - 1);
      slot.lastUsedAt = Date.now();
      if (slot.active === 0 && slot.handle.isLoaded()) this.armIdleTimer(slot);
    };
  }

  async track<T>(id: LocalModelSlotId, work: () => Promise<T>): Promise<T> {
    const end = this.begin(id);
    try {
      return await work();
    } finally {
      end();
    }
  }

  isBusy(id: LocalModelSlotId): boolean {
    return (this.state(id)?.active ?? 0) > 0;
  }

  /** A slot's process became ready: count its idle time from now. */
  noteLoaded(id: LocalModelSlotId): void {
    const slot = this.state(id);
    if (!slot) return;
    slot.lastUsedAt ??= Date.now();
    slot.unloadedForIdleAt = null;
    slot.unloadedForMemoryAt = null;
    if (slot.active === 0) this.armIdleTimer(slot);
  }

  /** A slot's process stopped, for whatever reason. */
  noteStopped(id: LocalModelSlotId): void {
    const slot = this.state(id);
    if (slot) this.clearIdleTimer(slot);
  }

  private clearIdleTimer(slot: SlotState): void {
    if (slot.idleTimer) clearTimeout(slot.idleTimer);
    slot.idleTimer = null;
  }

  private armIdleTimer(slot: SlotState): void {
    this.clearIdleTimer(slot);
    const minutes = this.settings.idleUnloadMinutes;
    if (!minutes) return;
    slot.idleTimer = setTimeout(() => {
      slot.idleTimer = null;
      if (slot.active > 0 || !slot.handle.isLoaded()) return;
      logger.info(`[local-models] ${slot.handle.label()} unused for ${minutes} min; unloading to free memory`);
      slot.unloadedForIdleAt = Date.now();
      void slot.handle.unload("idle").catch((error) => {
        logger.warn(error, `[local-models] Could not unload ${slot.handle.label()}`);
      });
    }, minutes * this.minuteMs);
    slot.idleTimer.unref?.();
  }

  /**
   * Make room before `id` loads a model that wants `neededBytes` of `placement` memory.
   *
   * Never refuses: it unloads idle models that share the memory when that helps, and
   * otherwise records a warning for the slot's page. Returns that warning.
   */
  async prepareToLoad(
    id: LocalModelSlotId,
    neededBytes: number | null,
    placement: LocalModelPlacement,
  ): Promise<string | null> {
    const slot = this.state(id);
    if (slot) slot.memoryWarning = null;
    if (!neededBytes || neededBytes <= 0) return null;
    let reading: LocalModelMemoryReading | null;
    try {
      reading = await this.readMemory(placement);
    } catch (error) {
      logger.debug(error, "[local-models] Memory reading failed");
      return null;
    }
    if (!reading) return null;
    const headroom = reading.kind === "gpu" ? GPU_HEADROOM_BYTES : RAM_HEADROOM_BYTES;
    if (neededBytes > reading.totalBytes - headroom) {
      // Bigger than the whole device: unloading others cannot help.
      return this.warn(
        slot,
        `${slot?.handle.label() ?? id} needs about ${formatGb(neededBytes)}, more than this machine's ${formatGb(reading.totalBytes)}. It may fail to load or run very slowly.`,
      );
    }
    let available = reading.availableBytes - headroom;
    if (neededBytes <= available) return null;

    const others = [...this.slots.values()]
      .filter(
        (other) =>
          other.handle.id !== id &&
          other.active === 0 &&
          other.handle.isLoaded() &&
          sharesMemory(other.handle.placement(), placement),
      )
      .sort((left, right) => (left.lastUsedAt ?? 0) - (right.lastUsedAt ?? 0));
    for (const other of others) {
      if (neededBytes <= available) break;
      const freed = other.handle.footprintBytes() ?? 0;
      logger.info(
        `[local-models] Unloading ${other.handle.label()} (idle) to make room for ${slot?.handle.label() ?? id}`,
      );
      try {
        other.unloadedForMemoryAt = Date.now();
        await other.handle.unload("memory");
        available += freed;
      } catch (error) {
        logger.warn(error, `[local-models] Could not unload ${other.handle.label()}`);
      }
    }
    if (neededBytes <= available) return null;
    return this.warn(
      slot,
      `${slot?.handle.label() ?? id} needs about ${formatGb(neededBytes)} and about ${formatGb(Math.max(0, reading.availableBytes))} is free. Close other apps or unload another model if it fails to load or runs slowly.`,
    );
  }

  private warn(slot: SlotState | null, message: string): string {
    logger.warn(`[local-models] ${message}`);
    if (slot) slot.memoryWarning = message;
    return message;
  }

  getMemoryWarning(id: LocalModelSlotId): string | null {
    return this.state(id)?.memoryWarning ?? null;
  }

  slotStatus(id: LocalModelSlotId): LocalModelSlotStatus | null {
    const slot = this.state(id);
    if (!slot) return null;
    return {
      id,
      label: slot.handle.label(),
      loaded: slot.handle.isLoaded(),
      busy: slot.active > 0,
      lastUsedAt: slot.lastUsedAt,
      unloadedForIdleAt: slot.handle.isLoaded() ? null : slot.unloadedForIdleAt,
      unloadedForMemoryAt: slot.handle.isLoaded() ? null : slot.unloadedForMemoryAt,
      memoryWarning: slot.memoryWarning,
      footprintBytes: slot.handle.isLoaded() ? slot.handle.footprintBytes() : null,
      placement: slot.handle.placement(),
    };
  }

  getStatus(): LocalModelsStatus {
    const slots = [...this.slots.keys()]
      .map((id) => this.slotStatus(id))
      .filter((slot): slot is LocalModelSlotStatus => slot !== null);
    return {
      settings: this.getSettings(),
      slots,
      memory: {
        system: readMemoryNow("cpu"),
        gpu: readMemoryNow("gpu"),
      },
    };
  }
}

export const localModelManager = new LocalModelManager();
