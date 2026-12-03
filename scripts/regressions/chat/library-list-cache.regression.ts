// Opening Chat settings refetched a dozen Library lists (characters, personas, lorebooks, presets, connections,
// agents, tools, regex scripts...) every time it opened more than 30 s after the last open, 13-15 requests on a phone
// (panel 4 #12). The lists change only when you edit them, and every edit refetches them, so they now keep for 5
// minutes and refetch when you come back to the app after that (an edit made on another device).
//
// Each list hook runs once inside a server render, which registers its query with its options in the cache.
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const requireClient = createRequire(new URL("../../../packages/client/package.json", import.meta.url));
const React = requireClient("react") as typeof import("react");
const { renderToString } = requireClient("react-dom/server") as typeof import("react-dom/server");
const { QueryClient, QueryClientProvider } =
  (await import("../../../packages/client/node_modules/@tanstack/react-query/build/modern/index.js")) as typeof import("@tanstack/react-query");

const { LIBRARY_LIST_QUERY_OPTIONS } = await import("../../../packages/client/src/lib/query-client.js");
assert.ok(LIBRARY_LIST_QUERY_OPTIONS.staleTime >= 5 * 60_000, "Library lists keep for at least 5 minutes");
assert.equal(LIBRARY_LIST_QUERY_OPTIONS.refetchOnWindowFocus, true, "coming back to the app refetches a stale list");

const client = "../../../packages/client/src/hooks/";
const { useCharacters, usePersonas } = await import(`${client}use-characters.js`);
const { useLorebooks } = await import(`${client}use-lorebooks.js`);
const { usePresets, useDefaultPreset } = await import(`${client}use-presets.js`);
const { useConnections } = await import(`${client}use-connections.js`);
const { useAgentConfigs } = await import(`${client}use-agents.js`);
const { useChatPresets } = await import(`${client}use-chat-presets.js`);
const { useCustomTools } = await import(`${client}use-custom-tools.js`);
const { useRegexScripts } = await import(`${client}use-regex-scripts.js`);
const { useCapabilityAgentRegistry, useInstalledCapabilityPackages } = await import(
  `${client}use-capability-packages.js`
);
const { useCustomToolCapabilities } = await import(`${client}use-custom-tools.js`);
const { useTranslatorDefaults } = await import(`${client}use-translator-defaults.js`);
const { useLibraryFolders } = await import(`${client}use-library-folders.js`);
const { useImpersonatePromptTemplates } = await import(`${client}use-impersonate-prompt-templates.js`);

const lists: Array<[string, () => unknown]> = [
  ["characters", () => useCharacters()],
  ["personas", () => usePersonas()],
  ["lorebooks", () => useLorebooks()],
  ["presets", () => usePresets()],
  ["default preset", () => useDefaultPreset()],
  ["connections", () => useConnections()],
  ["agents", () => useAgentConfigs()],
  ["chat presets", () => useChatPresets("roleplay")],
  ["custom tools", () => useCustomTools()],
  ["regex scripts", () => useRegexScripts()],
  ["agent registry", () => useCapabilityAgentRegistry()],
  ["impersonate templates", () => useImpersonatePromptTemplates()],
  // Chat settings' other rarely-changing reads: a reopen after a minute refetched them too (fix round QC, low 3).
  ["installed packages", () => useInstalledCapabilityPackages()],
  ["tool capabilities", () => useCustomToolCapabilities()],
  ["translator defaults", () => useTranslatorDefaults()],
  ["preset folders", () => useLibraryFolders("presets")],
];

for (const [name, useList] of lists) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { staleTime: 30_000, refetchOnWindowFocus: false } },
  });
  function Probe() {
    useList();
    return null;
  }
  renderToString(React.createElement(QueryClientProvider, { client: queryClient }, React.createElement(Probe)));
  const queries = queryClient.getQueryCache().getAll();
  assert.equal(queries.length, 1, `${name}: one list query`);
  const options = queries[0]!.options as { staleTime?: unknown; refetchOnWindowFocus?: unknown };
  assert.equal(options.staleTime, LIBRARY_LIST_QUERY_OPTIONS.staleTime, `${name} keeps for 5 minutes`);
  assert.equal(options.refetchOnWindowFocus, true, `${name} refetches on return once stale`);
}

// Home's Recent chats refetch on return to the front (once 30 s stale), as the chat list does (fix round, Low 10).
{
  const { useHomeFeed } = await import("../../../packages/client/src/hooks/use-home-feed.js");
  const queryClient = new QueryClient({ defaultOptions: { queries: { refetchOnWindowFocus: false } } });
  function HomeProbe() {
    useHomeFeed();
    return null;
  }
  renderToString(React.createElement(QueryClientProvider, { client: queryClient }, React.createElement(HomeProbe)));
  const [feed] = queryClient.getQueryCache().getAll();
  assert.equal((feed!.options as { refetchOnWindowFocus?: unknown }).refetchOnWindowFocus, true, "home feed refetches");
}

console.log(
  "Library lists keep for 5 minutes and refetch on return, so Chat settings does not refetch them each open.",
);
