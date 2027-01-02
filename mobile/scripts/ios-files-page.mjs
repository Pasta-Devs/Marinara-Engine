// @ts-check
// The page's half of the check of the Engine's files on the iPhone (ios-device-files.mjs, which describes it): the
// embedder of the core's page during the check. It opens the app's files as the app's own embedder will and keeps them
// in one global, qc, whose functions that script calls through the app's test driver. Every time is in milliseconds and
// counts the waits for the app alone, not the page making or checking bytes.

import { openAppFiles } from "../core/ios-files.mjs";
import { takeApp, takeSecretsKey } from "../core/ios-app.mjs";
import * as contract from "./device-files-cases.mjs";

export const TOTAL = 200 * 2 ** 20;
const BLOCK = contract.pattern(65536, 21);

/**
 * Fills `bytes` with what the 200 MiB file holds from `position`: one 64 KiB block again and again, each copy starting
 * with its number, so a part in the wrong place shows. `position` and the length are multiples of 64 KiB.
 * @param {Uint8Array} bytes @param {number} position
 */
export function fillParts(bytes, position) {
  for (let at = 0; at < bytes.length; at += BLOCK.length) {
    bytes.set(BLOCK, at);
    new DataView(bytes.buffer, bytes.byteOffset + at).setUint32(0, (position + at) / BLOCK.length);
  }
  return bytes;
}

/** @param {() => Promise<unknown>} call */
async function time(call) {
  const start = performance.now();
  await call();
  return performance.now() - start;
}

/** What a call answers: "done", or the code it failed with. @param {Promise<unknown>} call */
const codeOf = (call) =>
  call.then(
    () => "done",
    (error) => error.code ?? String(error),
  );

/** @param {Uint8Array} bytes @param {Uint8Array} want */
const same = (bytes, want) => bytes.length === want.length && want.every((byte, index) => bytes[index] === byte);

/** Asks the script for something only it can do (break the app's writes), and waits until it has. */
const asks = { waiting: /** @type {string | null} */ (null), done: () => {} };
/** @param {string} what */
const ask = (what) =>
  new Promise((resolve) => {
    asks.waiting = what;
    asks.done = () => resolve(undefined);
  });

