/**
 * The macOS (Seatbelt) system services the sandboxed code is allowed to ask for.
 *
 * A blanket `(allow mach-lookup)` lets the code inside reach every system service the Mac offers, and some of those
 * services do work for the asker that lands OUTSIDE the sandbox. Naming the services instead keeps that reach to the
 * few the sandboxed toolchain actually needs; everything else falls under `(deny default)`. None of the services
 * below acts for its caller beyond the sandbox - they resolve names, carry a local state-change notification, or take
 * a log line - so this list grants nothing that the network, secret, write and signal rules are meant to withhold.
 *
 * Measured by running the real work (her shell's git/node/pnpm/tsc and `mari code check`, one data transform, one
 * personal extension) on plain Node and on the desktop app's Node with every service denied, then allowing back only
 * the ones they could not start or finish without. Shared by all three Seatbelt profiles so none can drift wider than
 * the others.
 */
export const MACOS_SANDBOX_MACH_SERVICES = `(allow mach-lookup
    ; user and group name resolution (id, whoami, a tool reading the commit author)
    (global-name "com.apple.system.opendirectoryd.libinfo")
    (global-name "com.apple.system.opendirectoryd.membership")
    ; the local state-change notification bus the runtime and the toolchain poll
    (global-name "com.apple.system.notification_center")
    ; the logging the runtime emits
    (global-name "com.apple.logd")
    (global-name "com.apple.diagnosticd"))`;
