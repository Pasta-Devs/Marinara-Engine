import {
  LIMITS,
  diffLorebookRuntimeState,
  isLorebookTimingChanges,
  mergeLorebookTimingChanges,
  readLorebookRuntimeState,
  undoLorebookTimingChanges,
  type LorebookEntryTimingState,
  type LorebookRuntimeState,
  type LorebookTimingChanges,
} from "@marinara-engine/shared";
import type { DB } from "../../db/connection.js";
import { inArray } from "../../db/file-query.js";
import { lorebookEntries } from "../../db/schema/index.js";
import { isDeepStrictEqual } from "../../platform/deep-equal.js";
import type { createChatsStorage } from "../storage/chats.storage.js";
import { parseExtra } from "../../routes/generate/generate-route-utils.js";

type LorebookScanMessage = { role: "user" | "assistant" | "system"; content: string };

export function resolveLorebookGenerationTriggers(
  input: {
    impersonate?: boolean;
    regenerateMessageId?: string | null;
    userMessage?: string | null;
    generationGuide?: string | null;
    generationGuideSource?: "narrator" | "guide" | "game_start" | null;
  },
  chatMode: string,
): string[] {
  const triggers = new Set<string>();
  triggers.add(chatMode === "game" ? "game" : chatMode);

  if (input.impersonate) {
    triggers.add("impersonate");
  } else if (input.regenerateMessageId) {
    triggers.add("swipe");
    triggers.add("regenerate");
  } else if (
    input.generationGuide?.trim() &&
    (input.generationGuideSource === "narrator" || input.generationGuideSource === "guide")
  ) {
    triggers.add("chat");
  } else if (!input.userMessage?.trim()) {
    triggers.add("continue");
    triggers.add("autonomous");
  } else {
    triggers.add("chat");
  }

  return Array.from(triggers);
}

/** Accept only complete intent snapshots emitted by the resolver for this chat mode. */
export function normalizeStoredLorebookGenerationTriggers(value: unknown, chatMode: string): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  return [
    resolveLorebookGenerationTriggers({ userMessage: "input" }, chatMode),
    resolveLorebookGenerationTriggers({}, chatMode),
    resolveLorebookGenerationTriggers({ impersonate: true }, chatMode),
    resolveLorebookGenerationTriggers({ regenerateMessageId: "message" }, chatMode),
  ].find((triggers) => triggers.length === value.length && triggers.every((trigger) => value.includes(trigger)));
}

export function buildLorebookScanMessagesWithGenerationGuide(
  messages: LorebookScanMessage[],
  input: {
    generationGuide?: string | null;
    generationGuideSource?: "narrator" | "guide" | "game_start" | null;
  },
  resolveContent: (value: string) => string = (value) => value,
): LorebookScanMessage[] {
  const guide = input.generationGuide?.trim();
  if (!guide || (input.generationGuideSource !== "narrator" && input.generationGuideSource !== "guide")) {
    return messages;
  }
  const resolvedGuide = resolveContent(guide).trim();
  return resolvedGuide ? [...messages, { role: "user", content: resolvedGuide }] : messages;
}

export function resolveLorebookTokenBudget(meta: Record<string, unknown>): number {
  const raw = meta.lorebookTokenBudget ?? meta.generationLorebookTokenBudget;
  if (typeof raw !== "number" || !Number.isFinite(raw) || raw < 0) {
    return LIMITS.DEFAULT_LOREBOOK_TOKEN_BUDGET;
  }
  return Math.floor(raw);
}

