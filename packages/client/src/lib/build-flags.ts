// The client's build flags, read here and nowhere else in the client (#10605). The build fills them in: Vite replaces
// `import.meta.env` from the environment the client is built in, and vite.config.ts defines __MARINARA_BUILD_COMMIT__.

declare const __MARINARA_BUILD_COMMIT__: string | null;

/** Marinara Lite (Dockerfile.lite builds with `VITE_MARINARA_LITE=true`): no local models, speech or memory recall. */
export const IS_LITE_BUILD = import.meta.env?.VITE_MARINARA_LITE === "true";

/** Vite's dev server, not a production build. False in a Node regression, where import.meta.env is unset. */
export const IS_DEV_BUILD = import.meta.env?.DEV === true;

/** The commit the client was built from, or null. Null too where nothing defines it, as in a Node regression. */
export const BUILD_COMMIT: string | null =
  typeof __MARINARA_BUILD_COMMIT__ === "string" ? __MARINARA_BUILD_COMMIT__ : null;
