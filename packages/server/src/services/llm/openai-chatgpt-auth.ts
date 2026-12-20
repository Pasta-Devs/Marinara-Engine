import { APP_VERSION } from "@marinara-engine/shared";
import { logger } from "../../lib/logger.js";
import { getCodexAuthFilePath, readCodexAuthFileText, writeCodexAuthFile } from "../../platform/codex-auth-file.js";
import { safeFetch } from "../../utils/security.js";
import {
  asRecord,
  authFromJson,
  buildOpenAIChatGPTHeaders,
  chatGPTCatalogModels,
  jwtExpiresSoon,
  lastRefreshIsStale,
  stringValue,
  type CodexAuthJson,
  type JsonRecord,
  type OpenAIChatGPTAuth,
} from "./openai-chatgpt-token.js";

export { buildOpenAIChatGPTHeaders } from "./openai-chatgpt-token.js";

export const OPENAI_CHATGPT_CODEX_BASE_URL = "https://chatgpt.com/backend-api/codex";

const REFRESH_TOKEN_URL = "https://auth.openai.com/oauth/token";
const CODEX_CLIENT_ID = "app_EMoamEEZ73f0CkXaXp7hrann";

let refreshInFlight: Promise<OpenAIChatGPTAuth> | null = null;

function authPolicy() {
  return {
    allowLocal: false,
    allowLoopback: false,
    allowMdns: false,
    allowedProtocols: ["https:"],
    flagName: "OPENAI_CHATGPT_AUTH",
  };
}

async function readCodexAuth(authFilePath: string): Promise<CodexAuthJson> {
  let raw: string;
  try {
    raw = await readCodexAuthFileText(authFilePath);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") {
      throw new Error(
        `No Codex ChatGPT login found at ${authFilePath}. Run \`codex login\` on this host, then try again.`,
      );
    }
    throw err;
  }

  const parsed = JSON.parse(raw) as unknown;
  const auth = asRecord(parsed);
  if (!auth) throw new Error(`Codex auth file at ${authFilePath} is not a JSON object.`);
  return auth as CodexAuthJson;
}

async function refreshAuth(auth: CodexAuthJson, authFilePath: string): Promise<OpenAIChatGPTAuth> {
  const tokens = auth.tokens;
  const refreshToken = stringValue(tokens?.refresh_token);
  if (!tokens || !refreshToken) {
    throw new Error(`Codex ChatGPT access token is stale, but no refresh token is available. Run \`codex login\`.`);
  }

  const res = await safeFetch(REFRESH_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      client_id: CODEX_CLIENT_ID,
      grant_type: "refresh_token",
      refresh_token: refreshToken,
    }),
    policy: authPolicy(),
    maxResponseBytes: 1024 * 1024,
    decodeCompressedResponse: true,
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Failed to refresh Codex ChatGPT login (${res.status}): ${text.slice(0, 200)}`);
  }

  const response = (await res.json()) as JsonRecord;
  const nextAccessToken = stringValue(response.access_token) ?? stringValue(tokens.access_token);
  if (!nextAccessToken) {
    throw new Error("Codex ChatGPT token refresh did not return an access token.");
  }

  tokens.access_token = nextAccessToken;
  const nextRefreshToken = stringValue(response.refresh_token);
  if (nextRefreshToken) tokens.refresh_token = nextRefreshToken;
  const nextIdToken = stringValue(response.id_token);
  if (nextIdToken) tokens.id_token = nextIdToken;
  auth.last_refresh = new Date().toISOString();

  await writeCodexAuthFile(authFilePath, `${JSON.stringify(auth, null, 2)}\n`);
  logger.info("[openai-chatgpt] Refreshed local Codex ChatGPT auth token");

  return authFromJson(auth, authFilePath, true);
}

async function loadAuthImpl(): Promise<OpenAIChatGPTAuth> {
  const authFilePath = getCodexAuthFilePath();
  const auth = await readCodexAuth(authFilePath);
  const tokens = auth.tokens;
  const accessToken = stringValue(tokens?.access_token);
  const shouldRefresh = accessToken != null && (jwtExpiresSoon(accessToken) || lastRefreshIsStale(auth.last_refresh));

  if (shouldRefresh) return refreshAuth(auth, authFilePath);
  return authFromJson(auth, authFilePath, false);
}

export async function getOpenAIChatGPTAuth(): Promise<OpenAIChatGPTAuth> {
  if (!refreshInFlight) {
    refreshInFlight = loadAuthImpl().finally(() => {
      refreshInFlight = null;
    });
  }
  return refreshInFlight;
}

export async function fetchOpenAIChatGPTModels(): Promise<Array<{ id: string; name: string }>> {
  const auth = await getOpenAIChatGPTAuth();
  const url = `${OPENAI_CHATGPT_CODEX_BASE_URL}/models?client_version=${encodeURIComponent(APP_VERSION)}`;
  const res = await safeFetch(url, {
    headers: {
      Authorization: `Bearer ${auth.accessToken}`,
      ...buildOpenAIChatGPTHeaders(auth),
    },
    policy: authPolicy(),
    maxResponseBytes: 5 * 1024 * 1024,
    decodeCompressedResponse: true,
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`ChatGPT model catalog returned ${res.status}: ${text.slice(0, 200)}`);
  }

  const json = (await res.json()) as JsonRecord;
  return chatGPTCatalogModels(json);
}
