// Lets a regression import client modules that use Vite-only module features: `import.meta.glob(...)` (asset
// lists, such as the provider icons) reads as an empty list, `import.meta.env` as no build flags, the "@/..." alias
// names packages/client/src as in the client's Vite and TypeScript settings, and a stylesheet import (Vite's to
// bundle) loads as nothing. Import this before the client modules; it only changes how packages/client/src files load.
import { register } from "node:module";

const clientSource = new URL("../../../packages/client/src/", import.meta.url).href;
const hooks = `
export async function resolve(specifier, context, nextResolve) {
  if (specifier.startsWith("@/") && context.parentURL?.includes("/packages/client/src/")) {
    return nextResolve(${JSON.stringify(clientSource)} + specifier.slice(2), context);
  }
  return nextResolve(specifier, context);
}
export async function load(url, context, nextLoad) {
  if (url.includes("/packages/client/src/") && /\\.css(?:\\?|$)/.test(url)) {
    return { format: "module", source: "export default {};", shortCircuit: true };
  }
  const result = await nextLoad(url, context);
  if (!url.includes("/packages/client/src/") || result.source == null) return result;
  const text = typeof result.source === "string" ? result.source : new TextDecoder().decode(result.source);
  if (!text.includes("import.meta.glob") && !text.includes("import.meta.env")) return result;
  const source = text
    .replace(/import\\.meta\\.glob(?:<[^>()]*>)?\\(/g, "(() => ({}))(")
    .replace(/import\\.meta\\.env\\b/g, "({})");
  return { ...result, source };
}
`;
register(`data:text/javascript,${encodeURIComponent(hooks)}`);
