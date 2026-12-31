// Game: ending a session (#10605): the summary the model writes, campaign progression, morale and HUD widgets, and
// fitting the transcript into the prompt.
import {
  type SessionSummary,
  type HudWidget,
  gameRouteHudWidgetListSchema,
  recordOrEmpty,
  type PartyArc,
  type GameCampaignPlan,
  type GameNpc,
  estimateTextTokens,
  sliceTextToTokenBudget,
} from "@marinara-engine/shared";
import { dedupeSessionSummaryLists } from "./session-summary-normalization.js";
import { normalizeNextSessionCampaignPlan, normalizeNextSessionNpcs } from "./next-session-plan.js";
import type { ChatMessage } from "../llm/base-provider.js";
import { getMoraleTier } from "./morale.service.js";
import { buildSessionConclusionPrompt } from "./gm-prompts.js";
import type { GmDmContext } from "./gm-dm-prompts.js";
import { type ModelAccessPolicy, fitMessagesToModelAccessContext } from "../generation/model-access-policy.js";
import { applyGeneratedGameCharacterCards, gameCardsForPrompt } from "./game-party-roster.js";

function normalizeSessionText(value: unknown, fallback = ""): string {
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed || fallback;
  }
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  return fallback;
}

function normalizeSessionTextList(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.map((item) => normalizeSessionText(item)).filter((item) => item.length > 0);
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed ? [trimmed] : [];
  }
  return [];
}

export function normalizeMoraleValue(value: unknown, fallback = 50): number {
  const raw = typeof value === "string" && value.trim() ? Number(value.trim()) : value;
  if (typeof raw !== "number" || !Number.isFinite(raw)) return fallback;
  return Math.max(0, Math.min(100, Math.round(raw)));
}

function extractMoraleFromSessionSummary(summary: SessionSummary, fallback: number): number {
  const stats = summary.statsSnapshot;
  const party =
    stats.party && typeof stats.party === "object" && !Array.isArray(stats.party)
      ? (stats.party as Record<string, unknown>)
      : null;
  return normalizeMoraleValue(
    stats.partyMorale ?? stats.morale ?? stats.partyMoraleValue ?? party?.morale ?? party?.partyMorale,
    fallback,
  );
}

function syncMoraleWidgetValue(rawWidgets: unknown, morale: number): unknown {
  if (!Array.isArray(rawWidgets)) return rawWidgets;

  return rawWidgets.map((widget) => {
    if (!widget || typeof widget !== "object" || Array.isArray(widget)) return widget;
    const source = widget as HudWidget;
    const label = `${source.id ?? ""} ${source.label ?? ""}`.toLowerCase();
    if (!label.includes("morale")) return widget;
    if (!["progress_bar", "gauge", "relationship_meter"].includes(source.type)) return widget;
    return {
      ...source,
      config: {
        ...source.config,
        value: morale,
        max: typeof source.config?.max === "number" ? source.config.max : 100,
      },
    };
  });
}

function isNumericHudWidgetType(type: string): boolean {
  return type === "progress_bar" || type === "gauge" || type === "relationship_meter";
}

function normalizeWidgetNumber(value: unknown): number | null {
  const raw = typeof value === "string" && value.trim() ? Number(value.trim()) : value;
  return typeof raw === "number" && Number.isFinite(raw) ? raw : null;
}

function clampWidgetValue(value: number, max: number): number {
  return Math.max(0, Math.min(max, value));
}

export function normalizeHudWidgetValues(
  widgets: Array<{ type: string; config: Record<string, unknown> }>,
  preserveCurrentValues = false,
) {
  for (const widget of widgets) {
    if (!isNumericHudWidgetType(widget.type)) continue;

    const max = Math.max(1, normalizeWidgetNumber(widget.config.max) ?? 100);
    const startingValue = normalizeWidgetNumber(widget.config.startingValue);
    const currentValue = normalizeWidgetNumber(widget.config.value);
    const initialValue = clampWidgetValue(startingValue ?? currentValue ?? 0, max);

    widget.config.max = max;
    widget.config.startingValue = initialValue;
    widget.config.value = preserveCurrentValues ? clampWidgetValue(currentValue ?? initialValue, max) : initialValue;
  }
}

