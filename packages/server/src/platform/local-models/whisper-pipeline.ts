// Both the desktop child and the standalone server use the same local files and model settings.
export type AsrPipeline = ((
  audio: Float32Array,
  options?: { chunk_length_s?: number; stride_length_s?: number; task?: "transcribe" | "translate" },
) => Promise<{ text?: string } | Array<{ text?: string }>>) & { dispose?: () => Promise<void> };

export type TransformersProgress = {
  status?: string;
  name?: string;
  file?: string;
  loaded?: number;
  total?: number;
};

export type SpeechLoadOptions = { localFilesOnly: boolean; progress?: (data: TransformersProgress) => void };

export async function createWhisperPipeline(cacheDir: string, repoId: string, options: SpeechLoadOptions) {
  const { pipeline, env } = await import("@huggingface/transformers");
  env.cacheDir = cacheDir;
  env.allowLocalModels = true;
  env.useBrowserCache = false;
  return (await pipeline("automatic-speech-recognition", repoId, {
    dtype: "q8",
    local_files_only: options.localFilesOnly,
    progress_callback: options.progress as never,
  })) as AsrPipeline;
}
