// Professor Mari's chat: constants, stored connection, attachments, message extras and failure kinds.
import { type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Sparkles, ClipboardList, FastForward, Hand, ShieldOff, type LucideIcon } from "lucide-react";
import {
  type Chat,
  type MariReplyReplacement,
  type MariWorkspaceSkillDetail,
  type MariWorkspaceStatus,
  type Message,
  type ProfessorMariAskContext,
  type ProfessorMariContextResource,
} from "@marinara-engine/shared";
import { type CharacterPreviewModel } from "../../../lib/character-preview";
import { type LorebookPreviewModel } from "../../../lib/lorebook-preview";
import { api, ApiError, getPrivilegedActionErrorMessage } from "../../../lib/api-client";
import { isPersistentProfessorMariContext } from "../../../lib/professor-mari-presentation";
import { type MariComposerReference, type MariPermissionsMode } from "@marinara-engine/shared";
import { NARROW_PHONE_QUERY, useMatchMedia } from "../../../hooks/use-match-media";
import { connectionErrorCause } from "../../../lib/connection-error-cause";
import { uiLocale } from "../../../lib/format";

export const PROFESSOR_MARI_DRAFT_KEY = "__home_professor_mari__";
export const PROFESSOR_MARI_ERROR_TOAST_DURATION_MS = 120_000;
const WORKSPACE_SETTLE_POLL_MS = 1_500;
const WORKSPACE_SETTLE_MAX_WAIT_MS = 30 * 60_000;
const WORKSPACE_SETTLE_REQUEST_TIMEOUT_MS = 10_000;
const WORKSPACE_SETTLE_UNREACHABLE_MS = 30_000;

export class MariWorkspaceRunError extends Error {}

// After the SSE stream breaks or detaches on tab resume, the run keeps going server-side.
// Poll the workspace status until this request is over so the caller reloads
// the fully persisted reply and approvals rather than a half-written state.
// False when the server does not know the request (it restarted, or never took the message).
// A server that stays silent ends the wait too, unless the page was hidden: that one may still wake up.
export async function waitForWorkspaceRunToSettle(
  connectionId: string | null,
  signal: AbortSignal,
  requestId: string,
  pageWasHidden: boolean,
): Promise<boolean> {
  const query = connectionId ? `?connectionId=${encodeURIComponent(connectionId)}` : "";
  const startedAt = Date.now();
  let sawOpenRequest = false;
  let unknownReadings = 0;
  let answeredAt = startedAt;
  while (!signal.aborted && Date.now() - startedAt < WORKSPACE_SETTLE_MAX_WAIT_MS) {
    const pollController = new AbortController();
    const abortPoll = () => pollController.abort();
    const pollTimeout = window.setTimeout(abortPoll, WORKSPACE_SETTLE_REQUEST_TIMEOUT_MS);
    signal.addEventListener("abort", abortPoll, { once: true });
    try {
      const status = await api.get<MariWorkspaceStatus>(`/professor-mari/workspace/status${query}`, {
        signal: pollController.signal,
      });
      answeredAt = Date.now();
      const request = status.requests?.find((entry) => entry.id === requestId);
      if (request?.over) return true;
      if (request) {
        sawOpenRequest = true;
        unknownReadings = 0;
      } else {
        // The prompt route reads the queue before it takes the message, so one
        // early reading without it is not proof that it never will — require
        // two in a row, a poll apart, before concluding that.
        unknownReadings += 1;
        if (unknownReadings >= 2) return false;
      }
    } catch {
      // The resumed tab may still be restoring network access; keep polling.
      if (!pageWasHidden && Date.now() - answeredAt > WORKSPACE_SETTLE_UNREACHABLE_MS) return false;
    } finally {
      window.clearTimeout(pollTimeout);
      signal.removeEventListener("abort", abortPoll);
    }
    if (signal.aborted) return sawOpenRequest;
    await new Promise<void>((resolve) => {
      // Drop the abort listener on a normal wake-up too, or each poll leaves one behind on the run's signal.
      const onAbort = () => {
        window.clearTimeout(timer);
        resolve();
      };
      const timer = window.setTimeout(() => {
        signal.removeEventListener("abort", onAbort);
        resolve();
      }, WORKSPACE_SETTLE_POLL_MS);
      signal.addEventListener("abort", onAbort, { once: true });
    });
  }
  return sawOpenRequest;
}
// One glyph per Permissions Mode, so the bar reads like an agent's mode switch at a glance.
export const MARI_PERMISSIONS_MODE_ICONS: Record<MariPermissionsMode, LucideIcon> = {
  auto: Sparkles,
  manual: Hand,
  "accept-edits": FastForward,
  plan: ClipboardList,
  bypass: ShieldOff,
};

