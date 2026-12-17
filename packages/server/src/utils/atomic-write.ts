// The atomic file writes live in platform/atomic-write.ts (#10605). Their names are exported here as well, for the
// server files that import them from this path.
export {
  renameWithRetry,
  renameWithRetrySync,
  writeFileAtomic,
  writeFileAtomicSync,
} from "../platform/atomic-write.js";
