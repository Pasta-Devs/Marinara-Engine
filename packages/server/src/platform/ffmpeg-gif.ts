// ffmpeg for animated sprite expressions (#10605): finds its command and turns a short MP4 clip into a looping GIF in a
// temp folder. services/sprites/sprite-animated.ts decides when to use it, as sprite cleanup does with
// background-remover.ts.
import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { getFfmpegCommandSetting, getSpriteAnimatedFfmpegTimeoutMs } from "../config/runtime-config.js";
import { findExecutableOnPath } from "./background-remover.js";

const execFileAsync = promisify(execFile);

const FFMPEG_TIMEOUT_MS = getSpriteAnimatedFfmpegTimeoutMs();

/** The ffmpeg command: FFMPEG_PATH, else ffmpeg on PATH. Throws, saying how to install it, when there is none. */
export function resolveFfmpegCommand(): string {
  const configured = getFfmpegCommandSetting();
  if (configured) return configured;
  const found = findExecutableOnPath("ffmpeg");
  if (found) return found;
  throw new Error(
    "Animated expression GIF conversion requires ffmpeg. Install ffmpeg and make it available on PATH, or set FFMPEG_PATH.",
  );
}

/** The MP4 clip as a looping GIF `width` pixels wide at `fps` frames a second, with a palette made for the clip. */
export async function convertMp4ToGif(input: Uint8Array, gif: { width: number; fps: number }): Promise<Buffer> {
  const ffmpeg = resolveFfmpegCommand();
  const tempDir = await mkdtemp(join(tmpdir(), "marinara-animated-expression-"));
  const inputPath = join(tempDir, "input.mp4");
  const palettePath = join(tempDir, "palette.png");
  const outputPath = join(tempDir, "output.gif");
  try {
    await writeFile(inputPath, input);
    await execFileAsync(
      ffmpeg,
      [
        "-y",
        "-i",
        inputPath,
        "-vf",
        `fps=${gif.fps},scale=${gif.width}:-1:flags=lanczos,palettegen=max_colors=96`,
        palettePath,
      ],
      { timeout: FFMPEG_TIMEOUT_MS, maxBuffer: 2 * 1024 * 1024 },
    );
    await execFileAsync(
      ffmpeg,
      [
        "-y",
        "-i",
        inputPath,
        "-i",
        palettePath,
        "-filter_complex",
        `fps=${gif.fps},scale=${gif.width}:-1:flags=lanczos[x];[x][1:v]paletteuse=dither=bayer:bayer_scale=3`,
        "-loop",
        "0",
        outputPath,
      ],
      { timeout: FFMPEG_TIMEOUT_MS, maxBuffer: 2 * 1024 * 1024 },
    );
    return await readFile(outputPath);
  } finally {
    await rm(tempDir, { recursive: true, force: true }).catch(() => undefined);
  }
}
