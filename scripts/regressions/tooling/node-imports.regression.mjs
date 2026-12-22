// scripts/check-node-imports.mjs: Node built-ins stay out of the client and shared, and in listed server files only.
import assert from "node:assert/strict";
import { checkNodeImports, nodeImports } from "../../check-node-imports.mjs";
import { runNamedCases } from "../fixtures/named-cases.ts";

const SERVER = "packages/server/src/";
const usesNode = 'import { join } from "node:path";\n';

const cases = [
  {
    name: "every way of importing a Node built-in is found, prefixed or not",
    run: () => {
      for (const [text, expected] of [
        ['import fs from "node:fs";', ["node:fs"]],
        ["import type { Stats } from 'fs';", ["fs"]],
        ['import {\n  readFile, // kept\n  writeFile,\n} from "node:fs/promises";', ["node:fs/promises"]],
        ['import { readFile /* file access */ } from "fs";', ["fs"]],
        ["const quote = /'/; const fs = require('fs');", ["fs"]],
        ['import os = require("os");\nconst zlib = require(`zlib`);', ["os", "zlib"]],
        ['import * as os from "node:os";\nexport { sep } from "path";', ["node:os", "path"]],
        ['import "node:process";', ["node:process"]],
        ['  const { rm } = await import("fs/promises");', ["fs/promises"]],
        ['let child: typeof import("node:child_process");', ["node:child_process"]],
        ['const zlib = require("zlib");', ["zlib"]],
        ['export * from "node:test";', ["node:test"]],
      ]) {
        assert.deepEqual(nodeImports(text), expected, text);
      }
    },
  },

  {
    name: "packages, relative files and plain strings are not Node imports",
    run: () => {
      for (const text of [
        'import { z } from "zod";\nimport { join } from "./path.js";\nexport * from "../fs/index.js";',
        'const { default: sharp } = await import("sharp");\nconst kind = "path" in entry ? "fs" : "url";',
        '// The reply is read from "stream" and saved under "path".\nconst hint = `import fs from "fs"`;',
        'export enum Direction {\n  to,\n  from,\n}\nconst source = "crypto";',
        '// require("node:fs") was here once.\n/* await import("fs") */\nexport const kept = 1;',
        "const hint = 'require(\"zlib\")';\nconst other = \"import('node:os')\";",
        'const pattern = /require("node:fs")/u;',
      ]) {
        assert.deepEqual(nodeImports(text), [], text);
      }
      const jsx = 'export const Hint = () => <p>require("node:fs")</p>;';
      assert.deepEqual(nodeImports(jsx, "packages/client/src/Hint.tsx"), [], jsx);
    },
  },

  {
    name: "the client and shared may not import Node; a server file must be listed and use the prefix",
    run: () => {
      const listed = [`${SERVER}listed.ts`];
      const files = [{ path: listed[0], text: usesNode }];
      assert.deepEqual(checkNodeImports(files, listed), []);

      for (const path of ["packages/client/src/lib/thing.ts", "packages/shared/src/utils/thing.ts"]) {
        const problems = checkNodeImports([...files, { path, text: usesNode }], listed);
        assert.equal(problems.length, 1, path);
        assert.match(problems[0], /thing\.ts: imports node:path\. Client and shared code runs in the browser/u);
      }

      const [unlisted] = checkNodeImports([...files, { path: `${SERVER}new.ts`, text: usesNode }], listed);
      assert.match(unlisted, /new\.ts: imports node:path but is not in scripts\/server-node-imports\.txt/u);

      const [bare] = checkNodeImports([{ path: listed[0], text: 'import { join } from "path";\n' }], listed);
      assert.match(bare, /listed\.ts: write "node:path", with the node: prefix/u);
    },
  },

  {
    name: "only platform/ may import undici, even in a server file listed for Node built-ins",
    run: () => {
      const text = 'import { WebSocket } from "undici";';
      assert.deepEqual(checkNodeImports([{ path: `${SERVER}platform/http-client.ts`, text }], []), []);
      for (const [path, source] of [
        [`${SERVER}services/image/image-generation.ts`, text],
        [`${SERVER}routes/notices.routes.ts`, 'import type { Dispatcher } from "undici";'],
        [`${SERVER}platform-web/http-client.ts`, 'await import("undici");'],
        [`${SERVER}lib/request.ts`, 'require("undici/index.js");'],
        ["packages/client/src/lib/request.ts", text],
        ["packages/shared/src/utils/request.ts", text],
      ]) {
        const problems = checkNodeImports([{ path, text: source }], []);
        assert.equal(problems.length, 1, path);
        assert.match(problems[0], /undici.*packages\/server\/src\/platform\//u);
      }
      const path = SERVER + "listed.ts";
      const [problem] = checkNodeImports([{ path, text: usesNode + text }], [path]);
      assert.match(problem, /undici/u);
    },
  },

  {
    name: "the list stays true: a file that stopped importing Node, or is gone, must leave it, and it stays sorted",
    run: () => {
      const a = `${SERVER}a.ts`;
      const b = `${SERVER}b.ts`;
      const both = [
        { path: a, text: usesNode },
        { path: b, text: usesNode },
      ];
      assert.deepEqual(checkNodeImports(both, [a, b]), []);
      for (const files of [[both[0], { path: b, text: 'import { z } from "zod";\n' }], [both[0]]]) {
        const problems = checkNodeImports(files, [a, b]);
        assert.equal(problems.length, 1);
        assert.match(problems[0], /b\.ts" is gone or no longer imports a Node built-in; remove its line/u);
      }
      assert.match(checkNodeImports(both, [b, a])[0], /keep the lines sorted, one path each/u);
      assert.match(checkNodeImports(both, [a, a, b])[0], /keep the lines sorted, one path each/u);
    },
  },

  {
    name: "platform-web/ is the phone build's: it may name a Node module as a type, never import one to run",
    run: () => {
      const web = (text) => [{ path: `${SERVER}platform-web/node/crypto.ts`, text }];
      for (const text of [
        'import type * as NodeCrypto from "node:crypto";\nexport type Shape = typeof NodeCrypto;\n',
        'import type { BinaryLike } from "node:crypto";\nexport type { Hash } from "node:crypto";\n',
        'export type Path = typeof import("node:path");\n',
      ]) {
        assert.deepEqual(checkNodeImports(web(text), []), [], text);
      }
      for (const [text, imported] of [
        ['import { createHash } from "node:crypto";\n', "node:crypto"],
        ['import { type Hash, createHash } from "node:crypto";\n', "node:crypto"],
        ['export { sep } from "node:path";\n', "node:path"],
        ['const fs = await import("node:fs");\n', "node:fs"],
      ]) {
        const problems = checkNodeImports(web(text), []);
        assert.equal(problems.length, 1, text);
        assert.match(
          problems[0],
          new RegExp(`crypto\\.ts: imports ${imported} at run time\\. platform-web/ is the`, "u"),
        );
      }
      // Listing a platform-web file does not let it import Node: the line is reported as wrong instead.
      const listed = [`${SERVER}platform-web/node/crypto.ts`];
      const problems = checkNodeImports(web('import { createHash } from "node:crypto";\n'), listed);
      assert.equal(problems.length, 2);
      assert.match(problems[1], /crypto\.ts" is gone or no longer imports a Node built-in; remove its line/u);
    },
  },

  {
    name: "only config/runtime-config.ts imports platform/env.ts, which loads .env when it is imported",
    run: () => {
      const env = { path: `${SERVER}platform/env.ts`, text: usesNode };
      const importer = (path, from) => ({ path, text: `import { getEnvFilePath } from "${from}";\n` });
      const allowed = importer(`${SERVER}config/runtime-config.ts`, "../platform/env.js");
      assert.deepEqual(checkNodeImports([env, allowed], [env.path]), []);
      for (const other of [
        importer(`${SERVER}utils/thing.ts`, "../platform/env.js"),
        importer(`${SERVER}platform/other.ts`, "./env"),
        { path: `${SERVER}app.ts`, text: 'export { loadRuntimeEnv } from "./platform/env.ts";\n' },
      ]) {
        const problems = checkNodeImports([env, allowed, other], [env.path]);
        assert.equal(problems.length, 1, other.path);
        assert.match(problems[0], /: imports platform\/env\.ts\. Import the name from config\/runtime-config\.ts/u);
      }
      const unrelated = importer(`${SERVER}utils/thing.ts`, "../platform/env-values.js");
      assert.deepEqual(checkNodeImports([env, allowed, unrelated], [env.path]), []);
      // A type-only import loads nothing: the phone build's version of the module states its shape with one.
      for (const text of [
        'import type * as Platform from "../platform/env.js";\n',
        'type Env = typeof import("../platform/env.js");\n',
      ]) {
        const typeOnly = { path: `${SERVER}platform-web/env.ts`, text };
        assert.deepEqual(checkNodeImports([env, allowed, typeOnly], [env.path]), [], text);
      }
    },
  },
];

await runNamedCases(cases);
