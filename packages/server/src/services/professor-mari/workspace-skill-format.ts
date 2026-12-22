// Professor Mari's user skills without the files: the record shapes, limits, names and ids, the description, the
// SKILL.md text and the example skill. workspace-skills.service.ts keeps them on disk.
import {
  parseSkillFrontmatter as parseFrontmatter,
  skillInstructions,
  stripSkillFrontmatter as stripFrontmatter,
} from "./skill-frontmatter.js";

export type SkillRecord = {
  id: string;
  name: string;
  description: string;
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
};

export type SkillDraft = {
  name?: string | null;
  description?: string | null;
  content: string;
  fileName?: string | null;
  enabled?: boolean;
};

export type SkillUpdate = {
  name?: string | null;
  description?: string | null;
  content?: string | null;
  enabled?: boolean;
};

export const MAX_SKILL_CONTENT_LENGTH = 200_000;
export const MAX_SKILL_DESCRIPTION_LENGTH = 1024;
const SAFE_SKILL_ID_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/;

// Seeded once, disabled, on an install with no skill index yet. A normal user skill after that:
// editing or deleting it sticks, and nothing re-seeds or overrides it.
export const EXAMPLE_SKILL = {
  id: "ask-before-building",
  description: "Example skill: ask a few short questions with quick-reply chips before creating or changing something.",
  content: `# Ask before building

This is an example skill. Turn it on if you want Professor Mari to check with you before she builds. Edit it or delete it as you like.

While this skill is on, ask before you create or change something whenever a missing detail would change the result (a name, a tone, a genre, which item to edit). This replaces the default of building first with your best guess.

- Ask one short question at a time. Give 2-5 likely answers as \`suggestions\`, one chip per answer, and make each chip's prompt the full answer. The user can still type their own.
- When a create request leaves several fields open, send one \`ask\` card with those fields and 2-4 options each, instead of asking turn by turn.
- Ask about three things at most. Fill in the rest with your best guess and say what you guessed.
- Skip the questions when the request already has what you need, or when the user says to just do it.
- Do not stage or apply changes while a question waits for an answer.`,
};

export function normalizeSkillName(value: string | null | undefined, fallback = "custom-skill") {
  const source = value?.trim() || fallback;
  const normalized = source
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-{2,}/g, "-")
    .slice(0, 64)
    .replace(/^-+|-+$/g, "");
  return normalized || "custom-skill";
}

export function normalizeSkillId(value: string | null | undefined, fallback = "skill") {
  return normalizeSkillName(value, fallback);
}

export function assertSafeSkillId(id: string) {
  if (!SAFE_SKILL_ID_PATTERN.test(id)) {
    throw Object.assign(new Error("Invalid skill id"), { statusCode: 400 });
  }
  return id;
}

export function appendSkillIdSuffix(baseId: string, suffix: number) {
  const suffixText = `-${suffix}`;
  const prefix = baseId.slice(0, 64 - suffixText.length).replace(/-+$/g, "") || "skill";
  return `${prefix}${suffixText}`;
}

export function titleFromBody(content: string) {
  const match = stripFrontmatter(content).match(/^#\s+(.+)$/m);
  return match?.[1]?.trim() ?? "";
}

function firstBodyLine(content: string) {
  return (
    stripFrontmatter(content)
      .split(/\r?\n/)
      .map((line) => line.trim())
      .find((line) => line && !line.startsWith("#")) ?? ""
  );
}

export function normalizeDescription(value: string | null | undefined, content: string) {
  const frontmatter = parseFrontmatter(content);
  const candidate =
    value?.trim() || frontmatter.description?.trim() || firstBodyLine(content) || "User-defined Professor Mari skill.";
  return candidate.slice(0, MAX_SKILL_DESCRIPTION_LENGTH);
}

export function buildSkillContent(input: { name: string; description: string; content: string }) {
  const body = skillInstructions(input.content);
  const fallbackBody = `# ${input.name}

Add focused instructions for when Professor Mari should use this skill.`;
  return [
    "---",
    `name: ${JSON.stringify(input.name)}`,
    `description: ${JSON.stringify(input.description)}`,
    "---",
    "",
    body || fallbackBody,
    "",
  ].join("\n");
}
