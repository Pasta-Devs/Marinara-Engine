/**
 * Convert a display name to a valid XML tag slug.
 * "World Info (Before)" → "world_info_before"
 * "Dr. 홍길동" → "dr_홍길동"
 * "Luna ❤️" → "luna"
 */
export function nameToXmlTag(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\s_-]/gu, "")
    .replace(/[\p{Variation_Selector}\u20E3]/gu, "")
    .replace(/^[\p{M}\s]+/u, "")
    .trim()
    .replace(/[\s-]+/g, "_")
    .replace(/_+/g, "_");
}

/** Escape a dynamic value before inserting it into XML element or attribute syntax, or an HTML attribute. */
export function escapeXmlAttribute(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
