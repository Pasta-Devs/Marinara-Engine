// Hook: useSceneAnalysis
//
// Sends completed narration to the local sidecar
// model for scene analysis (backgrounds, audio hints,
// widgets, expressions, etc.) and returns the
// structured result. Falls back to a regular
// connection via /game/scene-wrap when sidecar
// is not available.

import { useMutation } from "@tanstack/react-query";
import type { SceneAnalysis, SceneAnalysisRequest } from "@marinara-engine/shared";
import { useUIStore } from "../stores/ui.store";
import { translate } from "../localization/i18n";

type AnalyzeSceneInput = Omit<SceneAnalysisRequest, "debugMode"> & {
  /** When provided, uses a regular connection instead of sidecar. */
  chatId?: string;
  /** Scope sidecar work to the chat without selecting a regular connection. */
  ownerChatId?: string;
  connectionId?: string;
};

async function analyzeScene(input: AnalyzeSceneInput): Promise<SceneAnalysis> {
  const debugMode = useUIStore.getState().debugMode;
  const streaming = useUIStore.getState().enableStreaming;
  // If chatId is provided, use the connection-based route
  if (input.chatId) {
    const payload = {
      chatId: input.chatId,
      narration: input.narration,
      playerAction: input.playerAction,
      context: input.context,
      connectionId: input.connectionId,
      debugMode,
      streaming,
    };
    const raw = await fetch("/api/game/scene-wrap", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!raw.ok) {
      const body = await raw.json().catch(() => ({}));
      console.warn("[scene-wrap] Server 400 details:", JSON.stringify(body.details ?? body, null, 2));
      throw new Error(body.error ?? translate("game.sceneAnalysis.failed", { status: raw.status }));
    }
    const res = await raw.json();
    if (!res.result) throw new Error(translate("game.sceneAnalysis.noResult"));
    return res.result;
  }

  // Default: use sidecar
  const res = await fetch("/api/sidecar/analyze-scene", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chatId: input.ownerChatId,
      narration: input.narration,
      playerAction: input.playerAction,
      context: input.context,
      debugMode,
    }),
  });
  if (!res.ok) {
    throw new Error(translate("game.sceneAnalysis.failed", { status: res.status }));
  }
  const data = await res.json();
  return data.result;
}

export function useSceneAnalysis() {
  return useMutation({
    mutationFn: analyzeScene,
  });
}
