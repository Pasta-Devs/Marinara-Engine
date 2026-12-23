import type { BuildOptions } from "esbuild";

export function buildPackagePhoneServer(
  options: BuildOptions & { entry: string },
): Promise<{ text: string; builtins: string[] }>;
