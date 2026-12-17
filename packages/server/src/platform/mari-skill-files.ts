// Professor Mari's skill files (#10605): the built-in skills shipped under src/assets/mari-skills/ and the user's
// skills under DATA_DIR/mari-workspace/skills. services/professor-mari/builtin-skills.ts and workspace-skills.service.ts
// decide what a skill is; this module reads and writes the files for them.
import { existsSync } from "node:fs";
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";
import { writeFileAtomic } from "../utils/atomic-write.js";
import { DATA_DIR } from "../utils/data-dir.js";
import { dataPath } from "./data-layout.js";

// The assets folder is copied to `dist/assets` by `packages/server/scripts/build.mjs`, so this resolves the same way
// when the server runs from source (tsx) and from a build.
const BUILTIN_SKILLS_DIR = new URL("../assets/mari-skills/", import.meta.url);

/** The names of the regular files in the built-in skills folder. Throws when the folder cannot be read. */
export async function listBuiltinSkillFileNames(): Promise<string[]> {
  const entries = await readdir(BUILTIN_SKILLS_DIR, { withFileTypes: true });
  return entries.filter((entry) => entry.isFile()).map((entry) => entry.name);
}

export function builtinSkillFilePath(file: string): string {
  return fileURLToPath(new URL(file, BUILTIN_SKILLS_DIR));
}

export function readBuiltinSkillFile(file: string): Promise<string> {
  return readFile(new URL(file, BUILTIN_SKILLS_DIR), "utf8");
}

function rootDir() {
  return dataPath(DATA_DIR, "mariWorkspace", "skills");
}

function indexPath() {
  return join(rootDir(), "skills.json");
}

function skillDir(id: string) {
  return join(rootDir(), id);
}

export function skillFilePath(id: string) {
  return join(skillDir(id), "SKILL.md");
}

/** A readable title from an uploaded skill's file name, without its folders and extension. */
export function titleFromFileName(fileName: string | null | undefined) {
  const base = fileName ? basename(fileName).replace(/\.[^.]+$/, "") : "";
  return base.replace(/[-_]+/g, " ").trim();
}

export async function makeSkillsFolder(): Promise<void> {
  await mkdir(rootDir(), { recursive: true });
}

export async function makeSkillFolder(id: string): Promise<void> {
  await mkdir(skillDir(id), { recursive: true });
}

export function readSkillFile(id: string): Promise<string> {
  return readFile(skillFilePath(id), "utf8");
}

export function writeSkillFile(id: string, content: string): Promise<void> {
  return writeFile(skillFilePath(id), content, "utf8");
}

export function removeSkillFolder(id: string): Promise<void> {
  return rm(skillDir(id), { recursive: true, force: true });
}

export function skillIndexExists(): boolean {
  return existsSync(indexPath());
}

export function readSkillIndex(): Promise<string> {
  return readFile(indexPath(), "utf8");
}

export async function writeSkillIndex(text: string): Promise<void> {
  await mkdir(rootDir(), { recursive: true });
  // Write then rename, so a crash never leaves a half-written index.
  await writeFileAtomic(indexPath(), text);
}
