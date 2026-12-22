// The phone build's async context (#11270). A web view has no AsyncLocalStorage, so platform-web/async-context.ts keeps
// the values on frames that the bundle's own Promise and timers carry (platform-web/async-frame.ts), and the switch
// (scripts/web-core-switch.mjs) lowers every await to a then() on that Promise. One battery of scenarios
// (fixtures/async-context-battery.ts) runs on Node's AsyncLocalStorage and, bundled through the switch, on the stand-in,
// and what every step read must match, apart from the differences pinned here. Two real users run the same way
// (fixtures/async-context-call-sites.ts): the table store's transaction, whose rollback must undo its own writes and
// never another call path's, and base-provider.ts's request timeout. The same bundles built with native awaits, with
// the page's Promise, or with a stand-in that keeps its value in one variable must fail, which shows the cases can tell.
// The platform modules these files reach without a web version (the writer lease, runtime settings, the HTTP client)
// stay Node's own: the bundle imports them from their files.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, posix } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { isDeepStrictEqual } from "node:util";
import ts from "typescript";
import { bundleWithSwitch, carryPromiseCalls } from "../../web-core-switch.mjs";
import { runNamedCases } from "../fixtures/named-cases.ts";
import { makeTempStore } from "../fixtures/temp-store.ts";

const store = makeTempStore("web-core-async-context");
// The bundles are imported from files, so a failure names a file and not megabytes of data: URL. The first build
// makes their folder, inside the try below, so the finally removes it whatever fails.
let bundles: string | undefined;
let bundleCount = 0;
process.env.LOG_LEVEL = "silent";
const root = fileURLToPath(new URL("../../../", import.meta.url));
const { z } = await import(pathToFileURL(join(root, "packages/server/node_modules/zod/index.js")).href);
const computer = {
  battery: await import("../fixtures/async-context-battery.ts"),
  callSites: await import("../fixtures/async-context-call-sites.ts"),
};

type Hooks = {
  initialOptions: { supported?: Record<string, boolean> };
  onResolve: (options: object, run: () => object) => void;
  onLoad: (options: object, run: (args: { path: string }) => object | undefined) => void;
};
type Plugin = { name: string; setup: (build: Hooks) => void };
type Phone = typeof computer & { z: typeof z; nativeAsync: number };

