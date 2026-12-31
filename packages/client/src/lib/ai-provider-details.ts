// Who runs the host that AI requests go to: its name, its privacy policy, and whether volunteers answer there (#11270)
import {
  IMAGE_GENERATION_SOURCES,
  PROVIDERS,
  VIDEO_GENERATION_SOURCES,
  isChatProvider,
  type AiProviderUse,
} from "@marinara-engine/shared";
import { HOSTED_SERVICES, JOB_BACKENDS } from "../components/modals/create-connection/shared";

export interface AiProviderDetails {
  /** The service's name, or the host for one the app does not offer. */
  name: string;
  known: boolean;
  privacyUrl?: string;
  /** Requests are answered on the computers of volunteers. */
  volunteers: boolean;
}

type Service = { name: string; host: string; privacyUrl?: string };

const service = (name: string, baseUrl: string, privacyUrl?: string): Service => ({
  name,
  host: URL.canParse(baseUrl) ? new URL(baseUrl).hostname : "",
  privacyUrl,
});
/** The services a chat can translate with. No connection names them, and a DeepLX server has its own address. */
const TRANSLATORS = {
  google: [service("Google Translate", "https://translate.googleapis.com", PROVIDERS.google.privacyUrl)],
  // One for free keys, one for paid ones.
  deepl: ["https://api-free.deepl.com", "https://api.deepl.com"].map((url) =>
    service("DeepL", url, "https://www.deepl.com/en/privacy"),
  ),
};
const SERVICES: Service[] = [
  ...Object.values(PROVIDERS)
    .filter((entry) => isChatProvider(entry.id))
    .map((entry) => service(entry.name, entry.defaultBaseUrl, entry.privacyUrl)),
  ...Object.values(HOSTED_SERVICES).map((entry) => service(entry.name, entry.baseUrl, entry.privacyUrl)),
  ...[...JOB_BACKENDS, ...IMAGE_GENERATION_SOURCES, ...VIDEO_GENERATION_SOURCES].map((entry) =>
    service(entry.name, entry.defaultBaseUrl, entry.privacyUrl),
  ),
  ...Object.values(TRANSLATORS).flat(),
  // Not the addresses on the person's own device: those end in a number or have no dot.
].filter((entry) => entry.name && /\.[a-z]+$/.test(entry.host));

/** The domain a company's hosts share: api.cohere.ai and api.cohere.com differ, eu.api.x.ai and api.x.ai do not. */
const siteOf = (host: string) => host.split(".").slice(-2).join(".");
const VOLUNTEER_SITES = new Set(["aihorde.net", "stablehorde.net", "beaverai.org"]);

export function aiProviderDetails(host: string): AiProviderDetails {
  // Vertex AI has a host for each region.
  const vertex = /^(?:[a-z0-9-]+-)?aiplatform\.googleapis\.com$/.test(host);
  const usual = vertex ? "us-central1-aiplatform.googleapis.com" : host;
  const found =
    SERVICES.find((entry) => entry.host === usual) ?? SERVICES.find((entry) => siteOf(entry.host) === siteOf(usual));
  return {
    name: found?.name ?? host,
    known: !!found,
    privacyUrl: found?.privacyUrl,
    volunteers: VOLUNTEER_SITES.has(siteOf(host)),
  };
}

/** The hosts a chat's translations go to, by its settings; none for a connection, which has its own. */
export function translatorHosts(provider: string, deeplxUrl?: string): string[] {
  if (provider === "deeplx") return deeplxUrl && URL.canParse(deeplxUrl) ? [new URL(deeplxUrl).hostname] : [];
  return provider === "google" || provider === "deepl" ? TRANSLATORS[provider].map(({ host }) => host) : [];
}

/** What the sheet's title says is sent. */
export function sentTo(uses: readonly AiProviderUse[]): "chats" | "recordings" | "text" {
  if (uses.includes("chat")) return "chats";
  return uses.every((use) => use === "transcription") ? "recordings" : "text";
}
