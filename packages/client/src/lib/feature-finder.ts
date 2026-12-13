/**
 * Feature finder: the words people bring with them (SillyTavern terms, everyday phrases) mapped to what
 * Marinara calls the feature, where its guide is, and what "Show me" does. Ctrl+K turns a match into a
 * Feature group (a row naming the feature plus rows that do it), and the "Coming from SillyTavern"
 * guide's Show me links run the same steps. One list, so the search and the guide never disagree.
 *
 * Only add words that do NOT already find the feature by its own name: "lorebook" finds Lorebooks
 * already, "world info" is the gap. Words are matched whole, so a short one never fires inside another.
 */
import type { ProfessorMariNavigationTarget } from "./professor-mari-navigation";

export type FeatureStep =
  | { kind: "docs"; path: string }
  | { kind: "start-chat"; mode: "conversation" | "roleplay" | "game"; profile?: boolean }
  | { kind: "target"; target: ProfessorMariNavigationTarget }
  /** Needs an open chat: the row is left out without one. */
  | { kind: "chat-tool"; tool: "peek-prompt" | "memory-recall" }
  /** Connections' Jobs page (a deep dive's Show me). */
  | { kind: "jobs" };

export interface FeatureAction {
  id: string;
  labelKey: string;
  label: string;
  step: FeatureStep;
}

export interface FeatureEntry {
  id: string;
  nameKey: string;
  name: string;
  summaryKey: string;
  summary: string;
  /** SillyTavern's words for it. A match shows "SillyTavern: <word>" on the row. */
  sillyTavern: readonly string[];
  /** Everyday words for it. */
  plain: readonly string[];
  /** Its guide, relative to the docs folder. */
  guide: string;
  /** What Show me does: the first action, else the guide. */
  actions: readonly FeatureAction[];
  /**
   * "guide": Enter on the row opens the guide even when an action opens a page; the page is a row of its own.
   * For answers that are explained first ("Coming from Character.AI"), not a place named outright.
   */
  enter?: "guide";
  /**
   * Its words match only as the whole query (or its start while typing), never inside a longer one: "sprites" is
   * this feature, but "sprite scale" is a setting the feature row would only push down.
   */
  wholeQuery?: true;
}

const key = (id: string, part: string) => `featureFinder.${id}.${part}`;

function feature(
  entry: Omit<FeatureEntry, "nameKey" | "summaryKey" | "actions"> & {
    actions?: readonly Omit<FeatureAction, "labelKey">[];
  },
): FeatureEntry {
  return {
    ...entry,
    nameKey: key(entry.id, "name"),
    summaryKey: key(entry.id, "summary"),
    actions: (entry.actions ?? []).map((action) => ({ ...action, labelKey: key(entry.id, `action.${action.id}`) })),
  };
}

