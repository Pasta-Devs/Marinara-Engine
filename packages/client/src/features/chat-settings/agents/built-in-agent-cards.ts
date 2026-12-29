// The built-in agents with a card of their own in Roleplay's Agents section. Each row is the agent's id and the name and
// description shown when the agent itself doesn't supply them. `useChatAgents` turns every row into the card's name,
// description and on/off state (`builtInAgentCards`) and into its link in the Agents jump menu.
export const BUILT_IN_AGENT_CARDS = [
  {
    id: "lorebook-keeper",
    name: "Lorebook Keeper",
    description: "ui.chat.builtInAgents.lorebookKeeper",
  },
  {
    id: "card-evolution-auditor",
    name: "Card Evolution Auditor",
    description: "ui.chat.builtInAgents.cardEvolutionAuditor",
  },
  {
    id: "prose-guardian",
    name: "Prose Guardian",
    description: "ui.chat.builtInAgents.proseGuardian",
  },
  {
    id: "director",
    name: "Narrative Director",
    description: "ui.chat.builtInAgents.narrativeDirector",
  },
  {
    id: "continuity",
    name: "Continuity Checker",
    description: "ui.chat.builtInAgents.continuityChecker",
  },
  {
    id: "html",
    name: "Immersive HTML",
    description: "ui.chat.builtInAgents.immersiveHtml",
  },
  {
    id: "knowledge-retrieval",
    name: "Knowledge Retrieval",
    description: "ui.chat.builtInAgents.knowledgeRetrieval",
  },
  {
    id: "knowledge-router",
    name: "Knowledge Router",
    description: "ui.chat.builtInAgents.knowledgeRouter",
  },
  {
    id: "expression",
    name: "Expression Engine",
    description: "ui.chat.builtInAgents.expressionEngine",
  },
  {
    id: "echo-chamber",
    name: "Echo Chamber",
    description: "ui.chat.builtInAgents.echoChamber",
  },
  {
    id: "illustrator",
    name: "Illustrator",
    description: "ui.chat.builtInAgents.illustrator",
  },
  {
    id: "spotify",
    name: "Music DJ",
    description: "ui.chat.builtInAgents.musicDj",
  },
  {
    id: "haptic",
    name: "Haptic Feedback",
    description: "ui.chat.builtInAgents.hapticFeedback",
  },
] as const;

export type BuiltInAgentCardId = (typeof BUILT_IN_AGENT_CARDS)[number]["id"];

export interface BuiltInAgentCard {
  name: string;
  description: string;
  active: boolean;
}
