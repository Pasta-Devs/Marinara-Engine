// Game: Auto-Journal Service
//
// Builds a structured journal from committed game
// state snapshots — no LLM summarization needed.

import type { GameMap, GameNpc, QuestProgress } from "@marinara-engine/shared";
import { getGameMapsFromMeta } from "./map-position.service.js";
import { parseStoredJson } from "./game-chat-records.js";

// Types

export interface JournalEntry {
  timestamp: string;
  type: "location" | "npc" | "combat" | "quest" | "item" | "event" | "note";
  title: string;
  content: string;
  readableType?: "note" | "book";
  sourceMessageId?: string;
  sourceSegmentIndex?: number;
}

export interface QuestEntry {
  id: string;
  name: string;
  status: "active" | "completed" | "failed";
  description: string;
  objectives: string[];
  discoveredAt: string;
  completedAt?: string;
}

export interface Journal {
  /** All chronological entries */
  entries: JournalEntry[];
  /** Active and completed quests */
  quests: QuestEntry[];
  /** Locations discovered */
  locations: string[];
  /** NPC interaction log */
  npcLog: Array<{ npcName: string; interactions: string[] }>;
  /** Inventory changes log */
  inventoryLog: Array<{
    item: string;
    action: "acquired" | "used" | "lost" | "removed" | "sold";
    quantity: number;
    timestamp: string;
  }>;
}

function getReadableEntryKey(title: string, content: string): string {
  return `${title.replace(/\r\n/g, "\n").trim()}\u0000${content.replace(/\r\n/g, "\n").trim()}`;
}

function normalizeReadableTitle(title: string, readableType?: "note" | "book"): string {
  const trimmed = title.trim();
  if (trimmed) return trimmed;
  return readableType === "book" ? "Book" : "Note";
}

function normalizeReadableType(title: string, readableType?: "note" | "book"): "note" | "book" {
  if (readableType === "book" || readableType === "note") return readableType;
  return title.trim().toLowerCase() === "book" ? "book" : "note";
}

// Builder Functions

/** Create an empty journal. */
export function createJournal(): Journal {
  return {
    entries: [],
    quests: [],
    locations: [],
    npcLog: [],
    inventoryLog: [],
  };
}

/** Add a location discovery to the journal. */
export function addLocationEntry(journal: Journal, location: string, description: string = ""): Journal {
  if (journal.locations.includes(location)) return journal;

  return {
    ...journal,
    locations: [...journal.locations, location],
    entries: [
      ...journal.entries,
      {
        timestamp: new Date().toISOString(),
        type: "location",
        title: `Discovered: ${location}`,
        content: description || `The party arrived at ${location}.`,
      },
    ],
  };
}

/** Add an NPC interaction to the journal. */
export function addNpcEntry(journal: Journal, npc: GameNpc, interaction: string): Journal {
  const normalizedInteraction = interaction.trim();
  if (!normalizedInteraction) return journal;

  const existing = journal.npcLog.find((n) => n.npcName === npc.name);
  const updatedLog = existing
    ? journal.npcLog.map((n) =>
        n.npcName === npc.name && !n.interactions.includes(normalizedInteraction)
          ? { ...n, interactions: [...n.interactions, normalizedInteraction] }
          : n,
      )
    : [...journal.npcLog, { npcName: npc.name, interactions: [normalizedInteraction] }];

  const hasEntry = journal.entries.some(
    (entry) =>
      entry.type === "npc" && entry.title === `${npc.emoji} ${npc.name}` && entry.content === normalizedInteraction,
  );

  return {
    ...journal,
    npcLog: updatedLog,
    entries: hasEntry
      ? journal.entries
      : [
          ...journal.entries,
          {
            timestamp: new Date().toISOString(),
            type: "npc",
            title: `${npc.emoji} ${npc.name}`,
            content: normalizedInteraction,
          },
        ],
  };
}

