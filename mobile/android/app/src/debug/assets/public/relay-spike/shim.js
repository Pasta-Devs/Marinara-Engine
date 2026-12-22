// MEASUREMENT ONLY (relay spike, #11270; not for merge). Relay A's document-start script in the interface's pages
// (https://ui.localhost, every frame of that origin). Android's interception gives the app no request body, so this
// hands a body to the app over a channel of its own first and names it: in a header for fetch and XMLHttpRequest, in
// a query parameter (__mb) for sendBeacon and a form post, whose headers a page cannot set. It also tells the app when
// a fetch is aborted, which interception alone hears only at the reply's next piece.
(() => {
  const CHANNEL = "marinaraRelayBody";
  /** @type {any} */
  const page = window;
  const channel = page[CHANNEL];
  delete page[CHANNEL];
  if (!channel) return;
  const PIECE = 1 << 20;
  const newId = () => crypto.getRandomValues(new Uint32Array(1))[0] & 0x7fffffff || 1;
  const sameOrigin = (/** @type {string} */ url) => new URL(url, location.href).origin === location.origin;
  /** Sends a body to the app; returns its id. @param {Uint8Array} bytes @param {string} type */
  const handOver = (bytes, type) => {
    const id = newId();
    channel.postMessage(JSON.stringify({ t: "body", id, size: bytes.byteLength, type }));
    for (let at = 0; at < bytes.byteLength; at += PIECE) {
      const part = bytes.subarray(at, at + PIECE);
      const frame = new Uint8Array(4 + part.byteLength);
      new DataView(frame.buffer).setUint32(0, id, true);
      frame.set(part, 4);
      channel.postMessage(frame.buffer);
    }
    channel.postMessage(JSON.stringify({ t: "bodyEnd", id }));
    return String(id);
  };
  page.__relayShim = { handOvers: 0 };

  const fetch = window.fetch;
  window.fetch = async function (input, init) {
    const request = new Request(input, init);
    if (!sameOrigin(request.url)) return fetch.call(this, input, init);
    const headers = new Headers(request.headers);
    const requestId = String(newId());
    headers.set("x-marinara-req", requestId);
    if (request.body !== null) {
      const bytes = new Uint8Array(await request.arrayBuffer());
      page.__relayShim.handOvers += 1;
      headers.set("x-marinara-body", handOver(bytes, request.headers.get("content-type") ?? ""));
    }
    request.signal.addEventListener(
      "abort",
      () => channel.postMessage(JSON.stringify({ t: "abort", req: requestId })),
      { once: true },
    );
    return fetch.call(this, request.url, {
      method: request.method,
      headers,
      signal: request.signal,
      credentials: request.credentials,
      cache: request.cache,
      redirect: request.redirect,
      referrer: request.referrer,
      referrerPolicy: request.referrerPolicy,
      keepalive: request.keepalive,
    });
  };

  const XHR = XMLHttpRequest.prototype;
  const open = XHR.open;
  const send = XHR.send;
  const setRequestHeader = XHR.setRequestHeader;
  /** @this {any} */
  XHR.open = function (/** @type {string} */ method, /** @type {string | URL} */ url, ...rest) {
    this.__relay = { method: String(method).toUpperCase(), url: new URL(url, location.href).href, type: null };
    return open.call(this, method, url, ...rest);
  };
  /** @this {any} */
  XHR.setRequestHeader = function (/** @type {string} */ name, /** @type {string} */ value) {
    if (this.__relay && name.toLowerCase() === "content-type") this.__relay.type = value;
    return setRequestHeader.call(this, name, value);
  };
  /** @this {any} */
  XHR.send = function (body) {
    const info = this.__relay;
    if (!info || body == null || info.method === "GET" || info.method === "HEAD" || !sameOrigin(info.url)) {
      return send.call(this, body);
    }
    const request = new Request(info.url, {
      method: info.method,
      body,
      headers: info.type ? { "content-type": info.type } : {},
    });
    request.arrayBuffer().then((buffer) => {
      const type = request.headers.get("content-type") ?? "";
      page.__relayShim.handOvers += 1;
      setRequestHeader.call(this, "x-marinara-body", handOver(new Uint8Array(buffer), type));
      if (!info.type && type) setRequestHeader.call(this, "content-type", type);
      send.call(this);
    });
  };

  const beacon = navigator.sendBeacon.bind(navigator);
  navigator.sendBeacon = (url, data) => {
    if (data == null || !sameOrigin(String(url))) return beacon(url, data);
    const target = new URL(url, location.href);
    /** @param {Uint8Array} bytes @param {string} type */
    const go = (bytes, type) => {
      page.__relayShim.handOvers += 1;
      target.searchParams.set("__mb", handOver(bytes, type));
      return beacon(target.href);
    };
    if (typeof data === "string") return go(new TextEncoder().encode(data), "text/plain;charset=UTF-8");
    if (data instanceof URLSearchParams) {
      return go(new TextEncoder().encode(data.toString()), "application/x-www-form-urlencoded;charset=UTF-8");
    }
    if (data instanceof ArrayBuffer) return go(new Uint8Array(data), "");
    if (ArrayBuffer.isView(data)) return go(new Uint8Array(data.buffer, data.byteOffset, data.byteLength), "");
    // A Blob or FormData is read asynchronously: the beacon leaves a moment later, which a page that is closing
    // may not live to see.
    const response = new Response(/** @type {any} */ (data));
    response.arrayBuffer().then((buffer) => go(new Uint8Array(buffer), response.headers.get("content-type") ?? ""));
    return true;
  };

  // A form post: the page's own handlers run first (this listens on window, last); a form it lets go is sent here.
  // form.submit() from a script fires no submit event and goes without its body.
  addEventListener("submit", (event) => {
    const form = event.target;
    if (!(form instanceof HTMLFormElement) || event.defaultPrevented) return;
    if (form.method.toLowerCase() !== "post" || !sameOrigin(form.action)) return;
    event.preventDefault();
    const data = new FormData(form, /** @type {any} */ (event).submitter);
    const body = form.enctype === "multipart/form-data" ? data : new URLSearchParams(/** @type {any} */ (data));
    const request = new Request(form.action, { method: "POST", body });
    request.arrayBuffer().then((buffer) => {
      const action = form.getAttribute("action");
      const target = new URL(form.action);
      page.__relayShim.handOvers += 1;
      target.searchParams.set("__mb", handOver(new Uint8Array(buffer), request.headers.get("content-type") ?? ""));
      form.setAttribute("action", target.href);
      HTMLFormElement.prototype.submit.call(form);
      if (action === null) form.removeAttribute("action");
      else form.setAttribute("action", action);
    });
  });
})();
