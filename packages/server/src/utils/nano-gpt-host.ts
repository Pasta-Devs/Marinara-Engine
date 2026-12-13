/**
 * Whether a base URL points at NanoGPT's own host, read from the hostname so a path or a lookalike host such as
 * `https://nano-gpt.com.example/` cannot select NanoGPT's image list or speech endpoint. A URL that does not parse
 * never reaches NanoGPT either, so it does not match.
 */
export function isNanoGptBaseUrl(baseUrl: string): boolean {
  try {
    const hostname = new URL(baseUrl).hostname.toLowerCase().replace(/\.$/, "");
    return hostname === "nano-gpt.com" || hostname.endsWith(".nano-gpt.com");
  } catch {
    return false;
  }
}