export function sanitizeGameHudWidgets(value: unknown, preserveCurrentValues = false): HudWidget[] {
  const parsed = gameRouteHudWidgetListSchema.safeParse(value);
  if (!parsed.success) return [];

  const widgets = parsed.data.map((widget) => ({
    ...widget,
    id: widget.id.trim(),
    label: widget.label.trim(),
    icon: widget.icon?.trim() || undefined,
    accent: widget.accent?.trim() || undefined,
    config: { ...(widget.config as Record<string, unknown>) },
  }));
  normalizeHudWidgetValues(widgets, preserveCurrentValues);
  return widgets as HudWidget[];
}

export function buildMoraleMetadataUpdates(meta: Record<string, unknown>, morale: number): Record<string, unknown> {
  const updates: Record<string, unknown> = { gameMorale: morale };
  const nextWidgetState = syncMoraleWidgetValue(meta.gameWidgetState, morale);
  if (nextWidgetState !== meta.gameWidgetState) updates.gameWidgetState = nextWidgetState;

  const blueprint = meta.gameBlueprint;
  if (blueprint && typeof blueprint === "object" && !Array.isArray(blueprint)) {
    const source = blueprint as Record<string, unknown>;
    const nextHudWidgets = syncMoraleWidgetValue(source.hudWidgets, morale);
    if (nextHudWidgets !== source.hudWidgets) {
      updates.gameBlueprint = { ...source, hudWidgets: nextHudWidgets };
    }
  }

  return updates;
}

function deriveResumePointFallback(summary: string): string {
  const paragraphs = summary
    .split(/\n{2,}/)
    .map((segment) => segment.trim())
    .filter((segment) => segment.length > 0);

  return paragraphs[paragraphs.length - 1] ?? summary;
}

export function normalizeStoredSessionSummaries(raw: unknown): SessionSummary[] {
  if (!Array.isArray(raw)) return [];

  return raw.map((item, index) => {
    const source = item && typeof item === "object" ? (item as Record<string, unknown>) : {};
    const summary = normalizeSessionText(source.summary, `Session ${index + 1} concluded.`);
    const dedupedFacts = dedupeSessionSummaryLists({
      keyDiscoveries: normalizeSessionTextList(source.keyDiscoveries),
      legacyRevelations: normalizeSessionTextList(source.revelations),
      characterMoments: normalizeSessionTextList(source.characterMoments),
      littleDetails: normalizeSessionTextList(source.littleDetails),
      npcUpdates: normalizeSessionTextList(source.npcUpdates),
    });
    return {
      sessionNumber: index + 1,
      summary,
      resumePoint: normalizeSessionText(source.resumePoint, deriveResumePointFallback(summary)),
      partyDynamics: normalizeSessionText(source.partyDynamics),
      partyState: normalizeSessionText(source.partyState),
      keyDiscoveries: dedupedFacts.keyDiscoveries,
      characterMoments: dedupedFacts.characterMoments,
      littleDetails: dedupedFacts.littleDetails,
      statsSnapshot: recordOrEmpty(source.statsSnapshot),
      npcUpdates: dedupedFacts.npcUpdates,
      nextSessionRequest: normalizeSessionText(source.nextSessionRequest) || null,
      timestamp: normalizeSessionText(source.timestamp, new Date().toISOString()),
    };
  });
}

