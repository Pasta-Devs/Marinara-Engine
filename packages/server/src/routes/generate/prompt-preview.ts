import type { FastifyInstance, FastifyRequest } from "fastify";
import { PROXY_FORWARDING_HEADERS } from "../../middleware/ip-allowlist.js";

type PromptPreviewBody = {
  prompt?: {
    messages: Array<{ role: string; content: string }>;
    advancedMemory?: unknown;
    decisions?: unknown;
    /** Peek's preview shows every active character's Public Face (previewAllPublicFaces). */
    allPublicFacesShown?: boolean;
  };
  parameters?: Record<string, unknown>;
  error?: string;
};

/** Reuse the read-only generation assembly for preview entry points, including its audience and budget checks. */
export async function forwardPromptPreview(
  app: FastifyInstance,
  request: FastifyRequest,
  payload: Record<string, unknown>,
): Promise<{ statusCode: number; body: PromptPreviewBody }> {
  const headers: Record<string, string | string[] | undefined> = {
    ...request.headers,
    "content-type": "application/json",
  };
  delete headers["content-length"];
  delete headers["transfer-encoding"];
  // The internal hop is a local call, not a proxied visitor, and the outer route already passed CSRF.
  for (const header of PROXY_FORWARDING_HEADERS) delete headers[header];
  delete headers.host;
  delete headers[":authority"];
  delete headers.origin;
  delete headers.referer;
  delete headers["sec-fetch-site"];
  const response = await app.inject({
    method: "POST",
    url: "/api/generate/dryRun",
    // The outer route already authorized this read. A synthetic remote socket cannot reproduce Tailscale's local interface.
    remoteAddress: "127.0.0.1",
    headers,
    // A caller may override the defaults, e.g. `wrapLastMessage: false` for a preview that must equal a send.
    payload: {
      wrapLastMessage: true,
      injectLorebook: true,
      injectTrackers: true,
      injectChatSummary: true,
      ...payload,
      returnPrompt: true,
      streaming: false,
    },
  });
  try {
    return {
      statusCode: response.statusCode,
      body: response.json<PromptPreviewBody>(),
    };
  } catch {
    return {
      statusCode: response.statusCode >= 400 ? response.statusCode : 502,
      body: { error: "Prompt preview could not be prepared." },
    };
  }
}
