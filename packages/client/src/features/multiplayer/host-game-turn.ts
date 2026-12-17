import { createContext } from "react";

/** Only the local host's Game surface receives a turn sender, and only while its seat can act. */
export const HostGameTurn = createContext<((text: string) => Promise<boolean>) | null>(null);
