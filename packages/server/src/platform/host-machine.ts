// Facts about the machine the server runs on (#10605): its operating system, its name, the account's home folder and
// its network interfaces, with the routing table and interface links Docker leaves under /proc and /sys on Linux.
// middleware/ip-allowlist.ts decides what the network facts mean for access.
import { execFileSync } from "node:child_process";
import { readFileSync, readlinkSync } from "node:fs";
import { arch, homedir, hostname, networkInterfaces, platform, release } from "node:os";

/** Node's IP literal check: 4 or 6 for an IPv4 or IPv6 address, 0 for anything else. */
export { isIP } from "node:net";

export type NetworkInterfaces = ReturnType<typeof networkInterfaces>;

/** The operating system, its version and the processor architecture, for the health report. */
export function describeServerOs(): string {
  const hostPlatform = platform();
  const hostRelease = release();
  const hostArch = arch();
  if (hostPlatform === "darwin") {
    try {
      const version = execFileSync("sw_vers", ["-productVersion"], {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
        timeout: 2_000,
      }).trim();
      return `macOS ${version || hostRelease} (${hostArch})`;
    } catch {
      return `macOS ${hostRelease} (${hostArch})`;
    }
  }
  if (hostPlatform === "win32") return `Windows ${hostRelease} (${hostArch})`;
  if (hostPlatform === "android" || process.env.PREFIX?.includes("com.termux")) {
    return `Android / Termux ${hostRelease} (${hostArch})`;
  }
  if (hostPlatform === "linux") return `Linux ${hostRelease} (${hostArch})`;
  return `${hostPlatform} ${hostRelease} (${hostArch})`;
}

export function hostName(): string {
  return hostname();
}

/**
 * Linux's process namespace, "" elsewhere. Each container has its own, and gets another when it is started again. One
 * that can't be read gives a new value on each call, so nobody takes it for their own.
 */
export function processNamespace(): string {
  if (platform() !== "linux") return "";
  try {
    return readlinkSync("/proc/self/ns/pid");
  } catch {
    return crypto.randomUUID();
  }
}

/** The home folder of the account the server runs as. */
export function homeDirectory(): string {
  return homedir();
}

export function listNetworkInterfaces(): NetworkInterfaces {
  return networkInterfaces();
}

/** Linux's IPv4 routing table, as /proc/net/route prints it. Throws where there is none. */
export function readRouteTable(): string {
  return readFileSync("/proc/net/route", "utf8");
}

/**
 * An interface's own index or the index of the peer it links to, as /sys/class/net writes it on Linux. The caller
 * checks the name first. Throws where there is none.
 */
export function readInterfaceIndexField(interfaceName: string, field: "ifindex" | "iflink"): string {
  return readFileSync(`/sys/class/net/${interfaceName}/${field}`, "utf8");
}