function check() {
  const page = /** @type {any} */ (globalThis);
  const key = page.marinaraCoreKey;
  const callApp = takeApp();
  const secretsKey = takeSecretsKey();
  const files = openAppFiles(callApp);
  const snapshot = async () => [...(await files.list())].map((entry) => [entry.path, entry.folder, entry.size]).sort();

  page.qc = {
    /** The key, which only this check keeps: to show that it helps nobody outside this web view. */
    key,
    files,
    snapshot,
    asked: () => asks.waiting,
    answered() {
      asks.waiting = null;
      asks.done();
    },

    /** @param {string} root */
    async cases(root) {
      /** @type {string[]} */
      const lines = [];
      const result = await contract.runCases(files, {
        root,
        breakWrites: async () => {
          await ask("breakWrites");
          return async () => void (await ask("restoreWrites"));
        },
        log: (line) => lines.push(line),
      });
      return { ...result, lines };
    },

    /** A write and a read of a whole file, `rounds` times. @param {number} size @param {number} rounds */
    async whole(size, rounds) {
      const bytes = contract.pattern(size, 5);
      const write = [];
      const read = [];
      for (let round = 0; round < rounds; round++) {
        write.push(await time(() => files.write("timing.bin", bytes)));
        let back = new Uint8Array(0);
        read.push(await time(async () => void (back = /** @type {any} */ (await files.read("timing.bin")))));
        if (back.length !== size) throw new Error(`the read is ${back.length} bytes`);
      }
      await files.remove("timing.bin");
      return { write, read };
    },

    /** @param {number} rounds */
    async listing(rounds) {
      const times = [];
      let count = 0;
      for (let round = 0; round < rounds; round++) {
        times.push(
          await time(async () => void (count = [...(await files.list())].filter((entry) => !entry.folder).length)),
        );
      }
      return { times, count };
    },

    /** 200 MiB written part by part to a new file, then synced. @param {string} path @param {number} size */
    async writeParts(path, size) {
      await files.remove(path).catch(() => {});
      const part = new Uint8Array(size);
      let ms = 0;
      for (let at = 0; at < TOTAL; at += size) {
        fillParts(part, at);
        ms += await time(() => files.writePart(path, at, part));
      }
      return ms + (await time(() => files.sync(path)));
    },

    /** 200 MiB read part by part, each part checked. @param {string} path @param {number} size */
    async readParts(path, size) {
      const want = new Uint8Array(size);
      let ms = 0;
      for (let at = 0; at < TOTAL; at += size) {
        let bytes = new Uint8Array(0);
        ms += await time(async () => void (bytes = /** @type {any} */ (await files.readPart(path, at, size))));
        if (!same(bytes, fillParts(want, at))) throw new Error(`the part at ${at} is not what was written`);
      }
      return ms;
    },

    /** @param {string} from @param {string} to */
    copy: (from, to) => time(() => files.copy(from, to)),

    /** One of these functions again and again for some seconds, for the memory samples. @param {number} seconds @param {string} name @param {unknown[]} args */
    async repeat(seconds, name, ...args) {
      const end = performance.now() + seconds * 1000;
      let rounds = 0;
      for (; performance.now() < end; rounds++) await page.qc[name](...args);
      return rounds;
    },

    /** Every call with each of `paths`, at both ends of a rename and a copy. @param {string[]} paths */
    async refusals(paths) {
      const escaped = new TextEncoder().encode("escaped");
      const answers = [];
      for (const path of paths) {
        const calls = {
          read: () => files.read(path),
          readPart: () => files.readPart(path, 0, 10),
          write: () => files.write(path, escaped),
          writePart: () => files.writePart(path, 0, escaped),
          setSize: () => files.setSize(path, 0),
          sync: () => files.sync(path),
          remove: () => files.remove(path),
          makeFolder: () => files.makeFolder(path),
          renameFrom: () => files.rename(path, "qc-moved"),
          renameTo: () => files.rename("qc-inside.txt", path),
          copyFrom: () => files.copy(path, "qc-copied"),
          copyTo: () => files.copy("qc-inside.txt", path),
        };
        for (const [call, run] of Object.entries(calls)) answers.push({ path, call, code: await codeOf(run()) });
      }
      return answers;
    },

    /** Calls the page's own half would not send, straight to the app: each address and what it answers. @param {string[]} addresses */
    async raw(addresses) {
      const answers = [];
      for (const address of addresses) {
        const answer = await callApp(address, { body: new Uint8Array([120]) });
        answers.push(answer.status === 400 ? (await answer.json()).error : `status ${answer.status}`);
      }
      return answers;
    },

    /** Calls that change a file while the app's sync of a folder fails, and what is there afterwards. */
    async withoutFolderSync() {
      const codes = {
        "write over a file": await codeOf(files.write("sync/old", contract.pattern(300_000, 2))),
        "write of a new file": await codeOf(files.write("sync/new", contract.pattern(10, 2))),
        "copy over a file": await codeOf(files.copy("sync/other", "sync/old")),
        "copy to a new file": await codeOf(files.copy("sync/other", "sync/copied")),
        "remove of a file": await codeOf(files.remove("sync/other")),
        "remove of a folder": await codeOf(files.remove("sync/folder")),
      };
      return { codes, kept: same(await files.read("sync/old"), contract.pattern(200_000, 1)), left: await snapshot() };
    },

    /**
     * Writes versions of a 20 MiB file, one after another, until the app is stopped. Every byte of a version is its
     * number, from 1 to 255 and round again. After a minute without a stop, answers how many it wrote.
     */
    async stream() {
      const end = performance.now() + 60_000;
      let written = 0;
      for (; performance.now() < end; written++) {
        await files.write("crash/big.bin", new Uint8Array(20 * 2 ** 20).fill((written % 255) + 1));
      }
      return `${written} versions written`;
    },

    /** Which version the 20 MiB file holds, whole: 0 for the old one (`seed`), null for none of them. @param {number} seed */
    async version(seed) {
      const bytes = await files.read("crash/big.bin");
      if (same(bytes, contract.pattern(20 * 2 ** 20, seed))) return 0;
      return bytes.length === 20 * 2 ** 20 && bytes[0] > 0 && bytes.every((byte) => byte === bytes[0])
        ? bytes[0]
        : null;
    },

    /**
     * Starts the core as the app will, in its worker, with these files and the bundle the script put beside it, and
     * returns the page's line once the core is up or has stopped.
     */
    async startCore() {
      const { startCorePage } = await import("../core/core-page.mjs");
      const relay = new MessageChannel();
      startCorePage(relay.port1, { settings: {}, http: /** @type {any} */ ({}), files, secretsKey });
      const line = /** @type {HTMLElement} */ (document.getElementById("state"));
      const end = performance.now() + 30_000;
      while (line.textContent?.includes("starting") && performance.now() < end) {
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
      return line.textContent;
    },

    /** Ways a page can try to leave its address. @param {string} elsewhere */
    async leave(elsewhere) {
      window.open(elsewhere);
      const link = document.createElement("a");
      const form = document.createElement("form");
      document.body.append(link, form);
      const paused = () => new Promise((resolve) => setTimeout(resolve, 300));
      for (const go of [
        () => (location.href = elsewhere),
        () => (location.href = "/core/ios-app.mjs"),
        () => location.reload(),
        () => {
          link.href = elsewhere;
          link.click();
        },
        () => {
          form.action = elsewhere;
          form.method = "post";
          form.submit();
        },
      ]) {
        go();
        await paused();
      }
      return location.href;
    },

    /** A frame of the page's own origin that calls the app, as the page's scripts could make one. */
    async ownFrame() {
      const frame = document.createElement("iframe");
      document.body.append(frame);
      const inside = /** @type {any} */ (frame.contentWindow);
      const base = "marinara-core://app/files/";
      const [list, made, guessed] = await Promise.all([
        inside.fetch(`${base}list`, { method: "POST" }),
        inside.fetch(`${base}makeFolder?path=qc-from-a-frame`, { method: "POST", mode: "no-cors" }),
        inside.fetch(`${base}list`, { method: "POST", headers: { "X-Marinara-Key": "0".repeat(64) } }),
      ]);
      return { key: typeof inside.marinaraCoreKey, answers: [list.status, made.status, guessed.status] };
    },

    /** Loads frames and waits for them. @param {[string, string][]} frames each address with its sandbox attribute, or "" */
    async frames(...frames) {
      const loaded = frames.map(([address, sandbox]) => {
        const frame = document.createElement("iframe");
        if (sandbox) frame.setAttribute("sandbox", sandbox);
        frame.src = address;
        document.body.append(frame);
        return new Promise((resolve) => {
          frame.addEventListener("load", () => resolve("loaded"), { once: true });
          setTimeout(() => resolve("not loaded"), 5000);
        }).then((how) => ({ how, frame }));
      });
      return (await Promise.all(loaded)).map(({ how, frame }) => {
        try {
          const inside = /** @type {any} */ (frame.contentWindow);
          return `${how}, at ${inside.location.href}, key ${typeof inside.marinaraCoreKey}, files ${typeof inside.qc}`;
        } catch (error) {
          return `${how}, ${/** @type {Error} */ (error).name}`;
        }
      });
    },

    /** What a later script of the page finds: the key, and the module's way to the app. */
    again() {
      try {
        takeApp();
        return "taken again";
      } catch {
        return `refused, key ${typeof page.marinaraCoreKey}`;
      }
    },
  };
}

if ("document" in globalThis) check();
