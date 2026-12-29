// The FAQ on Home: which questions there are, and their texts in the language of the interface.
//
// An entry holds localization keys, never sentences: the words are in en.json under `ui.faq`. The ids are what Search
// and saved links point at, so an entry keeps its id when its question is reworded.
import { RUNS_ON_PHONE } from "./build-flags";

export type FaqCategory = "topIssue" | "setup" | "connections" | "basics" | "agents" | "images" | "game" | "other";

interface FaqItem {
  id: string;
  category: FaqCategory;
  questionKey: string;
  answerKey: string;
  bulletKeys?: readonly string[];
  docsAccess?: boolean;
}

const CATEGORY_KEYS: Record<FaqCategory, string> = {
  topIssue: "ui.faq.categories.topIssue",
  setup: "ui.faq.categories.setup",
  connections: "ui.faq.categories.connections",
  basics: "ui.faq.categories.basics",
  agents: "ui.faq.categories.agents",
  images: "ui.faq.categories.images",
  game: "ui.faq.categories.game",
  other: "ui.faq.categories.other",
};

/** Answers about what a phone's own core does not have: installers, the updater, local models, sprites and Calls. */
const NOT_ON_PHONE: ReadonlySet<string> = new Set([
  "sidecar-cpu-fallback",
  "antivirus-installer",
  "blank-page-localhost",
  "update-without-installer",
  "android-apk-termux",
  "pnpm-install-bat",
  "where-data-lives",
  "character-sprites",
  "mobile-app",
  "conversation-audio-calls",
]);

