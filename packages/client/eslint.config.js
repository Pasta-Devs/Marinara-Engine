import js from "@eslint/js";
import tseslint from "typescript-eslint";
import reactHooks from "eslint-plugin-react-hooks";
import focusVisibleRing from "./eslint-rules/focus-visible-ring.js";

export default tseslint.config(
  { ignores: ["dist/**", "public/**"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    plugins: { "react-hooks": reactHooks, marinara: { rules: { "focus-visible-ring": focusVisibleRing } } },
    rules: {
      // The project does not use React Compiler yet. Its lint rules run the
      // compiler over every component and make Babel rewrite oversized TSX
      // files solely for analysis, so keep the two core Hooks checks only.
      "react-hooks/rules-of-hooks": "error",
      "react-hooks/exhaustive-deps": "warn",
      "@typescript-eslint/no-unused-vars": ["warn", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
      "@typescript-eslint/no-explicit-any": "off",
      "@typescript-eslint/no-empty-object-type": "off",
      "no-empty-pattern": "off",
      // Classes whose CSS draws the focus style, on the element or around a field inside it (:focus-within).
      "marinara/focus-visible-ring": ["error", { focusClasses: ["mari-chrome-field", "mari-editor-field"] }],
    },
  },
);