function normalizeSessionSummaryPayload(
  payload: Record<string, unknown>,
  sessionNumber: number,
  fallback: string,
): SessionSummary {
  const summary = normalizeSessionText(payload.summary, fallback);
  const dedupedFacts = dedupeSessionSummaryLists({
    keyDiscoveries: normalizeSessionTextList(payload.keyDiscoveries),
    legacyRevelations: normalizeSessionTextList(payload.revelations),
    characterMoments: normalizeSessionTextList(payload.characterMoments),
    littleDetails: normalizeSessionTextList(payload.littleDetails),
    npcUpdates: normalizeSessionTextList(payload.npcUpdates),
  });
  return {
    sessionNumber,
    summary,
    resumePoint: normalizeSessionText(payload.resumePoint, deriveResumePointFallback(summary)),
    partyDynamics: normalizeSessionText(payload.partyDynamics),
    partyState: normalizeSessionText(payload.partyState),
    keyDiscoveries: dedupedFacts.keyDiscoveries,
    characterMoments: dedupedFacts.characterMoments,
    littleDetails: dedupedFacts.littleDetails,
    statsSnapshot: recordOrEmpty(payload.statsSnapshot),
    npcUpdates: dedupedFacts.npcUpdates,
    nextSessionRequest: normalizeSessionText(payload.nextSessionRequest) || null,
    timestamp: new Date().toISOString(),
  };
}

export function normalizePartyArcPayload(raw: unknown): PartyArc[] {
  if (!Array.isArray(raw)) return [];

  const arcs: PartyArc[] = [];
  for (const item of raw) {
    const source = item && typeof item === "object" ? (item as Record<string, unknown>) : {};
    const name = normalizeSessionText(source.name);
    const arc = normalizeSessionText(source.arc);
    const goal = normalizeSessionText(source.goal);
    if (!name || !arc) continue;

    const completed = typeof source.completed === "boolean" ? source.completed : false;
    const resolution = normalizeSessionText(source.resolution);

    const nextArc: PartyArc = {
      name,
      arc,
      goal,
      ...(completed ? { completed } : {}),
      ...(resolution ? { resolution } : {}),
    };
    arcs.push(nextArc);
  }

  return arcs;
}

export type CampaignProgressionState = {
  storyArc: string | null;
  plotTwists: string[];
  partyArcs: PartyArc[];
};

function extractCampaignProgressionPayload(parsed: Record<string, unknown>): Record<string, unknown> {
  return parsed.campaignProgression &&
    typeof parsed.campaignProgression === "object" &&
    !Array.isArray(parsed.campaignProgression)
    ? (parsed.campaignProgression as Record<string, unknown>)
    : parsed;
}

export function applyCampaignProgressionPayload(
  rawCampaignProgression: Record<string, unknown>,
  current: CampaignProgressionState,
): CampaignProgressionState {
  const nextStoryArc = normalizeSessionText(rawCampaignProgression.storyArc, current.storyArc || "");
  const nextPlotTwists = normalizeSessionTextList(rawCampaignProgression.plotTwists);
  const nextPartyArcs = normalizePartyArcPayload(rawCampaignProgression.partyArcs);

  return {
    storyArc: nextStoryArc || null,
    plotTwists: nextPlotTwists.length > 0 ? nextPlotTwists : current.plotTwists,
    partyArcs: nextPartyArcs.length > 0 ? nextPartyArcs : current.partyArcs,
  };
}

export type SessionConclusionApplication = {
  summary: SessionSummary;
  updatedStoryArc: string | null;
  updatedPlotTwists: string[];
  updatedPartyArcs: PartyArc[];
  updatedMorale: number;
  updatedCards: Array<Record<string, unknown>>;
  updatedCardCount: number;
  nextSessionCampaignPlan: unknown;
  nextSessionNamedNpcs: unknown;
};

export function currentGameCampaignPlan(meta: Record<string, unknown>): GameCampaignPlan {
  const blueprint =
    meta.gameBlueprint && typeof meta.gameBlueprint === "object" && !Array.isArray(meta.gameBlueprint)
      ? (meta.gameBlueprint as Record<string, unknown>)
      : {};
  return blueprint.campaignPlan && typeof blueprint.campaignPlan === "object" && !Array.isArray(blueprint.campaignPlan)
    ? (blueprint.campaignPlan as GameCampaignPlan)
    : {};
}