export async function persistLorebookRuntimeState(args: {
  db: DB;
  chats: ReturnType<typeof createChatsStorage>;
  chatId: string;
  fallbackMeta: Record<string, unknown>;
  entryStateOverrides?: Record<string, { ephemeral?: number | null; enabled?: boolean }>;
  entryTimingStates?: Record<string, LorebookEntryTimingState>;
  /** Receives what this write changed, entry by entry, so the reply can record it (#10188). */
  onPersisted?: (changes: LorebookTimingChanges) => void;
}): Promise<Record<string, unknown>> {
  if (args.entryStateOverrides === undefined && args.entryTimingStates === undefined) return {};
  type Overrides = NonNullable<typeof args.entryStateOverrides>;
  type TimingStates = NonNullable<typeof args.entryTimingStates>;
  const beforeOverrides = (args.fallbackMeta.entryStateOverrides ??
    args.fallbackMeta.lorebookEntryStateOverrides ??
    {}) as Overrides;
  const beforeTiming = (args.fallbackMeta.entryTimingStates ??
    args.fallbackMeta.lorebookEntryTimingStates ??
    {}) as TimingStates;
  let persisted: LorebookTimingChanges = {};
  const updated = await args.chats.patchMetadata(args.chatId, async (current) => {
    const currentOverrides = (current.entryStateOverrides ?? current.lorebookEntryStateOverrides ?? {}) as Overrides;
    const currentTiming = (current.entryTimingStates ?? current.lorebookEntryTimingStates ?? {}) as TimingStates;
    const overrides = { ...currentOverrides };
    const timing = { ...currentTiming };
    const changedIds = new Set<string>();
    for (const [before, next] of [
      [beforeOverrides, args.entryStateOverrides],
      [beforeTiming, args.entryTimingStates],
    ] as const) {
      if (!next) continue;
      for (const id of new Set([...Object.keys(before), ...Object.keys(next)])) {
        if (!isDeepStrictEqual(before[id], next[id])) changedIds.add(id);
      }
    }
    // Deletion holds this same metadata queue. Check live IDs inside it, so a
    // late scan cannot recreate state that deletion or an explicit detach cleared.
    const detachedBooks = new Set(
      Array.isArray(args.fallbackMeta.activeLorebookIds)
        ? args.fallbackMeta.activeLorebookIds.filter(
            (id) => !Array.isArray(current.activeLorebookIds) || !current.activeLorebookIds.includes(id),
          )
        : [],
    );
    const entries = changedIds.size
      ? await args.db
          .select({ id: lorebookEntries.id, lorebookId: lorebookEntries.lorebookId, enabled: lorebookEntries.enabled })
          .from(lorebookEntries)
          .where(inArray(lorebookEntries.id, [...changedIds]))
      : [];
    for (const entry of entries) {
      const id = entry.id;
      if (entry.enabled !== "true" || detachedBooks.has(entry.lorebookId)) continue;
      // A user's newer toggle/reset wins over this scan's old snapshot.
      if (!isDeepStrictEqual(currentOverrides[id], beforeOverrides[id])) continue;
      const next = args.entryStateOverrides?.[id];
      if (next?.ephemeral !== undefined && next.ephemeral !== beforeOverrides[id]?.ephemeral) {
        overrides[id] = {
          ...currentOverrides[id],
          ephemeral: next.ephemeral,
          ...(next.ephemeral !== null && next.ephemeral <= 0 && next.enabled === false ? { enabled: false } : {}),
        };
      }
      if (args.entryTimingStates && isDeepStrictEqual(currentTiming[id], beforeTiming[id])) {
        const nextTiming = args.entryTimingStates[id];
        if (nextTiming) timing[id] = nextTiming;
        else delete timing[id];
      }
    }
    persisted = diffLorebookRuntimeState(
      { entryTimingStates: currentTiming, entryStateOverrides: currentOverrides },
      { entryTimingStates: timing, entryStateOverrides: overrides },
    );
    return {
      ...(args.entryStateOverrides !== undefined ? { entryStateOverrides: overrides } : {}),
      ...(args.entryTimingStates !== undefined ? { entryTimingStates: timing } : {}),
    };
  });
  if (!updated) return {};
  args.onPersisted?.(persisted);
  const metadata = parseExtra(updated.metadata);
  return {
    ...(args.entryStateOverrides !== undefined ? { entryStateOverrides: metadata.entryStateOverrides } : {}),
    ...(args.entryTimingStates !== undefined ? { entryTimingStates: metadata.entryTimingStates } : {}),
  };
}

