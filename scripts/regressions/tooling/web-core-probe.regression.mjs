// scripts/probe-web-core.mjs (#11270): on a tiny server tree made in a temp folder, each kind of finding is reported,
// with the file it comes from, and imports into platform/ are recorded instead of followed.
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { findEntryPoints, probeWebCore } from "../../probe-web-core.mjs";
import { runNamedCases } from "../fixtures/named-cases.ts";

const SERVER = "packages/server/src/";
const FILES = {
  "routes/index.ts": [
    'import { hashA } from "../services/uses-node.js";',
    'import { readB } from "../services/uses-platform.js";',
    'import { encodeC } from "../services/uses-buffer.js";',
    'import { runLocalModel } from "../services/sidecar/local-model.js";',
    "export const registerRoutes = () => [hashA(), readB(), encodeC(), runLocalModel()];",
  ],
  "services/uses-node.ts": [
    'import { createHash } from "node:crypto";',
    'export const hashA = () => createHash("sha256").update("a").digest("hex");',
  ],
  "services/uses-platform.ts": [
    'import { readTextFile } from "../platform/files.js";',
    'import type { FileInfo } from "../platform/files.js";',
    'export const readB = (info?: FileInfo) => readTextFile(info?.path ?? "b");',
  ],
  "services/uses-buffer.ts": ['export const encodeC = () => Buffer.from("c").toString("base64");'],
  "services/sidecar/local-model.ts": [
    'import { spawn } from "node:child_process";',
    'export const runLocalModel = () => spawn("llama-server");',
  ],
  "services/start-work.ts": [
    "export const loadPlugin = (name: string) => import(`./plugins/${name}.js`);",
    'export const seed = () => loadPlugin("x");',
  ],
  "platform/files.ts": [
    'import { statSync } from "node:fs";',
    "export interface FileInfo { path: string }",
    "export const readTextFile = (path: string) => String(statSync(path).size);",
  ],
  "app.ts": [
    'import Fastify from "fastify";',
    'import { join } from "node:path";',
    'import { seed } from "./services/start-work.js";',
    "export const buildApp = () => [Fastify, join, seed()];",
  ],
};

const root = mkdtempSync(join(tmpdir(), "web-core-probe-"));
try {
  for (const [file, lines] of Object.entries(FILES)) {
    const path = join(root, SERVER, file);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, `${lines.join("\n")}\n`, "utf8");
  }
  const report = await probeWebCore({ root });
  const at = (file) => `${SERVER}${file}`;

  await runNamedCases([
    {
      name: "the entry points are the route table and app.ts's start-up work, not Fastify or its Node imports",
      run: () => {
        const { entries, leftToHost } = findEntryPoints(root);
        assert.deepEqual(entries.map((entry) => entry.module).sort(), [
          at("routes/index.ts"),
          at("services/start-work.ts"),
        ]);
        assert.deepEqual(leftToHost.map((entry) => entry.module).sort(), ["fastify", "node:path"]);
      },
    },
    {
      name: "a core file's Node import is reported with the names it uses and a chain from an entry point",
      run: () => {
        const entry = report.nodeImports.files.find((file) => file.file === at("services/uses-node.ts"));
        assert.ok(entry, "uses-node.ts is reported");
        assert.deepEqual(entry.builtins, ["node:crypto"]);
        assert.deepEqual(entry.names, { "node:crypto": ["createHash"] });
        assert.deepEqual(entry.chain, [at("routes/index.ts"), at("services/uses-node.ts")]);
        assert.deepEqual(report.nodeImports.byBuiltin["node:crypto"].names, ["createHash"]);
      },
    },
    {
      name: "an import into platform/ is recorded with its value names and not followed",
      run: () => {
        const [files] = report.platform.modules;
        assert.equal(report.platform.modules.length, 1);
        assert.equal(files.module, at("platform/files.ts"));
        assert.deepEqual(files.names, ["readTextFile"]);
        assert.deepEqual(files.importers, [at("services/uses-platform.ts")]);
        assert.equal(files.need, "web");
        assert.deepEqual(files.ownNodeImports, ["node:fs"]);
        // platform/files.ts imports node:fs itself, which is the platform's business, not a finding outside it.
        assert.equal(report.nodeImports.byBuiltin["node:fs"], undefined);
        assert.equal(report.totals.firstPartyFiles, 6);
      },
    },
    {
      name: "a Node global is counted for the file that reads it",
      run: () => {
        assert.equal(report.nodeGlobals.counts.Buffer, 1);
        assert.deepEqual(report.nodeGlobals.files, [
          { file: at("services/uses-buffer.ts"), total: 1, counts: { Buffer: 1 }, offCapability: null },
        ]);
      },
    },
    {
      name: "a computed import() and a child process are code the page cannot load",
      run: () => {
        const kinds = report.codeLoading.firstParty.map((use) => `${use.file} ${use.kind}`).sort();
        assert.deepEqual(kinds, [
          `${at("services/sidecar/local-model.ts")} node:child_process`,
          `${at("services/start-work.ts")} computed import()`,
        ]);
      },
    },
    {
      name: "a file in a capability a phone switches off is marked, and the core import into it is a seam",
      run: () => {
        const local = report.nodeImports.files.find((file) => file.file === at("services/sidecar/local-model.ts"));
        assert.equal(local.offCapability, "local-models");
        assert.equal(local.reachedFromCore, false);
        const capability = report.offOnPhone.find((entry) => entry.id === "local-models");
        assert.deepEqual(capability.seams, [
          { from: at("routes/index.ts"), to: at("services/sidecar/local-model.ts") },
        ]);
        assert.equal(capability.filesDropped, 1);
        assert.equal(report.totals.firstPartyFilesWithCapabilitiesOff, 5);
      },
    },
    {
      name: "the bundle is measured",
      run: () => {
        assert.ok(report.bundle.minifiedBytes > 0);
        assert.ok(report.bundle.gzipBytes > 0);
        assert.deepEqual(report.packages, []);
      },
    },
  ]);
} finally {
  rmSync(root, { recursive: true, force: true });
}