/** The short fact under each mode in the composer's mode menu (Settings keeps the long text). */
export const MARI_PERMISSIONS_MODE_FACT_KEYS: Record<MariPermissionsMode, string> = {
  auto: "ui.chat.homeprofessormarichat.modeFact.auto",
  manual: "ui.chat.homeprofessormarichat.modeFact.manual",
  "accept-edits": "ui.chat.homeprofessormarichat.modeFact.acceptEdits",
  plan: "ui.chat.homeprofessormarichat.modeFact.plan",
  bypass: "ui.chat.homeprofessormarichat.modeFact.bypass",
};

export const NEW_SKILL_CONTENT = `# Custom Professor Mari Skill

Use this skill when the request matches a workflow you want Professor Mari to follow.

## Workflow

- Add the trigger conditions.
- Add the steps Professor Mari should follow.
- Add any checks or evidence she should collect before saying the work is done.
`;

export type ProfessorMariAttachment = {
  type: string;
  data: string;
  name: string;
  filename?: string;
  resized?: boolean;
};
export const PROFESSOR_MARI_ATTACHMENT_ACCEPT =
  "image/*,application/pdf,.pdf,.txt,.md,.markdown,.json,.jsonl,.csv,.log,.xml,.yaml,.yml";
export const PROFESSOR_MARI_ATTACHMENT_MAX_BYTES = 20 * 1024 * 1024;
const PROFESSOR_MARI_TEXT_ATTACHMENT_EXTENSIONS = new Set([
  "csv",
  "json",
  "jsonl",
  "log",
  "markdown",
  "md",
  "txt",
  "xml",
  "yaml",
  "yml",
]);
const PROFESSOR_MARI_PDF_ATTACHMENT_MIME_TYPE = "application/pdf";
/**
 * The panel slot. Beside the stream once there is room for both, and over
 * it below that - the same component either way, so there is no second layout to
 * keep in step.
 */
/**
 * A side panel (Chats, Changes, Memories, Skills) docks beside her chat only when the workspace itself is wide enough
 * for both; narrower it covers the chat. Measured on the workspace, not the window: in split view a docked 24rem panel
 * left the chat about 100px wide (QC panel 2, p6-06). The workspace row is the `@container`.
 */
export const MARI_PANEL_SLOT_CLASS =
  "mari-workspace-canvas absolute inset-0 z-10 flex h-full min-h-0 min-w-0 flex-col @[44rem]:relative @[44rem]:inset-auto @[44rem]:z-auto @[44rem]:h-full @[44rem]:w-[24rem] @[44rem]:min-w-[24rem] @[44rem]:shrink-0 @[44rem]:border-l @[44rem]:border-[var(--mari-hairline)]";

/** The "Aware of" panel's group labels and rows, on the direction A `.mari-edit` group. */
export const SEES_KICKER_CLASS =
  "px-1 text-[0.625rem] font-semibold uppercase tracking-wide text-[var(--muted-foreground)]";

export const PROFESSOR_MARI_PANE_TRANSITION = { duration: 0.24, ease: [0.16, 1, 0.3, 1] } as const;

export type WorkspaceSkillMutationResponse = {
  ok: boolean;
  skill: MariWorkspaceSkillDetail;
};

export type ProfessorMariConnectionOption = {
  id: string;
  name: string;
  model?: string | null;
  provider?: string;
  isDefault?: boolean;
  /** `/connections` sends the flags as "true"/"false". */
  defaultForAgents?: boolean | string | null;
};

export type ProfessorMariChatSummary = Chat & {
  messageCount?: number;
};

