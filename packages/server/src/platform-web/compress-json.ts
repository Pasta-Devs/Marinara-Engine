// platform/compress-json.ts for the phone build (#11270). A phone's core hands its answers to the page without HTTP, so
// there is no Accept-Encoding to read and nothing to compress: each answer passes through as it is, as the computer's
// version passes an inject() reply through.
import type * as Platform from "../platform/compress-json.js";
import type { WebVersionOf } from "./shape.js";
import type * as Web from "./compress-json.js";

export type Shape = WebVersionOf<typeof Web, typeof Platform>;

/** The route's own value. routes/chats.routes.ts returns it, and the host serializes it like any other answer. */
export const prepareJsonResponse: typeof Platform.prepareJsonResponse = async (_req, _reply, value) => value;
/** The payload as it came. */
export const compressJsonHook: typeof Platform.compressJsonHook = (_req, _reply, payload, done) => {
  done(null, payload);
};
