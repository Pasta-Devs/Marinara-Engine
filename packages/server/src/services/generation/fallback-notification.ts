import { AsyncLocalStorage } from "node:async_hooks";

import type {
  GenerationFallbackAgent,
  GenerationFallbackNotice,
  GenerationFallbackNotifier,
} from "@marinara-engine/shared";
export type {
  GenerationFallbackAgent,
  GenerationFallbackCategory,
  GenerationFallbackNotice,
  GenerationFallbackNotifier,
} from "@marinara-engine/shared";

export const GENERATION_FALLBACK_HEADER = "X-Marinara-Fallback-Used";

const fallbackNotifierContext = new AsyncLocalStorage<GenerationFallbackNotifier>();
const fallbackAgentsContext = new AsyncLocalStorage<GenerationFallbackAgent[]>();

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

export async function notifyGenerationFallback(notice: GenerationFallbackNotice): Promise<void> {
  await fallbackNotifierContext.getStore()?.(notice);
}

export function encodeGenerationFallbackNotice(notice: GenerationFallbackNotice): string {
  return encodeURIComponent(JSON.stringify(notice));
}
