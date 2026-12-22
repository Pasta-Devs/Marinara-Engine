import {
  BACKGROUND_CHOICE_NOTE_KEY,
  LOCATION_BACKGROUND_PIN_SHOWN_KEY,
  type AgentResult,
} from "@marinara-engine/shared";
import { logger } from "../../../lib/logger.js";
import { planChatBackgroundVersion } from "../../game/game-asset-generation.js";
import { pinnedBackgroundMetadataPatch } from "../location-background-pins.js";
import type { AgentResultEffectDeps } from "./types.js";

/**
 * Shows the Background agent's pick. Each route first turns the agent's handle into what the chat stores (a file name
 * or a gallery URL) before the result goes out, so `chosen` arrives resolved, or null when the pick was not listed.
 *
 * 1. The pick is shown in the story's weather and time of day when that version already exists (never made here).
 * 2. A pinned place owns its picture: the agent can't swap it for another one there.
 * 3. The chat's metadata keeps the picture and a note on who chose it, so it restores on reload.
 */
export async function applyBackgroundResult(result: AgentResult, deps: AgentResultEffectDeps): Promise<void> {
  const target = deps.background;
  const bgData = result.data as { chosen?: unknown; reason?: unknown; pinnedPlace?: unknown };
  if (!target.canChangeBackground(result)) return;
  if (typeof bgData.chosen !== "string" || !bgData.chosen.trim()) return;
  const agentPick = bgData.chosen;
  let chosen: string | null = agentPick;

  try {
    deps.signal?.throwIfAborted();
    const { weather, time } = await target.versionState();
    if (weather || time) {
      const versionPlan = await planChatBackgroundVersion(chosen, { weather: weather || null, time: time || null });
      if (versionPlan.kind === "switch") chosen = versionPlan.filename;
    }

    let pinnedPatch: Record<string, unknown> | null = null;
    // The client already shows the agent's pick; a pinned place corrects it to the picture that stays.
    let pinnedShows: string | null = null;
    if (await target.pinsApply()) {
      try {
        const pinned = await target.pinnedBackground();
        if (pinned) {
          const freshMeta = await target.readMetadata();
          const current =
            typeof freshMeta.background === "string" && freshMeta.background.trim()
              ? freshMeta.background.trim()
              : null;
          logger.info(
            '[location-backgrounds] "%s" is pinned to "%s"; Background agent pick "%s" not used',
            pinned.match.matched,
            pinned.filename,
            chosen,
          );
          bgData.pinnedPlace = pinned.match.matched;
          if (freshMeta[LOCATION_BACKGROUND_PIN_SHOWN_KEY] === pinned.match.pin.id) {
            // Already shown on arrival: whatever shows now (maybe the user's own pick) stays.
            chosen = null;
            // The stored picture is the agent's own pick when the client saved it first: go back to the one from
            // before the pick. Any other stored picture (the user's newer choice) is what shows.
            pinnedShows = current === agentPick ? (target.shownBeforePick() ?? current) : current;
          } else {
            pinnedShows = pinned.filename;
            chosen = pinned.filename === current ? null : pinned.filename;
            pinnedPatch = pinnedBackgroundMetadataPatch(pinned);
          }
        }
      } catch (pinError) {
        deps.signal?.throwIfAborted();
        logger.warn(pinError, "[location-backgrounds] Could not check pinned places");
      }
    }
    // The route's run record reads the final picture from the result.
    bgData.chosen = chosen;
    deps.signal?.throwIfAborted();

    if (pinnedPatch) {
      if (typeof pinnedPatch.background === "string") target.markShown(pinnedPatch.background);
      await target.writeMetadata(pinnedPatch);
      deps.signal?.throwIfAborted();
    }
    if (pinnedShows !== null || pinnedPatch) {
      if (pinnedShows && pinnedShows !== agentPick) target.emitFinalPick(result, pinnedShows);
      return;
    }
    if (!chosen) return;

    target.markShown(chosen);
    const reason = typeof bgData.reason === "string" ? bgData.reason.replace(/\s+/gu, " ").trim().slice(0, 200) : "";
    logger.info('[background-agent] Showing "%s"%s', chosen, reason ? ` (${reason})` : "");
    await target.writeMetadata({
      background: chosen,
      [BACKGROUND_CHOICE_NOTE_KEY]: {
        background: chosen,
        by: "background-agent",
        reason,
        at: new Date().toISOString(),
      },
    });
    deps.signal?.throwIfAborted();
    // The client already got the agent's plain pick; tell it the weather or time version shows.
    if (chosen !== agentPick) target.emitFinalPick(result, chosen);
  } catch (err) {
    deps.signal?.throwIfAborted();
    logger.warn(
      err,
      "[agent-effects] Could not show the Background agent's pick origin=%s chatId=%s",
      deps.origin,
      deps.chatId,
    );
  }
}
