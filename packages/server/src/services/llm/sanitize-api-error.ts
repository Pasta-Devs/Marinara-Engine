/**
 * Sanitise raw error response text for display.
 * Strips HTML (Cloudflare/proxy error pages), extracts the title, and truncates.
 */
export function sanitizeApiError(raw: string, maxLen = 300): string {
  // If it looks like HTML, pull out the <title> or strip all tags
  if (raw.includes("<html") || raw.includes("<!DOCTYPE")) {
    const titleMatch = raw.match(/<title[^>]*>(.*?)<\/title>/i);
    if (titleMatch?.[1]) return titleMatch[1].trim().slice(0, maxLen);
    // Strip tags and collapse whitespace
    const stripped = raw
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    return stripped.slice(0, maxLen) || "HTML error page (no details)";
  }
  // Try to parse as JSON and extract an error message
  try {
    const json = JSON.parse(raw);
    const msg = json?.error?.message ?? json?.error ?? json?.message;
    if (typeof msg === "string") return msg.slice(0, maxLen);
  } catch {
    // not JSON — return as-is
  }
  return raw.slice(0, maxLen);
}
