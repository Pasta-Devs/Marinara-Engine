// Source mode of the installed desktop app, as the server sees it (#11632): the shell holds it, and this asks. The names
// and what each may do are in desktop/source-requests.mjs.
import type { SourceModeReply, SourceModeState } from "@marinara-engine/shared";
import { askDesktopShell, saidToDesktopShell } from "../platform/desktop-shell.js";

/** The shell answers these at once. */
const ANSWER_MS = 10_000;
/** These wait for a person, whose question stays open after that. */
const PERSON_MS = 10 * 60_000;

export async function readSourceMode(): Promise<SourceModeState> {
  const reply = await askDesktopShell("source-mode:state", undefined, ANSWER_MS);
  if (reply === "not-available") return { available: false };
  if (reply === "no-answer") throw new Error("The desktop app did not say how source mode is.");
  return reply.value as SourceModeState;
}

/**
 * Asks for source mode to be turned on or off, which the shell's own question decides, or for the copy to be built
 * again. The Engine restarts for an accepted one, but the shell first waits a while for `said`: call it once the person
 * has the answer.
 */
export async function requestSourceMode(
  what: "ask" | "off" | "rebuild",
  reason?: string,
): Promise<SourceModeReply & { said: () => void }> {
  const values = reason === undefined ? undefined : { reason };
  const reply = await askDesktopShell(`source-mode:${what}`, values, what === "rebuild" ? ANSWER_MS : PERSON_MS);
  if (typeof reply === "string") return { answer: reply, said: () => {} };
  return { ...(reply.value as SourceModeReply), said: () => saidToDesktopShell(reply.id) };
}
