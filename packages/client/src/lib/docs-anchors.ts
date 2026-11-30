// ──────────────────────────────────────────────
// Docs #anchors: "guide.md#heading" links, Things to try targets and guide cards land on that heading (AU-15).
// ──────────────────────────────────────────────

export const headingSlug = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}_\-\s]/gu, "")
    .replace(/\s/gu, "-");

/** "faq.md#some-heading" -> the guide path and its fragment (decoded), as links and Things to try pass them. */
export function splitDocTarget(target: string): { path: string; fragment: string | null } {
  const at = target.indexOf("#");
  if (at < 0) return { path: target, fragment: null };
  let fragment: string | null = target.slice(at + 1);
  try {
    fragment = decodeURIComponent(fragment);
  } catch {
    // An invalid fragment opens the guide at the top.
    fragment = null;
  }
  return { path: target.slice(0, at), fragment: fragment || null };
}

/**
 * The heading a #fragment names inside a rendered guide: GitHub-style slugs ("-1" for the second
 * heading of the same name), and `<a id>` targets (FAQ.md), which point at the heading after them.
 */
export function findDocHeading(container: ParentNode, raw: string, fragment: string): HTMLElement | null {
  const wanted = fragment.toLowerCase();
  let slug = wanted;
  // An <a id="x"></a> line names the heading (or <summary>) that follows it.
  const lines = raw.replace(/\r\n/g, "\n").split("\n");
  for (let i = 0; i < lines.length; i++) {
    const ids = [...lines[i]!.matchAll(/<a\s+(?:id|name)="([^"]+)"/gi)].map((m) => m[1]!.toLowerCase());
    if (!ids.includes(wanted)) continue;
    for (let j = i; j < Math.min(lines.length, i + 4); j++) {
      const text = docHeadingText(lines[j]!);
      if (text) {
        slug = headingSlug(text);
        break;
      }
    }
    break;
  }
  const numbered = /^(.*)-(\d+)$/.exec(slug);
  const headings = Array.from(container.querySelectorAll<HTMLElement>("h1,h2,h3,h4,h5,h6"));
  const seen = new Map<string, number>();
  let numberedMatch: HTMLElement | null = null;
  for (const heading of headings) {
    const own = headingSlug(heading.textContent ?? "");
    if (own === slug) return heading;
    const count = seen.get(own) ?? 0;
    seen.set(own, count + 1);
    if (!numberedMatch && numbered && own === numbered[1] && count === Number(numbered[2])) numberedMatch = heading;
  }
  return numberedMatch;
}

/** A Markdown heading's (or FAQ <summary>'s) plain text, as it renders. */
function docHeadingText(line: string): string | null {
  const trimmed = line.trim();
  const text =
    /^#{1,6}\s+(.*)$/.exec(trimmed)?.[1] ??
    /^<summary>(?:<strong>)?(.+?)(?:<\/strong>)?<\/summary>$/i.exec(trimmed)?.[1];
  if (!text) return null;
  return text
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/<[^>]+>/g, "")
    .replace(/[*`]|(?<!\w)_|_(?!\w)/g, "");
}
