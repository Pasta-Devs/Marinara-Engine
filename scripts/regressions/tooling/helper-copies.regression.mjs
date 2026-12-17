// scripts/check-helper-copies.mjs: a new private copy of a shared helper fails pnpm check; a listed one passes.
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { checkHelperCopiesIn, findHelperCopies } from "../../check-helper-copies.mjs";
import { runNamedCases } from "../fixtures/named-cases.ts";

const SERVER = "packages/server/src/";
const copied = (text, path = `${SERVER}feature.ts`) => findHelperCopies([{ path, text }]).map((copy) => copy.name);

const isRecordCopy = `function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
`;

/** Writes `files` (repository-relative path → text) into a new folder with the three source folders. */
function tree(files) {
  const root = mkdtempSync(join(tmpdir(), "helper-copies-"));
  for (const folder of ["client", "server", "shared"])
    mkdirSync(join(root, "packages", folder, "src"), { recursive: true });
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text, "utf8");
  }
  return root;
}

const cases = [
  {
    name: "a copy is found whatever it is called and however it is laid out",
    run: () => {
      assert.deepEqual(copied(isRecordCopy), ["isPlainRecord"]);
      assert.deepEqual(
        copied(
          "export const object = (input: unknown): input is Row =>\n" +
            '  input !== null && typeof input === "object" && !Array.isArray(input);\n',
        ),
        ["object"],
      );
      assert.deepEqual(
        copied(
          "export function readMetadata(\n  raw: unknown,\n): Record<string, unknown> {\n" +
            '  if (typeof raw !== "string") return isRecord(raw) ? raw : {};\n' +
            "  try {\n    const parsed = JSON.parse(raw); // stored text\n" +
            "    return isRecord(parsed) ? parsed : {};\n  } catch {\n    return {};\n  }\n}\n",
        ),
        ["readMetadata"],
      );
      assert.deepEqual(
        copied(
          "function text(value: unknown): string | null {\n" +
            '  return typeof value === "string" && value.trim() ? value.trim() : null;\n}\n',
        ),
        ["text"],
      );
      // Locals declared one per statement or in one list.
      for (const locals of [
        "  const text = value.trim();\n  const result = text || null;\n",
        "  const text = value.trim(),\n    result = text || null;\n",
      ]) {
        assert.deepEqual(
          copied(
            "function readText(value: unknown): string | null {\n" +
              '  if (typeof value !== "string") return null;\n' +
              `${locals}  return result;\n}\n`,
          ),
          ["readText"],
          locals,
        );
      }
      assert.deepEqual(
        copied("const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));\n"),
        ["wait"],
      );
      // A parameter named like a word in the helper's string literals is renamed in code only.
      assert.deepEqual(
        copied(
          "function isObject(object: unknown): object is Record<string, unknown> {\n" +
            '  return !!object && typeof object === "object" && !Array.isArray(object);\n}\n',
        ),
        ["isObject"],
      );
      assert.deepEqual(
        copied(
          "function cleanText(string: unknown): string | null {\n" +
            '  return typeof string === "string" && string.trim() ? string.trim() : null;\n}\n',
        ),
        ["cleanText"],
      );
      assert.deepEqual(
        copied(
          "function crc(bytes: Uint8Array): number {\n  let crc = 0xffffffff;\n  for (const byte of bytes) {\n" +
            "    crc ^= byte;\n    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);\n" +
            "  }\n  return (crc ^ 0xffffffff) >>> 0;\n}\n",
        ),
        ["crc"],
      );
      // The same characters escaped in another order, with or without the u flag.
      for (const pattern of ["/[.*+?^${}()|[\\]\\\\]/g", "/[\\\\^$.*+?()[\\]{}|]/gu"]) {
        assert.deepEqual(
          copied(`function escapeRegex(text: string): string {\n  return text.replace(${pattern}, "\\\\$&");\n}\n`),
          ["escapeRegex"],
          pattern,
        );
      }
      assert.deepEqual(
        copied(
          "function asRecord(value: unknown): Record<string, unknown> {\n" +
            '  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};\n}\n',
        ),
        ["asRecord"],
      );
      assert.deepEqual(
        copied(
          "const readLive = (stored: unknown): LiveState =>\n" +
            '  stored !== null && typeof stored === "object" && !Array.isArray(stored) ? (stored as LiveState) : null;\n',
        ),
        ["readLive"],
      );
      assert.deepEqual(copied("function record(value: unknown) {\n  return isRecord(value) ? value : null;\n}\n"), [
        "record",
      ]);
      // clamp's two forms that give the same result, and the readers of unknown values.
      assert.deepEqual(
        copied(
          "function clamp(value: number, min: number, max: number) {\n  return Math.min(Math.max(value, min), max);\n}\n" +
            "const fit = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));\n" +
            'const text = (value: unknown) => (typeof value === "string" ? value : "");\n' +
            "function finite(value: unknown): number | null {\n" +
            '  return typeof value === "number" && Number.isFinite(value) ? value : null;\n}\n' +
            'const isOn = (value: unknown) => value === "true" || value === true;\n' +
            "function message(error: unknown): string {\n" +
            "  return error instanceof Error ? error.message : String(error);\n}\n" +
            "function hasOwn(source: Record<string, unknown>, key: string): boolean {\n" +
            "  return Object.prototype.hasOwnProperty.call(source, key);\n}\n" +
            "function escapeAttr(value: string): string {\n" +
            '  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;").replace(/>/g, "&gt;");\n}\n',
        ),
        ["clamp", "fit", "text", "finite", "isOn", "message", "hasOwn", "escapeAttr"],
      );
    },
  },

  {
    name: "a function that does more, or other work, is not a copy",
    run: () => {
      for (const text of [
        "function isRecord(value: unknown): value is Record<string, unknown> {\n" +
          '  return !!value && typeof value === "object" && !Array.isArray(value) && "id" in value;\n}\n',
        "function parseSettings(value: string): Record<string, unknown> {\n" +
          "  try {\n    return schema.parse(JSON.parse(value));\n  } catch {\n    return {};\n  }\n}\n",
        "function asText(value: unknown): string | null {\n" +
          '  return typeof value === "string" && value.trim().length > 0 ? value : null;\n}\n',
        "function cut(value: unknown): string {\n" +
          '  return typeof value === "string" ? value.trim().slice(0, 200) : "";\n}\n',
        'export function Card() {\n  const isOpen = (value: unknown) => typeof value === "object";\n  return null;\n}\n',
        // Returns a property of the parsed value, not the value.
        "function readSettings(value: string): Record<string, unknown> {\n" +
          "  try {\n    return JSON.parse(value).settings ?? {};\n  } catch {\n    return {};\n  }\n}\n",
        // A length limit on top of the trim.
        "function shortText(value: unknown): string | null {\n" +
          '  return typeof value === "string" && value.trim().length <= MAX_LENGTH ? value.trim() : null;\n}\n',
        // Names the polynomial without computing a checksum.
        "function crcPolynomial(): number {\n  return 0xedb88320;\n}\n",
        // Escapes "-" and "/" too, which a u-flag pattern rejects outside a class.
        "function escapeForClass(text: string): string {\n" +
          '  return text.replace(/[-/.*+?^${}()|[\\]\\\\]/g, "\\\\$&");\n}\n',
        // Returns a property of the record, or another fallback.
        "function readData(value: unknown) {\n" +
          '  return value && typeof value === "object" && !Array.isArray(value) ? (value as Row).data : {};\n}\n',
        "function asList(value: unknown) {\n" +
          '  return value && typeof value === "object" && !Array.isArray(value) ? (value as Row) : [];\n}\n',
        // A type guard that calls the helper is a narrower name for it, not a copy.
        "export const isTimingChanges = (value: unknown): value is TimingChanges => isJsonRecord(value);\n",
        // Returns `min` where `min` is larger than `max`, where clamp returns `max`.
        "function clampWidth(value: number, min: number, max: number) {\n" +
          "  return Math.max(min, Math.min(max, value));\n}\n",
        // Reads "1" and 1 as on too, or only positive numbers, or escapes `'` as well.
        'function flag(value: unknown) {\n  return value === true || value === "true" || value === "1";\n}\n',
        "function positive(value: unknown) {\n" +
          '  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : null;\n}\n',
        "function escapeHtml(value: string): string {\n" +
          '  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")' +
          '.replace(/\'/g, "&#39;");\n}\n',
      ]) {
        assert.deepEqual(copied(text), [], text);
      }
    },
  },

  {
    name: "a helper is checked only where its original can be imported, and not in the original itself",
    run: () => {
      assert.deepEqual(copied(isRecordCopy, "packages/client/src/lib/thing.ts"), ["isPlainRecord"]);
      assert.deepEqual(copied(isRecordCopy, "packages/shared/src/utils/thing.ts"), ["isPlainRecord"]);
      assert.deepEqual(copied(isRecordCopy, "packages/shared/src/utils/json-record.ts"), []);
      // Shared exports the trimmed-string readers, so client and shared copies are found as well as server ones.
      const trimmedCopy =
        'function text(value: unknown): string {\n  return typeof value === "string" ? value.trim() : "";\n}\n';
      for (const path of [`${SERVER}a.ts`, "packages/client/src/a.ts", "packages/shared/src/utils/a.ts"]) {
        assert.deepEqual(copied(trimmedCopy, path), ["text"], path);
      }
      assert.deepEqual(copied(trimmedCopy, "packages/shared/src/utils/trimmed-string.ts"), []);
      const sleepCopy = "function sleep(ms: number) {\n  return new Promise((r) => setTimeout(r, ms));\n}\n";
      assert.deepEqual(copied(sleepCopy), ["sleep"]);
      assert.deepEqual(copied(sleepCopy, "packages/client/src/lib/thing.ts"), []);
    },
  },

  {
    name: "on a source tree, a new copy fails and a listed one passes",
    run: () => {
      const listed = `${SERVER}listed.ts isPlainRecord: Marinara-Agents keeps a copy of this file\n`;
      const known = tree({ [`${SERVER}listed.ts`]: isRecordCopy, "scripts/helper-copies.txt": listed });
      const added = tree({
        [`${SERVER}listed.ts`]: isRecordCopy,
        [`${SERVER}new.ts`]: isRecordCopy,
        "scripts/helper-copies.txt": listed,
      });
      try {
        assert.deepEqual(checkHelperCopiesIn(known).problems, []);
        const { problems } = checkHelperCopiesIn(added);
        assert.equal(problems.length, 1);
        assert.match(
          problems[0],
          /^packages\/server\/src\/new\.ts:1: isPlainRecord does what isRecord does\. Import /u,
        );
        assert.match(problems[0], /isRecord from utils\/large-json\.ts/u);
      } finally {
        rmSync(known, { recursive: true, force: true });
        rmSync(added, { recursive: true, force: true });
      }
    },
  },

  {
    name: "the list stays true: a gone copy must leave it, every line gives a reason, and it stays sorted",
    run: () => {
      const a = `${SERVER}a.ts isPlainRecord: reason a`;
      const b = `${SERVER}b.ts isPlainRecord: reason b`;
      const both = { [`${SERVER}a.ts`]: isRecordCopy, [`${SERVER}b.ts`]: isRecordCopy };
      const roots = [];
      const problems = (files, lines) => {
        const root = tree({ ...files, "scripts/helper-copies.txt": `${lines.join("\n")}\n` });
        roots.push(root);
        return checkHelperCopiesIn(root).problems;
      };
      try {
        assert.deepEqual(problems(both, [a, b]), []);
        const gone = problems({ [`${SERVER}a.ts`]: isRecordCopy, [`${SERVER}b.ts`]: "export {};\n" }, [a, b]);
        assert.equal(gone.length, 1);
        assert.match(gone[0], /"packages\/server\/src\/b\.ts isPlainRecord" is gone or no longer copies a helper/u);
        assert.match(problems(both, [b, a])[0], /keep the lines sorted, one copy each/u);
        assert.match(problems(both, [a, a, b])[0], /keep the lines sorted, one copy each/u);
        const noReason = problems(both, [`${SERVER}a.ts isPlainRecord`, b]);
        assert.match(noReason[0], /should read "<path> <name>: <the reason this copy stays>"/u);
      } finally {
        for (const root of roots) rmSync(root, { recursive: true, force: true });
      }
    },
  },
];

await runNamedCases(cases);
