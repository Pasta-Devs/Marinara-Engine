// @ts-check
// The script the iPhone app runs in the Engine's interface on the phone's own core, before any of the page's, in its main
// frame alone (#11270; InterfaceScheme.swift reads this file from the app). The client is the one every browser gets.
// This script does for it what a server's address does and marinara-ui://app does not:
//
// - It marks the interface's requests. fetch and XMLHttpRequest send a key with each request to the interface's own
//   address. The app makes the key for this page and gives it to no frame, and lets nothing without it change anything.
//   WebKit's request says neither which frame sent it nor whether it is the page's own.
// - It carries bodies. WebKit drops a Blob, a FormData and a stream on the way to the app (#11342), so they go as bytes:
//   whole in the request when they are small, and else a piece at a time, each read from its file only when the core has
//   taken the one before. A long text or buffer goes in pieces too, so the app never holds a large body.
// - It reads event streams, the Engine's replies above all, by one call after another. WebKit holds a piece of an open
//   answer that comes between two reads back until the next one (InterfaceScheme.swift, StreamAnswer), so a reply would
//   stop short of its last words at every pause.
// - It tells the app the name a link with a download attribute gives its file, which WebKit keeps to itself.
// - It gives the client the way to YouTube's player, which the app shows over the page (YouTubePlayer.swift).
//
// An export is the client's own to ask for: a request with X-Marinara-Save (packages/client/src/lib/file-download.ts) has
// the app write the answer to a file and show the save dialog, and the page gets the answer's head alone.
//
// Nothing here gives the page a way to anything but its own server's answers and that player.
(() => {
  const page = /** @type {any} */ (window);
  /** @type {string} */
  const key = page.marinaraInterfaceKey;
  delete page.marinaraInterfaceKey;

  const KEY = "X-Marinara-Interface";
  /** On a request whose body comes in pieces: its id and its length, "<id> <bytes>", or "<id>" when nobody knows it. */
  const BODY = "X-Marinara-Body";
  /** On a request of fetch: the id its answer is read by if it is an event stream; the answer has the header too then. */
  const STREAM = "X-Marinara-Stream";
  /** The app's own addresses, which the Engine has none under. */
  const APP = "/.app/";
  /** The most bytes of a body in one request: what the app hands the core's page at a time. */
  const PIECE = 1024 * 1024;

  const nativeFetch = window.fetch;
  /** @typedef {{ bytes?: BodyInit | null, type?: string, id?: string, length?: number | null, send?: () => void, drop?: () => void }} Carried */

  /** @param {string | URL} address */
  const own = (address) => {
    try {
      return new URL(address, document.baseURI).origin === location.origin;
    } catch {
      return false;
    }
  };
  /** @param {string} call @param {BodyInit} body */
  const tell = (call, body) =>
    nativeFetch(location.origin + APP + call, { method: "POST", headers: { [KEY]: key }, body });

  /** As the HTML standard writes a name in a form's part. @param {string} name */
  const escaped = (name) => name.replace(/\n/gu, "%0A").replace(/\r/gu, "%0D").replace(/"/gu, "%22");
  /** A form as one Blob over its files, which stay where they are until a piece is read. @param {FormData} form */
  const multipart = (form) => {
    const boundary = `----MarinaraFormBoundary${crypto.randomUUID().replaceAll("-", "")}`;
    /** @type {BlobPart[]} */
    const parts = [];
    for (const [name, value] of form) {
      const head = `--${boundary}\r\nContent-Disposition: form-data; name="${escaped(name.replace(/\r\n|\r|\n/gu, "\r\n"))}"`;
      if (typeof value === "string") parts.push(`${head}\r\n\r\n${value.replace(/\r\n|\r|\n/gu, "\r\n")}\r\n`);
      else {
        const type = value.type || "application/octet-stream";
        parts.push(`${head}; filename="${escaped(value.name)}"\r\nContent-Type: ${type}\r\n\r\n`, value, "\r\n");
      }
    }
    parts.push(`--${boundary}--\r\n`);
    return { blob: new Blob(parts), type: `multipart/form-data; boundary=${boundary}` };
  };

  /**
   * A body as the request to the app carries it: the bytes to send with it, or the id of the pieces that follow, with
   * what sends them. `type` is the Content-Type the body brings along, when it brings one.
   * @param {any} body @returns {Carried | Promise<Carried>}
   */
  const carry = (body) => {
    if (body === null || body === undefined) return {};
    if (body instanceof ReadableStream) return pieces(body.getReader(), null);
    /** @type {string | undefined} */
    let type;
    if (body instanceof FormData) ({ blob: body, type } = multipart(body));
    else if (body instanceof Blob) type = body.type || undefined;
    else {
      const size = typeof body === "string" ? body.length : (body.byteLength ?? 0);
      if (size <= PIECE) return { bytes: body };
      if (typeof body === "string") type = "text/plain;charset=UTF-8";
      body = new Blob([body]);
    }
    const blob = /** @type {Blob} */ (body);
    if (blob.size <= PIECE) return blob.arrayBuffer().then((bytes) => ({ bytes, type }));
    let at = 0;
    const reader = {
      async read() {
        if (at >= blob.size) return { done: true, value: undefined };
        const value = new Uint8Array(await blob.slice(at, at + PIECE).arrayBuffer());
        at += value.byteLength;
        return { done: false, value };
      },
      cancel: async () => {},
    };
    return pieces(reader, blob.size, type);
  };

  /**
   * @param {{ read(): Promise<{ done: boolean, value?: Uint8Array }>, cancel(): Promise<unknown> }} reader
   * @param {number | null} length @param {string} [type] @returns {Carried}
   */
  const pieces = (reader, length, type) => {
    const id = crypto.randomUUID();
    let over = false;
    /** The request ended before its body did: a piece that waits in the app for it goes, and nothing more is read. */
    const drop = () => {
      if (over) return;
      over = true;
      void tell(`body/${id}?failed`, "").catch(() => {});
      void reader.cancel().catch(() => {});
    };
    const send = async () => {
      // The app holds this call until the body is whole (204) or its request is over (410), which a source that gives
      // nothing for now would not hear of otherwise.
      void tell(`body/${id}?over`, "").then(({ ok }) => ok || drop(), drop);
      try {
        while (!over) {
          const { done, value } = await reader.read();
          if (over) return;
          for (let at = 0; value && at < value.byteLength; at += PIECE) {
            const piece = /** @type {Uint8Array<ArrayBuffer>} */ (value.subarray(at, at + PIECE));
            // Answered once the core has taken it; refused once its request is over, answered or not.
            if (!(await tell(`body/${id}`, piece)).ok) return drop();
            if (over) return;
          }
          if (done) return void (await tell(`body/${id}?end`, ""));
        }
      } catch {
        // A file that changed or went away meanwhile: the request fails, as a browser's does.
        drop();
      }
    };
    return { id, length, type, send, drop };
  };
  /** @param {Carried} carried */
  const bodyHeader = ({ id, length }) => (typeof length === "number" ? `${id} ${length}` : String(id));

  /**
   * An event stream's answer, whose body comes by calls that each end with what has come.
   * @param {Response} answer its head, with no body @param {string} id @param {AbortSignal | null} [signal]
   */
  const streamed = (answer, id, signal) => {
    let over = false;
    const leave = () => {
      if (over) return;
      over = true;
      void tell(`stream/${id}?stop`, "").catch(() => {});
    };
    const body = new ReadableStream({
      start(controller) {
        const left = () => {
          leave();
          controller.error(signal?.reason);
        };
        if (signal?.aborted) left();
        else signal?.addEventListener("abort", left, { once: true });
      },
      async pull(controller) {
        const piece = await tell(`stream/${id}`, "").catch(() => null);
        const bytes = piece?.status === 200 ? new Uint8Array(await piece.arrayBuffer()) : null;
        if (over) return;
        if (bytes) return controller.enqueue(bytes);
        over = true;
        if (piece?.status === 204) controller.close();
        // As WebKit's own fetch ends when a connection drops.
        else controller.error(new TypeError("Load failed"));
      },
      cancel: leave,
    });
    const headers = new Headers(answer.headers);
    headers.delete(STREAM);
    const whole = new Response(body, { status: answer.status, statusText: answer.statusText, headers });
    Object.defineProperty(whole, "url", { value: answer.url });
    return whole;
  };

  /** @param {RequestInfo | URL} input @param {RequestInit} [init] */
  window.fetch = async function fetch(input, init) {
    const request = input instanceof Request ? input : null;
    if (!own(request ? request.url : /** @type {string | URL} */ (input))) return nativeFetch(input, init);
    const method = (init?.method ?? request?.method ?? "GET").toUpperCase();
    const headers = new Headers(init?.headers ?? request?.headers);
    headers.set(KEY, key);
    const id = crypto.randomUUID();
    headers.set(STREAM, id);
    const read = (/** @type {Response} */ answer) =>
      answer.headers.has(STREAM) ? streamed(answer, id, init?.signal ?? request?.signal) : answer;
    // The caller's init goes on as it is, its signal above all: WebKit loses the aborts of a signal that is handed on
    // through another Request (#9968).
    /** @type {RequestInit} */
    const sent = { ...init, headers };
    if (method === "GET" || method === "HEAD") return nativeFetch(input, sent).then(read);
    // A Request's own body is a stream here, whatever it was made from.
    const carried = await carry(init && "body" in init ? init.body : request?.body);
    if (carried.type && !headers.has("Content-Type")) headers.set("Content-Type", carried.type);
    sent.body = carried.bytes ?? (request?.body ? "" : undefined);
    if (carried.id) headers.set(BODY, bodyHeader(carried));
    const answer = nativeFetch(input, sent);
    if (carried.send) {
      answer.catch(/** @type {() => void} */ (carried.drop));
      void carried.send();
    }
    return answer.then(read);
  };

  const { open, send, abort } = XMLHttpRequest.prototype;
  /** What this script knows of each XMLHttpRequest to the interface's address. @type {WeakMap<XMLHttpRequest, { typed: boolean, left: boolean }>} */
  const known = new WeakMap();
  const setHeader = XMLHttpRequest.prototype.setRequestHeader;
  XMLHttpRequest.prototype.open = function (/** @type {any[]} */ ...given) {
    /** @type {any} */ (open).apply(this, given);
    known.delete(this);
    if (!own(given[1])) return;
    known.set(this, { typed: false, left: false });
    setHeader.call(this, KEY, key);
  };
  XMLHttpRequest.prototype.setRequestHeader = function (/** @type {string} */ name, /** @type {string} */ value) {
    setHeader.call(this, name, value);
    const state = known.get(this);
    if (state && name.toLowerCase() === "content-type") state.typed = true;
  };
  XMLHttpRequest.prototype.abort = function () {
    const state = known.get(this);
    if (state) state.left = true;
    abort.call(this);
  };
  XMLHttpRequest.prototype.send = function (/** @type {any} */ body) {
    const state = known.get(this);
    const carried = state && !(body instanceof Document) ? carry(body) : null;
    if (!state || !carried) return send.call(this, body);
    const go = (/** @type {Carried} */ { bytes, type, id, length, send: follow }) => {
      if (state.left || known.get(this) !== state) return;
      if (type && !state.typed) setHeader.call(this, "Content-Type", type);
      if (id) setHeader.call(this, BODY, bodyHeader({ id, length }));
      send.call(this, /** @type {any} */ (bytes ?? null));
      void follow?.();
    };
    if (carried instanceof Promise) {
      carried.then(go, () => {
        // A file that can no longer be read: the request fails as any other does, by WebKit's own hand, since no blob has
        // this address.
        if (state.left || known.get(this) !== state) return;
        /** @type {any} */ (open).call(this, "GET", `blob:${location.origin}/gone`);
        send.call(this);
      });
    } else go(carried);
  };

  // The client asks, and puts its own function at `heard` (packages/client/src/lib/app-youtube-player.ts).
  page.marinaraYouTube = {
    ask: (/** @type {object} */ asked) => tell("youtube", JSON.stringify(asked)),
    heard: null,
  };

  addEventListener(
    "click",
    (event) => {
      const link = event.target instanceof Element ? event.target.closest("a[download]") : null;
      if (link instanceof HTMLAnchorElement && link.download && own(link.href)) {
        void tell("name", JSON.stringify({ url: link.href, name: link.download })).catch(() => {});
      }
    },
    true,
  );
})();
