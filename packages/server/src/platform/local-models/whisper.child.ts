// Electron can keep the memory of a disposed ONNX session. The desktop server
// ends this process when it no longer needs Whisper, including after a download.
import { createWhisperPipeline, type AsrPipeline } from "./whisper-pipeline.js";

const [cacheDir, repoId, mode] = process.argv.slice(2) as [string, string, string];
const send = (message: object) => void process.send?.(message);
process.on("disconnect", () => process.exit());
// A terminal signal reaches both processes. Let the server finish its pending requests.
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"] as const) process.on(signal, () => {});

try {
  const transcribe = await createWhisperPipeline(cacheDir, repoId, {
    localFilesOnly: mode !== "download",
    progress:
      mode === "download"
        ? ({ status, file, loaded, total }) => send({ progress: { status, file, loaded, total } })
        : undefined,
  });
  process.on(
    "message",
    async ({ id, samples, options }: { id: number; samples: Float32Array; options: Parameters<AsrPipeline>[1] }) => {
      try {
        send({ id, output: await transcribe(samples, options) });
      } catch (error) {
        send({ id, error: error instanceof Error ? error.message : String(error) });
      }
    },
  );
  send({ ready: true });
} catch (error) {
  send({ failed: error instanceof Error ? error.message : String(error) });
}
