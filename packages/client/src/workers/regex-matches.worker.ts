// Runs the patterns isPatternSafe refuses, for lib/slow-regex.ts: the page can end this thread when one takes too long.
import { findRegexMatches } from "@marinara-engine/shared";

self.onmessage = ({ data }: MessageEvent<{ source: string; flags: string; text: string }>) => {
  let matches = null;
  try {
    matches = findRegexMatches(data.text, new RegExp(data.source, data.flags));
  } catch {
    // Too deep for the engine: the page shows the text without the script.
  }
  self.postMessage(matches);
};

self.postMessage("ready");
