import { createContext } from "react";
import type { MultiplayerHostAction, MultiplayerStoredRoom } from "@marinara-engine/shared";

/** A host's whole-roster save must match the room the draft was read from, even after a poll. */
export type HostSheetBase = Pick<MultiplayerStoredRoom, "roomId" | "revision">;

export type HostTurn = string | { stackId: string; more?: number; lasts?: number };

/** Only the local host's Game surface receives a turn sender, and only while its seat can act. */
export const HostGameTurn = createContext<((turn: HostTurn) => Promise<boolean>) | null>(null);

/** A completed room fight closes the whole round. A failed close must never become a host move. */
export async function dispatchCombatResult(
  result: string,
  options: {
    hostedRoom: boolean;
    concluded: boolean;
    sendMessage: (text: string) => Promise<unknown>;
    post: (path: string, action: Extract<MultiplayerHostAction, { type: "fight-result" }>) => Promise<unknown>;
    onFailure: () => void;
  },
) {
  if (!options.hostedRoom) return options.sendMessage(result);
  if (options.concluded) return false;
  try {
    await options.post("/multiplayer/host/actions", { type: "fight-result", text: result.slice(0, 8000) });
    return true;
  } catch {
    options.onFailure();
    return false;
  }
}
