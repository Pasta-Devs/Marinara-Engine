/** A model server the Marinara server found on its own machine (GET /connections/local-servers). */
export type LocalServer = { name: string; baseUrl: string; models: number };

const LOOPBACK = new Set(["localhost", "127.0.0.1", "[::1]", "0.0.0.0"]);
/** Host and port, with every loopback name as one host, so `localhost:11434` matches `127.0.0.1:11434/v1`. */
const addressOf = (url: string) => {
  try {
    const { hostname, port } = new URL(url);
    return `${LOOPBACK.has(hostname) ? "loopback" : hostname}:${port}`;
  } catch {
    return null;
  }
};

/** The found servers that no account uses yet. */
export function newLocalServers(found: readonly LocalServer[], accounts: readonly { baseUrl?: string | null }[]) {
  const taken = new Set(accounts.map((account) => addressOf(account.baseUrl ?? "")));
  return found.filter((server) => !taken.has(addressOf(server.baseUrl)));
}

/**
 * One key per server address, for "you already have an account here": every loopback name is one host, the scheme's
 * default port is filled in, and a trailing "/" or "/v1" is dropped, so `http://localhost:11434` and
 * `http://127.0.0.1:11434/v1/` are the same server (QC panel 5, p4-22). Text that is not a URL is compared as typed.
 */
export function serverAddressKey(url: string | null | undefined): string {
  const text = (url ?? "").trim();
  if (!text) return "";
  try {
    const parsed = new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(text) ? text : `http://${text}`);
    const host = LOOPBACK.has(parsed.hostname) ? "loopback" : parsed.hostname.toLowerCase();
    const port = parsed.port || (parsed.protocol === "https:" ? "443" : "80");
    const path = parsed.pathname.replace(/\/+$/, "").replace(/\/v1$/i, "");
    return `${host}:${port}${path.toLowerCase()}`;
  } catch {
    return text.replace(/\/+$/, "").toLowerCase();
  }
}
