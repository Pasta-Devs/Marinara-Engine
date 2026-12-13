// Claude Code's version numbers and the models in its cached catalog, read without Node: installed-cli.ts finds the
// install and reads the catalog files.

export interface ClaudeCatalogModel {
  id: string;
  name: string;
}

const MODEL_ID_RE = /^[a-z0-9][a-z0-9._-]{0,127}(?:\[1m\])?$/iu;

export function parseVersion(text: string): number[] | null {
  const match = /(\d+)\.(\d+)\.(\d+)/u.exec(text);
  return match ? match.slice(1, 4).map(Number) : null;
}

/** Numeric comparison of the first `x.y.z` in each string; NaN when either has none. */
export function compareVersions(a: string, b: string): number {
  const left = parseVersion(a);
  const right = parseVersion(b);
  if (!left || !right) return Number.NaN;
  for (let i = 0; i < 3; i++) if (left[i] !== right[i]) return left[i]! - right[i]!;
  return 0;
}

/** The catalog models the Claude Code build `cliVersion` can run, named for the model list. */
export function catalogModels(models: unknown[], cliVersion: string | null): ClaudeCatalogModel[] {
  const result: ClaudeCatalogModel[] = [];
  for (const raw of models) {
    const model = raw as { id?: unknown; name?: unknown; min_claude_code_version?: unknown };
    if (typeof model.id !== "string" || !MODEL_ID_RE.test(model.id)) continue;
    const minVersion = typeof model.min_claude_code_version === "string" ? model.min_claude_code_version : null;
    if (minVersion && cliVersion && compareVersions(cliVersion, minVersion) < 0) continue;
    const name = typeof model.name === "string" && model.name.trim() ? `Claude ${model.name.trim()}` : model.id;
    result.push({ id: model.id, name });
  }
  return result;
}
