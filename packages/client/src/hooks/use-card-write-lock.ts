import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { generateClientId } from "../lib/utils";

/** The card writes an editor coordinates. Only one may run at a time: each writes or removes the same card. */
export type CardWriteKind = "save" | "avatar" | "gallery-avatar" | "remove-avatar" | "delete";

/**
 * One write at a time per card editor, for both libraries (#10015 D4d-2a). An immediate ref so two clicks in one
 * tick cannot both pass, plus render state for the disabled/spinner UI. A switch to another card releases it, and a
 * stale completion's token no longer matches, so it can never release a newer write.
 */
export function useCardWriteLock(cardId: string | null) {
  const tokenRef = useRef<string | null>(null);
  const kindRef = useRef<CardWriteKind | null>(null);
  const [kind, setKind] = useState<CardWriteKind | null>(null);

  const begin = useCallback((next: CardWriteKind) => {
    if (tokenRef.current) return null;
    const token = generateClientId();
    tokenRef.current = token;
    kindRef.current = next;
    setKind(next);
    return token;
  }, []);

  const finish = useCallback((token: string) => {
    if (tokenRef.current !== token) return;
    tokenRef.current = null;
    kindRef.current = null;
    setKind(null);
  }, []);

  useLayoutEffect(() => {
    return () => {
      tokenRef.current = null;
      kindRef.current = null;
      setKind(null);
    };
  }, [cardId]);

  return { begin, finish, kind, kindRef, tokenRef, busy: kind !== null };
}