// "Continue here" picks per context, so the same door does not ask again.
// ponytail: page-session memory only; a reload asks once more. Persist it on the thread if that annoys.
export const continuedThereByContext = new Map<string, string>();

export function ProfessorMariMobilePortal({ children, disabled = false }: { children: ReactNode; disabled?: boolean }) {
  const mobile = useMatchMedia(NARROW_PHONE_QUERY);

  if (disabled) return children;
  return mobile ? createPortal(children, document.body) : children;
}

function getProfessorMariFileExtension(fileName: string): string {
  const match = fileName.toLowerCase().match(/\.([a-z0-9]+)$/);
  return match?.[1] ?? "";
}

export function inferProfessorMariAttachmentType(file: File): string {
  const extension = getProfessorMariFileExtension(file.name);
  if (extension === "pdf") return PROFESSOR_MARI_PDF_ATTACHMENT_MIME_TYPE;
  if (file.type) return file.type;
  if (extension === "json" || extension === "jsonl") return "application/json";
  if (extension === "csv") return "text/csv";
  if (extension === "md" || extension === "markdown") return "text/markdown";
  if (extension === "xml") return "application/xml";
  if (extension === "yaml" || extension === "yml") return "application/yaml";
  if (extension === "txt" || extension === "log") return "text/plain";
  return "application/octet-stream";
}

export function isSupportedProfessorMariAttachment(file: File): boolean {
  if (file.type.startsWith("image/")) return true;
  if (file.type.startsWith("text/")) return true;
  const type = inferProfessorMariAttachmentType(file);
  if (type === PROFESSOR_MARI_PDF_ATTACHMENT_MIME_TYPE) return true;
  if (
    type === "application/json" ||
    type === "application/xml" ||
    type === "application/yaml" ||
    type === "application/x-yaml"
  ) {
    return true;
  }
  return PROFESSOR_MARI_TEXT_ATTACHMENT_EXTENSIONS.has(getProfessorMariFileExtension(file.name));
}

export function isProfessorMariImageAttachment(attachment: ProfessorMariAttachment): boolean {
  return attachment.type.startsWith("image/") && attachment.data.startsWith("data:image/");
}

export function isProfessorMariAbortError(error: unknown) {
  return typeof error === "object" && error !== null && "name" in error && error.name === "AbortError";
}

export function toMessageExtra(message: Message): Message["extra"] {
  if (typeof message.extra === "string") {
    try {
      return JSON.parse(message.extra) as Message["extra"];
    } catch {
      return {
        displayText: null,
        isGenerated: message.role === "assistant",
        tokenCount: null,
        generationInfo: null,
      };
    }
  }
  return message.extra;
}

/**
 * #5748: her last answer held changes back until you accept them. Read from the saved flag on the loaded thread's
 * last reply, because the chips slot is ephemeral and a reload or unrelated run clears it.
 */
export function mariHasDeferredMutations({
  chatId,
  loadedMessagesChatId,
  isBusy,
  lastMessage,
}: {
  chatId: string | null;
  loadedMessagesChatId: string | null;
  isBusy: boolean;
  lastMessage: Pick<Message, "role" | "extra"> | undefined;
}): boolean {
  const extra = lastMessage && typeof lastMessage.extra === "object" ? lastMessage.extra : null;
  return (
    chatId !== null &&
    loadedMessagesChatId === chatId &&
    !isBusy &&
    lastMessage?.role === "assistant" &&
    extra?.mariDeferredMutations === true &&
    // Apply already ran these; the server refuses a second time.
    extra.mariHeldCallsUsed !== true
  );
}

/** Her run is paused for your approval (a change to review, or changes held back), not over (QC Dec 6, m-10). */
export function mariAwaitingApproval(pendingApprovals: readonly unknown[], deferredMutations: boolean): boolean {
  return pendingApprovals.length > 0 || deferredMutations;
}

