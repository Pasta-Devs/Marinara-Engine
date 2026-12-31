import { useEffect, useState } from "react";
import { useChatStore } from "../stores/chat.store";
import { rafThrottle } from "../lib/raf-throttle";

// Subscribe to the live stream buffer but re-render the caller at most once per animation frame for
// bursty *growth*, so the growing message is not re-parsed for every token (#2878).
//
// Only growth (the same string plus more) is throttled. A clear to "", the first token after it,
// and any shrink or rewrite are delivered synchronously, which keeps the buffer coherent with
// fields that are NOT throttled: a group-turn boundary calls `setStreamBuffer("")` and
// `setStreamingCharacterId(next)` back to back, and a late clear would show the previous speaker's
// text in the new speaker's row. One-character growth is not throttled either: the typewriter
// already rate-limits it, and coalescing it again makes letters land in chunks.
//
// The store's `streamBuffer` is still written on every token, so token-exact consumers such as
// ChatArea's auto-scroll are unaffected.

// True when `next` is the previous buffer plus more appended tokens, which is throttled; false for
// resets, the first token after a clear, shrinks and any non-append change, which are delivered
// immediately.
//
// The `startsWith` check makes a switch to a *different* chat that is also streaming count as a
// reset. By length alone it could pass for growth, and the previous chat's text would show in the
// new chat for a frame. Exported for the regression.
export function isOngoingStreamGrowth(lastSeen: string, next: string): boolean {
  return lastSeen.length > 0 && next.length > lastSeen.length && next.startsWith(lastSeen);
}

export function isTypewriterSizedStreamGrowth(lastSeen: string, next: string): boolean {
  return isOngoingStreamGrowth(lastSeen, next) && next.length - lastSeen.length === 1;
}

export function useThrottledStreamBuffer(enabled = true): string {
  const [value, setValue] = useState(() => (enabled ? useChatStore.getState().streamBuffer : undefined));

  useEffect(() => {
    if (!enabled) {
      setValue(undefined);
      return;
    }
    let lastSeen = useChatStore.getState().streamBuffer;
    // Catch up on any change between the initial render and this effect.
    setValue(lastSeen);
    const throttle = rafThrottle<string>(setValue);
    const unsubscribe = useChatStore.subscribe(
      (state) => state.streamBuffer,
      (next) => {
        const growth = isOngoingStreamGrowth(lastSeen, next);
        const typewriterSizedGrowth = isTypewriterSizedStreamGrowth(lastSeen, next);
        lastSeen = next;
        throttle.call(next);
        // Reset / clear / first token / shrink: deliver now, dropping any
        // pending growth frame so a stale value can't land after the reset.
        // One-character typewriter ticks are already paced upstream, so deliver
        // them immediately instead of coalescing multiple letters into a chunk.
        if (!growth || typewriterSizedGrowth) throttle.flush();
      },
    );
    return () => {
      throttle.cancel();
      unsubscribe();
    };
  }, [enabled]);

  // A saved row can start streaming in place, before its subscription is installed.
  return enabled ? (value ?? useChatStore.getState().streamBuffer) : "";
}