const ALL_FAQ_ITEMS: readonly FaqItem[] = [
  {
    id: "connect-model",
    category: "topIssue",
    questionKey: "ui.faq.connectModel.question",
    answerKey: "ui.faq.connectModel.answer",
    bulletKeys: [
      "ui.faq.connectModel.account",
      "ui.faq.connectModel.main",
      "ui.faq.connectModel.oneChat",
      "ui.faq.connectModel.ownServer",
    ],
  },
  {
    id: "game-mode-model",
    category: "topIssue",
    questionKey: "ui.faq.gameModel.question",
    answerKey: "ui.faq.gameModel.answer",
    bulletKeys: [
      "ui.faq.gameModel.strong",
      "ui.faq.gameModel.cheap",
      "ui.faq.gameModel.avoid",
      "ui.faq.gameModel.later",
    ],
  },
  {
    id: "agent-max-length",
    category: "topIssue",
    questionKey: "ui.faq.agentLength.question",
    answerKey: "ui.faq.agentLength.answer",
    bulletKeys: ["ui.faq.agentLength.maxOutput", "ui.faq.agentLength.model", "ui.faq.agentLength.enabled"],
  },
  {
    id: "sidecar-cpu-fallback",
    category: "topIssue",
    questionKey: "ui.faq.gpuFallback.question",
    answerKey: "ui.faq.gpuFallback.answer",
    bulletKeys: ["ui.faq.gpuFallback.slower", "ui.faq.gpuFallback.skip", "ui.faq.gpuFallback.notStarting"],
  },
  {
    id: "find-documentation",
    category: "setup",
    questionKey: "ui.faq.documentation.question",
    answerKey: "ui.faq.documentation.answer",
    bulletKeys: ["ui.faq.documentation.open", ...(RUNS_ON_PHONE ? [] : ["ui.faq.documentation.onDisk"])],
    docsAccess: true,
  },
  {
    id: "antivirus-installer",
    category: "setup",
    questionKey: "ui.faq.antivirus.question",
    answerKey: "ui.faq.antivirus.answer",
    bulletKeys: [
      "ui.faq.antivirus.exclusions",
      "ui.faq.antivirus.sources",
      "ui.faq.antivirus.restore",
      "ui.faq.antivirus.secondOpinion",
    ],
  },
  {
    id: "blank-page-localhost",
    category: "setup",
    questionKey: "ui.faq.blankPage.question",
    answerKey: "ui.faq.blankPage.answer",
    bulletKeys: ["ui.faq.blankPage.hardRefresh", "ui.faq.blankPage.restart", "ui.faq.blankPage.refreshApp"],
  },
  {
    id: "update-without-installer",
    category: "setup",
    questionKey: "ui.faq.manualUpdate.question",
    answerKey: "ui.faq.manualUpdate.answer",
    bulletKeys: ["ui.faq.manualUpdate.zip", "ui.faq.manualUpdate.git", "ui.faq.manualUpdate.settings"],
  },
  {
    id: "android-apk-termux",
    category: "setup",
    questionKey: "ui.faq.androidApk.question",
    answerKey: "ui.faq.androidApk.answer",
    bulletKeys: [
      "ui.faq.androidApk.app",
      "ui.faq.androidApk.termux",
      "ui.faq.androidApk.termuxStart",
      "ui.faq.androidApk.move",
    ],
  },
  {
    id: "pnpm-install-bat",
    category: "setup",
    questionKey: "ui.faq.pnpmNotFound.question",
    answerKey: "ui.faq.pnpmNotFound.answer",
    bulletKeys: ["ui.faq.pnpmNotFound.install", "ui.faq.pnpmNotFound.termux", "ui.faq.pnpmNotFound.wait"],
  },
  {
    id: "google-cloud-credit",
    category: "connections",
    questionKey: "ui.faq.googleCredit.question",
    answerKey: "ui.faq.googleCredit.answer",
    bulletKeys: ["ui.faq.googleCredit.vertex", "ui.faq.googleCredit.gemini"],
  },
  {
    id: "best-local-model",
    category: "connections",
    questionKey: "ui.faq.localModel.question",
    answerKey: "ui.faq.localModel.answer",
    bulletKeys: ["ui.faq.localModel.instructions", "ui.faq.localModel.small"],
  },
  {
    id: "long-context-models",
    category: "connections",
    questionKey: "ui.faq.longContext.question",
    answerKey: "ui.faq.longContext.answer",
    bulletKeys: ["ui.faq.longContext.contextWindow", "ui.faq.longContext.server"],
  },
  {
    id: "bigger-agent-model",
    category: "connections",
    questionKey: "ui.faq.agentModel.question",
    answerKey: "ui.faq.agentModel.answer",
    bulletKeys: ["ui.faq.agentModel.oneAgent", "ui.faq.agentModel.fallback"],
  },
  {
    id: "reverse-proxy",
    category: "connections",
    questionKey: "ui.faq.proxy.question",
    answerKey: "ui.faq.proxy.answer",
    bulletKeys: ["ui.faq.proxy.claude", "ui.faq.proxy.address", "ui.faq.proxy.service"],
  },
  {
    id: "nanogpt-401",
    category: "connections",
    questionKey: "ui.faq.unauthorized.question",
    answerKey: "ui.faq.unauthorized.answer",
    bulletKeys: ["ui.faq.unauthorized.replaceKey", "ui.faq.unauthorized.sameService"],
  },
  {
    id: "sampler-settings",
    category: "basics",
    questionKey: "ui.faq.samplers.question",
    answerKey: "ui.faq.samplers.answer",
    bulletKeys: [
      "ui.faq.samplers.switches",
      "ui.faq.samplers.refused",
      "ui.faq.samplers.saveDefault",
      "ui.faq.samplers.custom",
      "ui.faq.samplers.agents",
    ],
  },
  {
    id: "chat-settings-location",
    category: "basics",
    questionKey: "ui.faq.chatSettings.question",
    answerKey: "ui.faq.chatSettings.answer",
    bulletKeys: ["ui.faq.chatSettings.moveButton", "ui.faq.chatSettings.popOut", "ui.faq.chatSettings.phone"],
  },
  {
    id: "enable-agents",
    category: "basics",
    questionKey: "ui.faq.enableAgents.question",
    answerKey: "ui.faq.enableAgents.answer",
    bulletKeys: ["ui.faq.enableAgents.get", "ui.faq.enableAgents.add", "ui.faq.enableAgents.modes"],
  },
  {
    id: "macro-list",
    category: "basics",
    questionKey: "ui.faq.macros.question",
    answerKey: "ui.faq.macros.answer",
    bulletKeys: ["ui.faq.macros.expand"],
  },
  {
    id: "same-character-chats",
    category: "basics",
    questionKey: "ui.faq.switchChats.question",
    answerKey: "ui.faq.switchChats.answer",
    bulletKeys: ["ui.faq.switchChats.recent", "ui.faq.switchChats.branches", "ui.faq.switchChats.newBranch"],
  },
  {
    id: "chat-ui-colors",
    category: "basics",
    questionKey: "ui.faq.colors.question",
    answerKey: "ui.faq.colors.answer",
    bulletKeys: ["ui.faq.colors.widgets", "ui.faq.colors.text", "ui.faq.colors.tracker"],
  },
  {
    id: "where-data-lives",
    category: "basics",
    questionKey: "ui.faq.dataFolder.question",
    answerKey: "ui.faq.dataFolder.answer",
    bulletKeys: ["ui.faq.dataFolder.contents", "ui.faq.dataFolder.guide", "ui.faq.dataFolder.backup"],
  },
  {
    id: "hide-message-from-prompt",
    category: "basics",
    questionKey: "ui.faq.hideMessage.question",
    answerKey: "ui.faq.hideMessage.answer",
    bulletKeys: ["ui.faq.hideMessage.visible", "ui.faq.hideMessage.group"],
  },
  {
    id: "sillytavern-import",
    category: "basics",
    questionKey: "ui.faq.sillyTavern.question",
    answerKey: "ui.faq.sillyTavern.answer",
    bulletKeys: [
      ...(RUNS_ON_PHONE ? [] : ["ui.faq.sillyTavern.folder"]),
      "ui.faq.sillyTavern.files",
      "ui.faq.sillyTavern.branches",
      "ui.faq.sillyTavern.leftOut",
    ],
  },
  {
    id: "attribute-scale",
    category: "basics",
    questionKey: "ui.faq.attributes.question",
    answerKey: "ui.faq.attributes.answer",
    bulletKeys: ["ui.faq.attributes.where", "ui.faq.attributes.game"],
  },
  {
    id: "prose-guardian-user-voice",
    category: "agents",
    questionKey: "ui.faq.proseGuardian.question",
    answerKey: "ui.faq.proseGuardian.answer",
    bulletKeys: [
      "ui.faq.proseGuardian.rules",
      "ui.faq.proseGuardian.hold",
      "ui.faq.proseGuardian.compare",
      "ui.faq.proseGuardian.continuity",
    ],
  },
  {
    id: "narrative-director-captures-messages",
    category: "agents",
    questionKey: "ui.faq.pushStory.question",
    answerKey: "ui.faq.pushStory.answer",
    bulletKeys: ["ui.faq.pushStory.choose", "ui.faq.pushStory.once", "ui.faq.pushStory.secretPlot"],
  },
  {
    id: "music-dj",
    category: "agents",
    questionKey: "ui.faq.music.question",
    answerKey: "ui.faq.music.answer",
    bulletKeys: ["ui.faq.music.sources", "ui.faq.music.needs", "ui.faq.music.procedural", "ui.faq.music.player"],
  },
  {
    id: "comfyui-illustrator-setup",
    category: "images",
    questionKey: "ui.faq.comfyui.question",
    answerKey: "ui.faq.comfyui.answer",
    bulletKeys: [
      "ui.faq.comfyui.workflow",
      "ui.faq.comfyui.placeholders",
      "ui.faq.comfyui.timeout",
      "ui.faq.comfyui.guide",
    ],
  },
  {
    id: "image-resolution",
    category: "images",
    questionKey: "ui.faq.imageSize.question",
    answerKey: "ui.faq.imageSize.answer",
    bulletKeys: ["ui.faq.imageSize.selfies"],
  },
  {
    id: "booru-prompts",
    category: "images",
    questionKey: "ui.faq.pictureModes.question",
    answerKey: "ui.faq.pictureModes.answer",
    bulletKeys: ["ui.faq.pictureModes.default", "ui.faq.pictureModes.oneChat", "ui.faq.pictureModes.allChats"],
  },
  {
    id: "character-sprites",
    category: "images",
    questionKey: "ui.faq.sprites.question",
    answerKey: "ui.faq.sprites.answer",
    bulletKeys: ["ui.faq.sprites.model", "ui.faq.sprites.expression"],
  },
  {
    id: "game-invalid-json",
    category: "game",
    questionKey: "ui.faq.gameSetup.question",
    answerKey: "ui.faq.gameSetup.answer",
    bulletKeys: ["ui.faq.gameSetup.repair", "ui.faq.gameSetup.shorten"],
  },
  {
    id: "game-editability",
    category: "game",
    questionKey: "ui.faq.editGame.question",
    answerKey: "ui.faq.editGame.answer",
    bulletKeys: ["ui.faq.editGame.save", "ui.faq.editGame.sessions", "ui.faq.editGame.goBack"],
  },
  {
    id: "game-party-members",
    category: "game",
    questionKey: "ui.faq.partyMembers.question",
    answerKey: "ui.faq.partyMembers.answer",
    bulletKeys: ["ui.faq.partyMembers.ask", "ui.faq.partyMembers.card", "ui.faq.partyMembers.remove"],
  },
  {
    id: "game-background",
    category: "game",
    questionKey: "ui.faq.gameBackground.question",
    answerKey: "ui.faq.gameBackground.answer",
    bulletKeys: ["ui.faq.gameBackground.needs", "ui.faq.gameBackground.own"],
  },
  {
    id: "talk-to-gm",
    category: "game",
    questionKey: "ui.faq.talkToGm.question",
    answerKey: "ui.faq.talkToGm.answer",
    bulletKeys: ["ui.faq.talkToGm.use", "ui.faq.talkToGm.turnOff"],
  },
  {
    id: "session-summary",
    category: "game",
    questionKey: "ui.faq.session.question",
    answerKey: "ui.faq.session.answer",
    bulletKeys: ["ui.faq.session.pause"],
  },
  {
    id: "content-filtering",
    category: "other",
    questionKey: "ui.faq.contentFiltering.question",
    answerKey: "ui.faq.contentFiltering.answer",
  },
  {
    id: "shared-gpu",
    category: "other",
    questionKey: "ui.faq.sharedGpu.question",
    answerKey: "ui.faq.sharedGpu.answer",
    bulletKeys: ["ui.faq.sharedGpu.elsewhere", "ui.faq.sharedGpu.game"],
  },
  {
    id: "mobile-app",
    category: "other",
    questionKey: "ui.faq.mobileApp.question",
    answerKey: "ui.faq.mobileApp.answer",
    bulletKeys: ["ui.faq.mobileApp.download", "ui.faq.mobileApp.browser"],
  },
  {
    id: "tts-support",
    category: "other",
    questionKey: "ui.faq.voices.question",
    answerKey: "ui.faq.voices.answer",
    bulletKeys: ["ui.faq.voices.setUp", "ui.faq.voices.speak", "ui.faq.voices.autoPlay"],
  },
  {
    id: "conversation-audio-calls",
    category: "other",
    questionKey: "ui.faq.audioCalls.question",
    answerKey: "ui.faq.audioCalls.answer",
    bulletKeys: [
      "ui.faq.audioCalls.turnOn",
      "ui.faq.audioCalls.voice",
      "ui.faq.audioCalls.whisper",
      "ui.faq.audioCalls.input",
      "ui.faq.audioCalls.ring",
    ],
  },
  {
    id: "translations",
    category: "other",
    questionKey: "ui.faq.languages.question",
    answerKey: "ui.faq.languages.answer",
    bulletKeys: ["ui.faq.languages.app", "ui.faq.languages.chats", "ui.faq.languages.translate"],
  },
  {
    id: "bug-reports",
    category: "other",
    questionKey: "ui.faq.bugReports.question",
    answerKey: "ui.faq.bugReports.answer",
    bulletKeys: ["ui.faq.bugReports.discord", "ui.faq.bugReports.phone"],
  },
];