/** Add a combat event to the journal. */
export function addCombatEntry(journal: Journal, description: string, outcome: "victory" | "defeat" | "fled"): Journal {
  return {
    ...journal,
    entries: [
      ...journal.entries,
      {
        timestamp: new Date().toISOString(),
        type: "combat",
        title: `Combat: ${outcome}`,
        content: description,
      },
    ],
  };
}

/** Add or update a quest in the journal. */
export function upsertQuest(
  journal: Journal,
  quest: Omit<QuestEntry, "discoveredAt"> & { discoveredAt?: string },
): Journal {
  const existing = journal.quests.find((q) => q.id === quest.id);

  if (existing) {
    const updated = journal.quests.map((q) =>
      q.id === quest.id
        ? {
            ...q,
            name: quest.name || q.name,
            status: quest.status,
            description: quest.description || q.description,
            objectives: quest.objectives.length > 0 ? quest.objectives : q.objectives,
            completedAt: quest.status === "completed" ? new Date().toISOString() : q.completedAt,
          }
        : q,
    );
    return { ...journal, quests: updated };
  }

  const newQuest: QuestEntry = {
    ...quest,
    discoveredAt: quest.discoveredAt ?? new Date().toISOString(),
  };

  return {
    ...journal,
    quests: [...journal.quests, newQuest],
    entries: [
      ...journal.entries,
      {
        timestamp: new Date().toISOString(),
        type: "quest",
        title: `Quest: ${quest.name}`,
        content: quest.description,
      },
    ],
  };
}

/** Add an inventory change. */
export function addInventoryEntry(
  journal: Journal,
  item: string,
  action: "acquired" | "used" | "lost" | "removed" | "sold",
  quantity: number = 1,
): Journal {
  const normalizedItem = typeof item === "string" ? item.trim() : "";
  if (!normalizedItem) return journal;

  const now = new Date();
  const lastEntry = journal.inventoryLog[journal.inventoryLog.length - 1];
  if (lastEntry) {
    const lastTime = Date.parse(lastEntry.timestamp);
    const isRecentDuplicate =
      lastEntry.item.trim().toLowerCase() === normalizedItem.toLowerCase() &&
      lastEntry.action === action &&
      lastEntry.quantity === quantity &&
      Number.isFinite(lastTime) &&
      now.getTime() - lastTime <= 10_000;
    if (isRecentDuplicate) return journal;
  }

  const actionLabel =
    action === "acquired"
      ? "Found"
      : action === "used"
        ? "Used"
        : action === "removed"
          ? "Removed"
          : action === "sold"
            ? "Sold"
            : "Lost";

  return {
    ...journal,
    inventoryLog: [...journal.inventoryLog, { item: normalizedItem, action, quantity, timestamp: now.toISOString() }],
    entries: [
      ...journal.entries,
      {
        timestamp: now.toISOString(),
        type: "item",
        title: `${actionLabel}: ${normalizedItem}`,
        content: `${quantity}x ${normalizedItem} ${action}.`,
      },
    ],
  };
}

/** Add a general event entry. */
export function addEventEntry(journal: Journal, title: string, content: string): Journal {
  return {
    ...journal,
    entries: [...journal.entries, { timestamp: new Date().toISOString(), type: "event", title, content }],
  };
}

