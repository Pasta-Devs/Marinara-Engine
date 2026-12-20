// Lets a regression import client modules that use Vite-only module features: `import.meta.glob(...)` (asset
// lists, such as the provider icons) reads as an empty list, and `import.meta.env` as no build flags. Import this
// before the client modules; it only changes how packages/client/src files load.
import { register } from "node:module";

const hooks = `
export async function load(url, context, nextLoad) {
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
