/**
 * What URL.parse(text) returns: the address, or null where `new URL` throws. URL.parse itself is missing from the
 * phone build's oldest web views (iOS 18 and Android WebView 126 first have it; the floor is iOS 17.4 and WebView
 * 124, #11270).
 */
export function parseUrl(text: string): URL | null {
  try {
    return new URL(text);
  } catch {
    return null;
  }
}
