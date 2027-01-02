// Runs the patterns isPatternSafe refuses, for lib/slow-regex.ts: the page can end this thread when one takes too long.
// Importing the whole shared package would make this a megabyte to load again after every stop.
import { findRegexMatches } from "@marinara-engine/shared/regex-replacement";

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
