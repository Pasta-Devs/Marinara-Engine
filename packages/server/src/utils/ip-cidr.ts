export type CidrEntry = { bytes: number[]; prefixLen: number };

function ipv4ToBytes(ip: string): number[] | null {
  const parts = ip.split(".");
  if (parts.length !== 4 || !parts.every((part) => /^\d{1,3}$/.test(part))) return null;
  const nums = parts.map(Number);
  if (!nums.every((num) => num >= 0 && num <= 255)) return null;
  return [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0xff, 0xff, ...nums];
}

function expandIPv6(addr: string): number[] | null {
  const parts = addr.split("::");
  if (parts.length > 2) return null;
  const left = parts[0] ? parts[0].split(":") : [];
  const right = parts.length === 2 ? (parts[1] ? parts[1].split(":") : []) : [];
  if (parts.length === 1 && left.length !== 8) return null;
  const missing = 8 - left.length - right.length;
  if (missing < 0) return null;
  const groups = [...left, ...Array(missing).fill("0"), ...right];
  if (groups.length !== 8) return null;
  const bytes: number[] = [];
  for (const group of groups) {
    const value = Number.parseInt(group, 16);
    if (Number.isNaN(value) || value < 0 || value > 0xffff) return null;
    bytes.push((value >> 8) & 0xff, value & 0xff);
  }
  return bytes;
}

export function ipToBytes(ip: string): number[] | null {
  const withoutZone = ip.split("%")[0] ?? ip;
  if (withoutZone.toLowerCase().startsWith("::ffff:") && withoutZone.includes(".")) {
    return ipv4ToBytes(withoutZone.slice(7));
  }
  return ipv4ToBytes(withoutZone) ?? expandIPv6(withoutZone);
}

export function parseCidr(entry: string): CidrEntry | null {
  const [ip, rawPrefix] = entry.split("/");
  const bytes = ipToBytes(ip ?? "");
  if (!bytes) return null;
  let prefixLen = rawPrefix === undefined ? 128 : Number.parseInt(rawPrefix, 10);
  if (!Number.isFinite(prefixLen) || prefixLen < 0 || prefixLen > 128) return null;
  if (ip?.includes(".") && !ip.includes(":") && prefixLen <= 32) prefixLen += 96;
  return { bytes, prefixLen };
}

export function matchesCidr(ipBytes: number[], cidr: CidrEntry): boolean {
  const fullBytes = Math.floor(cidr.prefixLen / 8);
  const remainingBits = cidr.prefixLen % 8;
  for (let i = 0; i < fullBytes; i += 1) {
    if (ipBytes[i] !== cidr.bytes[i]) return false;
  }
  if (remainingBits > 0 && fullBytes < ipBytes.length) {
    const mask = 0xff << (8 - remainingBits);
    return (ipBytes[fullBytes]! & mask) === (cidr.bytes[fullBytes]! & mask);
  }
  return true;
}
