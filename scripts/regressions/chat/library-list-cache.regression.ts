// Opening Chat settings refetched a dozen Library lists (characters, personas, lorebooks, presets, connections,
// agents, tools, regex scripts...) every time it opened more than 30 s after the last open, 13-15 requests on a phone
// (panel 4 #12). The lists change only when you edit them, and every edit refetches them, so they now keep for 5
// minutes and refetch when you come back to the app after that (an edit made on another device).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const { LIBRARY_LIST_QUERY_OPTIONS } = await import("../../../packages/client/src/lib/query-client.js");
assert.ok(LIBRARY_LIST_QUERY_OPTIONS.staleTime >= 5 * 60_000, "Library lists keep for at least 5 minutes");
assert.equal(LIBRARY_LIST_QUERY_OPTIONS.refetchOnWindowFocus, true, "coming back to the app refetches a stale list");

const hooks = new URL("../../../packages/client/src/hooks/", import.meta.url);
const read = (file: string) => readFileSync(new URL(file, hooks), "utf8");

/** The source of the hook (or shared query object) named `name`, up to the next top-level declaration. */
function block(source: string, start: string) {
  const at = source.indexOf(start);
  assert.ok(at >= 0, `${start} exists`);
  const next = source.slice(at + start.length).search(/\n(?:export )?(?:function|const|async function) /u);
  return next < 0 ? source.slice(at) : source.slice(at, at + start.length + next);
}

const lists: Array<[file: string, start: string]> = [
  ["use-characters.ts", "function characterListQuery"],
  ["use-characters.ts", "const personaListQuery"],
  ["use-lorebooks.ts", "export function useLorebooks("],
  ["use-presets.ts", "export function usePresets("],
  ["use-presets.ts", "export function useDefaultPreset("],
  ["use-connections.ts", "export const connectionListQuery"],
  ["use-agents.ts", "export function useAgentConfigs("],
  ["use-chat-presets.ts", "export function useChatPresets("],
  ["use-custom-tools.ts", "export function useCustomTools("],
  ["use-regex-scripts.ts", "export function useRegexScripts("],
  ["use-capability-packages.ts", "export function useCapabilityAgentRegistry("],
  ["use-impersonate-prompt-templates.ts", "export function useImpersonatePromptTemplates("],
];
for (const [file, start] of lists) {
  const source = block(read(file), start);
  assert.match(source, /\.\.\.LIBRARY_LIST_QUERY_OPTIONS/u, `${file} ${start} keeps its list for 5 minutes`);
  assert.doesNotMatch(source, /staleTime:/u, `${file} ${start} does not override the list's keep time`);
}

console.log(
  "Library lists keep for 5 minutes and refetch on return, so Chat settings does not refetch them each open.",
);
