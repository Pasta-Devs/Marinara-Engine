import type {
  GenerationFallbackAgent,
  GenerationFallbackNotice,
  GenerationFallbackNotifier,
} from "@marinara-engine/shared";
import { createAsyncContext } from "../../platform/async-context.js";
export type { GenerationFallbackNotice, GenerationFallbackNotifier } from "@marinara-engine/shared";

export const GENERATION_FALLBACK_HEADER = "X-Marinara-Fallback-Used";

const fallbackNotifierContext = createAsyncContext<GenerationFallbackNotifier>();
const fallbackAgentsContext = createAsyncContext<GenerationFallbackAgent[]>();
const fallbackStartContext = createAsyncContext<() => void>();

export function runWithGenerationFallbackNotifier<T>(notifier: GenerationFallbackNotifier, callback: () => T): T {
  return fallbackNotifierContext.run(notifier, callback);
}

/** Names the agents a request runs for, so a fallback inside it says whose request failed over (#10017). */
export function runWithFallbackAgents<T>(agents: GenerationFallbackAgent[], callback: () => T): T {
  return fallbackAgentsContext.run(agents, callback);
}

export function currentFallbackAgents(): GenerationFallbackAgent[] | undefined {
  return fallbackAgentsContext.getStore();
}

/**
 * Hears that a request made inside `callback` goes to its fallback, because its first connection failed. The notifier
 * above does not hear every one: a provider built with a notifier of its own reports there instead.
 */
export function runWithFallbackListener<T>(onFallbackStart: () => void, callback: () => T): T {
  return fallbackStartContext.run(onFallbackStart, callback);
}

/** The first connection is given up, and its fallback is asked next. */
export function markFallbackStart(): void {
  fallbackStartContext.getStore()?.();
}

export async function notifyGenerationFallback(notice: GenerationFallbackNotice): Promise<void> {
  await fallbackNotifierContext.getStore()?.(notice);
}

export function encodeGenerationFallbackNotice(notice: GenerationFallbackNotice): string {
  return encodeURIComponent(JSON.stringify(notice));
}