/** The async functions, awaits and for await loops left in `text` for the engine to run. */
function countNativeAsync(text: string) {
  const source = ts.createSourceFile("bundle.js", text, ts.ScriptTarget.Latest, false, ts.ScriptKind.JS);
  let count = 0;
  const visit = (node: ts.Node) => {
    if (
      ts.isAwaitExpression(node) ||
      (ts.isForOfStatement(node) && node.awaitModifier) ||
      (ts.canHaveModifiers(node) && ts.getModifiers(node)?.some((m) => m.kind === ts.SyntaxKind.AsyncKeyword))
    ) {
      count += 1;
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return count;
}

// Each breaks one part, to show the cases fail without it.
const BREAKS: Record<string, Plugin> = {
  // Native awaits: the engine resumes an async function without a then() that the stand-in sees.
  nativeAwaits: {
    name: "native-awaits",
    setup(build) {
      const native = { "async-await": true, "async-generator": true, "for-await": true };
      build.initialOptions.supported = { ...build.initialOptions.supported, ...native };
    },
  },
  // The page's Promise: async-frame.ts never makes its Promise the bundle's own.
  // regression-layout: source-path this break bundles async-frame.ts without the call that hooks its Promise up.
  pagePromise: {
    name: "page-promise",
    setup(build) {
      build.onLoad({ filter: /platform-web[\\/]async-frame\.ts$/ }, ({ path }) => {
        const text = readFileSync(path, "utf8");
        const hookup = /^if \(typeof __webCoreAsyncContext === "function"\) \{$[^}]*^\}$/mu;
        assert.match(text, hookup);
        return { contents: text.replace(hookup, ""), loader: "ts" };
      });
    },
  },
  // A stand-in without frames: one variable holds the value from run() until the promise run() returns settles, so
  // every call path that runs meanwhile reads it.
  oneVariable: {
    name: "one-variable",
    setup(build) {
      build.onLoad({ filter: /platform-web[\\/]async-context\.ts$/ }, () => ({
        loader: "js",
        contents: `
          let current = new Map();
          export function createAsyncContext() {
            const key = {};
            const enter = (next, fn) => {
              const previous = current;
              current = next;
              let result;
              try {
                result = fn();
              } catch (error) {
                current = previous;
                throw error;
              }
              if (result && typeof result.then === "function") {
                result.then(() => (current = previous), () => (current = previous));
              } else current = previous;
              return result;
            };
            return {
              getStore: () => current.get(key),
              run: (store, fn) => enter(new Map(current).set(key, store), fn),
              exit: (fn) => {
                const next = new Map(current);
                next.delete(key);
                return enter(next, fn);
              },
            };
          }`,
      }));
    },
  },
};
/** The two fixtures and zod bundled for a phone through the switch, and imported here. */
async function buildForPhone(broken?: Plugin): Promise<Phone> {
  // The phone's settings, handed over before the core loads as the app does. The store here keeps no files.
  const settings = { DATA_DIR: "/data", LOG_LEVEL: "silent" };
  const phoneEnv: Plugin = {
    name: "phone-env",
    setup(build) {
      build.onResolve({ filter: /^phone-env$/ }, () => ({ path: "phone-env", namespace: "phone-env" }));
      // The settings go over the way a phone hands them (platform-web/host-settings.ts), before the core loads.
      build.onLoad({ filter: /.*/, namespace: "phone-env" }, () => ({
        contents: [
          'import { provideHostSettings } from "./platform-web/host-settings.ts";',
          `provideHostSettings(${JSON.stringify(settings)});`,
        ].join("\n"),
        loader: "js",
        resolveDir: join(root, "packages/server/src"),
      }));
    },
  };
  const entry = [
    'import "phone-env";',
    'export { z } from "zod";',
    'export * as battery from "../../../scripts/regressions/fixtures/async-context-battery.ts";',
    'export * as callSites from "../../../scripts/regressions/fixtures/async-context-call-sites.ts";',
  ];
  const { result } = await bundleWithSwitch(
    {
      stdin: {
        contents: entry.join("\n"),
        resolveDir: join(root, "packages/server/src"),
        sourcefile: "phone.ts",
        loader: "ts",
      },
      bundle: true,
      write: false,
      format: "esm",
      platform: "browser",
      logLevel: "silent",
      plugins: [phoneEnv, ...(broken ? [broken] : [])],
    },
    { root, mode: "probe" },
  );
  const text = result.outputFiles[0]!.text;
  const linked = text.replace(/"platform:([^"]+)"/gu, (_whole, module: string) =>
    JSON.stringify(pathToFileURL(posix.join(root.split("\\").join("/"), module)).href),
  );
  bundles ??= mkdtempSync(join(tmpdir(), "marinara-web-core-async-context-bundles-"));
  const file = join(bundles, `phone-${(bundleCount += 1)}.mjs`);
  writeFileSync(file, linked);
  const module = await import(pathToFileURL(file).href);
  return { ...module, nativeAsync: countNativeAsync(text) };
}

type Results = Record<string, Record<string, unknown[]> | { failed: string }>;
const OUTSIDE = "outside every run, once the case is done";

/** The cases whose reads differ, each shown with both sides. */
function differences(phone: Results, node: Results) {
  return Object.keys(node)
    .filter((name) => !isDeepStrictEqual(phone[name], node[name]))
    .map((name) => ({ name, node: node[name], phone: phone[name] }));
}