export function buildSessionPlanMetadataUpdates(
  meta: Record<string, unknown>,
  conclusion: SessionConclusionApplication,
): Record<string, unknown> {
  const blueprint =
    meta.gameBlueprint && typeof meta.gameBlueprint === "object" && !Array.isArray(meta.gameBlueprint)
      ? (meta.gameBlueprint as Record<string, unknown>)
      : {};
  return {
    gameBlueprint: {
      ...blueprint,
      campaignPlan: normalizeNextSessionCampaignPlan(conclusion.nextSessionCampaignPlan, currentGameCampaignPlan(meta)),
    },
    gameNpcs: normalizeNextSessionNpcs(
      conclusion.nextSessionNamedNpcs,
      Array.isArray(meta.gameNpcs) ? (meta.gameNpcs as GameNpc[]) : [],
    ),
  };
}

export function applySessionConclusionPayload(
  parsedConclusion: Record<string, unknown>,
  args: {
    sessionNumber: number;
    nextSessionRequest?: string | null;
    currentStoryArc: string | null;
    currentPlotTwists: string[];
    currentPartyArcs: PartyArc[];
    currentMorale: number;
    currentCards: Array<Record<string, unknown>>;
  },
): SessionConclusionApplication {
  const rawSummary =
    parsedConclusion.summary && typeof parsedConclusion.summary === "object" && !Array.isArray(parsedConclusion.summary)
      ? (parsedConclusion.summary as Record<string, unknown>)
      : typeof parsedConclusion.summary === "string"
        ? ({ summary: parsedConclusion.summary } as Record<string, unknown>)
        : parsedConclusion;
  let summary = normalizeSessionSummaryPayload(rawSummary, args.sessionNumber, "Session concluded.");
  summary = { ...summary, nextSessionRequest: args.nextSessionRequest ?? null };

  const updatedMorale = extractMoraleFromSessionSummary(summary, args.currentMorale);
  summary = { ...summary, statsSnapshot: { ...summary.statsSnapshot, partyMorale: updatedMorale } };

  const updatedCampaignProgression = applyCampaignProgressionPayload(
    extractCampaignProgressionPayload(parsedConclusion),
    {
      storyArc: args.currentStoryArc,
      plotTwists: args.currentPlotTwists,
      partyArcs: args.currentPartyArcs,
    },
  );
  const appliedCards = applyGeneratedGameCharacterCards(args.currentCards, parsedConclusion.characterCards);
  const nextSessionPlan =
    parsedConclusion.nextSessionPlan &&
    typeof parsedConclusion.nextSessionPlan === "object" &&
    !Array.isArray(parsedConclusion.nextSessionPlan)
      ? (parsedConclusion.nextSessionPlan as Record<string, unknown>)
      : {};

  return {
    summary,
    updatedStoryArc: updatedCampaignProgression.storyArc,
    updatedPlotTwists: updatedCampaignProgression.plotTwists,
    updatedPartyArcs: updatedCampaignProgression.partyArcs,
    updatedMorale,
    updatedCards: appliedCards.cards,
    updatedCardCount: appliedCards.updatedCount,
    nextSessionCampaignPlan: nextSessionPlan.campaignPlan,
    nextSessionNamedNpcs: nextSessionPlan.namedNpcs,
  };
}

const SESSION_SUMMARY_MIN_TRANSCRIPT_CHARS = 256;

const SESSION_SUMMARY_TRUNCATION_MARKER = "\n\n[Middle of session transcript truncated to fit context window]\n\n";

