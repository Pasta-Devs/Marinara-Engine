// platform/host-machine.ts for the phone build (#11270). A web view can read nothing about the machine it runs on, so
// each fact is the one a computer without it gives: no network name beyond localhost, no network interfaces, no
// Linux routing table or /sys interface links (reading them throws ENOENT, as on macOS and Windows), and "/" as the
// home folder, the working folder the node:path stand-in uses. The address check is Node's own, rule for rule.
// Ported code: Node.js (see scripts/ported-sources.json)
import type * as Platform from "../platform/host-machine.js";
import type { WebVersionOf } from "./shape.js";
import type * as Web from "./host-machine.js";

export type Shape = WebVersionOf<typeof Web, typeof Platform>;

/** The health report's line for the server's system. The client's own line names the phone and its version. */
export const describeServerOs: typeof Platform.describeServerOs = () => "On-device core in the app's web view";
export const hostName: typeof Platform.hostName = () => "localhost";
export const processNamespace: typeof Platform.processNamespace = () => "";
export const homeDirectory: typeof Platform.homeDirectory = () => "/";
export const listNetworkInterfaces: typeof Platform.listNetworkInterfaces = () => ({});

const missing = (path: string) =>
  Object.assign(new Error(`ENOENT: no such file or directory, open '${path}'`), {
    code: "ENOENT",
    syscall: "open",
    path,
  });

export const readRouteTable: typeof Platform.readRouteTable = () => {
  throw missing("/proc/net/route");
};

export const readInterfaceIndexField: typeof Platform.readInterfaceIndexField = (interfaceName, field) => {
  throw missing(`/sys/class/net/${interfaceName}/${field}`);
};

// Node's patterns for net.isIP (lib/internal/net.js), so an address reads the same on a phone.
const V4_PART = "(?:25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])";
const V4 = `(?:${V4_PART}\\.){3}${V4_PART}`;
const V6_PART = "(?:[0-9a-fA-F]{1,4})";
const IPV4 = new RegExp(`^${V4}$`);
const IPV6 = new RegExp(
  "^(?:" +
    `(?:${V6_PART}:){7}(?:${V6_PART}|:)|` +
    `(?:${V6_PART}:){6}(?:${V4}|:${V6_PART}|:)|` +
    `(?:${V6_PART}:){5}(?::${V4}|(?::${V6_PART}){1,2}|:)|` +
    `(?:${V6_PART}:){4}(?:(?::${V6_PART}){0,1}:${V4}|(?::${V6_PART}){1,3}|:)|` +
    `(?:${V6_PART}:){3}(?:(?::${V6_PART}){0,2}:${V4}|(?::${V6_PART}){1,4}|:)|` +
    `(?:${V6_PART}:){2}(?:(?::${V6_PART}){0,3}:${V4}|(?::${V6_PART}){1,5}|:)|` +
    `(?:${V6_PART}:){1}(?:(?::${V6_PART}){0,4}:${V4}|(?::${V6_PART}){1,6}|:)|` +
    `(?::(?:(?::${V6_PART}){0,5}:${V4}|(?::${V6_PART}){1,7}|:))` +
    ")(?:%[0-9a-zA-Z-.:]{1,})?$",
);

/** Node's IP literal check: 4 or 6 for an IPv4 or IPv6 address, 0 for anything else. */
export const isIP: typeof Platform.isIP = (input) => (IPV4.test(input) ? 4 : IPV6.test(input) ? 6 : 0);
