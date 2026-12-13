import { rm, mkdir, readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { basename, join } from "node:path";
import type {
  MariWorkspaceSkillDetail,
  MariWorkspaceSkillSummary,
  MariWorkspaceSkillsResponse,
} from "@marinara-engine/shared";
import { DATA_DIR } from "../../utils/data-dir.js";
import { dataPath } from "../../platform/data-layout.js";
import { now } from "../../utils/id-generator.js";
import { logger } from "../../lib/logger.js";
import { BUILTIN_SKILL_ID_PREFIX, builtinSkillTimestamp, loadBuiltinSkills } from "./builtin-skills.js";
import { parseSkillFrontmatter as parseFrontmatter, skillInstructions } from "./skill-frontmatter.js";
import { writeFileAtomic } from "../../utils/atomic-write.js";
import {
  appendSkillIdSuffix,
  assertSafeSkillId,
  buildSkillContent,
  EXAMPLE_SKILL,
  MAX_SKILL_CONTENT_LENGTH,
  MAX_SKILL_DESCRIPTION_LENGTH,
  normalizeDescription,
  normalizeSkillId,
  normalizeSkillName,
  titleFromBody,
  type SkillDraft,
  type SkillRecord,
  type SkillUpdate,
} from "./workspace-skill-format.js";
import { utf8ByteLength } from "@marinara-engine/shared";

// One seed per process, so two first calls cannot both seed and the late one overwrite a user edit.
let seeding: Promise<void> | null = null;

function rootDir() {
  return dataPath(DATA_DIR, "mariWorkspace", "skills");
}

function indexPath() {
  return join(rootDir(), "skills.json");
}

function skillDir(id: string) {
  return join(rootDir(), id);
}

function skillFilePath(id: string) {
  return join(skillDir(id), "SKILL.md");
}

function titleFromFileName(fileName: string | null | undefined) {
  const base = fileName ? basename(fileName).replace(/\.[^.]+$/, "") : "";
  return base.replace(/[-_]+/g, " ").trim();
}

function summarizeRecord(record: SkillRecord, content: string): MariWorkspaceSkillSummary {
  return {
    id: record.id,
    name: record.name,
    description: record.description,
    enabled: record.enabled,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
    size: utf8ByteLength(content),
    filePath: skillFilePath(record.id),
    origin: "user",
  };
}

export class ProfessorMariWorkspaceSkillsService {
  async list(): Promise<MariWorkspaceSkillsResponse> {
    await this.ensureStorage();
    const records = await this.readRecords();
    const diagnostics: string[] = [];
    const skills: MariWorkspaceSkillDetail[] = [];

    // Shipped skills come first: the prompt index is capped, and a built-in is how
    // Mari knows a task has a procedure at all, so a long user list must not push
    // one out. They are read from the app's assets, never from DATA_DIR, so an
    // update replaces the text and a user cannot fork it by accident.
    const builtins = await loadBuiltinSkills();
    diagnostics.push(...builtins.diagnostics);
    const userIds = new Set(records.map((record) => record.id));
    for (const skill of builtins.skills) {
      if (userIds.has(skill.id)) {
        // Only reachable from a hand-edited or pre-existing index; say so instead of
        // letting one skill silently win.
        diagnostics.push(
          `Built-in skill ${skill.name} is hidden by one of your own skills with the same id (${skill.id}).`,
        );
        continue;
      }
      skills.push({
        id: skill.id,
        name: skill.name,
        description: skill.description,
        enabled: true,
        createdAt: builtinSkillTimestamp(),
        updatedAt: builtinSkillTimestamp(),
        size: utf8ByteLength(skill.content),
        filePath: skill.filePath,
        origin: "builtin",
        content: skill.content,
      });
    }

    for (const record of records) {
      try {
        const content = await readFile(skillFilePath(record.id), "utf8");
        skills.push({ ...summarizeRecord(record, content), content: skillInstructions(content) });
      } catch (err) {
        diagnostics.push(`Skill ${record.name} could not be read: ${err instanceof Error ? err.message : String(err)}`);
      }
    }

    return { skills, diagnostics };
  }

  async create(input: SkillDraft): Promise<MariWorkspaceSkillDetail> {
    await this.ensureStorage();
    this.assertContent(input.content);
    const records = await this.readRecords();
    const frontmatter = parseFrontmatter(input.content);
    const name = normalizeSkillName(
      input.name ?? frontmatter.name,
      titleFromBody(input.content) || titleFromFileName(input.fileName),
    );
    const id = this.uniqueId(this.userSkillIdCandidate(name), records);
    const description = normalizeDescription(input.description, input.content);
    const timestamp = now();
    const record: SkillRecord = {
      id,
      name,
      description,
      enabled: input.enabled ?? true,
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    const content = buildSkillContent({ name, description, content: input.content });
    await mkdir(skillDir(id), { recursive: true });
    await writeFile(skillFilePath(id), content, "utf8");
    await this.writeRecords([...records, record]);
    return { ...summarizeRecord(record, content), content: skillInstructions(content) };
  }

  async update(id: string, input: SkillUpdate): Promise<MariWorkspaceSkillDetail> {
    await this.ensureStorage();
    await this.assertNotBuiltin(id);
    const safeId = assertSafeSkillId(id);
    const records = await this.readRecords();
    const index = records.findIndex((record) => record.id === safeId);
    if (index < 0) throw new Error("Skill not found");
    const current = records[index]!;

    const previousContent = await readFile(skillFilePath(current.id), "utf8");
    const nextContentSource = input.content ?? skillInstructions(previousContent);
    if (input.content !== undefined && input.content !== null) this.assertContent(input.content);
    const name = normalizeSkillName(
      input.name ?? parseFrontmatter(nextContentSource).name ?? current.name,
      current.name,
    );
    const description = normalizeDescription(input.description ?? current.description, nextContentSource);
    const nextRecord: SkillRecord = {
      ...current,
      name,
      description,
      enabled: input.enabled ?? current.enabled,
      updatedAt: now(),
    };
    const nextContent = buildSkillContent({ name, description, content: nextContentSource });
    await writeFile(skillFilePath(current.id), nextContent, "utf8");
    const nextRecords = [...records];
    nextRecords[index] = nextRecord;
    await this.writeRecords(nextRecords);
    return { ...summarizeRecord(nextRecord, nextContent), content: skillInstructions(nextContent) };
  }

  async delete(id: string): Promise<void> {
    await this.ensureStorage();
    await this.assertNotBuiltin(id);
    const safeId = assertSafeSkillId(id);
    const records = await this.readRecords();
    const record = records.find((entry) => entry.id === safeId);
    if (!record) throw new Error("Skill not found");
    await rm(skillDir(record.id), { recursive: true, force: true });
    await this.writeRecords(records.filter((entry) => entry.id !== record.id));
  }

  private async ensureStorage() {
    seeding ??= this.seedExample().catch((err: unknown) => {
      seeding = null;
      throw err;
    });
    await seeding;
  }

  private async seedExample() {
    await mkdir(rootDir(), { recursive: true });
    if (existsSync(indexPath())) return;
    const { id, description, content } = EXAMPLE_SKILL;
    const timestamp = now();
    await mkdir(skillDir(id), { recursive: true });
    await writeFile(skillFilePath(id), buildSkillContent({ name: id, description, content }), "utf8");
    await this.writeRecords([
      { id, name: id, description, enabled: false, createdAt: timestamp, updatedAt: timestamp },
    ]);
  }

  /** A shipped skill is read-only unless a user record owns the id (a legacy squat must be repairable). */
  async isReadOnly(id: string): Promise<boolean> {
    await this.ensureStorage();
    const records = await this.readRecords();
    if (records.some((record) => record.id === id)) return false;
    return (await loadBuiltinSkills()).skills.some((skill) => skill.id === id);
  }

  private async assertNotBuiltin(id: string) {
    if (await this.isReadOnly(id)) {
      throw new Error("Built-in skills are read-only. Copy it into a new skill to change it.");
    }
  }

  /**
   * A user skill may not take the reserved `builtin-` prefix. The rewritten name is
   * re-capped at 64 characters, the id limit `assertSafeSkillId` enforces: without
   * this, a 64-character name becomes a 69-character id that update and delete reject.
   */
  private userSkillIdCandidate(name: string) {
    if (!name.startsWith(BUILTIN_SKILL_ID_PREFIX)) return name;
    return `user-${name}`.slice(0, 64).replace(/-+$/g, "");
  }

  private async readRecords(): Promise<SkillRecord[]> {
    if (!existsSync(indexPath())) return [];
    try {
      const parsed = JSON.parse(await readFile(indexPath(), "utf8")) as unknown;
      if (!Array.isArray(parsed)) return [];
      const records: SkillRecord[] = [];
      const usedIds = new Set<string>();
      for (const entry of parsed.filter(
        (entry): entry is Partial<SkillRecord> => !!entry && typeof entry === "object",
      )) {
        const baseId = normalizeSkillId(typeof entry.id === "string" ? entry.id : entry.name, "skill");
        let id = baseId;
        let suffix = 2;
        while (usedIds.has(id)) {
          id = appendSkillIdSuffix(baseId, suffix);
          suffix += 1;
        }
        usedIds.add(id);
        records.push({
          id,
          name: normalizeSkillName(entry.name, "skill"),
          description:
            typeof entry.description === "string" && entry.description.trim()
              ? entry.description.slice(0, MAX_SKILL_DESCRIPTION_LENGTH)
              : "User-defined Professor Mari skill.",
          enabled: entry.enabled !== false,
          createdAt: typeof entry.createdAt === "string" ? entry.createdAt : now(),
          updatedAt: typeof entry.updatedAt === "string" ? entry.updatedAt : now(),
        });
      }
      return records;
    } catch (err) {
      logger.warn(err, "[Professor Mari] failed to read workspace skill index");
      return [];
    }
  }

  private async writeRecords(records: SkillRecord[]) {
    await mkdir(rootDir(), { recursive: true });
    // Write then rename, so a crash never leaves a half-written index.
    await writeFileAtomic(indexPath(), JSON.stringify(records, null, 2));
  }

  private uniqueId(baseName: string, records: SkillRecord[]) {
    const existing = new Set(records.map((record) => record.id));
    let id = baseName;
    let suffix = 2;
    while (existing.has(id)) {
      id = appendSkillIdSuffix(baseName, suffix);
      suffix += 1;
    }
    return id;
  }

  private assertContent(content: string) {
    if (!skillInstructions(content)) throw new Error("Skill instructions are required.");
    if (content.length > MAX_SKILL_CONTENT_LENGTH) {
      throw new Error(`Skill content must be ${MAX_SKILL_CONTENT_LENGTH} characters or fewer.`);
    }
  }
}

let singleton: ProfessorMariWorkspaceSkillsService | null = null;
export function getProfessorMariWorkspaceSkillsService() {
  if (!singleton) singleton = new ProfessorMariWorkspaceSkillsService();
  return singleton;
}
