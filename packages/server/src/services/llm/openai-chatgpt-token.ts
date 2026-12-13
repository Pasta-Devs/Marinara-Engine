// What a Codex ChatGPT login says, read without Node: the token claims, when the token needs a refresh, the account
// it belongs to, the request headers and the model catalog. openai-chatgpt-auth.ts reads, refreshes and saves the
// login file.
import { APP_VERSION, base64ToBytes } from "@marinara-engine/shared";

const TOKEN_REFRESH_INTERVAL_DAYS = 8;
const EXPIRY_REFRESH_SKEW_SECONDS = 60;

export type JsonRecord = Record<string, unknown>;

export type CodexAuthJson = {
  auth_mode?: string;
  OPENAI_API_KEY?: string | null;
  tokens?: {
    access_token?: string;
    refresh_token?: string;
    account_id?: string | null;
    id_token?: string | JsonRecord | null;
    [key: string]: unknown;
  } | null;
  last_refresh?: string | null;
  [key: string]: unknown;
};

export type OpenAIChatGPTAuth = {
  accessToken: string;
  accountId: string | null;
  planType: string | null;
  isFedrampAccount: boolean;
  authFilePath: string;
  refreshed: boolean;
};

export function asRecord(value: unknown): JsonRecord | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as JsonRecord) : null;
}

export function stringValue(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function boolValue(value: unknown): boolean {
  return value === true || value === "true";
}

function decodeJwtPayload(token: string): JsonRecord | null {
  const parts = token.split(".");
  if (parts.length < 2 || !parts[1]) return null;
  const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), "=");
  try {
    const decoded = new TextDecoder().decode(base64ToBytes(padded));
    return asRecord(JSON.parse(decoded));
  } catch {
    return null;
  }
}

function getNestedAuthClaims(claims: JsonRecord | null): JsonRecord | null {
  return asRecord(claims?.["https://api.openai.com/auth"]);
}

function normalizeIdTokenInfo(value: unknown): JsonRecord | null {
  if (typeof value === "string") {
    const claims = decodeJwtPayload(value);
    const authClaims = getNestedAuthClaims(claims);
    return {
      email: stringValue(claims?.email) ?? stringValue(asRecord(claims?.["https://api.openai.com/profile"])?.email),
      chatgpt_plan_type: authClaims?.chatgpt_plan_type,
      chatgpt_user_id: stringValue(authClaims?.chatgpt_user_id) ?? stringValue(authClaims?.user_id),
      chatgpt_account_id: stringValue(authClaims?.chatgpt_account_id),
      chatgpt_account_is_fedramp: boolValue(authClaims?.chatgpt_account_is_fedramp),
      raw_jwt: value,
    };
  }
  return asRecord(value);
}

export function jwtExpiresSoon(accessToken: string): boolean {
  const exp = decodeJwtPayload(accessToken)?.exp;
  if (typeof exp !== "number" || !Number.isFinite(exp)) return false;
  const nowSeconds = Math.floor(Date.now() / 1000);
  return exp <= nowSeconds + EXPIRY_REFRESH_SKEW_SECONDS;
}

export function lastRefreshIsStale(lastRefresh: unknown): boolean {
  const raw = stringValue(lastRefresh);
  if (!raw) return false;
  const parsed = Date.parse(raw);
  if (!Number.isFinite(parsed)) return false;
  const ageMs = Date.now() - parsed;
  return ageMs > TOKEN_REFRESH_INTERVAL_DAYS * 24 * 60 * 60 * 1000;
}

export function authFromJson(auth: CodexAuthJson, authFilePath: string, refreshed: boolean): OpenAIChatGPTAuth {
  const tokens = auth.tokens;
  if (!tokens || typeof tokens !== "object") {
    const mode = stringValue(auth.auth_mode) ?? (auth.OPENAI_API_KEY ? "ApiKey" : "unknown");
    throw new Error(
      `Codex auth at ${authFilePath} is ${mode} auth, not ChatGPT OAuth. Run \`codex login\` on this host.`,
    );
  }

  const accessToken = stringValue(tokens.access_token);
  if (!accessToken) {
    throw new Error(`Codex ChatGPT auth at ${authFilePath} does not contain an access token. Run \`codex login\`.`);
  }

  const idTokenInfo = normalizeIdTokenInfo(tokens.id_token);
  const accessClaims = decodeJwtPayload(accessToken);
  const accessAuthClaims = getNestedAuthClaims(accessClaims);
  const accountId =
    stringValue(tokens.account_id) ??
    stringValue(idTokenInfo?.chatgpt_account_id) ??
    stringValue(accessAuthClaims?.chatgpt_account_id);
  const planTypeRaw = idTokenInfo?.chatgpt_plan_type;
  const planType =
    typeof planTypeRaw === "string"
      ? planTypeRaw
      : asRecord(planTypeRaw)?.known
        ? stringValue(asRecord(planTypeRaw)?.known)
        : asRecord(planTypeRaw)?.unknown
          ? stringValue(asRecord(planTypeRaw)?.unknown)
          : null;

  return {
    accessToken,
    accountId,
    planType,
    isFedrampAccount: boolValue(idTokenInfo?.chatgpt_account_is_fedramp),
    authFilePath,
    refreshed,
  };
}

export function buildOpenAIChatGPTHeaders(auth: OpenAIChatGPTAuth): Record<string, string> {
  const headers: Record<string, string> = {
    version: APP_VERSION,
    originator: "Marinara-Engine",
    "User-Agent": `MarinaraEngine/${APP_VERSION}`,
  };
  if (auth.accountId) headers["ChatGPT-Account-ID"] = auth.accountId;
  if (auth.isFedrampAccount) headers["X-OpenAI-Fedramp"] = "true";
  return headers;
}

/** The models in the ChatGPT model catalog's response, by slug, named by their display name. */
export function chatGPTCatalogModels(json: JsonRecord): Array<{ id: string; name: string }> {
  const models = Array.isArray(json.models) ? json.models : [];
  return models
    .map((item) => {
      const record = asRecord(item);
      const id = stringValue(record?.slug) ?? stringValue(record?.id);
      if (!id) return null;
      return { id, name: stringValue(record?.display_name) ?? stringValue(record?.name) ?? id };
    })
    .filter((model): model is { id: string; name: string } => Boolean(model));
}