/** Add or update a readable note or book entry (shown in the Library tab). */
export function addNoteEntry(
  journal: Journal,
  title: string,
  content: string,
  options: {
    readableType?: "note" | "book";
    sourceMessageId?: string;
    sourceSegmentIndex?: number;
  } = {},
): Journal {
  const readableType = normalizeReadableType(title, options.readableType);
  const normalizedTitle = normalizeReadableTitle(title, readableType);
  const normalizedContent = content.replace(/\r\n/g, "\n").trim();
  const sourceMessageId =
    typeof options.sourceMessageId === "string" && options.sourceMessageId.trim()
      ? options.sourceMessageId.trim()
      : undefined;
  const sourceSegmentIndex = Number.isInteger(options.sourceSegmentIndex) ? options.sourceSegmentIndex : undefined;

  const updateExistingEntry = (matcher: (entry: JournalEntry) => boolean): Journal | null => {
    const existingIndex = journal.entries.findIndex((entry) => entry.type === "note" && matcher(entry));
    if (existingIndex < 0) return null;

    const existingEntry = journal.entries[existingIndex]!;
    if (
      existingEntry.title === normalizedTitle &&
      existingEntry.content === normalizedContent &&
      existingEntry.readableType === readableType &&
      existingEntry.sourceMessageId === sourceMessageId &&
      existingEntry.sourceSegmentIndex === sourceSegmentIndex
    ) {
      return journal;
    }

    const nextEntries = [...journal.entries];
    nextEntries[existingIndex] = {
      ...existingEntry,
      title: normalizedTitle,
      content: normalizedContent,
      readableType,
      ...(sourceMessageId ? { sourceMessageId } : {}),
      ...(sourceSegmentIndex != null ? { sourceSegmentIndex } : {}),
    };

    return { ...journal, entries: nextEntries };
  };

  if (sourceMessageId && sourceSegmentIndex != null) {
    const bySource = updateExistingEntry(
      (entry) => entry.sourceMessageId === sourceMessageId && entry.sourceSegmentIndex === sourceSegmentIndex,
    );
    if (bySource) return bySource;
  }

  const nextKey = getReadableEntryKey(normalizedTitle, normalizedContent);
  const byContent = updateExistingEntry((entry) => getReadableEntryKey(entry.title, entry.content) === nextKey);
  if (byContent) return byContent;

  const seenReadableKeys = new Set<string>();
  let removedDuplicates = false;
  const dedupedEntries = journal.entries.filter((entry) => {
    if (entry.type !== "note") return true;
    const key = getReadableEntryKey(entry.title, entry.content);
    if (seenReadableKeys.has(key)) {
      removedDuplicates = true;
      return false;
    }
    seenReadableKeys.add(key);
    return true;
  });

  if (seenReadableKeys.has(nextKey)) {
    return removedDuplicates ? { ...journal, entries: dedupedEntries } : journal;
  }

  return {
    ...journal,
    entries: [
      ...dedupedEntries,
      {
        timestamp: new Date().toISOString(),
        type: "note",
        title: normalizedTitle,
        content: normalizedContent,
        readableType,
        ...(sourceMessageId ? { sourceMessageId } : {}),
        ...(sourceSegmentIndex != null ? { sourceSegmentIndex } : {}),
      },
    ],
  };
}

/**
 * Build a structured session recap from journal data.
 * This replaces the LLM-based session summary for deterministic recaps.
 */
export function buildStructuredRecap(journal: Journal, sessionNumber: number): string {
  const sections: string[] = [`Session ${sessionNumber} Recap:`];

  if (journal.locations.length > 0) {
    sections.push(`\nLocations visited: ${journal.locations.join(", ")}`);
  }

  // Quest progress
  const activeQuests = journal.quests.filter((q) => q.status === "active");
  const completedQuests = journal.quests.filter((q) => q.status === "completed");
  if (completedQuests.length > 0) {
    sections.push(`\nCompleted quests: ${completedQuests.map((q) => q.name).join(", ")}`);
  }
  if (activeQuests.length > 0) {
    sections.push(`\nActive quests: ${activeQuests.map((q) => q.name).join(", ")}`);
  }

  // NPC interactions
  if (journal.npcLog.length > 0) {
    sections.push("\nKey NPC interactions:");
    for (const npc of journal.npcLog) {
      const latest = npc.interactions[npc.interactions.length - 1];
      sections.push(`  - ${npc.npcName}: ${latest}`);
    }
  }

  // Combat events
  const combatEntries = journal.entries.filter((e) => e.type === "combat");
  if (combatEntries.length > 0) {
    sections.push(`\nCombat encounters: ${combatEntries.length}`);
    for (const entry of combatEntries.slice(-3)) {
      sections.push(`  - ${entry.content}`);
    }
  }

  // Notable items
  const acquiredItems = journal.inventoryLog.filter((i) => i.action === "acquired");
  if (acquiredItems.length > 0) {
    sections.push(`\nItems acquired: ${acquiredItems.map((i) => `${i.quantity}x ${i.item}`).join(", ")}`);
  }

  return sections.join("\n");
}

