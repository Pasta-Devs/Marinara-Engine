import type {
  Message,
  AvatarCrop,
  CombatIconChoice,
  ReplyCheckupFinding,
  ReplyCheckupLink,
} from "@marinara-engine/shared";

export type CharacterMap = Map<
  string,
  {
    library?: "character" | "persona";
    name: string;
    /** Conversation-only cosmetic display name (extensions.convoDisplayName). */
    convoDisplayName?: string;
    phoneticName?: string;
    description?: string;
    personality?: string;
    backstory?: string;
    appearance?: string;
    scenario?: string;
    example?: string;
    avatarUrl: string | null;
    nameColor?: string;
    dialogueColor?: string;
    boxColor?: string;
    avatarCrop?: AvatarCrop | null;
    conversationStatus?: "online" | "idle" | "dnd" | "offline";
    conversationActivity?: string;
    /** Alternative names/nicknames for inline name coloring. */
    nameAliases?: string[];
  }
>;

export type PersonaInfo = {
  library?: "character" | "persona";
  id?: string;
  source?: "persona" | "character";
  name: string;
  /** Conversation-only cosmetic display name (persona.convoDisplayName). */
  convoDisplayName?: string;
  phoneticName?: string;
  description?: string;
  personality?: string;
  backstory?: string;
  appearance?: string;
  scenario?: string;
  avatarUrl?: string;
  avatarCrop?: AvatarCrop | null;
  /**
   * The avatar is the picture of a wardrobe item this chat has the persona wear (#10274). It shows on old user
   * messages too, in place of the avatar frozen in their snapshot.
   */
  wardrobeAvatar?: true;
  /** The card's Game Mode Icon choice; missing means the avatar. */
  combatIcon?: CombatIconChoice | null;
  /** Other names the persona goes by, for inline name coloring. */
  nameAliases?: string[];
  nameColor?: string;
  dialogueColor?: string;
  boxColor?: string;
  conversationStatus?: "online" | "idle" | "dnd" | "offline";
  conversationActivity?: string;
};

export type PeekPromptData = {
  chatId?: string;
  /** The character whose reply is inspected in a one-by-one group chat. */
  characterId?: string;
  messages: Array<{ role: string; content: string }>;
  /** Decision statements with no answer for this turn, which read as no in the preview. */
  decisions?: { unanswered: string[]; dropped?: string[]; decisionModelSet: boolean };
  chatMode?: string;
  parameters: unknown;
  source?: "cached" | "live_preview" | "raw_messages";
  exact?: boolean;
  generationInfo?: {
    model?: string;
    provider?: string;
    temperature?: number | null;
    maxTokens?: number | null;
    showThoughts?: boolean | null;
    reasoningEffort?: string | null;
    verbosity?: string | null;
    serviceTier?: string | null;
    assistantPrefill?: string | null;
    tokensPrompt?: number | null;
    tokensCompletion?: number | null;
    tokensLastRequestInput?: number | null;
    requestCount?: number;
    tokensCachedPrompt?: number | null;
    tokensCacheWritePrompt?: number | null;
    durationMs?: number | null;
    finishReason?: string | null;
  } | null;
  /** The saved reply's request body as it went out (chat completions services). */
  requestBody?: Record<string, unknown> | null;
  agentNote?: string;
  /** R2: the checkup of the reply this prompt produced, shown in the Peek header. */
  checkup?: { findings: ReplyCheckupFinding[]; onLink: (link: ReplyCheckupLink) => void };
};

export type MessageWithSwipes = Message & {
  swipes?: Array<{ id: string; content: string }>;
};

export type ExpressionAvatarResolver = (message: MessageWithSwipes, characterId: string) => string | null;

export type MessageSelectionToggle = {
  messageId: string;
  orderIndex: number;
  checked: boolean;
  shiftKey: boolean;
};
