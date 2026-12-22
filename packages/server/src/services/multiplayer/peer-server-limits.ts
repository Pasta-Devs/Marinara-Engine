// The multiplayer peer server's limits and the address key it counts sockets by (#11270). The login checks group failed
// guesses by the same key, so both builds load it from here: platform/multiplayer/peer-server.ts and its phone version
// re-export it, and it needs no Node.
import { isIP } from "../../platform/host-machine.js";

export const MULTIPLAYER_PEER_SERVER_LIMITS = {
  sockets: 64,
  // A quarter of all sockets: each guest Engine holds about two (its poll and an
  // action), so several guests behind one router fit while one address cannot fill it.
  socketsPerAddress: 16,
  inFlight: 24,
  requestsPerAddress: 120,
  requestsGlobal: 300,
  addressBuckets: 256,
  windowMs: 60_000,
} as const;

/** Groups a socket by IPv4 address or IPv6 /64, the block one household or host usually holds. */
export function multiplayerPeerSocketKey(address = "") {
  const ip = address.split("%", 1)[0]!.toLowerCase();
  if (ip.startsWith("::ffff:") && isIP(ip.slice(7)) === 4) return ip.slice(7);
  if (isIP(ip) !== 6) return ip;
  const [head = "", tail] = ip.split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  // An embedded dotted IPv4 tail fills two groups.
  const zeros = tail === undefined ? 0 : 8 - left.length - right.length - (tail.includes(".") ? 1 : 0);
  const groups = [...left, ...Array<string>(zeros).fill("0"), ...right].slice(0, 4);
  return `${groups.map((group) => Number.parseInt(group, 16).toString(16)).join(":")}::/64`;
}
