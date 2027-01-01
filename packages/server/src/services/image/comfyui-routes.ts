/** Addresses whose way of answering is known: true when only the routes without `/api` work there. */
const answersWithoutApi = new Map<string, boolean>();

const isMissing = (response: Response) => response.status === 404 || response.status === 405;

/**
 * Call one of ComfyUI's routes, such as `/prompt`. ComfyUI answers each of them under `/api` and is dropping the
 * ones without it (it warns since 0.50), while some proxies and hosted setups forward only those. So a route that
 * is missing one way is asked for the other way, and the way that worked goes first from then on.
 */
export async function fetchComfyUi(
  baseUrl: string,
  route: string,
  send: (url: string) => Promise<Response>,
): Promise<Response> {
  const base = baseUrl.replace(/\/+$/, "");
  const withoutApi = answersWithoutApi.get(base) ?? base.endsWith("/api");
  const url = (plain: boolean) => `${base}${plain ? "" : "/api"}${route}`;

  const response = await send(url(withoutApi));
  if (!isMissing(response)) return response;
  await response.body?.cancel().catch(() => undefined);
  const other = await send(url(!withoutApi));
  if (!isMissing(other)) answersWithoutApi.set(base, !withoutApi);
  return other;
}
