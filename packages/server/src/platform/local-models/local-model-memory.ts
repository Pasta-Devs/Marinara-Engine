/**
 * The machine readings and the settings file behind `services/sidecar/local-model-manager.ts`: how much
 * memory a model's placement has (system, unified or graphics memory), and reading and writing
 * `local-models.json`. The manager's slot bookkeeping, idle timers and memory check stay in that file and
 * reach the machine only through these functions.
 */
import { execFile } from "node:child_process";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { freemem, totalmem } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import type { LocalModelMemoryReading } from "@marinara-engine/shared";
import { writeFileAtomicSync } from "../../utils/atomic-write.js";
import { getDataDir } from "../../utils/data-dir.js";
import { dataPath } from "../data-layout.js";
import type { LocalModelPlacement } from "../../services/sidecar/local-model-manager.js";
import { awaitGpuProbe, getGpuProbe, resolveSharedDevice } from "./sidecar-footprint.js";

const execFileAsync = promisify(execFile);
const SETTINGS_DIR = dataPath(getDataDir(), "models");
const SETTINGS_PATH = join(SETTINGS_DIR, "local-models.json");

/** Metal may use about this share of unified memory for a model by default. */
const APPLE_GPU_SHARE = 0.75;

/** The saved settings file's text, or null when there is none. Throws when the file cannot be read. */
export function readLocalModelSettingsText(): string | null {
  if (!existsSync(SETTINGS_PATH)) return null;
  return readFileSync(SETTINGS_PATH, "utf8");
}

export function writeLocalModelSettingsText(text: string): void {
  mkdirSync(SETTINGS_DIR, { recursive: true });
  writeFileAtomicSync(SETTINGS_PATH, text);
}

/** The machine's total system memory in bytes. */
export function systemTotalBytes(): number {
  return totalmem();
}

/** Linux: MemAvailable counts reclaimable cache, which `os.freemem()` may not on older libuv. */
function linuxAvailableBytes(): number | null {
  try {
    const match = /MemAvailable:\s+(\d+)\s+kB/u.exec(readFileSync("/proc/meminfo", "utf8"));
    return match ? Number(match[1]) * 1024 : null;
  } catch {
    return null;
  }
}

/**
 * macOS: `os.freemem()` is only the truly free pages, a small figure on a healthy Mac.
 * Inactive, purgeable and speculative pages are handed out on demand, so they count.
 */
export function parseVmStat(output: string): number | null {
  const pageSize = Number(/page size of (\d+) bytes/u.exec(output)?.[1] ?? 0);
  if (!pageSize) return null;
  const pages = (name: string) => Number(new RegExp(`${name}:\\s+(\\d+)`, "u").exec(output)?.[1] ?? 0);
  return (
    (pages("Pages free") + pages("Pages inactive") + pages("Pages purgeable") + pages("Pages speculative")) * pageSize
  );
}

async function macAvailableBytes(): Promise<number | null> {
  try {
    const { stdout } = await execFileAsync("vm_stat", [], { timeout: 3000 });
    return parseVmStat(stdout);
  } catch {
    return null;
  }
}

async function systemAvailableBytes(): Promise<number> {
  if (process.platform === "linux" || process.platform === "android") return linuxAvailableBytes() ?? freemem();
  if (process.platform === "darwin") return (await macAvailableBytes()) ?? freemem();
  return freemem();
}

export function isAppleSilicon(): boolean {
  return process.platform === "darwin" && process.arch === "arm64";
}

/**
 * The memory a model with this placement is weighed against, or null when Marinara
 * cannot read it (an AMD or Intel card through Vulkan has no portable reading).
 */
export async function readMemoryFor(placement: LocalModelPlacement): Promise<LocalModelMemoryReading | null> {
  if (placement === "cpu" || (placement === "gpu" && isAppleSilicon())) {
    const total = totalmem();
    const available = await systemAvailableBytes();
    if (placement === "gpu") {
      // Metal caps what one process may wire for the GPU below the whole of memory.
      const cap = Math.floor(total * APPLE_GPU_SHARE);
      return { kind: "unified", totalBytes: cap, availableBytes: Math.min(available, cap) };
    }
    return { kind: "system", totalBytes: total, availableBytes: available };
  }
  if (placement === "gpu") {
    const probe = await awaitGpuProbe({ fresh: true });
    const device = resolveSharedDevice(probe.devices, null);
    if (!device) return null;
    return {
      kind: "gpu",
      name: device.name,
      totalBytes: device.totalBytes,
      availableBytes: Math.max(0, device.totalBytes - device.usedBytes),
    };
  }
  return null;
}

/** The same reading without waiting on any probe, for the status page. */
export function readMemoryNow(placement: LocalModelPlacement): LocalModelMemoryReading | null {
  if (placement === "cpu" || (placement === "gpu" && isAppleSilicon())) {
    const total = totalmem();
    const available =
      process.platform === "linux" || process.platform === "android" ? (linuxAvailableBytes() ?? freemem()) : freemem();
    if (placement === "gpu") {
      const cap = Math.floor(total * APPLE_GPU_SHARE);
      return { kind: "unified", totalBytes: cap, availableBytes: Math.min(available, cap) };
    }
    return { kind: "system", totalBytes: total, availableBytes: available };
  }
  if (placement === "gpu") {
    const device = resolveSharedDevice(getGpuProbe().devices, null);
    if (!device) return null;
    return {
      kind: "gpu",
      name: device.name,
      totalBytes: device.totalBytes,
      availableBytes: Math.max(0, device.totalBytes - device.usedBytes),
    };
  }
  return null;
}
