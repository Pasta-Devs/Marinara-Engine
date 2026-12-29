import type { FastifyReply, FastifyRequest } from "fastify";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { CSRF_HEADER, CSRF_HEADER_VALUE } from "@marinara-engine/shared";
import {
  getAdminSecretFingerprint,
  getAdminSecretSource,
  SESSION_MAX_AGE_SECONDS,
} from "../config/login-credential.js";
import { isAdminSecretRequiredOnLoopback } from "../config/runtime-config.js";
import { logger } from "../lib/logger.js";
import { deriveServerKey } from "../utils/crypto.js";
import { parseUrl } from "../utils/parse-url.js";
import { cookieValue } from "./android-local-auth.js";
import {
  hasBrowserSession,
  isBasicAuthSatisfied,
  shouldUseSecureCookies,
  tryAdminSecret,
  tryAgainIn,
} from "./basic-auth.js";
import { getRequestAccess, isForwardedLoopbackRequest } from "./ip-allowlist.js";
import { firstHeader, isRequestHostTrusted } from "./host-validation.js";

const ADMIN_BROWSER_COOKIE = "marinara_admin_access";
const ADMIN_BROWSER_TOKEN = /^((\d{1,12})\.[\w-]{24})\.([\w-]{43})$/u;

function adminBrowserSignature(grant: string): Buffer | null {
  const fingerprint = getAdminSecretFingerprint();
  if (!fingerprint) return null;
  try {
    return createHmac("sha256", deriveServerKey("browser admin access")).update(fingerprint).update(grant).digest();
  } catch (error) {
    logger.warn(error, "[admin-access] Could not read the browser grant key");
    return null;
  }
}

function setAdminBrowserCookie(request: FastifyRequest, reply: FastifyReply, value: string, age: number) {
  const secure = shouldUseSecureCookies(request) ? "; Secure" : "";
  reply.header(
    "Set-Cookie",
    `${ADMIN_BROWSER_COOKIE}=${value}; Path=/api; HttpOnly; SameSite=Strict; Max-Age=${age}${secure}`,
  );
}

export function rememberAdminBrowser(request: FastifyRequest, reply: FastifyReply): boolean {
  const expires = Math.floor(Date.now() / 1000) + SESSION_MAX_AGE_SECONDS;
  const grant = `${expires}.${randomBytes(18).toString("base64url")}`;
  const signature = adminBrowserSignature(grant);
  if (!signature) return false;
  setAdminBrowserCookie(request, reply, `${grant}.${signature.toString("base64url")}`, SESSION_MAX_AGE_SECONDS);
  return true;
}

export function forgetAdminBrowser(request: FastifyRequest, reply: FastifyReply) {
  setAdminBrowserCookie(request, reply, "", 0);
}

export function hasAdminBrowserGrant(request: FastifyRequest): boolean {
  // Only app API requests can use the cookie, including privileged reads. Cross-origin fetches never can.
  if (request.headers[CSRF_HEADER] !== CSRF_HEADER_VALUE) return false;
  const site = firstHeader(request.headers["sec-fetch-site"]);
  if (site && site !== "same-origin") return false;
  if (!site) {
    const source = firstHeader(request.headers.origin) ?? firstHeader(request.headers.referer);
    if (source) {
      const localHttpsProxy = isForwardedLoopbackRequest(request) && shouldUseSecureCookies(request);
      const protocol = localHttpsProxy ? "https" : request.protocol;
      const host = firstHeader(request.headers.host);
      const expected = host && parseUrl(`${protocol}://${host}`);
      if (!expected || parseUrl(source)?.origin !== expected.origin) return false;
    }
  }
  const match = ADMIN_BROWSER_TOKEN.exec(cookieValue(request, ADMIN_BROWSER_COOKIE) ?? "");
  if (!match || Number(match[2]) <= Math.floor(Date.now() / 1000)) return false;
  const actual = Buffer.from(match[3]!, "base64url");
  const expected = adminBrowserSignature(match[1]!);
  return expected !== null && actual.length === expected.length && timingSafeEqual(actual, expected);
}

