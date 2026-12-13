// Voice input's audio work, with no Node import: reading a WAV upload into samples, resampling them for Whisper, and
// telling a transcript Whisper made up from silence. sidecar-speech.service.ts loads and runs the model. The WAV
// reader still uses Node's Buffer, a global rather than an import.

const SILENCE_HALLUCINATION_MAX_RMS = 0.008;
const SILENCE_HALLUCINATION_MAX_PEAK = 0.035;
const SILENCE_HALLUCINATION_PHRASES = new Set([
  "thank you",
  "thanks",
  "thanks for watching",
  "thank you for watching",
  "you",
]);

function normalizeSample(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(-1, Math.min(1, value));
}

function readWavChunk(buffer: Buffer, offset: number) {
  const id = buffer.toString("ascii", offset, offset + 4);
  const size = buffer.readUInt32LE(offset + 4);
  return { id, size, dataOffset: offset + 8, nextOffset: offset + 8 + size + (size % 2) };
}

export function decodePcmWav(buffer: Buffer): { samples: Float32Array; sampleRate: number } {
  if (buffer.length < 44 || buffer.toString("ascii", 0, 4) !== "RIFF" || buffer.toString("ascii", 8, 12) !== "WAVE") {
    throw new Error("Local Whisper expects a WAV audio upload.");
  }

  let audioFormat = 0;
  let channels = 0;
  let sampleRate = 0;
  let bitsPerSample = 0;
  let dataOffset = -1;
  let dataSize = 0;
  let offset = 12;

  while (offset + 8 <= buffer.length) {
    const chunk = readWavChunk(buffer, offset);
    if (chunk.id === "fmt ") {
      audioFormat = buffer.readUInt16LE(chunk.dataOffset);
      channels = buffer.readUInt16LE(chunk.dataOffset + 2);
      sampleRate = buffer.readUInt32LE(chunk.dataOffset + 4);
      bitsPerSample = buffer.readUInt16LE(chunk.dataOffset + 14);
    } else if (chunk.id === "data") {
      dataOffset = chunk.dataOffset;
      dataSize = chunk.size;
    }
    offset = chunk.nextOffset;
  }

  if (dataOffset < 0 || dataSize <= 0) throw new Error("WAV audio did not include a data chunk.");
  if (channels <= 0 || sampleRate <= 0) throw new Error("WAV audio metadata is invalid.");
  if (audioFormat !== 1 && audioFormat !== 3) {
    throw new Error("Local Whisper only accepts PCM or float WAV audio.");
  }

  const bytesPerSample = bitsPerSample / 8;
  if (![1, 2, 3, 4].includes(bytesPerSample)) {
    throw new Error(`Unsupported WAV bit depth: ${bitsPerSample}`);
  }

  const frameCount = Math.floor(dataSize / bytesPerSample / channels);
  const samples = new Float32Array(frameCount);
  for (let frame = 0; frame < frameCount; frame += 1) {
    let sum = 0;
    for (let channel = 0; channel < channels; channel += 1) {
      const sampleOffset = dataOffset + (frame * channels + channel) * bytesPerSample;
      if (audioFormat === 3 && bitsPerSample === 32) {
        sum += normalizeSample(buffer.readFloatLE(sampleOffset));
      } else if (bitsPerSample === 8) {
        sum += (buffer.readUInt8(sampleOffset) - 128) / 128;
      } else if (bitsPerSample === 16) {
        sum += buffer.readInt16LE(sampleOffset) / 32768;
      } else if (bitsPerSample === 24) {
        sum += buffer.readIntLE(sampleOffset, 3) / 8388608;
      } else {
        sum += buffer.readInt32LE(sampleOffset) / 2147483648;
      }
    }
    samples[frame] = normalizeSample(sum / channels);
  }

  return { samples, sampleRate };
}

export function resampleLinear(samples: Float32Array, fromRate: number, toRate: number): Float32Array {
  if (fromRate === toRate) return samples;
  const nextLength = Math.max(1, Math.round((samples.length * toRate) / fromRate));
  const next = new Float32Array(nextLength);
  const ratio = (samples.length - 1) / Math.max(1, nextLength - 1);
  for (let index = 0; index < nextLength; index += 1) {
    const sourceIndex = index * ratio;
    const left = Math.floor(sourceIndex);
    const right = Math.min(samples.length - 1, left + 1);
    const fraction = sourceIndex - left;
    next[index] = samples[left]! * (1 - fraction) + samples[right]! * fraction;
  }
  return next;
}

export function audioStats(
  samples: Float32Array,
  sampleRate: number,
): { durationSeconds: number; rms: number; peak: number } {
  if (samples.length === 0) return { durationSeconds: 0, rms: 0, peak: 0 };
  let sumSquares = 0;
  let peak = 0;
  for (const sample of samples) {
    const value = Math.abs(normalizeSample(sample));
    sumSquares += value * value;
    if (value > peak) peak = value;
  }
  return {
    durationSeconds: samples.length / sampleRate,
    rms: Math.sqrt(sumSquares / samples.length),
    peak,
  };
}

function normalizeTranscriptForSilenceFilter(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/^\[[^\]]+\]\s*/, "")
    .replace(/[.!?,;:"“”‘’'`*_~()[\]{}<>-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function isLikelySilenceHallucination(text: string, stats: { rms: number; peak: number }): boolean {
  const normalized = normalizeTranscriptForSilenceFilter(text);
  if (!SILENCE_HALLUCINATION_PHRASES.has(normalized)) return false;
  return stats.rms <= SILENCE_HALLUCINATION_MAX_RMS || stats.peak <= SILENCE_HALLUCINATION_MAX_PEAK;
}