// Where the stand-in reads nothing and Node reads the value: callbacks the browser calls itself, and a then() that is
// not called on a member. None reads another call path's value.
const PINNED: Record<string, { node: Record<string, unknown[]>; phone: Record<string, unknown[]> }> = {
  "a then() taken off a platform promise and called": {
    node: { "then() taken off a platform promise": ["taken"], [OUTSIDE]: [undefined] },
    phone: { "then() taken off a platform promise": [undefined], [OUTSIDE]: [undefined] },
  },
  "AbortSignal.timeout's abort": {
    node: { "AbortSignal.timeout's listener": ["timeout's run"], [OUTSIDE]: [undefined] },
    phone: { "AbortSignal.timeout's listener": [undefined], [OUTSIDE]: [undefined] },
  },
  "a ReadableStream's pull, made in run and read outside": {
    node: {
      "pull once start() is done": ["the stream's run"],
      "after the read": [undefined],
      "pull that a read() calls": ["the reader's run"],
      [OUTSIDE]: [undefined],
    },
    phone: {
      "pull once start() is done": [undefined],
      "after the read": [undefined],
      "pull that a read() calls": ["the reader's run"],
      [OUTSIDE]: [undefined],
    },
  },
};

const TRANSACTION_ON_NODE = {
  transactionEnd: "rolled back",
  writerEnd: "written",
  committedRead: ["seed:seed"],
  insideTransaction: [
    "also from the transaction:also from the transaction",
    "from the transaction:from the transaction",
    "seed:renamed by the transaction",
  ],
  after: ["from another path:from another path", "seed:seed"],
};
const REQUESTS_ON_NODE = {
  talked: "answered",
  stayedSilent: "TimeoutError: LLM request timed out after 40 ms without provider activity.",
  ended: ["silent", "talking"],
};

