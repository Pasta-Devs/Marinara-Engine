import { createContext, useCallback, useRef, useState } from "react";
import type { MultiplayerHostAction } from "@marinara-engine/shared";

/** Only the fields the host's editor replaces form its base. A pass never changes these. */
export interface HostSheetBase {
  roomId: string;
  expected: Record<string, unknown>;
}

/** Invalidate a pending room read as soon as a live edit starts. Once every write has
 * settled, the new callback makes the snapshot effect read again, even in the same round. */
export function useHostSheetWrites(hosted: boolean) {
  const started = useRef(0);
  const [settled, setSettled] = useState(0);
  const currentRead = useCallback(() => started.current === settled, [settled]);
  const writeSheet = useCallback(
    async <T>(save: () => Promise<T>) => {
      if (!hosted) return save();
      started.current++;
      try {
        return await save();
      } finally {
        setSettled((count) => count + 1);
      }
    },
    [hosted],
  );
  return { currentRead, writeSheet };
}

export type HostTurn = string | { stackId: string; more?: number; lasts?: number };

/** Only the local host's Game surface receives a turn sender, and only while its seat can act. */
export const HostGameTurn = createContext<((turn: HostTurn) => Promise<boolean>) | null>(null);

/** A completed room fight closes the whole round. A failed close must never become a host move. */
export async function dispatchCombatResult(
  result: string,
  options: {
    hostedRoom: boolean;
    origin?: Extract<MultiplayerHostAction, { type: "fight-result" }>["origin"];
    concluded: boolean;
    sendMessage: (text: string) => Promise<unknown>;
    post: (path: string, action: Extract<MultiplayerHostAction, { type: "fight-result" }>) => Promise<unknown>;
    onFailure: () => void;
  },
) {
  if (!options.hostedRoom) return options.sendMessage(result);
  if (options.concluded) return false;
  try {
    const { origin } = options;
    if (!origin) throw new Error("Missing fight identity");
    await options.post("/multiplayer/host/actions", {
      type: "fight-result",
      origin,
      text: result.slice(0, 8000),
    });
    return true;
  } catch {
    options.onFailure();
    return false;
  }
}
