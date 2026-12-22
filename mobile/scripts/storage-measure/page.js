// MEASUREMENT ONLY (issue #11270, branch chore/phone-storage-measure; not for merge). The page half of
// storage-measure/run.mjs: run.mjs injects this file through Chrome DevTools into the app's own page (https://localhost,
// the connect screen), so nothing of it ships in the app. It defines globalThis.storageMeasure.
//
// The ways, each behind the same small interface (list, readText, readBytes, writeText, writeBytes, rename, remove,
// removeDir, mkdir):
//   A1  files in the app's folder (Context.getFilesDir()) through @capacitor/filesystem, as it comes
//   A2  the same folder: reads through the web view's address for local files (Capacitor.convertFileSrc and fetch),
//       everything else through @capacitor/filesystem
//   A3  the same folder through FilesPlugin over Capacitor's bridge (one listing call, fsync, rename over a file)
//   A3m FilesPlugin's message channel for the contents (no JSON around them), its bridge calls for the rest
//   B1  the web view's private file system (navigator.storage.getDirectory()), asynchronous calls in the page
//   B2  the same, synchronous access handles in a worker
// A save is the store's: a temporary file, on disk where the way can promise it, renamed over the old file. Where the
// web view refuses move() (WebView 124 does), B saves write the file in place and the results say so (saveInPlace).
(() => {
  const now = () => performance.now();
  const sleep = (/** @type {number} */ ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const cap = () => /** @type {any} */ (window).Capacitor;
  const native = (plugin, method, options = {}) => cap().nativePromise(plugin, method, options);
  const OP_TIMEOUT_MS = 240_000;

  function withTimeout(promise, what, ms = OP_TIMEOUT_MS) {
    let timer;
    return Promise.race([
      promise,
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(`${what} took longer than ${ms / 1000} s`)), ms);
      }),
    ]).finally(() => clearTimeout(timer));
  }

  // Deterministic contents

  function prng(seed) {
    return () => {
      seed |= 0;
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const WORDS = [
    "the",
    "tavern",
    "lantern",
    "whispered",
    "sword",
    "rain",
    "and",
    "she",
    "said",
    "é",
    "naïve",
    "café",
    "—",
    "“quoted”",
    "😊",
    "日本語",
    "\n",
    '"q"',
    "<b>",
    "\\path",
    "tab\t",
    "Ünïcödé",
    "ok",
    "...",
  ];

  /** A chat-like JSON array of at least `bytes` UTF-8 bytes, the same for the same seed. */
  function makeJson(bytes, seed) {
    const random = prng(seed);
    const encoder = new TextEncoder();
    const parts = [];
    let total = 2;
    for (let i = 0; total < bytes; i++) {
      const words = [];
      const count = 20 + Math.floor(random() * 300);
      for (let w = 0; w < count; w++) words.push(WORDS[Math.floor(random() * WORDS.length)]);
      const item = JSON.stringify({
        id: `msg-${seed}-${i}`,
        chatId: `chat-${seed}`,
        role: i % 2 ? "assistant" : "user",
        content: words.join(" "),
        createdAt: new Date(1.7e12 + i * 60_000).toISOString(),
        extra: { swipes: [], tokens: count },
      });
      parts.push(item);
      total += encoder.encode(item).length + (i ? 1 : 0);
    }
    return `[${parts.join(",")}]`;
  }

  /** Exactly `bytes` ASCII bytes of JSON. */
  function exactJson(bytes, seed) {
    const base = JSON.stringify({ id: `row-${seed}`, pad: "" });
    const random = prng(seed);
    let pad = "";
    while (pad.length < bytes - base.length) pad += String.fromCharCode(97 + Math.floor(random() * 26));
    return JSON.stringify({ id: `row-${seed}`, pad });
  }

  /** A listing dataset file's contents: 100 to 399 ASCII bytes (run.mjs uses the same rule). */
  function datasetContents(index) {
    const length = 100 + ((index * 37) % 300);
    const base = `{"i":${index},"pad":""}`;
    return `{"i":${index},"pad":"${"x".repeat(length - base.length)}"}`;
  }
  /** The dataset file for an index: half in d00 (like the per-chat message files), the rest over d01..d29. */
  function datasetPath(root, count, index) {
    const folder = index < count / 2 ? 0 : 1 + (index % 29);
    return `${root}/d${String(folder).padStart(2, "0")}/f-${String(index).padStart(6, "0")}.json`;
  }

  function randomBytes(length, seed) {
    const random = prng(seed);
    const bytes = new Uint8Array(length);
    const words = new Uint32Array(bytes.buffer, 0, Math.floor(length / 4));
    for (let i = 0; i < words.length; i++) words[i] = (random() * 4294967296) >>> 0;
    for (let i = words.length * 4; i < length; i++) bytes[i] = Math.floor(random() * 256);
    return bytes;
  }

  function sameBytes(a, b) {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
    return true;
  }

  function toBase64(bytes) {
    if (typeof bytes.toBase64 === "function") return bytes.toBase64();
    let text = "";
    for (let i = 0; i < bytes.length; i += 0x8000)
      text += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(text);
  }
  function fromBase64(text) {
    if (typeof Uint8Array.fromBase64 === "function") return Uint8Array.fromBase64(text);
    const binary = atob(text);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  }

  /** "path\tsize\tmtime\n" lines to entries. */
  function parseList(text) {
    const entries = [];
    for (const line of text.split("\n")) {
      if (!line) continue;
      const [path, size, mtime] = line.split("\t");
      entries.push({ path, size: Number(size), mtime: Number(mtime) });
    }
    return entries;
  }

  const split = (path) => {
    const cut = path.lastIndexOf("/");
    return [cut < 0 ? "" : path.slice(0, cut), path.slice(cut + 1)];
  };

  // A: the app's own folder

  const fs = (method, options) => native("Filesystem", method, options);
  const DATA = "DATA";

  function makeA1() {
    const backend = {
      name: "A1",
      notes: {},
      async list(path) {
        const out = [];
        const walk = async (folder) => {
          const { files } = await fs("readdir", { path: folder, directory: DATA });
          const folders = [];
          for (const entry of files) {
            const child = `${folder}/${entry.name}`;
            if (entry.type === "directory") folders.push(walk(child));
            else out.push({ path: child, size: entry.size, mtime: entry.mtime });
          }
          await Promise.all(folders);
        };
        await walk(path);
        return out;
      },
      readText: async (path) => (await fs("readFile", { path, directory: DATA, encoding: "utf8" })).data,
      readBytes: async (path) => fromBase64((await fs("readFile", { path, directory: DATA })).data),
      writeText: (path, text) =>
        fs("writeFile", { path, directory: DATA, data: text, encoding: "utf8", recursive: true }),
      writeBytes: (path, bytes) => fs("writeFile", { path, directory: DATA, data: toBase64(bytes), recursive: true }),
      rename: (from, to) => fs("rename", { from, to, directory: DATA, toDirectory: DATA }),
      remove: (path) => fs("deleteFile", { path, directory: DATA }),
      removeDir: (path) => fs("rmdir", { path, directory: DATA, recursive: true }),
      async mkdir(path) {
        try {
          await fs("mkdir", { path, directory: DATA, recursive: true });
        } catch (error) {
          // Already there.
          backend.notes.mkdirExisting = String(error?.message ?? error);
        }
      },
    };
    return backend;
  }

  async function makeA2() {
    const backend = makeA1();
    backend.name = "A2";
    const { uri } = await fs("getUri", { path: "bench", directory: DATA });
    const folder = String(uri).replace(/\/bench\/?$/, "");
    backend.notes.filesUri = folder;
    const address = (path) => cap().convertFileSrc(`${folder}/${path}`);
    backend.notes.exampleAddress = address("bench/example.json");
    const get = async (path) => {
      const response = await fetch(address(path), { cache: "no-store" });
      if (!response.ok) throw new Error(`fetch ${path}: ${response.status}`);
      return response;
    };
    backend.readText = async (path) => (await get(path)).text();
    backend.readBytes = async (path) => new Uint8Array(await (await get(path)).arrayBuffer());
    return backend;
  }

  const files = (method, options) => native("Files", method, options);

  function makeA3() {
    return {
      name: "A3",
      notes: {},
      list: async (path) => parseList((await files("list", { path })).list),
      readText: async (path) => (await files("read", { path, encoding: "utf8" })).data,
      readBytes: async (path) => fromBase64((await files("read", { path, encoding: "base64" })).data),
      writeText: (path, text, options = {}) =>
        files("write", { path, data: text, encoding: "utf8", sync: !!options.sync }),
      writeBytes: (path, bytes, options = {}) =>
        files("write", { path, data: toBase64(bytes), encoding: "base64", sync: !!options.sync }),
      rename: (from, to, options = {}) => files("rename", { from, to, sync: !!options.sync }),
      remove: (path) => files("remove", { path }),
      removeDir: (path) => files("remove", { path, recursive: true }),
      mkdir: (path) => files("mkdir", { path }),
    };
  }

  function makeA3m(arrayBuffers) {
    const channel = /** @type {any} */ (window).marinaraFiles;
    if (!channel) throw new Error("window.marinaraFiles is missing");
    const pending = new Map();
    let next = 1;
    let contentsFor = null;
    channel.onmessage = (event) => {
      const data = event.data;
      if (contentsFor) {
        const request = contentsFor;
        contentsFor = null;
        pending.delete(request.id);
        request.resolve(data);
        return;
      }
      const header = JSON.parse(data);
      const request = pending.get(header.id);
      if (!request) return;
      if (header.error) {
        pending.delete(header.id);
        request.reject(new Error(header.error));
      } else if (header.contents) contentsFor = request;
      else {
        pending.delete(header.id);
        request.resolve(undefined);
      }
    };
    const ask = (header, contents) =>
      new Promise((resolve, reject) => {
        const id = next++;
        pending.set(id, { id, resolve, reject });
        channel.postMessage(JSON.stringify({ ...header, id }));
        if (contents !== undefined) channel.postMessage(contents);
      });
    const backend = makeA3();
    backend.name = "A3m";
    backend.notes.arrayBuffers = arrayBuffers;
    backend.readText = (path) => ask({ op: "read", path, kind: "text" });
    backend.readBytes = async (path) => {
      const contents = await ask({ op: "read", path, kind: "bytes" });
      return typeof contents === "string" ? fromBase64(contents) : new Uint8Array(contents);
    };
    backend.writeText = (path, text, options = {}) =>
      ask({ op: "write", path, kind: "text", sync: !!options.sync }, text);
    backend.writeBytes = (path, bytes, options = {}) => {
      const whole = bytes.byteOffset === 0 && bytes.byteLength === bytes.buffer.byteLength ? bytes : bytes.slice();
      return ask(
        { op: "write", path, kind: "bytes", sync: !!options.sync },
        arrayBuffers ? whole.buffer : toBase64(bytes),
      );
    };
    return backend;
  }

  // B: the web view's private file system

  function makeB1() {
    const folders = new Map();
    const folder = async (path, create) => {
      if (path === "") return navigator.storage.getDirectory();
      const known = folders.get(path);
      if (known) return known;
      const [parent, name] = split(path);
      const handle = await (await folder(parent, create)).getDirectoryHandle(name, { create });
      folders.set(path, handle);
      return handle;
    };
    const fileHandle = async (path, create) => {
      const [parent, name] = split(path);
      return (await folder(parent, create)).getFileHandle(name, { create });
    };
    const write = async (path, data) => {
      const writable = await (await fileHandle(path, true)).createWritable();
      await writable.write(data);
      await writable.close();
    };
    return {
      name: "B1",
      notes: {},
      forget: () => folders.clear(),
      async list(path) {
        const out = [];
        const walk = async (handle, prefix) => {
          const entries = [];
          const subfolders = [];
          for await (const [name, child] of handle.entries()) {
            if (child.kind === "file") entries.push([`${prefix}/${name}`, child]);
            else subfolders.push(walk(child, `${prefix}/${name}`));
          }
          const infos = await Promise.all(
            entries.map(async ([childPath, child]) => {
              const file = await child.getFile();
              return { path: childPath, size: file.size, mtime: file.lastModified };
            }),
          );
          out.push(...infos);
          await Promise.all(subfolders);
        };
        await walk(await resolveFolder(await navigator.storage.getDirectory(), path), path);
        return out;
      },
      readText: async (path) => (await (await fileHandle(path, false)).getFile()).text(),
      readBytes: async (path) => new Uint8Array(await (await (await fileHandle(path, false)).getFile()).arrayBuffer()),
      writeText: (path, text) => write(path, text),
      writeBytes: (path, bytes) => write(path, bytes),
      async rename(from, to) {
        const [parent, name] = split(to);
        await (await fileHandle(from, false)).move(await folder(parent, true), name);
      },
      async remove(path) {
        const [parent, name] = split(path);
        await (await folder(parent, false)).removeEntry(name);
      },
      async removeDir(path) {
        const [parent, name] = split(path);
        folders.clear();
        await (await folder(parent, false)).removeEntry(name, { recursive: true });
      },
      mkdir: async (path) => void (await folder(path, true)),
    };
  }

  /** A folder below `root`, found afresh (no cache). */
  async function resolveFolder(root, path) {
    let handle = root;
    for (const part of path.split("/").filter(Boolean)) handle = await handle.getDirectoryHandle(part);
    return handle;
  }

  // The worker's code, sent as a blob: synchronous access handles exist only in a dedicated worker.
  function workerMain() {
    const folders = new Map();
    const split = (path) => {
      const cut = path.lastIndexOf("/");
      return [cut < 0 ? "" : path.slice(0, cut), path.slice(cut + 1)];
    };
    const folder = async (path, create) => {
      if (path === "") return navigator.storage.getDirectory();
      const known = folders.get(path);
      if (known) return known;
      const [parent, name] = split(path);
      const handle = await (await folder(parent, create)).getDirectoryHandle(name, { create });
      folders.set(path, handle);
      return handle;
    };
    const fileHandle = async (path, create) => {
      const [parent, name] = split(path);
      return (await folder(parent, create)).getFileHandle(name, { create });
    };
    const readAll = async (path) => {
      const handle = await (await fileHandle(path, false)).createSyncAccessHandle();
      try {
        const size = handle.getSize();
        const bytes = new Uint8Array(size);
        let at = 0;
        while (at < size) {
          const read = handle.read(bytes.subarray(at), { at });
          if (read <= 0) break;
          at += read;
        }
        return bytes;
      } finally {
        handle.close();
      }
    };
    const writeAll = async (path, bytes, sync) => {
      const handle = await (await fileHandle(path, true)).createSyncAccessHandle();
      try {
        handle.truncate(0);
        let at = 0;
        while (at < bytes.length) at += handle.write(bytes.subarray(at), { at });
        if (sync) handle.flush();
      } finally {
        handle.close();
      }
    };
    const encoder = new TextEncoder();
    const ops = {
      async list({ path }) {
        let out = "";
        const walk = async (handle, prefix) => {
          const entries = [];
          const subfolders = [];
          for await (const [name, child] of handle.entries()) {
            if (child.kind === "file") entries.push([`${prefix}/${name}`, child]);
            else subfolders.push(walk(child, `${prefix}/${name}`));
          }
          const lines = await Promise.all(
            entries.map(async ([childPath, child]) => {
              const file = await child.getFile();
              return `${childPath}\t${file.size}\t${file.lastModified}\n`;
            }),
          );
          out += lines.join("");
          await Promise.all(subfolders);
        };
        let handle = await navigator.storage.getDirectory();
        for (const part of path.split("/")) handle = await handle.getDirectoryHandle(part);
        await walk(handle, path);
        return out;
      },
      readText: async ({ path }) => new TextDecoder().decode(await readAll(path)),
      readBytes: ({ path }) => readAll(path),
      write: ({ path, data, sync }) =>
        writeAll(path, typeof data === "string" ? encoder.encode(data) : new Uint8Array(data), sync),
      async rename({ from, to }) {
        const [parent, name] = split(to);
        await (await fileHandle(from, false)).move(await folder(parent, true), name);
      },
      async remove({ path }) {
        const [parent, name] = split(path);
        await (await folder(parent, false)).removeEntry(name);
      },
      async removeDir({ path }) {
        const [parent, name] = split(path);
        folders.clear();
        await (await folder(parent, false)).removeEntry(name, { recursive: true });
      },
      mkdir: async ({ path }) => void (await folder(path, true)),
      /** Writes the listing dataset, with the page's rules for paths and contents. */
      async dataset({ root, count }) {
        const start = performance.now();
        for (let index = 0; index < count; index++) {
          await writeAll(datasetPath(root, count, index), encoder.encode(datasetContents(index)), false);
        }
        return performance.now() - start;
      },
      features: () => ({
        createSyncAccessHandle: typeof FileSystemFileHandle.prototype.createSyncAccessHandle === "function",
        move: typeof FileSystemFileHandle.prototype.move === "function",
      }),
    };
    self.onmessage = async (event) => {
      const { id, op, args } = event.data;
      try {
        const result = await ops[op](args);
        postMessage({ id, ok: true, result }, result instanceof Uint8Array ? [result.buffer] : []);
      } catch (error) {
        postMessage({ id, ok: false, name: error?.name, error: String(error?.stack ?? error) });
      }
    };
  }

  let worker = null;
  function workerCall(op, args = {}) {
    if (!worker) {
      const source =
        `const datasetContents = ${datasetContents.toString()};\n` +
        `const datasetPath = ${datasetPath.toString()};\n(${workerMain.toString()})();`;
      const url = URL.createObjectURL(new Blob([source], { type: "text/javascript" }));
      const instance = new Worker(url);
      const pending = new Map();
      let next = 1;
      instance.onmessage = (event) => {
        const { id, ok, result, error, name } = event.data;
        const request = pending.get(id);
        pending.delete(id);
        if (ok) request.resolve(result);
        else request.reject(Object.assign(new Error(error), { name: name ?? "Error" }));
      };
      instance.onerror = (event) => {
        for (const request of pending.values()) request.reject(new Error(`worker error: ${event.message}`));
        pending.clear();
      };
      worker = {
        call: (name, values) =>
          new Promise((resolve, reject) => {
            const id = next++;
            pending.set(id, { resolve, reject });
            instance.postMessage({ id, op: name, args: values });
          }),
      };
    }
    return worker.call(op, args);
  }

  function makeB2() {
    return {
      name: "B2",
      notes: {},
      list: async (path) => parseList(await workerCall("list", { path })),
      readText: (path) => workerCall("readText", { path }),
      readBytes: (path) => workerCall("readBytes", { path }),
      // The page keeps its copy: the worker gets a clone.
      writeText: (path, text, options = {}) => workerCall("write", { path, data: text, sync: !!options.sync }),
      writeBytes: (path, bytes, options = {}) => workerCall("write", { path, data: bytes, sync: !!options.sync }),
      rename: (from, to) => workerCall("rename", { from, to }),
      remove: (path) => workerCall("remove", { path }),
      removeDir: (path) => workerCall("removeDir", { path }),
      mkdir: (path) => workerCall("mkdir", { path }),
    };
  }

  // The ways

  let info = null;
  const backends = new Map();
  async function backend(way) {
    if (backends.has(way)) return backends.get(way);
    let made;
    if (way === "A1") made = makeA1();
    else if (way === "A2") made = await makeA2();
    else if (way === "A3") made = makeA3();
    else if (way === "A3m") made = makeA3m(!!info?.arrayBufferMessages);
    else if (way === "B1") made = makeB1();
    else if (way === "B2") made = makeB2();
    else throw new Error(`No way ${way}`);
    if (way.startsWith("B")) await probeMove(made);
    backends.set(way, made);
    return made;
  }

  /** Whether the private file system lets the page move a file, and over another one (WebView 124 refuses every move). */
  async function probeMove(b) {
    // At the top, not in bench: the durability checks make this backend after the cleanup.
    const folder = `probe-${b.name}`;
    await b.mkdir(folder);
    await b.writeText(`${folder}/a`, "a");
    await b.writeText(`${folder}/c`, "c");
    const why = (error) => `refused (${error?.name}: ${String(error?.message ?? error).split("\n")[0]})`;
    try {
      await b.rename(`${folder}/a`, `${folder}/b`);
      b.notes.moveNew = "allowed";
      try {
        await b.rename(`${folder}/b`, `${folder}/c`);
        b.notes.moveOver = (await b.readText(`${folder}/c`)) === "a" ? "replaces the file" : "kept the old contents";
      } catch (error) {
        b.notes.moveOver = why(error);
      }
    } catch (error) {
      b.noMove = true;
      b.notes.moveNew = why(error);
      b.notes.saves = "written in place (no temporary file, no rename)";
    }
    await b.removeDir(folder);
  }
  const forgetFolders = () => backends.get("B1")?.forget();

  /** The store's save: a temporary file, on disk where the way can promise it, renamed over the old file. */
  async function save(b, path, text) {
    const temporary = `${path}.tmp`;
    const start = now();
    if (b.noMove) {
      // No move() in this web view: the file is written in place.
      await b.writeText(path, text, { sync: true });
      const total = now() - start;
      return { write: total, rename: 0, total, inPlace: true };
    }
    await b.writeText(temporary, text, { sync: true });
    const written = now();
    try {
      await b.rename(temporary, path, { sync: true });
    } catch (error) {
      // A way that cannot rename over a file: remove the old one first (not atomic).
      b.notes.renameOverFile = `refused (${String(error?.message ?? error)}); removed the old file first`;
      await b.remove(path);
      await b.rename(temporary, path, { sync: true });
    }
    const renamed = now();
    return { write: written - start, rename: renamed - written, total: renamed - start };
  }

  async function missing(b, path) {
    try {
      await b.readText(path);
      return false;
    } catch {
      return true;
    }
  }

  /** Runs a test and returns its samples, or the error that stopped it. */
  async function guarded(way, test, body) {
    const started = now();
    const samples = {};
    const add = (name, value) => (samples[name] ??= []).push(Math.round(value * 100) / 100);
    let b = null;
    try {
      b = await backend(way);
      const extra = await body(b, add);
      return { way, test, samples, ...extra, notes: { ...b.notes }, seconds: Math.round(now() - started) / 1000 };
    } catch (error) {
      return {
        way,
        test,
        samples,
        error: String(error?.stack ?? error),
        notes: { ...b?.notes },
        seconds: Math.round(now() - started) / 1000,
      };
    }
  }

  /** Watches the page's frames: the longest gap between requestAnimationFrame callbacks, and long tasks. */
  function watchFrames() {
    let last = now();
    let gap = 0;
    let longest = 0;
    let running = true;
    const observer =
      typeof PerformanceObserver === "function" && PerformanceObserver.supportedEntryTypes?.includes("longtask")
        ? new PerformanceObserver((list) => {
            for (const entry of list.getEntries()) longest = Math.max(longest, entry.duration);
          })
        : null;
    observer?.observe({ type: "longtask" });
    const tick = () => {
      if (!running) return;
      const time = now();
      gap = Math.max(gap, time - last);
      last = time;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    return {
      reset() {
        gap = 0;
        longest = 0;
      },
      stop() {
        running = false;
        observer?.disconnect();
        return { gap: Math.max(gap, now() - last), longTask: longest };
      },
    };
  }
  const frames = (count) =>
    new Promise((resolve) => {
      const step = () => (--count <= 0 ? resolve(undefined) : requestAnimationFrame(step));
      requestAnimationFrame(step);
    });

  async function underWatch(run) {
    const watch = watchFrames();
    await frames(5);
    watch.reset();
    const start = now();
    await run();
    const took = now() - start;
    await frames(2);
    return { ...watch.stop(), took };
  }

  let cachedText = { size: 0, text: "" };
  const textOf = (size) => {
    if (cachedText.size !== size) cachedText = { size, text: makeJson(size, size) };
    return cachedText.text;
  };

  globalThis.storageMeasure = {
    async init() {
      try {
        info = await files("info");
      } catch (error) {
        info = { error: String(error) };
      }
      let workerFeatures = null;
      try {
        workerFeatures = await withTimeout(workerCall("features"), "worker", 20_000);
      } catch (error) {
        workerFeatures = { error: String(error) };
      }
      return {
        userAgent: navigator.userAgent,
        origin: location.origin,
        secureContext: isSecureContext,
        plugins: {
          Filesystem: !!cap()?.isPluginAvailable?.("Filesystem"),
          Files: !!cap()?.isPluginAvailable?.("Files"),
        },
        channel: typeof (/** @type {any} */ (window).marinaraFiles),
        page: {
          getDirectory: typeof navigator.storage?.getDirectory === "function",
          createWritable: typeof globalThis.FileSystemFileHandle?.prototype.createWritable === "function",
          move: typeof globalThis.FileSystemFileHandle?.prototype.move === "function",
          base64Native: typeof (/** @type {any} */ (Uint8Array).fromBase64) === "function",
        },
        worker: workerFeatures,
        info,
      };
    },

    /** Storage facts the page can ask for. */
    async storageFacts() {
      const persistedBefore = await navigator.storage.persisted();
      const estimate = await navigator.storage.estimate();
      let persist;
      try {
        persist = await navigator.storage.persist();
      } catch (error) {
        persist = String(error);
      }
      const persistedAfter = await navigator.storage.persisted();
      return { persistedBefore, persist, persistedAfter, estimate };
    },

    /** The listing dataset in the private file system, written by the worker. */
    async opfsDataset({ root, count }) {
      const ms = await withTimeout(workerCall("dataset", { root, count }), "the dataset", 1_800_000);
      return { ms: Math.round(ms) };
    },
    /** The same dataset in the app's folder through FilesPlugin, when run.mjs cannot unpack it there. */
    async filesDataset({ root, count }) {
      const start = now();
      for (let index = 0; index < count; index++) {
        await files("write", { path: datasetPath(root, count, index), data: datasetContents(index), encoding: "utf8" });
      }
      return { ms: Math.round(now() - start) };
    },

    listing({ way, root, count, bytes, repeats, warmup = 1 }) {
      return guarded(way, "list", async (b, add) => {
        for (let round = 0; round < warmup + repeats; round++) {
          const start = now();
          const list = await withTimeout(b.list(root), "list", 900_000);
          const took = now() - start;
          const total = list.reduce((sum, entry) => sum + entry.size, 0);
          const badTime = list.find((entry) => !(entry.mtime > 1e12));
          if (list.length !== count || total !== bytes || badTime) {
            throw new Error(
              `listed ${list.length} files of ${total} bytes (expected ${count} of ${bytes})` +
                (badTime ? `, bad time ${JSON.stringify(badTime)}` : ""),
            );
          }
          if (round >= warmup) add("list", took);
        }
        return { count };
      });
    },

    removeDataset({ way, root }) {
      return guarded(way, "removeDataset", async (b, add) => {
        const start = now();
        await withTimeout(b.removeDir(root), "remove", 900_000);
        add("removeDir", now() - start);
        forgetFolders();
      });
    },

    readSave({ way, size, repeats }) {
      return guarded(way, "readSave", async (b, add) => {
        const text = textOf(size);
        const folder = `bench/${way}`;
        const path = `${folder}/text-${size}.json`;
        await b.mkdir(folder);
        await withTimeout(b.writeText(path, text), "first write");
        for (let round = 0; round <= repeats; round++) {
          const start = now();
          const read = await withTimeout(b.readText(path), "read");
          const took = now() - start;
          if (read !== text)
            throw new Error(`read ${read?.length} characters that differ from the ${text.length} written`);
          const parseStart = now();
          const value = JSON.parse(read);
          const parsed = now() - parseStart;
          const stringifyStart = now();
          JSON.stringify(value);
          const stringified = now() - stringifyStart;
          if (round > 0) {
            add("read", took);
            add("parse", parsed);
            add("stringify", stringified);
          }
        }
        for (let round = 0; round <= repeats; round++) {
          const times = await withTimeout(save(b, path, text), "save");
          if ((await withTimeout(b.readText(path), "read back")) !== text) throw new Error("the saved file differs");
          if (round > 0 && times.inPlace) add("saveInPlace", times.total);
          else if (round > 0) {
            add("save", times.total);
            add("saveWrite", times.write);
            add("saveRename", times.rename);
          }
        }
        if (!(await missing(b, `${path}.tmp`))) throw new Error("the temporary file stayed");
        return { bytes: new TextEncoder().encode(text).length };
      });
    },

    startup({ way, repeats, count = 200, size = 4096 }) {
      return guarded(way, "startup", async (b, add) => {
        const folder = `bench/${way}/start`;
        await b.mkdir(folder);
        const texts = Array.from({ length: count }, (_, index) => exactJson(size, index));
        for (let index = 0; index < count; index++) await b.writeText(`${folder}/s-${index}.json`, texts[index]);
        const check = (read) => {
          for (let index = 0; index < count; index++) {
            if (read[index] !== texts[index]) throw new Error(`file ${index} differs`);
          }
        };
        for (let round = 0; round <= repeats; round++) {
          let start = now();
          const one = [];
          for (let index = 0; index < count; index++) one.push(await b.readText(`${folder}/s-${index}.json`));
          const sequential = now() - start;
          check(one);
          start = now();
          const all = await withTimeout(
            Promise.all(texts.map((_, index) => b.readText(`${folder}/s-${index}.json`))),
            "all at once",
          );
          const parallel = now() - start;
          check(all);
          if (round > 0) {
            add("oneByOne", sequential);
            add("allAtOnce", parallel);
          }
        }
        await b.removeDir(folder);
        forgetFolders();
      });
    },

    picture({ way, repeats, size = 5 * 1024 * 1024 }) {
      return guarded(way, "picture", async (b, add) => {
        const folder = `bench/${way}`;
        const path = `${folder}/picture.png`;
        await b.mkdir(folder);
        for (let round = 0; round <= repeats; round++) {
          const bytes = randomBytes(size, 1000 + round);
          let start = now();
          await withTimeout(b.writeBytes(path, bytes, { sync: true }), "write bytes");
          const wrote = now() - start;
          start = now();
          const read = await withTimeout(b.readBytes(path), "read bytes");
          const took = now() - start;
          if (!sameBytes(read, bytes))
            throw new Error(`read ${read.length} bytes that differ from the ${bytes.length} written`);
          if (round > 0) {
            add("writeBytes", wrote);
            add("readBytes", took);
          }
        }
        await b.remove(path);
      });
    },

    renameRemove({ way, repeats }) {
      return guarded(way, "renameRemove", async (b, add) => {
        const folder = `bench/${way}/rr`;
        await b.mkdir(folder);
        const text = exactJson(4096, 7);
        await b.writeText(`${folder}/a.json`, text);
        let from = `${folder}/a.json`;
        let to = `${folder}/b.json`;
        // A way without move() (see probeMove) skips the renames.
        for (let round = 0; round <= (b.noMove ? -1 : repeats); round++) {
          const start = now();
          await b.rename(from, to, { sync: false });
          const took = now() - start;
          if ((await b.readText(to)) !== text || !(await missing(b, from)))
            throw new Error("rename to a new name failed");
          if (round > 0) add("renameNew", took);
          [from, to] = [to, from];
        }
        await b.writeText(`${folder}/c.json`, "old");
        for (let round = 0; round <= (b.noMove ? -1 : repeats); round++) {
          await b.writeText(`${folder}/c.json.tmp`, text);
          const start = now();
          let name = "renameOver";
          try {
            await b.rename(`${folder}/c.json.tmp`, `${folder}/c.json`, { sync: false });
          } catch (error) {
            // A way that refuses: remove the old file, then rename (two steps, not atomic).
            b.notes.renameOverFile = `refused (${String(error?.message ?? error)}); removed the old file first`;
            name = "renameOverAfterRemove";
            await b.remove(`${folder}/c.json`);
            await b.rename(`${folder}/c.json.tmp`, `${folder}/c.json`, { sync: false });
          }
          const took = now() - start;
          if ((await b.readText(`${folder}/c.json`)) !== text) throw new Error("rename over a file failed");
          await b.writeText(`${folder}/c.json`, "old");
          if (round > 0) add(name, took);
        }
        for (let round = 0; round <= repeats; round++) {
          await b.writeText(`${folder}/x.json`, text);
          const start = now();
          await b.remove(`${folder}/x.json`);
          const took = now() - start;
          if (!(await missing(b, `${folder}/x.json`))) throw new Error("remove failed");
          if (round > 0) add("remove", took);
        }
        for (let round = 0; round <= repeats; round++) {
          const many = `${folder}/many`;
          await b.mkdir(many);
          for (let index = 0; index < 500; index++) await b.writeText(`${many}/m-${index}.json`, text);
          const start = now();
          await withTimeout(b.removeDir(many), "remove folder");
          const took = now() - start;
          forgetFolders();
          if (!(await missing(b, `${many}/m-0.json`))) throw new Error("remove folder failed");
          if (round > 0) add("removeFolder500", took);
        }
        await b.removeDir(folder);
        forgetFolders();
      });
    },

    framesDuring({ way, repeats, size = 5 * 1024 * 1024 }) {
      return guarded(way, "frames", async (b, add) => {
        const text = textOf(size);
        const folder = `bench/${way}`;
        const path = `${folder}/frames.json`;
        await b.mkdir(folder);
        await b.writeText(path, text);
        for (let round = 0; round <= repeats; round++) {
          let read;
          const reading = await underWatch(async () => {
            read = await withTimeout(b.readText(path), "read");
          });
          if (read !== text) throw new Error("the read differs");
          const saving = await underWatch(() => withTimeout(save(b, path, text), "save"));
          if (round > 0) {
            add("readGap", reading.gap);
            add("readLongTask", reading.longTask);
            add("saveGap", saving.gap);
            add("saveLongTask", saving.longTask);
          }
        }
        await b.remove(path);
      });
    },

    async idleFrames({ repeats, ms = 2000 }) {
      const samples = { idleGap: [], idleLongTask: [] };
      for (let round = 0; round < repeats; round++) {
        const result = await underWatch(() => sleep(ms));
        samples.idleGap.push(Math.round(result.gap * 100) / 100);
        samples.idleLongTask.push(Math.round(result.longTask * 100) / 100);
      }
      return { way: "-", test: "idle", samples };
    },

    /** A marker in each place, for the durability checks. */
    async writeMarkers(text) {
      await files("write", { path: "durability/marker.txt", data: text, encoding: "utf8", sync: true });
      const b1 = await backend("B1");
      await b1.writeText("durability/marker.txt", text);
      return true;
    },
    async readMarkers() {
      const out = {};
      try {
        out.appFolder = (await files("read", { path: "durability/marker.txt", encoding: "utf8" })).data;
      } catch (error) {
        out.appFolder = null;
        out.appFolderError = String(error?.message ?? error);
      }
      try {
        out.privateFileSystem = await (await backend("B1")).readText("durability/marker.txt");
      } catch (error) {
        out.privateFileSystem = null;
        out.privateFileSystemError = String(error?.message ?? error);
      }
      return out;
    },

    /** Removes everything the run wrote, through the ways themselves, and says what is left. */
    async cleanup() {
      const errors = [];
      for (const path of ["bench", "durability"]) {
        try {
          await files("remove", { path, recursive: true });
        } catch (error) {
          errors.push(`app folder ${path}: ${error}`);
        }
      }
      for (const path of ["bench", "durability", "probe-B1", "probe-B2"]) {
        try {
          const root = await navigator.storage.getDirectory();
          await root.removeEntry(path, { recursive: true });
        } catch (error) {
          if (error?.name !== "NotFoundError") errors.push(`private file system ${path}: ${error}`);
        }
      }
      forgetFolders();
      return { errors, ...(await this.leftovers()) };
    },
    async leftovers() {
      const appFolder = parseList((await files("list", { path: "" })).list).map((entry) => entry.path);
      const privateFileSystem = [];
      const root = await navigator.storage.getDirectory();
      for await (const [name] of root.entries()) privateFileSystem.push(name);
      return { appFolder, privateFileSystem, estimate: await navigator.storage.estimate() };
    },
  };
})();