export function getProfessorMariAttachments(message: Message): ProfessorMariAttachment[] {
  const extra = toMessageExtra(message);
  const rawAttachments =
    extra && typeof extra === "object" && "attachments" in extra
      ? (extra as { attachments?: unknown }).attachments
      : undefined;
  if (!Array.isArray(rawAttachments)) return [];
  return rawAttachments.flatMap((attachment): ProfessorMariAttachment[] => {
    if (!attachment || typeof attachment !== "object") return [];
    const candidate = attachment as Partial<ProfessorMariAttachment>;
    if (typeof candidate.type !== "string" || typeof candidate.data !== "string") return [];
    if (!candidate.data.startsWith("data:")) return [];
    const filename =
      typeof candidate.filename === "string" && candidate.filename.trim() ? candidate.filename.trim() : undefined;
    const name =
      typeof candidate.name === "string" && candidate.name.trim() ? candidate.name.trim() : (filename ?? "attachment");
    const normalized: ProfessorMariAttachment = { type: candidate.type, data: candidate.data, name };
    if (filename) normalized.filename = filename;
    if (typeof candidate.resized === "boolean") normalized.resized = candidate.resized;
    return [normalized];
  });
}

/** The name every Mari chat is created with, before it earns a real one. */
export const PROFESSOR_MARI_DEFAULT_CHAT_NAME = "Professor Mari";
const PROFESSOR_MARI_AUTO_TITLE_MAX = 48;

/**
 * A title taken from the first thing the user asked. No second model call: the
 * opening question is already the best short summary of the conversation, and a
 * history of ten chats all called "Professor Mari" cannot be searched at all.
 */
export function buildProfessorMariAutoTitle(text: string): string {
  const line = text.replace(/\s+/gu, " ").trim();
  if (!line) return "";
  if (line.length <= PROFESSOR_MARI_AUTO_TITLE_MAX) return line;
  return `${line.slice(0, PROFESSOR_MARI_AUTO_TITLE_MAX - 1).trimEnd()}…`;
}

export function isProfessorMariChatActive(chat: ProfessorMariChatSummary) {
  const raw = chat.metadata;
  try {
    const metadata =
      typeof raw === "string" ? (JSON.parse(raw) as Record<string, unknown>) : (raw as Record<string, unknown> | null);
    if (!metadata) return false;
    return metadata.professorMariActive === true && metadata.professorMariArchived !== true;
  } catch {
    return false;
  }
}

const LOCAL_MESSAGE_ID_PREFIX = "__professor_mari_local_";

/** A question the server holds, not the optimistic bubble of one still in flight. */
export function isSavedUserMessage(message: Message) {
  return message.role === "user" && !message.id.startsWith(LOCAL_MESSAGE_ID_PREFIX);
}

export function createLocalUserMessage(
  chatId: string,
  content: string,
  attachments: ProfessorMariAttachment[] = [],
  context: ProfessorMariAskContext | null = null,
  references: readonly MariComposerReference[] = [],
): Message {
  return {
    id: `${LOCAL_MESSAGE_ID_PREFIX}${Date.now()}`,
    chatId,
    role: "user",
    characterId: null,
    content,
    activeSwipeIndex: 0,
    createdAt: new Date().toISOString(),
    extra: {
      displayText: null,
      isGenerated: false,
      tokenCount: null,
      generationInfo: null,
      ...(attachments.length > 0 ? { attachments } : {}),
      // The bubble marks what you linked before the server's copy replaces it.
      ...(references.length > 0 ? { references: [...references] } : {}),
      professorMariContext: context,
    },
  };
}

export function getProfessorMariMessageContext(message: Message): ProfessorMariAskContext | null | undefined {
  const extra = toMessageExtra(message);
  if (!extra || typeof extra !== "object" || !("professorMariContext" in extra)) return undefined;
  return extra.professorMariContext ?? null;
}

// One formatter for every row, rebuilt when the UI language changes: building it per message per render cost
// ~1 ms each on a long chat.
let mariMessageTimeFormat: { locale: string | undefined; format: Intl.DateTimeFormat } | undefined;

export function formatMariMessageTime(value: string): string | null {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  const locale = uiLocale();
  if (!mariMessageTimeFormat || mariMessageTimeFormat.locale !== locale) {
    mariMessageTimeFormat = { locale, format: new Intl.DateTimeFormat(locale, { hour: "numeric", minute: "2-digit" }) };
  }
  return mariMessageTimeFormat.format.format(date);
}

