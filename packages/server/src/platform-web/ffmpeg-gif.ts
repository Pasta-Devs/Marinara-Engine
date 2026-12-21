// platform/ffmpeg-gif.ts for the phone build (#11270). There is no ffmpeg to turn a video clip into a GIF.
import type * as Platform from "../platform/ffmpeg-gif.js";
import { refuse } from "./not-available.js";
import type { WebVersionOf } from "./shape.js";
import type * as Web from "./ffmpeg-gif.js";

export type Shape = WebVersionOf<typeof Web, typeof Platform>;

const FEATURE = "Turning video clips into GIFs with ffmpeg";

/** Throws, as on a computer without ffmpeg; routes/sprites.routes.ts sends the message back. */
export const resolveFfmpegCommand: typeof Platform.resolveFfmpegCommand = () => refuse(FEATURE);
export const convertMp4ToGif: typeof Platform.convertMp4ToGif = async () => refuse(FEATURE);
