import type { ProfessorMariAskContext, ProfessorMariHandoff } from "@marinara-engine/shared";

export const PROFESSOR_MARI_OPEN_EVENT = "marinara:home-professor-mari-open";
export type ProfessorMariOpenDetail = ProfessorMariHandoff & {
  /** Slice 73: back to her current thread as it is (the top-bar pill), never routed to this screen's. */
  resume?: boolean;
};

const PROFESSOR_MARI_OPEN_REQUEST_TTL_MS = 30_000;
let pendingProfessorMariOpen: { request: ProfessorMariOpenDetail; expiresAt: number } | null = null;

export function requestProfessorMariOpen(handoff: string | ProfessorMariOpenDetail = "") {
  const { draft, ...rest } = typeof handoff === "string" ? { draft: handoff } : handoff;
  // #10545: a door that brings no text (Ctrl+J, the top-bar button, the pull) carries no draft. Her chat puts a
  // door's draft in place of what you typed, so an empty one wiped your text every time she opened.
  const request: ProfessorMariOpenDetail = {
    ...rest,
    destination: rest.destination ?? "omnibar",
    ...(draft ? { draft } : {}),
  };
  pendingProfessorMariOpen = { request, expiresAt: Date.now() + PROFESSOR_MARI_OPEN_REQUEST_TTL_MS };
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent<ProfessorMariOpenDetail>(PROFESSOR_MARI_OPEN_EVENT, { detail: request }));
  }
}

export function consumeProfessorMariOpenRequest(
  destination: NonNullable<ProfessorMariOpenDetail["destination"]> = "omnibar",
) {
  if (pendingProfessorMariOpen && pendingProfessorMariOpen.expiresAt <= Date.now()) pendingProfessorMariOpen = null;
  if ((pendingProfessorMariOpen?.request.destination ?? "omnibar") !== destination) return null;
  const request = pendingProfessorMariOpen?.request ?? null;
  pendingProfessorMariOpen = null;
  return request;
}

export function peekProfessorMariOpenRequest() {
  if (pendingProfessorMariOpen && pendingProfessorMariOpen.expiresAt <= Date.now()) pendingProfessorMariOpen = null;
  return pendingProfessorMariOpen?.request ?? null;
}

export type PendingMariAsk = { request: number; context: ProfessorMariAskContext | null };

/**
 * #10545: the question a send-at-once door's request goes out with. It is taken when the request arrives, so a door
 * that opens her without sending while it waits (Ctrl+J) neither replaces it nor is sent itself. Only the open chat
 * may join it later: when the chat loads during the wait, the omnibar adds it to this same request's context.
 */
export function nextPendingMariAsk(
  pending: PendingMariAsk | null,
  request: number,
  context: ProfessorMariAskContext | null,
): PendingMariAsk {
  if (pending?.request !== request) return { request, context };
  if (pending.context && !pending.context.activeChat && context?.activeChat && context.query === pending.context.query)
    return { request, context: { ...pending.context, activeChat: context.activeChat } };
  return pending;
}