type ScanTiming = Pick<Parameters<typeof persistLorebookRuntimeState>[0], "entryStateOverrides" | "entryTimingStates">;

/** A scan's result applied to the state it read, the way `persistLorebookRuntimeState` writes it. */
function applyScanTiming(state: LorebookRuntimeState, next: ScanTiming): LorebookRuntimeState {
  const timing = { ...state.entryTimingStates };
  const overrides = { ...state.entryStateOverrides };
  if (next.entryTimingStates) {
    for (const id of new Set([...Object.keys(timing), ...Object.keys(next.entryTimingStates)])) {
      const nextTiming = next.entryTimingStates[id];
      if (nextTiming) timing[id] = nextTiming;
      else delete timing[id];
    }
  }
  for (const [id, nextOverride] of Object.entries(next.entryStateOverrides ?? {})) {
    if (nextOverride?.ephemeral === undefined || nextOverride.ephemeral === overrides[id]?.ephemeral) continue;
    overrides[id] = {
      ...overrides[id],
      ephemeral: nextOverride.ephemeral,
      ...(nextOverride.ephemeral !== null && nextOverride.ephemeral <= 0 && nextOverride.enabled === false
        ? { enabled: false }
        : {}),
    };
  }
  return { entryTimingStates: timing, entryStateOverrides: overrides };
}

/**
 * The lorebook timing (sticky, cooldown, delay, ephemeral) one generation reads and writes (#10188).
 *
 * - A new turn persists each scan as before and records what it changed on the first reply it saves afterwards
 *   (`lorebookTimingChanges`). A Continue does the same and adds its changes to the reply's record.
 * - A reroll of the latest reply reads the timing as it was before that reply: the reply's record undone. Its scans
 *   stay in memory, and nothing is written until its swipe is saved (`commit`), so a stopped reroll leaves the chat as
 *   it was. The commit takes the shown swipe's changes back and makes the new swipe's, in one metadata write.
 * - Any other reroll keeps the chat's timing as it is (#10187): a reply with no record (saved before records were kept,
 *   or a later reply of the same turn) has nothing to rewind, and a reply that later replies followed would put its
 *   timing over theirs. An impersonate draft keeps it too.
 */