export function normalizeJournalMatch(value: string): string {
  return value.toLowerCase().replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
}

function collectDiscoveredMapLocations(map: GameMap | null): Array<{ name: string; description: string }> {
  if (!map) return [];

  if (map.type === "node") {
    return (map.nodes ?? [])
      .filter((node) => node.discovered)
      .map((node) => ({ name: node.label, description: node.description ?? "" }));
  }

  return (map.cells ?? [])
    .filter((cell) => cell.discovered)
    .map((cell) => ({ name: cell.label, description: cell.description ?? "" }));
}

function buildNpcTrackedInteraction(npc: GameNpc): string {
  const location = npc.location?.trim();
  return location && location.toLowerCase() !== "unknown" ? `Tracked at ${location}.` : "Tracked.";
}

export function extractActiveQuests(playerStatsRaw: unknown): QuestProgress[] {
  const playerStats = parseStoredJson<Record<string, unknown>>(playerStatsRaw);
  if (!playerStats || !Array.isArray(playerStats.activeQuests)) return [];

  return playerStats.activeQuests.filter(
    (quest): quest is QuestProgress =>
      !!quest && typeof quest === "object" && typeof (quest as QuestProgress).name === "string",
  );
}

export function reconcileJournal(
  journal: Journal,
  meta: Record<string, unknown>,
  activeQuests: QuestProgress[],
  currentLocation?: string | null,
): Journal {
  let next = journal;

  const discoveredLocationKeys = new Set<string>();
  for (const map of getGameMapsFromMeta(meta)) {
    for (const location of collectDiscoveredMapLocations(map)) {
      const key = normalizeJournalMatch(location.name);
      if (key && discoveredLocationKeys.has(key)) continue;
      if (key) discoveredLocationKeys.add(key);
      next = addLocationEntry(next, location.name, location.description);
    }
  }

  if (discoveredLocationKeys.size === 0) {
    for (const location of collectDiscoveredMapLocations((meta.gameMap as GameMap) ?? null)) {
      next = addLocationEntry(next, location.name, location.description);
    }
  }

  const locationName = currentLocation?.trim();
  if (locationName) {
    next = addLocationEntry(next, locationName, `The party is at ${locationName}.`);
  }

  for (const npc of (meta.gameNpcs as GameNpc[]) ?? []) {
    const interaction = buildNpcTrackedInteraction(npc);
    const hasInteraction = next.npcLog.some(
      (entry) => entry.npcName === npc.name && entry.interactions.includes(interaction),
    );
    if (!hasInteraction) {
      next = addNpcEntry(next, npc, interaction);
    }
  }

  for (const quest of activeQuests) {
    const objectiveRows = Array.isArray(quest.objectives)
      ? quest.objectives.filter((objective) => !!objective && typeof objective.text === "string")
      : [];
    const objectives = objectiveRows.map((objective) => `${objective.completed ? "[Done] " : ""}${objective.text}`);
    const currentObjective = objectiveRows.find((objective) => !objective.completed)?.text;
    next = upsertQuest(next, {
      id: quest.questEntryId || quest.name,
      name: quest.name,
      status: quest.completed ? "completed" : "active",
      description: currentObjective ?? (quest.completed ? `${quest.name} completed.` : `${quest.name} is in progress.`),
      objectives,
    });
  }

  return next;
}