function truncateSessionTranscriptMiddle(content: string, targetTokens: number): string {
  const minimumTokens = estimateTextTokens(Array.from(content).slice(0, SESSION_SUMMARY_MIN_TRANSCRIPT_CHARS).join(""));
  const budget = Math.max(minimumTokens, Math.floor(targetTokens));
  if (estimateTextTokens(content) <= budget) return content;
  const availableTokens = budget - estimateTextTokens(SESSION_SUMMARY_TRUNCATION_MARKER);
  if (availableTokens <= minimumTokens) return sliceTextToTokenBudget(content, budget);
  const head = sliceTextToTokenBudget(content, Math.ceil(availableTokens * 0.65));
  const tail = sliceTextToTokenBudget(content, availableTokens - estimateTextTokens(head), true);
  return head + SESSION_SUMMARY_TRUNCATION_MARKER + tail;
}

export function buildSessionConclusionMessages(args: {
  sessionNumber: number;
  language?: string | null;
  contentBoundaries?: string[];
  /** A human DM or Co-DM ran the game: the wrap-up keeps to their story. */
  dm?: GmDmContext | null;
  journalRecap: string;
  transcriptText: string;
  transcriptMessageCount: number;
  transcriptTruncated: boolean;
  latestState: unknown;
  currentStoryArc: string | null;
  currentPlotTwists: string[];
  currentPartyArcs: PartyArc[];
  currentMorale: number;
  currentCards: Array<Record<string, unknown>>;
  currentCampaignPlan: GameCampaignPlan;
  currentNpcs: GameNpc[];
  nextSessionRequest?: string | null;
}): ChatMessage[] {
  const transcriptLabel = args.transcriptTruncated
    ? `Session transcript (${args.transcriptMessageCount} messages, middle truncated to fit the selected context window):`
    : `Session transcript (${args.transcriptMessageCount} messages):`;

  const userLines = [
    `Session ${args.sessionNumber} journal recap (covers the full session):`,
    args.journalRecap,
    "",
    transcriptLabel,
    args.transcriptText,
  ];

  if (args.latestState) {
    userLines.push("", "Current game state:", JSON.stringify(args.latestState, null, 2));
  }

  const nextSessionRequest = args.nextSessionRequest?.trim();
  if (nextSessionRequest) {
    userLines.push(
      "",
      "The player requested this to happen during the next session:",
      nextSessionRequest,
      "Use this as steering guidance for the updated story arc, unresolved hooks, and resume point. Honor it when it fits the campaign continuity; do not force contradictions.",
    );
  }

  userLines.push(
    "",
    "Current story arc:",
    args.currentStoryArc ?? "",
    "",
    "Current plot twists:",
    JSON.stringify(args.currentPlotTwists, null, 2),
    "",
    "Current party arcs:",
    JSON.stringify(args.currentPartyArcs, null, 2),
    "",
    "Current party morale:",
    `${args.currentMorale}/100 (${getMoraleTier(args.currentMorale)})`,
    "",
    "Current character cards:",
    JSON.stringify(gameCardsForPrompt(args.currentCards), null, 2),
    "",
    "Current campaign plan (replace its next-arc material; do not repeat resolved hooks):",
    JSON.stringify(args.currentCampaignPlan, null, 2),
    "",
    "Already known named NPCs (do not repeat these as new next-session NPCs):",
    JSON.stringify(
      args.currentNpcs.map((npc) => ({
        name: npc.name,
        description: npc.description,
        location: npc.location,
      })),
      null,
      2,
    ),
    "",
    "Update the full end-of-session continuity state in one pass.",
    args.transcriptTruncated
      ? "Only the middle of the transcript was trimmed to fit the selected context window; the journal recap still covers the full session."
      : "The journal recap and transcript together cover the full session.",
  );

  return [
    {
      role: "system",
      content: buildSessionConclusionPrompt({
        language: args.language ?? null,
        contentBoundaries: args.contentBoundaries,
        dm: args.dm,
        includeCharacterCards: args.currentCards.length > 0,
      }),
    },
    { role: "user", content: userLines.join("\n") },
  ];
}

