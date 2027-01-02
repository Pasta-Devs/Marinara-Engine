// Loads a phone bundle (scripts/web-core-switch.mjs, scripts/build-web-core.mjs) as the app's page does: one ES module,
// its text unchanged. Regressions run under tsx, whose loader parses every module it loads and, when the module has an
// import() in it, rewrites it and adds a source map. For the whole core's 23 MB that took 2 to 6 s and up to 4 GB of
// memory per load, against 0.3 s without it. The hook below answers for the bundle before tsx's loader does.
import { registerHooks } from "node:module";

const bundles = new Map<string, string>();
registerHooks({
  load: (url, context, nextLoad) => {
    const source = bundles.get(url);
    return source === undefined ? nextLoad(url, context) : { format: "module", source, shortCircuit: true };
  },
});

/** A fresh copy of the bundle `text`, with module state of its own, as after the app starts again. */
export async function loadPhoneBundle<Bundle>(text: string): Promise<Bundle> {
  const url = `data:text/javascript,phone-bundle-${bundles.size + 1}`;
  bundles.set(url, text);
  return import(url);
}
