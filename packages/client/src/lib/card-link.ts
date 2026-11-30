// ──────────────────────────────────────────────
// A pasted character page link (Chub, JannyAI, or the JanitorAI page JannyAI mirrors) read as the card
// browser's card lookup, so Import and the browser's search box can open that card and import it with the
// browser's own download path.
// ──────────────────────────────────────────────

/** The card browser source and card id a link points at, plus a readable name taken from the link. */
export type CardLink = { source: "chub" | "janny"; id: string; name: string };

/**
 * `null`: the text is not a link (search it as words). `"unsupported"`: a link, but not a character page this
 * reads. Otherwise the card it points at.
 */
export type CardLinkResult = CardLink | "unsupported" | null;

const LINK_START = /^(?:https?:\/\/)?(?:[a-z0-9-]+\.)*[a-z0-9-]+\.[a-z]{2,}(?:[/?#]|$)/i;

function nameFromSlug(slug: string): string {
  const words = slug.replace(/[-_]+/g, " ").trim();
  return words || slug;
}

function hostIs(host: string, domain: string): boolean {
  return host === domain || host.endsWith(`.${domain}`);
}

export function parseCardLink(text: string): CardLinkResult {
  const trimmed = text.trim();
  if (!trimmed || /\s/.test(trimmed) || !LINK_START.test(trimmed)) return null;
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
  } catch {
    return null;
  }
  const host = url.hostname.toLowerCase();
  const known = ["chub.ai", "characterhub.org", "jannyai.com", "janitorai.com"].some((domain) => hostIs(host, domain));
  // Without http(s):// only the sites this reads count as links, so a search like "Dr.Who" stays a search.
  if (!known) return /^https?:\/\//i.test(trimmed) ? "unsupported" : null;
  let segments: string[];
  try {
    segments = url.pathname.split("/").filter(Boolean).map(decodeURIComponent);
  } catch {
    return "unsupported";
  }

  // chub.ai/characters/<creator>/<card>, also on characterhub.org and Chub's subdomains.
  if (hostIs(host, "chub.ai") || hostIs(host, "characterhub.org")) {
    const [kind, creator, card] = segments;
    if (kind !== "characters" || !creator || !card) return "unsupported";
    return { source: "chub", id: `${creator}/${card}`, name: nameFromSlug(card) };
  }

  // jannyai.com/characters/<id>_character-<name>. JannyAI mirrors JanitorAI with the same ids, so a
  // janitorai.com character page reads the same way.
  if (hostIs(host, "jannyai.com") || hostIs(host, "janitorai.com")) {
    const [kind, page] = segments;
    if (kind !== "characters" || !page) return "unsupported";
    const split = page.indexOf("_");
    const id = split === -1 ? page : page.slice(0, split);
    if (!/^[A-Za-z0-9-]+$/.test(id)) return "unsupported";
    const slug = split === -1 ? "" : page.slice(split + 1).replace(/^character-/, "");
    return { source: "janny", id, name: slug ? nameFromSlug(slug) : id };
  }

  return "unsupported";
}