// #9340: one stand-in per context resource, so a memoized row (or the header) that shows a missing record
// gets the same object on every render instead of re-rendering for a new one.
const contextSubjectStandIns = new WeakMap<object, CharacterPreviewModel | LorebookPreviewModel>();
function contextSubjectStandIn<T extends CharacterPreviewModel | LorebookPreviewModel>(
  resource: object,
  name: string,
  build: () => T,
): T {
  const cached = contextSubjectStandIns.get(resource);
  if (cached?.name === name) return cached as T;
  const standIn = build();
  contextSubjectStandIns.set(resource, standIn);
  return standIn;
}

export function resolveContextCharacter(
  context: ProfessorMariAskContext | null | undefined,
  characters: ReadonlyMap<string, CharacterPreviewModel>,
  fallbackName: string,
): CharacterPreviewModel | null {
  const resource = context?.resource;
  if (resource?.kind !== "character") return null;
  return (
    characters.get(resource.id) ??
    contextSubjectStandIn(resource, resource.label ?? fallbackName, () => ({
      id: resource.id,
      name: resource.label ?? fallbackName,
      tags: [],
      lorebookCount: 0,
    }))
  );
}

export function resolveContextLorebook(
  context: ProfessorMariAskContext | null | undefined,
  lorebooks: ReadonlyMap<string, LorebookPreviewModel>,
  fallbackName: string,
): LorebookPreviewModel | null {
  const resource = context?.resource;
  if (resource?.kind !== "lorebook") return null;
  return (
    lorebooks.get(resource.id) ??
    contextSubjectStandIn(resource, resource.label ?? fallbackName, () => ({
      id: resource.id,
      name: resource.label ?? fallbackName,
      category: "uncategorized",
      isGlobal: false,
      enabled: true,
      linkedNames: [],
      tags: [],
    }))
  );
}

/**
 * The editor beside Prof. Mari changed (companion mode). Context that pointed at the old editor
 * follows it: its resource becomes the new editor (or goes when the editor closed), and the old
 * editor's field is dropped. Anything else the user attached stays.
 */
export function retargetEditorContext(
  context: ProfessorMariAskContext | null,
  previous: ProfessorMariContextResource | null,
  next: ProfessorMariContextResource | null,
): ProfessorMariAskContext | null {
  if (!context || !previous) return context;
  // The same record under a new label (its name arrived after she opened): the field stays, only the name follows.
  if (next && next.kind === previous.kind && next.id === previous.id) {
    const onIt = context.resource?.kind === next.kind && context.resource.id === next.id;
    return onIt && next.label && context.resource?.label !== next.label
      ? { ...context, resource: { ...context.resource!, label: next.label } }
      : context;
  }
  const onOldEditor = context.resource?.kind === previous.kind && context.resource.id === previous.id;
  // The same record under another name: a cold editor's name loads after she opened, and must not cost her the field.
  if (next?.kind === previous.kind && next.id === previous.id)
    return onOldEditor ? { ...context, resource: next } : context;
  const pickedOldEditor = context.commandCenterResultId === `${previous.kind}:${previous.id}`;
  if (!onOldEditor && !pickedOldEditor && context.field === undefined && context.fieldId === undefined) return context;
  // Fields only ever come from the open editor, so a field here belonged to the old one; the
  // pick of the old editor's row ("Selected ...: Editing X") goes with it.
  const { field: _field, fieldId: _fieldId, fieldDraft: _fieldDraft, resource, ...rest } = context;
  if (pickedOldEditor) {
    delete rest.commandCenterResultId;
    delete rest.action;
  }
  if (!onOldEditor) return { ...rest, ...(resource ? { resource } : {}) };
  return next ? { ...rest, resource: next } : rest;
}

/**
 * An `@` field pick beside the editor: that field replaces the one she had (and its captured text),
 * and the context's resource becomes the open editor.
 */
export function withEditorField(
  context: ProfessorMariAskContext | null,
  editor: ProfessorMariContextResource | null,
  field: { id: string; label: string; draft?: { value: string; selection?: string } },
): ProfessorMariAskContext {
  const { fieldDraft: _fieldDraft, ...rest } = context ?? { source: "character-editor", capability: "edit" };
  // Fields only come from the open editor, so a context on another record moves to it, and a pick of
  // that other record goes with it (as retargetEditorContext does).
  if (editor && rest.resource && (rest.resource.kind !== editor.kind || rest.resource.id !== editor.id)) {
    delete rest.commandCenterResultId;
    delete rest.action;
  }
  return {
    ...rest,
    ...(editor ? { resource: editor } : {}),
    field: field.label,
    fieldId: field.id,
    ...(field.draft ? { fieldDraft: field.draft } : {}),
  };
}