const HOME_FAQ_ITEMS = RUNS_ON_PHONE ? ALL_FAQ_ITEMS.filter((item) => !NOT_ON_PHONE.has(item.id)) : ALL_FAQ_ITEMS;

/** An entry as the FAQ and Search show it. */
export interface HomeFaqEntry {
  id: string;
  category: FaqCategory;
  categoryLabel: string;
  question: string;
  answer: string;
  bullets: string[];
  /** Shows the folder of the guides and an "Open Documentation" button under the answer. */
  docsAccess: boolean;
  /** The question in English, for Professor Mari's context. */
  englishQuestion: string;
  /** What a search reads: the texts in the language of the interface, then in English. Lower case. */
  searchQuestion: string;
  searchText: string;
}

/** The FAQ in the language of `t`. */
export function readHomeFaq(t: (key: string, options?: { lng: string }) => string): HomeFaqEntry[] {
  const english = { lng: "en" };
  return HOME_FAQ_ITEMS.map(({ id, category, questionKey, answerKey, bulletKeys = [], docsAccess = false }) => {
    const keys = [questionKey, answerKey, ...bulletKeys, CATEGORY_KEYS[category]];
    const question = t(questionKey);
    const englishQuestion = t(questionKey, english);
    return {
      id,
      category,
      categoryLabel: t(CATEGORY_KEYS[category]),
      question,
      answer: t(answerKey),
      bullets: bulletKeys.map((key) => t(key)),
      docsAccess,
      englishQuestion,
      searchQuestion: `${question} ${englishQuestion}`.toLowerCase(),
      searchText: [...keys.map((key) => t(key)), ...keys.map((key) => t(key, english))].join(" ").toLowerCase(),
    };
  });
}
