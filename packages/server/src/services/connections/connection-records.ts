// Connection records: the checks a saved connection must pass, the masked copy the client receives, and the
// context sizes read back from local servers. Moved from routes/connections.routes.ts (#10605).
import { mayRefreshConnectionMaxContext } from "@marinara-engine/shared";
import { maskConnectionHeaderSecrets } from "../../utils/stored-secrets.js";
import { validateSunoMusicCallback } from "../audio/generative-audio-providers.js";
import { canRefreshLocalContext, fetchLocalContextLimit } from "../llm/local-context-limit.js";
import { withoutSavedModels, type createConnectionsStorage } from "../storage/connections.storage.js";
import { buildNanoGptVideoUrl } from "../video/video-generation.js";
import { DEFAULT_NANOGPT_VIDEO_BASE_URL, resolveVideoGenerationSource } from "./provider-requests.js";

export async function generativeAudioConnectionError(connection: {
  provider: string;
  audioGenerationSource?: string | null;
  audioGenerationCallbackUrl?: string | null;
  audioMusic?: boolean | string;
}): Promise<string | null> {
  if (
    connection.provider !== "audio_generation" ||
    connection.audioGenerationSource !== "sunoapi" ||
    (connection.audioMusic !== true && connection.audioMusic !== "true")
  )
    return null;
  try {
    await validateSunoMusicCallback(connection.audioGenerationCallbackUrl);
    return null;
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}

export function nanoGptVideoConnectionError(conn: Record<string, unknown>): string | null {
  if (conn.provider !== "video_generation") return null;
  const baseUrl =
    typeof conn.baseUrl === "string" && conn.baseUrl.trim() ? conn.baseUrl : DEFAULT_NANOGPT_VIDEO_BASE_URL;
  if (resolveVideoGenerationSource(conn, baseUrl) !== "nanogpt") return null;
  try {
    buildNanoGptVideoUrl(baseUrl, "generate-video");
    return null;
  } catch (error) {
    return error instanceof Error ? error.message : "Invalid NanoGPT video endpoint";
  }
}

export const maskConnection = <T extends { apiKeyEncrypted?: unknown; managementTokenEncrypted?: unknown } | null>(
  conn: T,
): T =>
  conn
    ? ({
        ...withoutSavedModels(conn),
        apiKeyEncrypted: conn.apiKeyEncrypted ? "••••••••" : "",
        managementTokenEncrypted: conn.managementTokenEncrypted ? "••••••••" : "",
        ...("defaultParameters" in conn
          ? {
              defaultParameters: maskConnectionHeaderSecrets(
                (conn as { defaultParameters?: unknown }).defaultParameters,
              ),
            }
          : {}),
      } as unknown as T)
    : conn;

/** Reads each local server's context size and records it where the saved one may change; returns the updated ids. */
export async function refreshLocalContextSizes(storage: ReturnType<typeof createConnectionsStorage>) {
  const candidates = (await storage.list()).filter((row) => row.provider !== "decision" && canRefreshLocalContext(row));
  const updated: string[] = [];
  // Each connection makes four bounded metadata probes; keep only three connections active at once.
  for (let index = 0; index < candidates.length; index += 3) {
    await Promise.all(
      candidates.slice(index, index + 3).map(async (candidate) => {
        const connection = await storage.getWithKey(candidate.id);
        if (!connection) return;
        // A context size the user set is never replaced (nor an unrecorded one that is not a fallback).
        if (!mayRefreshConnectionMaxContext(connection.maxContext, connection.maxContextSource)) return;
        const maxContext = await fetchLocalContextLimit(connection);
        // The same value still gets recorded as the server's, so later refreshes may keep correcting it.
        if (maxContext === null) return;
        if (maxContext === connection.maxContext && connection.maxContextSource === "server") return;
        if (await storage.updateContextIfUnchanged(connection, maxContext)) {
          updated.push(connection.id);
        }
      }),
    );
  }
  return { updated };
}
