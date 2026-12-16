// The text a new branch's name is prefilled with: a short, plain piece of the message it forks at.

const SNIPPET_LENGTH = 40;

/** One plain line from a message: no HTML, no Markdown marks, no quotes, cut at a word. */
export function branchNameSnippet(content: string): string {
  const plain = content
    // A fenced block ends at a line of the same mark, at least as long as the opening one, or at the end.
    .replace(/^ {0,3}(([`~])\2{2,})(?!\2)[^\n]*\n[\s\S]*?(?:^ {0,3}\1\2*[ \t]*$|(?![\s\S]))/gm, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/^\s{0,3}(?:#{1,6}|>+|[-*+]|\d+\.)\s+/gm, "")
    .replace(/[*_~`"“”]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (plain.length <= SNIPPET_LENGTH) return plain;
  const cut = plain.slice(0, SNIPPET_LENGTH);
  const lastSpace = cut.lastIndexOf(" ");
  return `${(lastSpace > SNIPPET_LENGTH / 2 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`;
}
