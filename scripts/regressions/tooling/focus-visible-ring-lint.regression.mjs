// packages/client/eslint-rules/focus-visible-ring.js: a class list with outline-none and no focus style fails client
// lint; a focus style anywhere in the same className, a wrapper's focus-within style or tabIndex={-1} passes.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import focusVisibleRing from "../../../packages/client/eslint-rules/focus-visible-ring.js";
import { runNamedCases } from "../fixtures/named-cases.ts";

const requireClient = createRequire(new URL("../../../packages/client/package.json", import.meta.url));
const { Linter } = requireClient("eslint");
const tseslint = requireClient("typescript-eslint");

const linter = new Linter({ configType: "flat" });
/** How many class lists the rule reports in `code` (a .tsx file). */
const problems = (code, options = {}) =>
  linter
    .verify(
      code,
      [
        {
          files: ["**/*.tsx"],
          languageOptions: { parser: tseslint.parser, parserOptions: { ecmaFeatures: { jsx: true } } },
          plugins: { marinara: { rules: { "focus-visible-ring": focusVisibleRing } } },
          rules: { "marinara/focus-visible-ring": ["error", options] },
        },
      ],
      { filename: "Example.tsx" },
    )
    .map((message) => {
      assert.equal(message.fatal, undefined, message.message);
      return message.ruleId;
    }).length;

const cases = [
  {
    name: "outline-none with no focus style is reported, under any variant",
    run() {
      assert.equal(problems(`<input className="rounded outline-none" />;`), 1);
      assert.equal(problems(`<button className="focus:outline-none hover:bg-white" />;`), 1);
      assert.equal(problems(`<button className="focus-visible:outline-none focus:ring-0" />;`), 1);
      assert.equal(problems(`<button className="outline-none focus-visible:outline-none" />;`), 1);
    },
  },
  {
    name: "another element's focus, and utilities that draw nothing, are no focus style",
    run() {
      assert.equal(problems(`<button className="outline-none group-focus-visible:ring-2" />;`), 1);
      assert.equal(problems(`<input className="outline-none peer-focus:border-[var(--ring)]" />;`), 1);
      assert.equal(problems(`<input className="outline-none focus-visible:ring-inset" />;`), 1);
      assert.equal(problems(`<input className="outline-none focus:shadow-none focus:ring-offset-2" />;`), 1);
      assert.equal(
        problems(`<input className="outline-none focus:bg-transparent focus:border-0 focus:border-b-0" />;`),
        1,
      );
      assert.equal(problems(`<input className="outline-none focus:border-b-2" />;`), 0);
      assert.equal(
        problems(`<input className="outline-none focus-visible:ring-1 focus-visible:ring-[var(--primary)]/40" />;`),
        0,
      );
      assert.equal(problems(`<input className="outline-none md:focus-visible:ring-2!" />;`), 0);
    },
  },
  {
    name: "a focus ring, outline, border or background in the same class list passes",
    run() {
      assert.equal(
        problems(`<input className="outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]" />;`),
        0,
      );
      assert.equal(problems(`<input className="outline-none focus:border-[var(--primary)]/40" />;`), 0);
      assert.equal(problems(`<a className="focus-visible:outline-none focus-visible:outline-2" />;`), 0);
      assert.equal(problems(`<button className="outline-none focus-visible:bg-[var(--accent)]" />;`), 0);
      assert.equal(
        problems(`<g className="focus-visible:outline-none [&:focus-visible>rect]:stroke-[var(--ring)]" />;`),
        0,
      );
    },
  },
  {
    name: "the class list is the whole className: cn arguments, conditions and same-file constants",
    run() {
      assert.equal(problems(`<input className={cn("outline-none", active && "focus:ring-1")} />;`), 0);
      assert.equal(problems(`<input className={\`outline-none \${open ? "focus-visible:ring-2" : ""}\`} />;`), 0);
      assert.equal(
        problems(`const FOCUS = { a: "focus:ring-1" }; <input className={cn("outline-none", FOCUS[kind])} />;`),
        0,
      );
      assert.equal(problems(`<input className={cn("outline-none", active && "ring-1")} />;`), 1);
    },
  },
  {
    name: "a same-file constant passes when every use draws a focus style, and an exported one must draw its own",
    run() {
      const constant = `const FIELD = "rounded outline-none";`;
      assert.equal(problems(`${constant} <input className={cn(FIELD, "focus:ring-1")} />;`), 0);
      assert.equal(
        problems(`${constant} <input className={cn(FIELD, "focus:ring-1")} />; <input className={FIELD} />;`),
        1,
      );
      assert.equal(problems(`export const FIELD = "rounded outline-none";`), 1);
      assert.equal(problems(`export const FIELD = "rounded outline-none focus-visible:ring-2";`), 0);
    },
  },
  {
    name: "an element only code focuses, and a field inside a focus-within wrapper, pass",
    run() {
      assert.equal(problems(`<section tabIndex={-1} className="outline-none" />;`), 0);
      assert.equal(problems(`<section tabIndex={floating ? -1 : undefined} className="outline-none" />;`), 0);
      assert.equal(problems(`<section tabIndex={0} className="outline-none" />;`), 1);
      assert.equal(problems(`<section tabIndex={open ? 0 : -1} className="outline-none" />;`), 1);
      assert.equal(
        problems(`<div className="rounded focus-within:ring-1"><span><input className="outline-none" /></span></div>;`),
        0,
      );
      assert.equal(problems(`<div className="rounded hover:ring-1"><input className="outline-none" /></div>;`), 1);
    },
  },
  {
    name: "focusClasses names classes whose CSS draws the focus style, on the element or around it",
    run() {
      const wrapped = `<label className="mari-editor-field"><input className="outline-none" /></label>;`;
      assert.equal(problems(wrapped), 1);
      assert.equal(problems(wrapped, { focusClasses: ["mari-editor-field"] }), 0);
      assert.equal(
        problems(`<input className="mari-editor-field outline-none" />;`, { focusClasses: ["mari-editor-field"] }),
        0,
      );
    },
  },
];

await runNamedCases(cases);
