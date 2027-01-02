// The release channel of the installed desktop app, as the server sees it: the shell holds it, and this asks. The names
// and what each may do are in desktop/source-requests.mjs; the channels come from release-channels.json.
import type { DesktopChannelReply, DesktopChannelState } from "@marinara-engine/shared";
import { askDesktopShell, saidToDesktopShell } from "../platform/desktop-shell.js";
import { findUpdateChannel, getUpdateChannels, refreshUpdateChannels } from "../platform/update-checkout.js";

/** The shell answers this at once. */
const ANSWER_MS = 10_000;
/** A switch waits for a person, whose question stays open after that. */
const PERSON_MS = 10 * 60_000;

export async function readDesktopChannel(): Promise<DesktopChannelState> {
  const [reply, channels] = await Promise.all([
    askDesktopShell("channel:state", undefined, ANSWER_MS),
    refreshUpdateChannels(),
  ]);
  if (reply === "not-available") return { available: false };
  if (reply === "no-answer") throw new Error("The desktop app did not say which release channel it runs.");
  const state = reply.value as
    Omit<Extract<DesktopChannelState, { available: true }>, "channels"> | { available: false };
  if (!state.available) return { available: false };
  return {
    ...state,
    channels: channels.map(({ id, label, warning }) => ({ id, label, warning: warning ?? null })),
  };
}

/**
 * Asks the shell to switch to a listed channel, which its own question decides. Call `said` once the person has the
 * answer, or nobody waits for one any more.
 */
export function requestDesktopChannel(id: string): { answered: Promise<DesktopChannelReply>; said: () => void } {
  const channel = findUpdateChannel(id) ?? getUpdateChannels().find((one) => one.id === id);
  if (!channel) return { answered: Promise.resolve({ answer: "refused" }), said: () => {} };
  const requestId = crypto.randomUUID();
  const values = { id: channel.id, branch: channel.branch, label: channel.label, warning: channel.warning ?? null };
  const reply = askDesktopShell("channel:switch", values, PERSON_MS, requestId);
  return {
    answered: reply.then((it) => (typeof it === "string" ? { answer: it } : (it.value as DesktopChannelReply))),
    said: () => saidToDesktopShell(requestId),
  };
}