export const FEATURE_FINDER_ENTRIES: readonly FeatureEntry[] = [
  // QC panel 2, D11: "getting started" ranked a ruleset doc first, and "how do i start" found only Ask Mari.
  feature({
    id: "gettingStarted",
    name: "Getting started",
    summary: "The Home screen and the steps to your first chat.",
    sillyTavern: [],
    plain: ["getting started", "how do i start", "start here", "first steps"],
    guide: "home/welcome.md",
  }),
  // "tokens" buried AI Basics under pages that only mention the word.
  feature({
    id: "aiBasics",
    name: "AI basics: models, tokens and context",
    summary: "The few words the other guides use: models, tokens, context and what they cost.",
    sillyTavern: [],
    plain: ["tokens", "token", "context window", "what is a model"],
    guide: "home/ai-basics.md",
  }),
  feature({
    id: "settingsProfiles",
    name: "Chat setups",
    summary: "Save a chat's connection, preset, agents and more, then start new chats with them in one step.",
    // Not "chat completion preset": in SillyTavern that is the prompt and sampler preset, which is Presets here.
    sillyTavern: ["chat preset", "chat default"],
    plain: [
      // The old name stays findable: "Settings profiles" became "Chat setups".
      "settings profile",
      "settings profiles",
      "profile",
      "profiles",
      "chat setups",
      "start chats faster",
      "start chat faster",
      "quick start",
      "reuse chat settings",
      "save chat settings",
      "default chat settings",
      "chat template",
      "chat setup",
      // QC panel 8, p8-03: "reuse settings" found nothing.
      "reuse settings",
      "reuse",
      "template",
    ],
    guide: "chats/settings-profiles.md",
    // Show me opens the chat setups page (Library > Chat setups) rather than starting a chat.
    actions: [
      {
        id: "seeProfiles",
        label: "See and edit your chat setups",
        step: { kind: "target", target: { kind: "panel", panel: "profiles" } },
      },
      {
        id: "startRoleplay",
        label: "Start a roleplay from a chat setup",
        step: { kind: "start-chat", mode: "roleplay", profile: true },
      },
    ],
  }),
  feature({
    id: "presets",
    name: "Presets",
    summary:
      "The prompt the AI gets, as sections in order, plus starting sampler settings such as temperature. Library › Presets.",
    sillyTavern: ["chat completion preset", "ai response configuration", "prompt manager", "completion preset"],
    plain: ["prompt order", "prompt section"],
    guide: "prompts/presets.md",
    actions: [
      {
        id: "open",
        label: "Open your presets",
        step: { kind: "target", target: { kind: "panel", panel: "presets" } },
      },
    ],
  }),
  feature({
    id: "regexScripts",
    name: "Regex scripts",
    summary: "Find-and-replace rules for what the AI writes or what you send, for every chat or one character.",
    sillyTavern: ["regex", "regex extension"],
    plain: ["find and replace", "replace text"],
    guide: "extending/regex-scripts.md",
    actions: [
      {
        id: "open",
        label: "Open your regex scripts",
        step: { kind: "target", target: { kind: "panel", panel: "regex" } },
      },
    ],
  }),
  feature({
    id: "groupChats",
    name: "Group chats",
    summary:
      "Add two or more characters to one chat. One narrator voices everyone by default, or each character replies in turn.",
    sillyTavern: ["group chat"],
    // QC panel 8, p8-08: "narrator" found only the Narrator avatar settings, not the group mode it names.
    plain: ["several characters", "multiple characters", "more than one character", "narrator", "merged", "group mode"],
    guide: "chats/group-chats.md#choose-who-speaks",
  }),
  // LX-1: Marinara speaks chat completion only. "text completion" used to find Connections, as if it were there.
  feature({
    id: "instruct",
    name: "Text completion and instruct templates",
    summary:
      "Not in Marinara: it uses chat completion only, so there is no text completion, instruct or context template. A local server needs its OpenAI-compatible chat endpoint, and applies the model's own template.",
    sillyTavern: [
      "instruct",
      "instruct mode",
      "instruct template",
      "context template",
      "advanced formatting",
      "story string",
      "text completion",
      "text completion api",
    ],
    plain: [],
    guide: "data/coming-from-sillytavern.md#things-that-work-differently",
  }),
  feature({
    id: "authorsNotes",
    name: "Author's Notes",
    summary: "A note the AI reads on every reply, for a standing rule or a hidden fact. In Chat settings (Roleplay).",
    sillyTavern: ["author's note", "authors note", "author note"],
    plain: ["standing reminder", "note for the ai"],
    guide: "roleplay/getting-started.md#authors-notes",
  }),
  feature({
    id: "lorebooks",
    name: "Lorebooks",
    summary: "Notes the AI reads when certain words come up: places, people, rules of your world.",
    sillyTavern: ["world info", "worldinfo", "world book", "worldbook"],
    plain: ["world facts"],
    guide: "lorebooks/overview.md",
    actions: [
      {
        id: "open",
        label: "Open your lorebooks",
        step: { kind: "target", target: { kind: "surface", surface: "lorebook-library" } },
      },
    ],
  }),
  feature({
    id: "quickReplies",
    name: "Quick replies and slash commands",
    summary: "One-click Send alternatives (impersonate, guided replies) next to Send, and commands you type with /.",
    sillyTavern: ["quick reply", "quick replies", "qr"],
    plain: ["canned reply", "reply button"],
    guide: "chats/guided-and-impersonate.md",
    actions: [
      {
        id: "turnOn",
        label: "Open Quick replies settings",
        step: {
          kind: "target",
          target: { kind: "settings", tab: "general", controlId: "quick-replies" },
        },
      },
      {
        id: "slash",
        label: "Read the slash commands list",
        step: { kind: "docs", path: "chats/slash-commands.md" },
      },
    ],
  }),
  feature({
    id: "peekPrompt",
    name: "Peek prompt",
    summary: "See the exact text the AI received for a reply.",
    sillyTavern: ["prompt itemization", "itemization", "prompt inspector"],
    plain: [
      "see the prompt",
      "view prompt",
      "raw prompt",
      "full prompt",
      "what the ai sees",
      "what the ai received",
      "what was sent",
      "token count",
      "what the ai was sent",
      "sent to the ai",
    ],
    guide: "chats/peek-prompt.md",
    actions: [
      {
        id: "peek",
        label: "Peek at this chat's prompt",
        step: { kind: "chat-tool", tool: "peek-prompt" },
      },
    ],
  }),
  feature({
    id: "branches",
    name: "Branches",
    summary: "Copy a chat up to any message to try another path. The original stays safe.",
    sillyTavern: ["checkpoint", "create branch"],
    plain: ["fork chat", "fork a chat", "alternate timeline", "try a different path", "another path"],
    guide: "chats/branches.md",
  }),
  feature({
    id: "agents",
    name: "Agents",
    summary: "Optional helpers: trackers, image generation, summaries, maps and more. Turn them on per chat.",
    sillyTavern: ["extension", "st extension", "image generation extension"],
    plain: ["plugin", "add on", "addon"],
    guide: "agents/agents-overview.md",
    actions: [
      {
        id: "browse",
        label: "Browse agents",
        step: { kind: "target", target: { kind: "surface", surface: "agent-catalog" } },
      },
    ],
  }),
  feature({
    id: "memory",
    name: "Memory recall and summaries",
    summary: "Bring old messages back when a long chat outgrows what the model can read at once.",
    sillyTavern: ["summarize", "vector storage", "chat vectorization"],
    plain: [
      "long term memory",
      "memory",
      "ai forgets",
      "forgets things",
      "forgetting",
      "forget",
      "forgot",
      "character forget",
      "remember",
      "doesnt remember",
      "remember older messages",
    ],
    guide: "agents/memory.md",
    actions: [
      {
        id: "recall",
        label: "Memory recall for this chat",
        step: { kind: "chat-tool", tool: "memory-recall" },
      },
    ],
  }),
  // p3-12: SillyTavern's Data Bank (files and notes the AI looks things up in) is the Knowledge agents, not memory.
  feature({
    id: "knowledgeSources",
    name: "Knowledge sources",
    summary:
      "Knowledge Retrieval and Knowledge Router agents look up your lorebooks (and, for Retrieval, uploaded files) and add only what the scene needs. Roleplay only.",
    sillyTavern: ["data bank", "databank"],
    plain: ["knowledge base", "upload a document", "rag"],
    guide: "agents/knowledge-sources.md",
    actions: [
      {
        id: "browse",
        label: "Find the Knowledge agents",
        step: { kind: "target", target: { kind: "surface", surface: "agent-catalog" } },
      },
    ],
  }),
  feature({
    id: "connections",
    name: "Connections",
    summary: "Link Marinara to an AI provider or a local model. Each connection keeps its own models.",
    sillyTavern: ["connection profile", "api connection", "chat completion source"],
    plain: ["api key", "ai provider"],
    guide: "connections/connecting-to-a-provider.md",
    actions: [
      {
        id: "open",
        label: "Open Connections",
        step: { kind: "target", target: { kind: "panel", panel: "connections" } },
      },
    ],
  }),
  // Feature discoverability panel (Dec 2026, m-11): "transparent" found nothing; the setting is per image model.
  feature({
    id: "transparentBackgrounds",
    name: "Transparent backgrounds",
    summary:
      "Whether an image model draws see-through backgrounds for sprites and sticker sheets. Each image model has its own Transparent backgrounds setting in Connections.",
    sillyTavern: [],
    plain: ["transparent", "transparency", "see through", "alpha channel", "remove background"],
    guide: "media/image-providers.md#transparent-backgrounds",
    actions: [
      {
        id: "open",
        label: "Open Connections",
        step: { kind: "target", target: { kind: "panel", panel: "connections" } },
      },
    ],
  }),
  feature({
    id: "swipes",
    name: "Swipes",
    summary: "Alternate replies to the same message: the arrows under a reply, or swipe on a touch screen.",
    sillyTavern: ["reroll", "swipe"],
    plain: ["alternate reply", "another reply", "different reply", "other answer", "arrow key"],
    guide: "chats/messages.md",
  }),
  feature({
    id: "personas",
    name: "Personas",
    summary: "Who you are in a chat: your name, look and description, picked per chat.",
    sillyTavern: ["user persona", "persona management"],
    // p1-05: "my name", "change my name" and "who am I" found nothing; your name is the persona's.
    plain: ["my character", "play as", "who i am", "who am i", "my name", "your name", "user name", "username"],
    guide: "characters/personas.md",
    actions: [
      {
        id: "open",
        label: "Open your personas",
        step: { kind: "target", target: { kind: "surface", surface: "persona-library" } },
      },
    ],
  }),
  // p5-12: "sprites" led with Game assets (its folder of game pictures), not a character's sprites.
  feature({
    id: "sprites",
    name: "Character sprites",
    summary:
      "Pictures of a character for each mood or pose, shown over Roleplay and Game chats. Open the character, then Images › Sprites.",
    sillyTavern: ["character expressions"],
    plain: ["sprites", "sprite"],
    guide: "characters/sprites.md",
    wholeQuery: true,
  }),
  // p5-12: "{{char}}" listed the Prompt Macros guide below rows that only matched "char".
  feature({
    id: "macros",
    name: "Prompt macros",
    summary:
      "Tags in double curly braces that Marinara swaps for a live value, such as your name or the character's name, when it builds a prompt.",
    sillyTavern: ["{{char}}", "{{user}}"],
    plain: [],
    guide: "prompts/macros.md",
  }),
  // p2-03: the length of replies is a story choice in Roleplay; Max Output Tokens only cuts a reply off.
  feature({
    id: "replyLength",
    name: "Reply length",
    summary:
      "In Roleplay, Chat settings › Prompt Preset › Story choices › Reply length sets how long replies are, from One Sentence to Chapter. Max Output Tokens only cuts a reply off.",
    sillyTavern: [],
    plain: [
      "reply length",
      "response length",
      "short replies",
      "shorter replies",
      "longer replies",
      "replies too long",
      "replies too short",
      "shorter responses",
      "longer responses",
    ],
    guide: "roleplay/getting-started.md#the-story-choices",
  }),
  feature({
    id: "themes",
    name: "Themes and CSS themes",
    summary: "Change the whole app's look. CSS themes restyle everything, and you can download more.",
    sillyTavern: ["custom css", "ui theme", "moving ui"],
    // QC panel 7 p5-06: "change the theme" led with the CSS theme author's guide. The Theme section comes first.
    plain: [
      "change the look",
      "app look",
      "skin",
      "change theme",
      "change the theme",
      "change my theme",
      "switch theme",
      "how do i change the theme",
    ],
    guide: "appearance/appearance-settings.md#theme",
    actions: [
      {
        id: "open",
        label: "Open Appearance settings",
        step: { kind: "target", target: { kind: "settings", tab: "appearance", sectionId: "app-style" } },
      },
    ],
  }),
  // AU-18 / CA-10 / ST-8: everyday questions whose first answer was a developer page or the wrong feature.
  feature({
    id: "changeModel",
    name: "Change the model",
    summary:
      "A new chat uses your Main model. Pick another for one chat with the model button in the message box, or change Main in Connections.",
    sillyTavern: [],
    plain: ["change model", "change the model", "switch model", "different model", "choose a model", "pick a model"],
    guide: "connections/connecting-to-a-provider.md#choosing-a-model-for-one-chat",
  }),
  feature({
    id: "deleteChat",
    name: "Delete a chat",
    summary:
      "Right-click the chat in the chat list, or press and hold it, and choose Delete. It goes to Recently deleted, where you can restore it for 30 days.",
    sillyTavern: [],
    plain: ["delete chat", "delete a chat", "remove chat", "delete conversation"],
    guide: "chats/managing-chats.md#delete-a-chat",
  }),
  feature({
    id: "undo",
    name: "Undo a deleted message",
    summary:
      "A deleted message goes to the chat's Trash: press Undo on the notice, or Restore it from the Trash tab of the chat's message search within 30 days.",
    sillyTavern: [],
    plain: ["undo", "undelete", "restore message", "deleted message", "deleted by mistake", "recover message"],
    guide: "chats/messages.md#delete-a-message",
  }),
  // QC panel 8, V-47: words people typed that found nothing, or the wrong page.
  feature({
    id: "archivedChats",
    name: "Archived chats",
    summary:
      "Archive a chat from its ⋯ menu in the chat list to put it away without deleting it. Archived chats, at the top of the Chats list, shows them again, and Unarchive brings one back.",
    sillyTavern: [],
    plain: ["archive", "archive chat", "archived", "unarchive", "hide chat", "hide a chat"],
    guide: "chats/managing-chats.md#archive-a-chat",
  }),
  feature({
    id: "renameChat",
    name: "Rename a chat",
    summary:
      "Right-click the chat in the chat list, or open its ⋯ menu, and choose Rename. The name is only for you: the AI never sees it.",
    sillyTavern: [],
    plain: ["rename chat", "rename a chat", "rename conversation", "change chat name", "chat title"],
    guide: "chats/managing-chats.md#rename-a-chat",
  }),
  feature({
    id: "whisper",
    name: "Whisper",
    summary:
      "A Roleplay command for secrets: only the character it names, and the narrator, get the text. Turn it on in Chat settings › Agents › Commands.",
    sillyTavern: [],
    plain: ["whisper", "secret message", "private aside"],
    guide: "roleplay/getting-started.md#whispers-and-secrets",
  }),
  feature({
    id: "interruptions",
    name: "Interruptions",
    summary:
      "A Roleplay command that lets a character cut off the latest message when it fits. Turn it on in Chat settings › Agents › Commands.",
    sillyTavern: [],
    plain: ["interruption", "interrupt"],
    guide: "roleplay/getting-started.md#character-interruptions",
  }),
  feature({
    id: "htmlArtifacts",
    name: "HTML Artifacts",
    summary:
      "A Roleplay command for in-world objects, such as a spellbook page, a sign or a terminal readout. Turn it on in Chat settings › Agents › Commands.",
    sillyTavern: [],
    plain: ["html artifact", "html", "artifact"],
    guide: "roleplay/getting-started.md#artifacts-on-demand",
  }),
  feature({
    id: "personalNotes",
    name: "Personal Notes",
    summary:
      "A Roleplay command for notes only the narrator gets, written in your own message. Turn it on in Chat settings › Agents › Commands.",
    sillyTavern: [],
    plain: ["personal note"],
    guide: "roleplay/getting-started.md#your-private-notes",
  }),
  feature({
    id: "exportChat",
    name: "Export a chat",
    summary:
      "A chat's ⋯ menu in the chat list has Export…, and so does Chat settings › Chat Branches: JSONL, Text, Markdown or Story. Export a range saves only some messages.",
    sillyTavern: [],
    plain: ["export chat", "export a chat", "save chat", "download chat", "chat export"],
    guide: "chats/export-import.md#export-a-single-chat",
  }),
  feature({
    id: "generationParameters",
    name: "Temperature and samplers",
    summary:
      "Temperature, Top P, penalties and the other sampler settings: in a preset's Parameters, a chat's settings or the connection. DRY, XTC and other extras go in Custom Parameters.",
    sillyTavern: [
      "sampler",
      "sampler setting",
      "dry",
      "dry sampler",
      "xtc",
      "mirostat",
      "top a",
      "min p",
      "repetition penalty",
      "rep pen",
    ],
    plain: [
      "temperature",
      "creativity",
      "randomness",
      "generation parameter",
      "generation setting",
      // QC panel 8, p8-08: "repeating" found regex and macro pages.
      "repetition",
      "repeating",
      "keeps repeating",
      "repeats itself",
      "frequency penalty",
      "presence penalty",
    ],
    guide: "prompts/generation-parameters.md#each-parameter-in-plain-language",
  }),
  feature({
    id: "freeModels",
    name: "Is it free?",
    summary:
      "Marinara is free; you pay what your AI service charges. OpenRouter has free models, and AI Horde runs chat models for free.",
    sillyTavern: [],
    plain: ["free", "free model", "is it free", "cost", "price", "pricing", "how much", "do i have to pay"],
    guide: "FAQ.md#do-i-have-to-pay-to-use-marinara",
    actions: [
      {
        id: "horde",
        label: "Read about AI Horde",
        step: { kind: "docs", path: "connections/providers-reference.md#ai-horde" },
      },
    ],
  }),
  // QC panel 7 p8-13: "default background" and "character background" found only guides. Both exist: the pin in
  // Backgrounds, and a character's gallery picture labelled Background.
  feature({
    id: "defaultBackground",
    name: "Default and character backgrounds",
    summary:
      "Each chat keeps its own background. The pin on a picture in Backgrounds makes it the default for new Roleplay chats; a picture labelled Background in a character's gallery follows that character into their chats.",
    sillyTavern: [],
    plain: [
      "default background",
      "character background",
      "character default background",
      "background for a character",
      "per character background",
      "background per character",
    ],
    guide: "roleplay/backgrounds.md",
    actions: [
      {
        id: "open",
        label: "Open Backgrounds",
        step: { kind: "target", target: { kind: "panel", panel: "backgrounds" } },
      },
    ],
  }),
  feature({
    id: "cardBrowser",
    name: "Browse online characters",
    summary:
      "The Card browser finds and imports character cards from ChubAI, JannyAI, Pygmalion and more: Library › Characters › Browse online.",
    sillyTavern: [],
    plain: [
      "browse characters",
      "browse character",
      "find characters",
      "find bots",
      "find bot",
      "download characters",
      "more characters",
      "new characters",
      "bot browser",
      "card browser",
      "chub",
      "chubai",
      "chub ai",
      "jannyai",
      "pygmalion",
    ],
    guide: "characters/bot-browser.md",
    actions: [
      {
        id: "open",
        label: "Browse characters online",
        step: { kind: "target", target: { kind: "surface", surface: "card-downloads" } },
      },
    ],
  }),
  feature({
    id: "characterAi",
    name: "Coming from Character.AI or JanitorAI",
    summary:
      "How Marinara differs, where to find characters (the Card browser), and which AI service to connect first.",
    sillyTavern: [],
    plain: [
      "character ai",
      "characterai",
      "c ai",
      "cai",
      "janitor",
      "janitorai",
      "janitor ai",
      "jllm",
      "coming from character ai",
      "coming from janitor",
    ],
    guide: "data/coming-from-character-ai.md",
    enter: "guide",
    actions: [
      {
        id: "browse",
        label: "Browse characters online",
        step: { kind: "target", target: { kind: "surface", surface: "card-downloads" } },
      },
    ],
  }),
  feature({
    id: "walkthroughs",
    name: "Replay the welcome tour",
    summary:
      "Settings › General › Confirmations & Help › Walkthroughs replays the welcome tour or this device's walkthrough, and resets the one-time chat tips.",
    sillyTavern: [],
    plain: [
      "replay tutorial",
      "replay the tutorial",
      "replay tour",
      "welcome tour",
      "tour",
      "restart tutorial",
      "tutorial again",
      "show tutorial",
    ],
    guide: "home/tutorial.md",
    actions: [
      {
        id: "open",
        label: "Open Walkthroughs",
        step: { kind: "target", target: { kind: "settings", tab: "general", controlId: "replay-walkthroughs" } },
      },
    ],
  }),
  feature({
    id: "continueReply",
    name: "Continue a reply",
    summary: "Open ⋯ on the last AI reply and pick Continue, or send /continue. The model picks up where it stopped.",
    sillyTavern: ["continue"],
    plain: ["continue reply", "continue message", "keep writing", "reply cut off", "unfinished reply"],
    guide: "chats/messages.md#continue-a-reply",
  }),
  feature({
    id: "impersonate",
    name: "Impersonate",
    summary: "In Roleplay, send /impersonate (or /imp) and the model writes your next message as your persona.",
    sillyTavern: ["impersonate", "impersonation"],
    plain: ["write as me", "write my reply", "reply for me"],
    guide: "chats/guided-and-impersonate.md#write-your-reply-with-impersonate",
  }),
  feature({
    id: "hideMessage",
    name: "Hide a message from the AI",
    summary: "Hide from AI keeps a message out of the prompt while it stays on screen. /hide and /unhide do a range.",
    sillyTavern: ["hide message", "ghost message", "unhide"],
    plain: ["hide from ai", "exclude message", "skip message"],
    guide: "chats/messages.md#hide-a-message-from-the-ai",
  }),
  // ST-8: SillyTavern words with no Marinara equivalent get a short, true answer instead of a near miss.
  feature({
    id: "cfg",
    name: "CFG (classifier-free guidance)",
    summary:
      "Not in Marinara: chat replies have no CFG scale or negative prompt. Write standing rules into the preset or an Author's Note instead.",
    sillyTavern: ["cfg", "cfg scale", "classifier free guidance"],
    plain: [],
    guide: "data/coming-from-sillytavern.md#things-that-work-differently",
  }),
  feature({
    id: "logitBias",
    name: "Logit bias",
    summary:
      "Not in Marinara as a setting. For a service that accepts logit_bias, add it as a Custom Parameter (JSON).",
    sillyTavern: ["logit bias", "banned token", "token bias"],
    plain: [],
    guide: "prompts/generation-parameters.md#custom-parameters",
  }),
  feature({
    id: "stscript",
    name: "STscript",
    summary:
      "Not in Marinara: there is no scripting language. Slash commands run one action each, and Quick replies add one-click actions next to Send.",
    sillyTavern: ["stscript", "st script", "scripting"],
    plain: [],
    guide: "chats/slash-commands.md",
  }),
  feature({
    id: "jailbreak",
    name: "Jailbreak prompt",
    summary:
      "There is no separate jailbreak field: put those instructions in a section of your preset, or in the character's System Prompt.",
    sillyTavern: ["jailbreak", "jailbreak prompt", "jb", "nsfw prompt"],
    plain: [],
    guide: "prompts/presets.md",
  }),
  feature({
    id: "characterNote",
    name: "Character's Note",
    summary:
      "It is the character's Depth Prompt here: text put a chosen number of messages back in the chat. In the character editor's Advanced settings.",
    sillyTavern: ["character note", "characters note"],
    plain: ["depth prompt"],
    guide: "characters/creating-and-editing-characters.md#advanced",
  }),
  feature({
    id: "autoMode",
    name: "Auto mode",
    summary:
      "No auto mode: you pick who speaks next with Trigger Response. In a Conversation group, Character Exchanges lets characters talk to each other on their own.",
    sillyTavern: ["auto mode", "automode", "group auto mode"],
    plain: [],
    guide: "chats/group-chats.md",
  }),
  feature({
    id: "sillyTavern",
    name: "Coming from SillyTavern",
    summary: "What each SillyTavern feature is called here, and how to bring your characters, chats and presets.",
    // Plain words, so the row doesn't read "SillyTavern: sillytavern".
    sillyTavern: [],
    plain: ["sillytavern", "silly tavern"],
    guide: "data/coming-from-sillytavern.md",
  }),
];

