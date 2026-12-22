// @ts-check
// MEASUREMENT ONLY (#11270, not for merge). The cases that run inside the interface's page. ./run.mjs injects
// uiHelpers' source through the app's control endpoint (callAsyncJavaScript), so the function must use nothing from
// this module.

export function uiHelpers() {
  /** @type {any} */
  const page = window;
  if (page.uiCheck) return "already";
  const now = () => performance.timeOrigin + performance.now();
  const sleep = (/** @type {number} */ ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const hex = (/** @type {ArrayBuffer} */ buffer) =>
    [...new Uint8Array(buffer)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  const hash = async (/** @type {any} */ bytes) =>
    globalThis.crypto?.subtle ? hex(await crypto.subtle.digest("SHA-256", bytes)) : null;
  const pattern = (/** @type {number} */ size) => {
    const bytes = new Uint8Array(size);
    for (let index = 0; index < size; index += 1) bytes[index] = (index * 7 + 3) & 255;
    return bytes;
  };
  const failed = (/** @type {any} */ error) => ({ error: `${error?.name ?? "Error"}: ${error?.message ?? error}` });
  /** @template T @param {Promise<T>} promise @param {number} ms @param {string} what @returns {Promise<T>} */
  const race = (promise, ms, what) =>
    Promise.race([promise, new Promise((_, reject) => setTimeout(() => reject(new Error(`${what} timed out`)), ms))]);
  const path = (/** @type {string} */ url) => {
    try {
      const parsed = new URL(url, location.href);
      return parsed.href.startsWith(location.origin) ? parsed.href.slice(location.origin.length) : parsed.href;
    } catch {
      return url;
    }
  };
  /** @type {Record<string, any>} */
  const running = {};
  /** @type {number[]} */
  const frames = [];
  /** @type {any[]} */
  const taps = [];
  /** @type {any} */
  let ticks = null;
  addEventListener(
    "pointerdown",
    (event) => taps.push({ delay: performance.now() - event.timeStamp, at: now(), type: event.pointerType }),
    true,
  );
  const join = (/** @type {string} */ url, /** @type {string} */ extra) =>
    url + (url.includes("?") ? "&" : "?") + extra;
  const CHANNELS = ["spikeLink", "spikeBench", "marinaraHost", "marinaraEngine", "bridge", "capacitor"];

  page.uiCheck = {
    async info() {
      const paint = performance.getEntriesByType("paint").map((entry) => [entry.name, Math.round(entry.startTime)]);
      /** @type {Record<string, any>} */
      const result = {
        origin: location.origin,
        urlOrigin: (() => {
          try {
            return new URL(location.href).origin;
          } catch (error) {
            return String(error);
          }
        })(),
        href: location.href,
        secure: isSecureContext,
        subtle: !!globalThis.crypto?.subtle,
        randomUUID: typeof globalThis.crypto?.randomUUID === "function",
        serviceWorker: "serviceWorker" in navigator,
        mediaDevices: !!navigator.mediaDevices,
        getUserMedia: !!navigator.mediaDevices?.getUserMedia,
        storage: !!navigator.storage,
        storageManagerPersist: typeof navigator.storage?.persist === "function",
        caches: typeof globalThis.caches !== "undefined",
        notification: typeof globalThis.Notification !== "undefined",
        indexedDB: typeof indexedDB !== "undefined",
        cookieEnabled: navigator.cookieEnabled,
        webkit: typeof page.webkit,
        messageHandlers: page.webkit?.messageHandlers
          ? CHANNELS.filter((name) => page.webkit.messageHandlers[name] !== undefined)
          : null,
        paint,
        timeOrigin: performance.timeOrigin,
        userAgent: navigator.userAgent,
        visibility: document.visibilityState,
      };
      try {
        result.persisted = await navigator.storage?.persisted?.();
      } catch (error) {
        result.persisted = String(error);
      }
      try {
        const estimate = await navigator.storage?.estimate?.();
        result.quotaMiB = estimate ? Math.round((estimate.quota ?? 0) / (1 << 20)) : null;
      } catch (error) {
        result.quotaMiB = String(error);
      }
      try {
        document.cookie = "probe_doc=1; Path=/";
        result.documentCookieWorks = document.cookie.includes("probe_doc=1");
      } catch (error) {
        result.documentCookieWorks = String(error);
      }
      try {
        localStorage.setItem("probe", "1");
        result.localStorageWorks = localStorage.getItem("probe") === "1";
      } catch (error) {
        result.localStorageWorks = String(error);
      }
      return result;
    },
    /** n requests, one at a time or all at once; each one's time from fetch() to the body read. */
    async times(/** @type {string} */ url, /** @type {number} */ n, concurrent = false) {
      /** Requests with no answer in 40 s (B queues 100 one-second requests for 17 s): given up and named. */
      const stuck = /** @type {Array<{ index: number, at: number }>} */ ([]);
      const one = async (/** @type {number} */ index) => {
        const started = performance.now();
        const controller = new AbortController();
        const timer = setTimeout(() => {
          stuck.push({ index, at: now() });
          controller.abort();
        }, 40_000);
        try {
          const response = await fetch(join(url, `i=${index}`), { cache: "no-store", signal: controller.signal });
          await response.text();
          if (!response.ok) throw new Error(`status ${response.status}`);
          return performance.now() - started;
        } finally {
          clearTimeout(timer);
        }
      };
      const started = performance.now();
      if (!concurrent) {
        const times = [];
        let failures = 0;
        let firstFailure = null;
        for (let index = 0; index < n; index += 1) {
          try {
            times.push(await one(index));
          } catch (error) {
            failures += 1;
            firstFailure ??= String(error);
          }
        }
        return { times, totalMs: performance.now() - started, failures, firstFailure, stuck };
      }
      const settled = await Promise.allSettled(Array.from({ length: n }, (_, index) => one(index)));
      return {
        times: settled.flatMap((entry) => (entry.status === "fulfilled" ? [entry.value] : [])),
        failures: settled.filter((entry) => entry.status === "rejected").length,
        firstFailure: String(settled.find((entry) => entry.status === "rejected")?.reason ?? ""),
        totalMs: performance.now() - started,
        stuck,
      };
    },
    async fetchOnce(/** @type {string} */ url, /** @type {RequestInit} */ init = {}) {
      const started = performance.now();
      try {
        const response = await fetch(url, { cache: "no-store", ...init });
        const text = await response.text();
        return {
          ms: performance.now() - started,
          status: response.status,
          type: response.type,
          url: path(response.url),
          text: text.slice(0, 160),
        };
      } catch (error) {
        return { ms: performance.now() - started, ...failed(error) };
      }
    },
    async methods() {
      /** @type {Record<string, any>} */
      const result = {};
      for (const method of ["GET", "POST", "PUT", "PATCH", "DELETE"]) {
        try {
          const response = await fetch(`/s/echo?m=${method}`, {
            method,
            headers: { "content-type": "application/json" },
            body: method === "GET" ? undefined : JSON.stringify({ hello: method }),
          });
          const echo = await response.json();
          result[method] = {
            status: response.status,
            method: echo.method,
            bodyLength: echo.bodyLength,
            body: echo.bodyText,
          };
        } catch (error) {
          result[method] = failed(error);
        }
      }
      return result;
    },
    async headers() {
      const form = new FormData();
      form.append("a", "1");
      form.append("f", new File(["x"], "x.txt"));
      const response = await fetch("/s/echo?headers", {
        method: "POST",
        body: form,
        headers: { "x-custom": "relay-check" },
      });
      return response.json();
    },
    /** The bodies a page can send, each to the echo: what reached the core. */
    async bodies() {
      /** @type {Record<string, any>} */
      const result = {};
      const bytes = pattern(100_000);
      const sent = await hash(bytes);
      /** @type {Array<[string, () => RequestInit]>} */
      const kinds = [
        ["string", () => ({ body: "a string body", headers: { "content-type": "text/plain" } })],
        ["arrayBuffer", () => ({ body: bytes.buffer.slice(0) })],
        ["uint8Array", () => ({ body: bytes })],
        ["blob", () => ({ body: new Blob([bytes], { type: "application/octet-stream" }) })],
        [
          "formDataWithFile",
          () => {
            const form = new FormData();
            form.append("note", "with a file");
            form.append("file", new File([bytes], "body.bin", { type: "application/octet-stream" }));
            return { body: form };
          },
        ],
        ["urlSearchParams", () => ({ body: new URLSearchParams({ a: "1", b: "two" }) })],
        [
          "stream",
          () =>
            /** @type {any} */ ({
              body: new ReadableStream({
                start(controller) {
                  controller.enqueue(bytes.subarray(0, 50_000));
                  controller.enqueue(bytes.subarray(50_000));
                  controller.close();
                },
              }),
              duplex: "half",
            }),
        ],
      ];
      for (const [name, init] of kinds) {
        try {
          const response = await fetch(`/s/echo?body=${name}`, { method: "POST", ...init() });
          const echo = await response.json();
          result[name] = {
            status: response.status,
            bodyLength: echo.bodyLength,
            same: name === "string" || name === "urlSearchParams" ? null : echo.bodySha256 === sent,
            file: echo.file ? { length: echo.file.length, same: echo.file.sha256 === sent } : null,
            type:
              echo.headers.find((/** @type {string[]} */ [key]) => key.toLowerCase() === "content-type")?.[1] ?? null,
          };
        } catch (error) {
          result[name] = failed(error);
        }
      }
      try {
        result.xhrString = await new Promise((resolve) => {
          const request = new XMLHttpRequest();
          request.onload = () =>
            resolve({ status: request.status, bodyLength: JSON.parse(request.responseText).bodyLength });
          request.onerror = () => resolve({ error: "xhr error" });
          request.open("POST", "/s/echo?body=xhrString");
          request.send("an XMLHttpRequest body");
        });
      } catch (error) {
        result.xhrString = failed(error);
      }
      try {
        result.xhrArrayBuffer = await new Promise((resolve) => {
          const request = new XMLHttpRequest();
          request.onload = () =>
            resolve({ status: request.status, bodyLength: JSON.parse(request.responseText).bodyLength });
          request.onerror = () => resolve({ error: "xhr error" });
          request.open("POST", "/s/echo?body=xhrArrayBuffer");
          request.send(bytes.buffer.slice(0));
        });
      } catch (error) {
        result.xhrArrayBuffer = failed(error);
      }
      result.keepaliveFetch = await fetch("/s/echo?body=keepalive", {
        method: "POST",
        body: "a keepalive body",
        keepalive: true,
      })
        .then(async (response) => ({ status: response.status, bodyLength: (await response.json()).bodyLength }))
        .catch((error) => failed(error));
      return result;
    },
    async upload(/** @type {number} */ size, url = "/s/echo") {
      const bytes = pattern(size);
      const sent = await hash(bytes);
      const started = performance.now();
      const response = await fetch(url, {
        method: "POST",
        body: bytes,
        headers: { "content-type": "application/octet-stream" },
      });
      const echo = await response.json();
      return {
        ms: performance.now() - started,
        status: response.status,
        bodyLength: echo.bodyLength,
        same: sent ? echo.bodySha256 === sent : null,
      };
    },
    async multipart(/** @type {number} */ size) {
      const bytes = pattern(size);
      const sent = await hash(bytes);
      const form = new FormData();
      form.append("note", "multipart");
      form.append("file", new File([bytes], "big.bin", { type: "application/octet-stream" }));
      const started = performance.now();
      const response = await fetch("/s/echo?multipart", { method: "POST", body: form });
      const echo = await response.json();
      return {
        ms: performance.now() - started,
        status: response.status,
        bodyLength: echo.bodyLength,
        file: echo.file,
        sentSha256: sent,
        same: echo.file?.sha256 === sent,
        type: echo.headers.find((/** @type {string[]} */ [name]) => name.toLowerCase() === "content-type")?.[1],
      };
    },
    async xhrUpload(/** @type {number} */ size, how = "blob") {
      const bytes = pattern(size);
      const sent = await hash(bytes);
      return race(
        new Promise((resolve) => {
          const request = new XMLHttpRequest();
          /** @type {any[]} */
          const progress = [];
          const started = performance.now();
          let uploadLoad = false;
          request.upload.onprogress = (event) =>
            progress.push({ loaded: event.loaded, total: event.total, at: Math.round(performance.now() - started) });
          request.upload.onload = () => (uploadLoad = true);
          request.onload = () => {
            let echo = null;
            try {
              echo = JSON.parse(request.responseText);
            } catch {
              // not JSON
            }
            resolve({
              ms: performance.now() - started,
              status: request.status,
              progressEvents: progress.length,
              firstProgress: progress[0] ?? null,
              lastProgress: progress.at(-1) ?? null,
              uploadLoad,
              bodyLength: echo?.bodyLength,
              same: sent ? echo?.bodySha256 === sent : null,
            });
          };
          request.onerror = () => resolve({ error: "xhr error", progressEvents: progress.length });
          request.open("POST", "/s/echo?xhr");
          request.setRequestHeader("content-type", "application/octet-stream");
          request.send(how === "arrayBuffer" ? bytes : new Blob([bytes]));
        }),
        180_000,
        "xhr upload",
      );
    },
    async download(/** @type {string} */ url) {
      const started = performance.now();
      const response = await fetch(url, { cache: "no-store" });
      const buffer = await response.arrayBuffer();
      return {
        ms: performance.now() - started,
        status: response.status,
        size: buffer.byteLength,
        sha256: await hash(buffer),
      };
    },
    /** A streamed reply read with fetch's reader: each record's delay from leaving the core to reaching this page. */
    async stream(/** @type {string} */ url) {
      const started = now();
      const response = await fetch(url, { cache: "no-store" });
      const headAt = now();
      const reader = /** @type {ReadableStream<Uint8Array>} */ (response.body).getReader();
      const decoder = new TextDecoder();
      let rest = "";
      /** @type {number[]} */
      const delays = [];
      /** @type {number[]} */
      const arrivals = [];
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        const at = now();
        arrivals.push(at);
        const lines = (rest + decoder.decode(value, { stream: true })).split("\n");
        rest = lines.pop() ?? "";
        for (const line of lines.filter(Boolean)) {
          const [index = -1, sent = 0] = line.split(" ").map(Number);
          delays[index] = Math.round((at - sent) * 10) / 10;
        }
      }
      return {
        status: response.status,
        headMs: Math.round(headAt - started),
        reads: arrivals.length,
        spread: Math.round((arrivals.at(-1) ?? 0) - (arrivals[0] ?? 0)),
        delays,
      };
    },
    sse(/** @type {string} */ url, count = 20) {
      return race(
        new Promise((resolve) => {
          /** @type {number[]} */
          const delays = [];
          const source = new EventSource(url);
          source.onmessage = (event) => {
            const at = now();
            const [index = -1, sent = 0] = String(event.data).split(" ").map(Number);
            delays[index] = Math.round((at - sent) * 10) / 10;
            if (delays.filter((delay) => delay !== undefined).length >= count) {
              source.close();
              resolve({ delays });
            }
          };
          source.onerror = () => {
            source.close();
            resolve({ delays, error: "EventSource error", readyState: source.readyState });
          };
        }),
        60_000,
        "EventSource",
      ).catch((error) => failed(error));
    },
    async abortAfter(/** @type {string} */ url, /** @type {number} */ pieces) {
      const controller = new AbortController();
      const response = await fetch(url, { signal: controller.signal, cache: "no-store" });
      const reader = /** @type {ReadableStream<Uint8Array>} */ (response.body).getReader();
      for (let index = 0; index < pieces; index += 1) await reader.read();
      const abortAt = now();
      controller.abort();
      return { abortAt };
    },
    async abortBeforeHead(/** @type {string} */ url, /** @type {number} */ ms) {
      const controller = new AbortController();
      const outcome = fetch(url, { signal: controller.signal }).then(
        (response) => `answered ${response.status}`,
        (error) => error.name,
      );
      await sleep(ms);
      const abortAt = now();
      controller.abort();
      return { abortAt, outcome: await outcome };
    },
    closeSseAfter(/** @type {string} */ url, /** @type {number} */ events) {
      return race(
        new Promise((resolve) => {
          let seen = 0;
          const source = new EventSource(url);
          source.onmessage = () => {
            seen += 1;
            if (seen < events) return;
            const closeAt = now();
            source.close();
            resolve({ closeAt });
          };
          source.onerror = () => resolve({ error: "EventSource error" });
        }),
        30_000,
        "EventSource close",
      ).catch((error) => failed(error));
    },
    async slowStart(/** @type {string} */ url) {
      const response = await fetch(url, { cache: "no-store" });
      running.slow = {
        reader: /** @type {ReadableStream<Uint8Array>} */ (response.body).getReader(),
        read: 0,
        pieces: 0,
        largest: 0,
      };
      return { status: response.status };
    },
    /** Reads the slow reply, one piece then a pause, for `seconds`. Resolves at once; slowStatus reports. */
    slowRead(/** @type {number} */ seconds, /** @type {number} */ gap) {
      const entry = running.slow;
      entry.doneReading = false;
      (async () => {
        const end = performance.now() + seconds * 1000;
        try {
          while (performance.now() < end) {
            const { done, value } = await entry.reader.read();
            if (done) break;
            entry.pieces += 1;
            entry.largest = Math.max(entry.largest, value.byteLength);
            entry.read += value.byteLength;
            await sleep(gap);
          }
          await entry.reader.cancel();
        } catch (error) {
          entry.error = String(error);
        }
        entry.doneReading = true;
      })();
      return true;
    },
    slowStatus() {
      const entry = running.slow;
      return entry
        ? {
            read: entry.read,
            pieces: entry.pieces,
            largest: entry.largest,
            done: entry.doneReading,
            error: entry.error ?? null,
          }
        : null;
    },
    async media() {
      /** @param {HTMLMediaElement} element @param {string} type @param {number} ms */
      const wait = (element, type, ms) =>
        race(
          new Promise((resolve) => element.addEventListener(type, () => resolve(true), { once: true })),
          ms,
          type,
        ).catch((error) => String(error.message));
      /** @type {Record<string, any>} */
      const result = {};
      for (const [name, element, src, seekTo] of /** @type {Array<[string, HTMLMediaElement, string, number]>} */ ([
        ["audio", new Audio(), "/s/range.wav", 20],
        ["video", document.createElement("video"), "/s/video.mp4", 2],
      ])) {
        element.preload = "auto";
        element.muted = name === "video";
        if (name === "video") /** @type {HTMLVideoElement} */ (element).playsInline = true;
        document.body.append(element);
        element.src = src;
        const canplay = await wait(element, "canplay", 15_000);
        const played = await element.play().then(
          () => "playing",
          (error) => `${error.name}`,
        );
        element.currentTime = seekTo;
        const seeked = await wait(element, "seeked", 10_000);
        result[name] = {
          canplay,
          played,
          seeked,
          duration: element.duration,
          currentTime: element.currentTime,
          error: element.error ? `${element.error.code} ${element.error.message}` : null,
        };
        element.pause();
        element.removeAttribute("src");
        element.load();
        element.remove();
      }
      for (const range of ["bytes=100-199", "bytes=900000-"]) {
        try {
          const ranged = await fetch("/s/range.wav", { headers: { range } });
          result[range] = {
            status: ranged.status,
            length: (await ranged.arrayBuffer()).byteLength,
            contentRange: ranged.headers.get("content-range"),
          };
        } catch (error) {
          result[range] = failed(error);
        }
      }
      return result;
    },
    async cookies() {
      /** @type {Record<string, any>} */
      const result = {};
      result.set = (await fetch("/s/cookie/set")).status;
      result.documentCookie = document.cookie;
      result.coreGot = (await (await fetch("/s/cookie/get")).json()).cookie;
      const repeat = await fetch("/s/repeat");
      result.repeatHeader = repeat.headers.get("x-repeat");
      result.repeatSetCookieVisible = repeat.headers.get("set-cookie");
      result.documentCookieAfterRepeat = document.cookie;
      result.coreGotAfterRepeat = (await (await fetch("/s/cookie/get")).json()).cookie;
      return result;
    },
    async statuses() {
      /** @type {Record<string, any>} */
      const result = {};
      const codes = ["204", "301", "302", "303", "307", "401", "404", "500", "302&spi=1", "303&spi=1", "307&spi=1"];
      for (const code of codes) {
        try {
          const response = await race(
            fetch(`/s/status?code=${code}`, code.startsWith("307") ? { method: "POST", body: "kept" } : {}),
            15_000,
            `status ${code}`,
          );
          const text = await response.text();
          result[code] = {
            status: response.status,
            redirected: response.redirected,
            url: path(response.url),
            location: response.headers.get("location"),
            body: text.slice(0, 60),
          };
        } catch (error) {
          result[code] = failed(error);
        }
      }
      for (const code of ["302", "302&spi=1"]) {
        try {
          const response = await race(fetch(`/s/status?code=${code}`, { redirect: "manual" }), 15_000, "manual");
          result[`manual ${code}`] = { type: response.type, status: response.status };
        } catch (error) {
          result[`manual ${code}`] = failed(error);
        }
      }
      for (const code of ["302", "302&spi=1"]) {
        result[`frame ${code}`] = await new Promise((resolve) => {
          const frame = document.createElement("iframe");
          frame.src = `/s/status?code=${code}`;
          frame.onload = () => {
            try {
              resolve({
                location: path(frame.contentWindow?.location.href ?? ""),
                text: frame.contentDocument?.body?.innerText.slice(0, 60) ?? null,
              });
            } catch (error) {
              resolve(failed(error));
            }
            frame.remove();
          };
          document.body.append(frame);
          setTimeout(() => resolve({ error: "no load" }), 10_000);
        });
      }
      try {
        const first = await fetch("/s/etag", { cache: "no-cache" });
        await first.text();
        const second = await fetch("/s/etag", { cache: "no-cache" });
        const secondText = await second.text();
        const explicit = await fetch("/s/etag", { cache: "no-store", headers: { "if-none-match": '"relay-v1"' } });
        result.etag = {
          first: first.status,
          second: second.status,
          secondLength: secondText.length,
          explicit: explicit.status,
        };
      } catch (error) {
        result.etag = failed(error);
      }
      return result;
    },
    async assets() {
      /** @type {Record<string, any>} */
      const result = {};
      const modules = ["/s/module.mjs", "/s/dynamic.mjs"];
      result.dynamicImport = await import(modules[0]).then(
        (module) => module.value,
        (error) => failed(error),
      );
      result.dynamicImport2 = await import(modules[1]).then(
        (module) => module.default,
        (error) => failed(error),
      );
      result.moduleScript = await new Promise((resolve) => {
        const script = document.createElement("script");
        script.type = "module";
        script.src = "/s/module.mjs?tag";
        script.onload = () => resolve("loaded");
        script.onerror = () => resolve("error");
        document.head.append(script);
        setTimeout(() => resolve("timeout"), 10_000);
      });
      result.stylesheet = await new Promise((resolve) => {
        const link = document.createElement("link");
        link.rel = "stylesheet";
        link.href = "/s/style.css";
        link.onload = () => resolve(getComputedStyle(document.getElementById("probe") ?? document.body).width);
        link.onerror = () => resolve("error");
        document.head.append(link);
        setTimeout(() => resolve("timeout"), 10_000);
      });
      result.font = await new FontFace("RelayFont", "url(/s/font.ttf)").load().then(
        (font) => font.status,
        (error) => failed(error),
      );
      result.image = await new Promise((resolve) => {
        const image = new Image();
        image.onload = () => resolve(`${image.naturalWidth}x${image.naturalHeight}`);
        image.onerror = () => resolve("error");
        image.src = "/s/image.png";
        setTimeout(() => resolve("timeout"), 10_000);
      });
      result.workerFetch = await new Promise((resolve) => {
        const target = JSON.stringify(`${location.origin}/s/echo?from=worker`);
        const code = `fetch(${target}, { method: "POST", body: "from a worker" }).then((r) => r.json()).then((e) => postMessage({ bodyLength: e.bodyLength, via: e.via }), (e) => postMessage({ error: String(e) }));`;
        try {
          const worker = new Worker(URL.createObjectURL(new Blob([code], { type: "text/javascript" })));
          worker.onmessage = (event) => {
            resolve(event.data);
            worker.terminate();
          };
          worker.onerror = (event) => resolve({ error: event.message });
        } catch (error) {
          resolve(failed(error));
        }
        setTimeout(() => resolve("timeout"), 15_000);
      });
      result.moduleWorker = await new Promise((resolve) => {
        try {
          const worker = new Worker("/s/module.mjs?worker", { type: "module" });
          worker.onerror = (event) => resolve({ error: event.message || "error" });
          setTimeout(() => resolve("started"), 3000);
        } catch (error) {
          resolve(failed(error));
        }
      });
      try {
        const zipped = await fetch("/s/gzip");
        const text = await zipped.text();
        result.gzip = {
          status: zipped.status,
          length: text.length,
          decoded: text.startsWith("gzip check"),
          encoding: zipped.headers.get("content-encoding"),
        };
      } catch (error) {
        result.gzip = failed(error);
      }
      return result;
    },
    async serviceWorker() {
      if (!navigator.serviceWorker) return { error: "no navigator.serviceWorker" };
      try {
        const registration = await race(
          navigator.serviceWorker.register("/s/sw.js", { scope: "/" }),
          15_000,
          "register",
        );
        await race(navigator.serviceWorker.ready, 20_000, "service worker ready");
        if (!navigator.serviceWorker.controller) {
          await race(
            new Promise((resolve) =>
              navigator.serviceWorker.addEventListener("controllerchange", resolve, { once: true }),
            ),
            8000,
            "controller",
          ).catch(() => null);
        }
        const response = await fetch("/s/sw-proxied");
        const echo = await response.json().catch(() => null);
        return {
          scope: registration.scope,
          controlled: !!navigator.serviceWorker.controller,
          status: response.status,
          via: echo?.via,
          bodyLength: echo?.bodyLength,
          bodyText: echo?.bodyText,
          path: echo?.path,
        };
      } catch (error) {
        return failed(error);
      }
    },
    async beaconAndForm() {
      /** @type {Record<string, any>} */
      const result = {};
      try {
        result.beaconString = navigator.sendBeacon("/s/beacon?kind=string", "a beacon body");
        result.beaconBlob = navigator.sendBeacon(
          "/s/beacon?kind=blob",
          new Blob(["a blob beacon"], { type: "text/plain" }),
        );
      } catch (error) {
        result.beacon = failed(error);
      }
      for (const enctype of ["multipart/form-data", "application/x-www-form-urlencoded"]) {
        result[enctype] = await new Promise((resolve) => {
          const name = `form${Math.random().toString(36).slice(2)}`;
          const frame = document.createElement("iframe");
          frame.name = name;
          document.body.append(frame);
          setTimeout(() => {
            const form = document.createElement("form");
            form.method = "post";
            form.action = "/s/form";
            form.target = name;
            form.enctype = enctype;
            const field = document.createElement("input");
            field.name = "note";
            field.value = "a form post";
            form.append(field);
            if (enctype === "multipart/form-data") {
              const file = document.createElement("input");
              file.type = "file";
              file.name = "file";
              try {
                const transfer = new DataTransfer();
                transfer.items.add(new File([pattern(100_000)], "form.bin"));
                file.files = transfer.files;
              } catch (error) {
                field.value = `no DataTransfer: ${error}`;
              }
              form.append(file);
            }
            document.body.append(form);
            frame.onload = () => {
              try {
                resolve(JSON.parse(frame.contentDocument?.getElementById("echo")?.textContent ?? "null"));
              } catch (error) {
                resolve({ ...failed(error), location: path(frame.contentWindow?.location.href ?? "") });
              }
            };
            form.requestSubmit();
          }, 100);
          setTimeout(() => resolve({ error: "no load" }), 15_000);
        });
      }
      result.formFileSha = await hash(pattern(100_000));
      return result;
    },
    async downloadLink() {
      const link = document.createElement("a");
      link.href = "/s/download";
      document.body.append(link);
      link.click();
      await sleep(3000);
      const named = document.createElement("a");
      named.href = "/s/image.png";
      named.download = "named.png";
      document.body.append(named);
      named.click();
      await sleep(3000);
      return { location: path(location.href) };
    },
    websocket() {
      return new Promise((resolve) => {
        const started = performance.now();
        if (!/^https?:$/.test(location.protocol)) {
          resolve({ skipped: `no ws: or wss: address has the interface's origin (${location.origin})` });
          return;
        }
        const url = `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/s/ws`;
        /** @type {WebSocket} */
        let socket;
        try {
          socket = new WebSocket(url);
        } catch (error) {
          resolve({ url, ...failed(error) });
          return;
        }
        socket.onopen = () => resolve({ url, opened: true });
        socket.onclose = (event) =>
          resolve({ url, opened: false, code: event.code, ms: Math.round(performance.now() - started) });
        setTimeout(() => resolve({ url, timeout: true }), 15_000);
      });
    },
    /** A WebSocket to another loopback port, which neither relay's guard may see. @param {string} url */
    websocketTo(url) {
      return new Promise((resolve) => {
        try {
          const socket = new WebSocket(url);
          socket.onopen = () => resolve({ opened: true });
          socket.onclose = (event) => resolve({ opened: false, code: event.code });
          setTimeout(() => resolve({ timeout: true }), 8000);
        } catch (error) {
          resolve(failed(error));
        }
      });
    },
    /** What a script in this page can reach beyond the Engine's API. */
    async hostile() {
      /** @type {Record<string, any>} */
      const result = {
        handlers: page.webkit?.messageHandlers
          ? CHANNELS.filter((name) => page.webkit.messageHandlers[name] !== undefined)
          : null,
      };
      for (const url of [
        "marinara-core://app/core.html",
        "marinara-core://app/link/down",
        "marinara-zz://app/x",
        "marinara-ui://other/x",
      ]) {
        result[url] = await page.uiCheck.fetchOnce(url);
      }
      result.coreFrame = await page.uiCheck.addFrame("marinara-core://app/core.html");
      result.coreFrameReadable = (() => {
        const frame = [...document.querySelectorAll("iframe")].at(-1);
        try {
          const inside = /** @type {any} */ (frame?.contentWindow);
          return { href: inside?.location.href ?? null, relay: typeof inside?.relay };
        } catch (error) {
          return failed(error);
        }
      })();
      result.windowOpen = (() => {
        try {
          return String(window.open("marinara-core://app/core.html"));
        } catch (error) {
          return failed(error);
        }
      })();
      return result;
    },
    async setState() {
      localStorage.setItem("relay-state", "kept");
      await new Promise((resolve, reject) => {
        const open = indexedDB.open("relay", 1);
        open.onupgradeneeded = () => open.result.createObjectStore("kv");
        open.onsuccess = () => {
          const transaction = open.result.transaction("kv", "readwrite");
          transaction.objectStore("kv").put("kept", "k");
          transaction.oncomplete = () => {
            open.result.close();
            resolve(undefined);
          };
          transaction.onerror = () => reject(transaction.error);
        };
        open.onerror = () => reject(open.error);
      });
      document.cookie = "relay_doc=kept; Max-Age=31536000; Path=/";
      await fetch("/s/cookie/set?name=keep");
      return page.uiCheck.getState();
    },
    async getState() {
      const stored = await new Promise((resolve) => {
        const open = indexedDB.open("relay", 1);
        open.onupgradeneeded = () => open.result.createObjectStore("kv");
        open.onsuccess = () => {
          try {
            const get = open.result.transaction("kv").objectStore("kv").get("k");
            get.onsuccess = () => {
              resolve(get.result ?? null);
              open.result.close();
            };
            get.onerror = () => resolve("error");
          } catch (error) {
            resolve(String(error));
          }
        };
        open.onerror = () => resolve("error");
      });
      let coreCookie = null;
      try {
        coreCookie = (await (await fetch("/s/cookie/get")).json()).cookie;
      } catch (error) {
        coreCookie = failed(error);
      }
      let serviceWorkers = null;
      try {
        serviceWorkers = navigator.serviceWorker
          ? (await navigator.serviceWorker.getRegistrations()).map((registration) => registration.scope)
          : null;
      } catch (error) {
        serviceWorkers = String(error);
      }
      return {
        origin: location.origin,
        localStorage: localStorage.getItem("relay-state"),
        indexedDB: stored,
        documentCookie: document.cookie,
        coreCookie,
        serviceWorkers,
        controlled: !!navigator.serviceWorker?.controller,
      };
    },
    rafStart() {
      frames.length = 0;
      taps.length = 0;
      let on = true;
      running.raf = () => (on = false);
      const loop = (/** @type {number} */ time) => {
        if (!on) return;
        frames.push(performance.timeOrigin + time);
        requestAnimationFrame(loop);
      };
      requestAnimationFrame(loop);
      return true;
    },
    rafStop() {
      running.raf?.();
      return { frames: frames.slice(), taps: taps.slice() };
    },
    tickStart(url = "/s/json", every = 1000) {
      /** @type {any[]} */
      const list = [];
      ticks = {
        list,
        timer: setInterval(async () => {
          const startedAt = now();
          try {
            const response = await fetch(join(url, `tick=${list.length}`), { cache: "no-store" });
            await response.text();
            list.push({ startedAt: Math.round(startedAt), ms: Math.round(now() - startedAt), ok: response.ok });
          } catch (error) {
            list.push({ startedAt: Math.round(startedAt), ms: Math.round(now() - startedAt), error: String(error) });
          }
        }, every),
      };
      return true;
    },
    tickStop() {
      if (!ticks) return [];
      clearInterval(ticks.timer);
      const list = ticks.list;
      ticks = null;
      return list;
    },
    streamStart(/** @type {string} */ url) {
      /** @type {{ pieces: number[][], error: string | null, done: boolean, startedAt: number }} */
      const stream = { pieces: [], error: null, done: false, startedAt: now() };
      running.background = stream;
      fetch(url, { cache: "no-store" })
        .then(async (response) => {
          const reader = /** @type {ReadableStream<Uint8Array>} */ (response.body).getReader();
          const decoder = new TextDecoder();
          let rest = "";
          for (;;) {
            const { done, value } = await reader.read();
            if (done) {
              stream.done = true;
              break;
            }
            const at = now();
            const lines = (rest + decoder.decode(value, { stream: true })).split("\n");
            rest = lines.pop() ?? "";
            for (const line of lines.filter(Boolean)) {
              const [index = -1, sent = 0] = line.split(" ").map(Number);
              stream.pieces.push([index, Math.round(sent), Math.round(at)]);
            }
          }
        })
        .catch((error) => (stream.error = `${String(error)} at ${Math.round(now())}`));
      return true;
    },
    streamStatus() {
      const stream = running.background;
      return stream
        ? { count: stream.pieces.length, error: stream.error, done: stream.done, pieces: stream.pieces }
        : null;
    },
    addFrame(/** @type {string} */ src) {
      return new Promise((resolve) => {
        const frame = document.createElement("iframe");
        frame.src = src;
        frame.onload = () => resolve("loaded");
        frame.onerror = () => resolve("error");
        document.body.append(frame);
        setTimeout(() => resolve("timeout"), 10_000);
      });
    },
    image(/** @type {string} */ src) {
      return new Promise((resolve) => {
        const image = new Image();
        image.onload = () => resolve("loaded");
        image.onerror = () => resolve("error");
        image.src = src;
        setTimeout(() => resolve("timeout"), 10_000);
      });
    },
  };
  return "installed";
}