/** The supplied admin credential: right, wrong, absent, or the lockout duration in seconds. */
function checkAdminSecret(request: FastifyRequest, headerOnly = false): boolean | number | null {
  const provided = request.headers["x-admin-secret"];
  const value = Array.isArray(provided) ? provided[0] : provided;
  if (typeof value === "string" && value.trim()) return tryAdminSecret(request, value);
  return !headerOnly && hasAdminBrowserGrant(request) ? true : null;
}

export function isAdminAuthorized(request: FastifyRequest): boolean {
  return checkAdminSecret(request) === true;
}

/** This computer or the admin secret: owners who do not need the login password. */
export function isOwnerWithoutLogin(request: FastifyRequest): boolean {
  return (getRequestAccess(request).local && !isAdminSecretRequiredOnLoopback()) || isAdminAuthorized(request);
}

export function requirePrivilegedAccess(
  request: FastifyRequest,
  reply: FastifyReply,
  options: {
    loopbackOnly?: boolean;
    /** A browser signed in with the login may pass too. */
    signedIn?: boolean;
    trustedNetwork?: boolean;
    feature?: string;
    oneTimeCapabilityAuthorized?: boolean;
    /** Creating a browser grant requires the secret itself, even on this computer. */
    adminSecretOnly?: boolean;
  } = {},
): boolean {
  if (!isRequestHostTrusted(request)) {
    reply.status(421).send({
      error: "Untrusted request host",
      message: "Privileged APIs require an allowed Marinara hostname.",
    });
    return false;
  }

  if (!isBasicAuthSatisfied(request)) {
    reply.status(403).send({
      error: "Privileged API requires authenticated access",
      message: "Configure Basic Auth or use loopback/local access before calling privileged APIs.",
    });
    return false;
  }

  // A browser that signed in on /login (a cookie session, not a bare Basic header) proves the
  // login. Never the Docker gateway address: on Docker Desktop every LAN client shares it.
  if (options.signedIn && hasBrowserSession(request)) return true;

  // A reverse proxy or tunnel on this machine connects from loopback too; its
  // forwarded visitors are remote clients, not the local user.
  const access = getRequestAccess(request);
  const localRequest = access.local;
  if (options.loopbackOnly && !localRequest) {
    reply.status(403).send({
      error: "Privileged API is loopback-only",
      message: `${options.feature ?? "This feature"} is available only from loopback unless explicitly enabled.`,
    });
    return false;
  }

  if (localRequest && !options.adminSecretOnly && !isAdminSecretRequiredOnLoopback()) {
    return true;
  }

  if (options.trustedNetwork && !access.forwardedLoopback && (access.allowlisted || access.trustedInterface)) {
    return true;
  }

  // A route-scoped, single-use capability may replace the reusable admin secret,
  // but never the trusted-host or normal-authentication checks above.
  if (options.oneTimeCapabilityAuthorized) return true;

  if (!getAdminSecretSource()) {
    reply.status(403).send({
      error: "ADMIN_SECRET is required for privileged APIs",
      // With the loopback flag on, this gate also refuses making the secret in the app.
      message: isAdminSecretRequiredOnLoopback()
        ? "Set ADMIN_SECRET=<secret> in the server .env and send the same value in the X-Admin-Secret header."
        : "Make the admin secret in Settings > Advanced > Server & Updates > Admin Access on the server's own computer, or set ADMIN_SECRET=<secret> in the server .env, and send the same value in the X-Admin-Secret header.",
    });
    return false;
  }

  const adminSecret = checkAdminSecret(request, options.adminSecretOnly);
  if (typeof adminSecret === "number") {
    reply.header("Retry-After", String(adminSecret));
    reply
      .status(429)
      .send({ error: `Too many wrong admin secrets. ${tryAgainIn(adminSecret)}`, retryAfter: adminSecret });
    return false;
  }
  if (adminSecret !== true) {
    reply.status(403).send({ error: "Invalid or missing X-Admin-Secret header" });
    return false;
  }

  return true;
}