export function fitSessionConclusionMessages(args: {
  sessionNumber: number;
  language?: string | null;
  contentBoundaries?: string[];
  /** A human DM or Co-DM ran the game: the wrap-up keeps to their story. */
  dm?: GmDmContext | null;
  journalRecap: string;
  transcriptText: string;
  transcriptMessageCount: number;
  latestState: unknown;
  currentStoryArc: string | null;
  currentPlotTwists: string[];
  currentPartyArcs: PartyArc[];
  currentMorale: number;
  currentCards: Array<Record<string, unknown>>;
  currentCampaignPlan: GameCampaignPlan;
  currentNpcs: GameNpc[];
  nextSessionRequest?: string | null;
  modelAccessPolicy: ModelAccessPolicy;
  maxTokens?: number;
}): { messages: ChatMessage[]; transcriptTruncated: boolean } {
  let transcriptText = args.transcriptText;
  let transcriptTruncated = false;
  let conclusionMessages = buildSessionConclusionMessages({
    sessionNumber: args.sessionNumber,
    language: args.language,
    contentBoundaries: args.contentBoundaries,
    dm: args.dm,
    journalRecap: args.journalRecap,
    transcriptText,
    transcriptMessageCount: args.transcriptMessageCount,
    transcriptTruncated,
    latestState: args.latestState,
    currentStoryArc: args.currentStoryArc,
    currentPlotTwists: args.currentPlotTwists,
    currentPartyArcs: args.currentPartyArcs,
    currentMorale: args.currentMorale,
    currentCards: args.currentCards,
    currentCampaignPlan: args.currentCampaignPlan,
    currentNpcs: args.currentNpcs,
    nextSessionRequest: args.nextSessionRequest,
  });
  let fit = fitMessagesToModelAccessContext({
    messages: conclusionMessages,
    policy: args.modelAccessPolicy,
    maxTokens: args.maxTokens,
  });
  let guard = 0;

  while (fit.trimmed && guard < 8 && Array.from(transcriptText).length > SESSION_SUMMARY_MIN_TRANSCRIPT_CHARS) {
    guard += 1;
    transcriptTruncated = true;

    const currentTranscriptTokens = estimateTextTokens(transcriptText);
    const overflowTokens = Math.max(1, fit.estimatedTokensBefore - (fit.inputBudget ?? fit.estimatedTokensBefore - 1));
    const targetTranscriptTokens = Math.max(
      estimateTextTokens(Array.from(transcriptText).slice(0, SESSION_SUMMARY_MIN_TRANSCRIPT_CHARS).join("")),
      currentTranscriptTokens - overflowTokens - 32,
    );
    const nextTranscriptText = truncateSessionTranscriptMiddle(transcriptText, targetTranscriptTokens);
    if (nextTranscriptText === transcriptText) break;

    transcriptText = nextTranscriptText;
    conclusionMessages = buildSessionConclusionMessages({
      sessionNumber: args.sessionNumber,
      language: args.language,
      contentBoundaries: args.contentBoundaries,
      dm: args.dm,
      journalRecap: args.journalRecap,
      transcriptText,
      transcriptMessageCount: args.transcriptMessageCount,
      transcriptTruncated,
      latestState: args.latestState,
      currentStoryArc: args.currentStoryArc,
      currentPlotTwists: args.currentPlotTwists,
      currentPartyArcs: args.currentPartyArcs,
      currentMorale: args.currentMorale,
      currentCards: args.currentCards,
      currentCampaignPlan: args.currentCampaignPlan,
      currentNpcs: args.currentNpcs,
      nextSessionRequest: args.nextSessionRequest,
    });
    fit = fitMessagesToModelAccessContext({
      messages: conclusionMessages,
      policy: args.modelAccessPolicy,
      maxTokens: args.maxTokens,
    });
  }

  return {
    messages: fit.trimmed ? fit.messages : conclusionMessages,
    transcriptTruncated,
  };
}
