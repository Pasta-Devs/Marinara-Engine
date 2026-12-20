// The globals shared code may use (#10605). Shared code runs in the browser, in the Node server and, later, in the
// native app on phones without Node, so packages/shared/tsconfig.json loads neither Node's types nor the DOM's, and a
// global that is not declared here does not compile. Each one is a web standard that browsers and Node both have; the
// native app has to supply it too. Declare only what shared code uses, with the standard's signatures.

declare function structuredClone<T>(value: T): T;
declare function atob(data: string): string;

interface URL {
  hash: string;
  host: string;
  hostname: string;
  href: string;
  readonly origin: string;
  password: string;
  pathname: string;
  port: string;
  protocol: string;
  search: string;
  username: string;
  toString(): string;
}
declare var URL: { prototype: URL; new (url: string | URL, base?: string | URL): URL };

interface TextEncoder {
  encode(input?: string): Uint8Array<ArrayBuffer>;
}
declare var TextEncoder: { prototype: TextEncoder; new (): TextEncoder };

interface TextDecoder {
  decode(input?: ArrayBufferView | ArrayBufferLike): string;
}
declare var TextDecoder: {
  prototype: TextDecoder;
  new (label?: string, options?: { fatal?: boolean; ignoreBOM?: boolean }): TextDecoder;
};

/** Shared code only names this type; the host code it is passed to reads the signal. */
interface AbortSignal {
  readonly aborted: boolean;
  readonly reason: unknown;
  throwIfAborted(): void;
}

interface Crypto {
  getRandomValues<T extends ArrayBufferView>(array: T): T;
  randomUUID(): `${string}-${string}-${string}-${string}-${string}`;
}
declare var crypto: Crypto;