/** Lowercase, apostrophes dropped, other punctuation as spaces, plural words made singular. */
export function normalizeFeatureText(value: string): string {
  return value
    .toLowerCase()
    .replace(/['’`]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => (word.length > 3 && word.endsWith("s") && !word.endsWith("ss") ? word.slice(0, -1) : word))
    .join(" ");
}

export interface FeatureMatch {
  feature: FeatureEntry;
  /** The word that matched, as written in the list. */
  term: string;
  fromSillyTavern: boolean;
  score: number;
}

const normalizedTerms = new Map<string, string>();
function normalizedTerm(term: string) {
  let out = normalizedTerms.get(term);
  if (out === undefined) {
    out = normalizeFeatureText(term);
    normalizedTerms.set(term, out);
  }
  return out;
}

/**
 * Features whose words the query uses: the whole query (320), the word inside a longer question (260),
 * or the query is the start of a word list entry while typing (230, four letters or more). Best first.
 */
export function matchFeatures(
  query: string,
  entries: readonly FeatureEntry[] = FEATURE_FINDER_ENTRIES,
): FeatureMatch[] {
  const q = normalizeFeatureText(query);
  if (q.length < 2) return [];
  const padded = ` ${q} `;
  const matches: FeatureMatch[] = [];
  for (const entry of entries) {
    let best: FeatureMatch | null = null;
    const consider = (term: string, fromSillyTavern: boolean) => {
      const t = normalizedTerm(term);
      if (!t) return;
      let score = -1;
      // A {{macro}} word needs its braces: "char" alone is looking for characters.
      if (term.includes("{") && !query.includes("{")) return;
      if (t === q) score = 320;
      else if (t.length >= 4 && !entry.wholeQuery && padded.includes(` ${t} `)) score = 260;
      else if (q.length >= 4 && t.startsWith(q)) score = 230;
      if (score < 0) return;
      // A SillyTavern word wins a tie: its row can say "SillyTavern: …".
      const weighted = score + (fromSillyTavern ? 1 : 0) + Math.min(t.length, 30) / 100;
      if (!best || weighted > best.score) best = { feature: entry, term, fromSillyTavern, score: weighted };
    };
    entry.sillyTavern.forEach((term) => consider(term, true));
    entry.plain.forEach((term) => consider(term, false));
    if (best) matches.push(best);
  }
  return matches.sort((a, b) => b.score - a.score);
}

export function findFeature(id: string): FeatureEntry | undefined {
  return FEATURE_FINDER_ENTRIES.find((entry) => entry.id === id);
}

/** "Show me" in the guide: the first action that works without an open chat, else the guide itself. */
export function featureShowStep(entry: FeatureEntry, hasActiveChat: boolean): FeatureStep {
  const action = entry.actions.find((candidate) => candidate.step.kind !== "chat-tool" || hasActiveChat);
  return action?.step ?? { kind: "docs", path: entry.guide };
}
