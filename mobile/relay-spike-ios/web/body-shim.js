// MEASUREMENT ONLY (#11270, not for merge): relay A's body shim, a script at the start of the interface's page.
// WebKit hands a scheme handler no body for a Blob, a FormData with a file or a stream (measured), and refuses
// sendBeacon on a scheme that is not http or https. This turns those bodies into an ArrayBuffer, which does arrive,
// before fetch and XMLHttpRequest send them. Workers and frames get no shim. `__bodyShim.on = false` turns it off.
(() => {
  const shim = { on: true, fetches: 0, xhrs: 0, beacons: 0, failures: 0 };
  Object.defineProperty(window, "__bodyShim", { value: shim });
  /** @param {unknown} body */
  const needs = (body) =>
    body instanceof Blob ||
    body instanceof FormData ||
    (typeof ReadableStream !== "undefined" && body instanceof ReadableStream);
  /** The body's bytes and the Content-Type the browser would have sent with it. @param {any} body */
  const pack = async (body) => {
    const packed = new Response(body);
    return { buffer: await packed.arrayBuffer(), type: packed.headers.get("content-type") };
  };

  const fetchOriginal = window.fetch;
  /** @param {RequestInfo | URL} input @param {RequestInit} [init] */
  window.fetch = async function (input, init) {
    if (!shim.on) return fetchOriginal.call(this, input, init);
    if (init && needs(init.body)) {
      shim.fetches += 1;
      const { buffer, type } = await pack(init.body);
      const headers = new Headers(init.headers ?? (input instanceof Request ? input.headers : undefined));
      if (type && !headers.has("content-type")) headers.set("content-type", type);
      const { duplex: _duplex, ...rest } = /** @type {RequestInit & { duplex?: string }} */ (init);
      return fetchOriginal.call(this, input, { ...rest, body: buffer, headers });
    }
    if (input instanceof Request && !init?.body && input.body && !/^(GET|HEAD)$/i.test(input.method)) {
      shim.fetches += 1;
      const buffer = await input.clone().arrayBuffer();
      return fetchOriginal.call(this, input.url, {
        method: input.method,
        headers: input.headers,
        body: buffer,
        signal: input.signal,
        credentials: input.credentials,
        cache: input.cache,
        redirect: input.redirect,
        referrer: input.referrer,
        referrerPolicy: input.referrerPolicy,
        integrity: input.integrity,
        keepalive: input.keepalive,
        ...init,
      });
    }
    return fetchOriginal.call(this, input, init);
  };

  const sendOriginal = XMLHttpRequest.prototype.send;
  const setHeaderOriginal = XMLHttpRequest.prototype.setRequestHeader;
  /** @type {WeakMap<XMLHttpRequest, Set<string>>} */
  const typed = new WeakMap();
  XMLHttpRequest.prototype.setRequestHeader = function (name, value) {
    if (name.toLowerCase() === "content-type") typed.set(this, new Set(["content-type"]));
    return setHeaderOriginal.call(this, name, value);
  };
  /** @param {Document | XMLHttpRequestBodyInit | null} [body] */
  XMLHttpRequest.prototype.send = function (body) {
    if (!shim.on || !needs(body)) return sendOriginal.call(this, body);
    shim.xhrs += 1;
    pack(body).then(
      ({ buffer, type }) => {
        try {
          if (type && !typed.has(this)) setHeaderOriginal.call(this, "Content-Type", type);
          sendOriginal.call(this, buffer);
        } catch {
          shim.failures += 1;
        }
      },
      () => {
        shim.failures += 1;
        this.dispatchEvent(new ProgressEvent("error"));
      },
    );
  };

  if (!/^https?:$/.test(location.protocol)) {
    const beaconOriginal = navigator.sendBeacon;
    /** @param {string | URL} url @param {BodyInit | null} [data] */
    navigator.sendBeacon = function (url, data) {
      if (!shim.on) return beaconOriginal.call(navigator, url, data);
      shim.beacons += 1;
      window
        .fetch(url, { method: "POST", body: data ?? null, keepalive: true, credentials: "include" })
        .catch(() => {});
      return true;
    };
  }
})();