export function persistentResourceContext(
  context: ProfessorMariAskContext | null | undefined,
): ProfessorMariAskContext | null {
  if (!context?.resource || !isPersistentProfessorMariContext(context)) return null;
  return {
    source: context.source,
    capability: "explain",
    resource: context.resource,
  };
}

export function getMessageThinking(message: Message): string | null {
  const extra = toMessageExtra(message);
  const thinking = extra?.thinking;
  return typeof thinking === "string" && thinking.trim().length > 0 ? thinking : null;
}

export type ProfessorMariRecovery = {
  text: string;
  replacement?: MariReplyReplacement & { userMessageId: string };
  /** Kept locally even when the server failed before it could save the submitted turn. */
  mariPresetId?: string;
  attachments: ProfessorMariAttachment[];
  context: ProfessorMariAskContext | null;
  /** What the message linked with `@`; a retry links it again. */
  references?: MariComposerReference[];
  kind: "provider" | "tool" | "toolCalls" | "context" | "general";
  /** What the provider or server said, shown under the error. */
  detail?: string;
  /** The optimistic bubble of the failed message, replaced when you retry. */
  localMessageId?: string;
  /** Only the page lost her: the server never said that this request failed, so how it ends there decides. */
  lostRequestId?: string;
  /** The server never saved the message, so it went back to the composer: Retry sends the composer. */
  inComposer?: boolean;
  /** The server put this queued message back in the queue, so a retry takes it from there. */
  pendingMessageId?: string;
  /** Her message whose card a failed Accept answered, so a Retry never applies a newer change. */
  acceptedMessageId?: string;
  /** A checkpoint or a queued request that the server confirmed is already in the transcript. */
  savedUserMessageId?: string;
};

export function classifyProfessorMariFailure(error: unknown): ProfessorMariRecovery["kind"] {
  const kinds = new Set<ProfessorMariRecovery["kind"]>(["provider", "tool", "toolCalls", "context", "general"]);
  const explicitKind = (value: unknown) => {
    if (!value || typeof value !== "object" || Array.isArray(value)) return null;
    const kind = (value as Record<string, unknown>).kind;
    return typeof kind === "string" && kinds.has(kind as ProfessorMariRecovery["kind"])
      ? (kind as ProfessorMariRecovery["kind"])
      : null;
  };
  const structuredKind = explicitKind(error) ?? (error instanceof ApiError ? explicitKind(error.payload) : null);
  if (structuredKind) return structuredKind;
  const message = getPrivilegedActionErrorMessage(error, "").toLowerCase();
  // The model or its server turns down tool calls (tool_choice): her tools never ran, so "one of her tools could not
  // run" sent people looking at the wrong thing (QC panel 8 V-69).
  if (connectionErrorCause(message) === "toolCalls") return "toolCalls";
  // The provider refused the request (quota, billing, key, rate limit): checked first, since its words ("tokens per
  // minute", "limit") would otherwise read as a context problem.
  if (
    /quota|billing|credit|insufficient|rate.?limit|unauthori[sz]ed|forbidden|api key|\b(401|402|403|429)\b/.test(
      message,
    )
  )
    return "provider";
  if (/context|token|prompt|too large|limit/.test(message)) return "context";
  if (/tool|sandbox|capability|permission|workspace|shell|file/.test(message)) return "tool";
  if (/connection|provider|endpoint|model|api|network|timeout|timed out|remote/.test(message)) return "provider";
  return "general";
}

/** What a failed send needs to be sent again: its text, files and context. */
export function retryOf(message: Message | undefined) {
  return {
    text: message?.content ?? "",
    attachments: message ? getProfessorMariAttachments(message) : [],
    context: (message && getProfessorMariMessageContext(message)) ?? null,
    references: (message && toMessageExtra(message)?.references) || undefined,
  };
}