export function createLorebookTurn(args: {
  chats: ReturnType<typeof createChatsStorage>;
  chatId: string;
  regenerateMessageId?: string | null;
  continueMessageId?: string | null;
  impersonateDraft?: boolean;
}) {
  type Source = { record: unknown; rewinds: boolean };
  let source: Promise<Source> | null = null;
  // The replaced or continued reply's record, as stored when this generation started, and whether a reroll rewinds it.
  const loadSource = () =>
    (source ??= (async (): Promise<Source> => {
      const replyId = args.regenerateMessageId ?? args.continueMessageId;
      if (!replyId) return { record: undefined, rewinds: false };
      if (!args.regenerateMessageId) {
        const message = await args.chats.getMessage(replyId);
        return { record: message ? parseExtra(message.extra).lorebookTimingChanges : undefined, rewinds: false };
      }
      const transcript = await args.chats.listMessages(args.chatId);
      const index = transcript.findIndex((message) => message.id === replyId);
      const record = index >= 0 ? parseExtra(transcript[index]!.extra).lorebookTimingChanges : undefined;
      const laterReply = transcript
        .slice(index + 1)
        .some((message) => message.role === "assistant" || message.role === "narrator");
      return {
        record,
        rewinds: !args.impersonateDraft && index >= 0 && !laterReply && isLorebookTimingChanges(record),
      };
    })());
  let rewound: { before: LorebookRuntimeState; working: LorebookRuntimeState; scanned: boolean } | null = null;
  // A turn's changes not yet given to a saved reply. One generation can save several (a group's responders, Mari's
  // follow-ups); only the first reply after a scan records it, so a later one has no record to rewind.
  let recorded: LorebookTimingChanges | null = null;
  let scannedSinceRecord = false;
  const keepsChatTiming = async () =>
    !!args.impersonateDraft || (!!args.regenerateMessageId && !(await loadSource()).rewinds);

  return {
    /** The timing a scan starts from. */
    async read(meta: Record<string, unknown>): Promise<ScanTiming> {
      const { record, rewinds } = await loadSource();
      if (rewinds) {
        if (!rewound) {
          const before = undoLorebookTimingChanges(readLorebookRuntimeState(meta), [record]);
          rewound = { before, working: before, scanned: false };
        }
        return {
          entryTimingStates: rewound.working.entryTimingStates,
          entryStateOverrides: rewound.working.entryStateOverrides,
        };
      }
      return {
        entryTimingStates: (meta.entryTimingStates as Record<string, LorebookEntryTimingState>) ?? undefined,
        entryStateOverrides:
          (meta.entryStateOverrides as Record<string, { ephemeral?: number | null; enabled?: boolean }>) ?? undefined,
      };
    },
    /** Save a scan's result: persisted for a turn or a Continue, kept in memory for a reroll. */
    async persist(persistArgs: Omit<Parameters<typeof persistLorebookRuntimeState>[0], "onPersisted">) {
      if (await keepsChatTiming()) return {};
      if (args.regenerateMessageId) {
        if (rewound) rewound = { ...rewound, working: applyScanTiming(rewound.working, persistArgs), scanned: true };
        return {};
      }
      scannedSinceRecord = true;
      return persistLorebookRuntimeState({
        ...persistArgs,
        onPersisted: (changes) => {
          recorded = mergeLorebookTimingChanges(recorded, changes);
        },
      });
    },
    /** What to save on the reply's swipe as `lorebookTimingChanges`, or undefined to leave it as it is. */
    async record(): Promise<LorebookTimingChanges | undefined> {
      if (await keepsChatTiming()) return undefined;
      if (args.regenerateMessageId)
        return rewound?.scanned ? diffLorebookRuntimeState(rewound.before, rewound.working) : undefined;
      const since = recorded ?? {};
      const scanned = scannedSinceRecord;
      recorded = null;
      scannedSinceRecord = false;
      if (args.continueMessageId) {
        // A reply saved before records were kept has none to add to.
        const { record } = await loadSource();
        return isLorebookTimingChanges(record) ? mergeLorebookTimingChanges(record, since) : undefined;
      }
      // A reply gets a record even when its scan changed nothing: `{}` is not a missing one.
      return scanned ? since : undefined;
    },
    /**
     * A reroll's swipe is saved: put its timing in place of `replaced`'s, the record of the swipe shown just before
     * the save (the timing the chat holds, also when the user picked another swipe while the reroll ran). Every swipe
     * of the reply starts from the same timing, so undoing that one gives the timing this reroll scanned from.
     * `stale` when another swipe is shown by now: its timing is in place, and this swipe's record never was.
     */
    async commit(
      record: LorebookTimingChanges | undefined,
      saved: { messageId: string; swipeIndex: number },
      replaced: unknown,
    ): Promise<"applied" | "nothing" | "stale"> {
      if (!rewound?.scanned || !record) return "nothing";
      const shown = await args.chats.replayLorebookTimingChanges(args.chatId, [replaced], [record], {
        whileShown: saved,
      });
      return shown ? "applied" : "stale";
    },
  };
}

export function rememberKnowledgeRouterActivatedLorebookIds(
  targetActivated: Set<string>,
  targetExcludedFromKeywordScan: Set<string>,
  result: {
    activatedEntries: Array<{ id: string; matchedKeys: string[] }>;
    budgetSkippedEntries: Array<{ id: string; matchedKeys: string[] }>;
  },
): void {
  for (const entry of result.activatedEntries) {
    if (!entry.matchedKeys.some((key) => !key.startsWith("[semantic:"))) continue;
    targetActivated.add(entry.id);
  }
  for (const entry of result.budgetSkippedEntries) {
    targetExcludedFromKeywordScan.add(entry.id);
  }
}