try {
  const [phone, nativeAwaits, pagePromise, oneVariable] = await Promise.all([
    buildForPhone(),
    buildForPhone(BREAKS.nativeAwaits),
    buildForPhone(BREAKS.pagePromise),
    buildForPhone(BREAKS.oneVariable),
  ]);
  const node: Results = await computer.battery.runBattery(z);
  const onPhone: Results = await phone.battery.runBattery(phone.z);

  await runNamedCases([
    {
      name: "the battery completes on Node, and no value is read outside run once a case is done",
      run: () => {
        for (const [name, steps] of Object.entries(node)) {
          assert.equal("failed" in steps, false, `${name}: ${JSON.stringify(steps)}`);
          assert.deepEqual((steps as Record<string, unknown[]>)[OUTSIDE], [undefined], name);
        }
        const interleaved = node["two interleaved runs that make many awaits and timer hops"]!;
        assert.deepEqual(interleaved, {
          "what path A read": [["path A"]],
          "what path B read": [["path B"]],
          [OUTSIDE]: [undefined],
        });
        const nested = node["nested run and exit"] as Record<string, unknown[]>;
        assert.deepEqual(nested["exit hides its own context only"], [[undefined, "other"]]);
        assert.deepEqual(nested["a timer set in exit"], [undefined]);
        assert.deepEqual(node["a timeout refreshed by other runs, while it waits and once it ran"], {
          "the timeout, time 1": ["the setter's run"],
          "the timeout, time 2": ["the setter's run"],
          "the timeout, time 3": ["a run once it ran"],
          "the timeout, time 4": [undefined],
          [OUTSIDE]: [undefined],
        });
      },
    },
    {
      name: "the phone bundle leaves no async function, await or for await to the engine, packages included",
      run: () => {
        assert.equal(phone.nativeAsync, 0);
        assert.ok(nativeAwaits.nativeAsync > 0);
      },
    },
    {
      name: "the switch carries a then(), catch() or finally() written with a comment before its name or with an escape",
      run: () => {
        const spellings = [
          "p./* a comment */then(f);",
          "p. // a comment\n  catch(f);",
          "p. // a comment that ends with a lone CR\r  then(f);",
          "p. // a comment that ends with a line separator\u2028finally(f);",
          "p.\\u0074hen(f);",
          "p.fin\\u0061lly(f);",
          'p[/* a comment */ "then"](f);',
          'p["\\x74hen"](f);',
          'p["t\\hen"](f);',
          'p[/* a comment */ "the\\\nn"](f);',
          'p["then" /* a comment */](f);',
        ];
        for (const text of spellings) {
          assert.match(carryPromiseCalls(text, "spelling.js"), /^__webCorePromiseOf\(p\)/u, JSON.stringify(text));
        }
        // The look before the parse takes linear time: this took seconds when it scanned the comment from every ".".
        const overlapping = `/*${"./*".repeat(32_000)}*/`;
        const started = performance.now();
        assert.equal(carryPromiseCalls(overlapping, "overlapping.js"), overlapping);
        assert.ok(performance.now() - started < 500, `${Math.round(performance.now() - started)} ms`);
      },
    },
    {
      name: "every step of the battery reads on the phone what it reads on Node, but for the pinned differences",
      run: () => {
        const found = differences(onPhone, node);
        assert.deepEqual(
          found.map((difference) => difference.name),
          Object.keys(PINNED),
          JSON.stringify(
            found.filter((difference) => !(difference.name in PINNED)),
            null,
            1,
          ),
        );
      },
    },
    {
      name: "the pinned differences: the stand-in reads nothing where Node reads the value, never another run's",
      run: () => {
        for (const [name, expected] of Object.entries(PINNED)) {
          assert.deepEqual(node[name], expected.node, `${name} on Node`);
          assert.deepEqual(onPhone[name], expected.phone, `${name} on the phone`);
        }
      },
    },
    {
      name: "db/file-table-store.ts: a rollback on the phone undoes the transaction's writes and keeps another path's",
      run: async () => {
        assert.deepEqual(await computer.callSites.transactionWithAnotherWriter(), TRANSACTION_ON_NODE);
        assert.deepEqual(await phone.callSites.transactionWithAnotherWriter(), TRANSACTION_ON_NODE);
      },
    },
    {
      name: "services/llm/base-provider.ts: each request's timeout hears its own provider activity on the phone",
      run: async () => {
        assert.deepEqual(await computer.callSites.twoRequestTimeouts(), REQUESTS_ON_NODE);
        assert.deepEqual(await phone.callSites.twoRequestTimeouts(), REQUESTS_ON_NODE);
      },
    },
    {
      name: "with native awaits the value is lost after an await, the transaction hangs and a busy request times out",
      run: async () => {
        const results: Results = await nativeAwaits.battery.runBattery(nativeAwaits.z);
        const awaits = results["await of a promise, of a plain value and of a thenable"] as Record<string, unknown[]>;
        assert.deepEqual(awaits["after a promise"], [undefined]);
        assert.ok(differences(results, node).length > Object.keys(PINNED).length);
        const transaction = await nativeAwaits.callSites.transactionWithAnotherWriter();
        assert.equal(transaction.transactionEnd, "timed out");
        assert.deepEqual(transaction.after, ["seed:seed"]);
        const requests = await nativeAwaits.callSites.twoRequestTimeouts();
        assert.match(String(requests.talked), /^TimeoutError: LLM request timed out after 100 ms/u);
      },
    },
    {
      name: "with the page's Promise the value is lost after an await, and the transaction hangs",
      run: async () => {
        const results: Results = await pagePromise.battery.runBattery(pagePromise.z);
        const awaits = results["await of a promise, of a plain value and of a thenable"] as Record<string, unknown[]>;
        assert.deepEqual(awaits["after a promise"], [undefined]);
        assert.ok(differences(results, node).length > Object.keys(PINNED).length);
        const transaction = await pagePromise.callSites.transactionWithAnotherWriter();
        assert.equal(transaction.transactionEnd, "timed out");
      },
    },
    {
      name: "with the value in one variable, runs read each other's value and the rollback undoes another path's write",
      run: async () => {
        const results: Results = await oneVariable.battery.runBattery(oneVariable.z);
        const interleaved = results["two interleaved runs that make many awaits and timer hops"] as Record<
          string,
          unknown[]
        >;
        assert.notDeepEqual(interleaved["what path A read"], [["path A"]]);
        const transaction = await oneVariable.callSites.transactionWithAnotherWriter();
        assert.deepEqual(transaction.after, ["seed:seed"]);
        assert.notDeepEqual(transaction.committedRead, TRANSACTION_ON_NODE.committedRead);
      },
    },
  ]);
} finally {
  if (bundles) rmSync(bundles, { recursive: true, force: true });
  await store.remove();
}
