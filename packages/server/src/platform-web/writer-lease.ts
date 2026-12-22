// platform/writer-lease.ts for the phone build (#11270). On a computer the lease keeps a second server process off
// the data folder, with a lease file, a socket and process checks. A phone app runs one core in one web view, and its
// data folder is the app's own, so the lease is always granted and nothing is written for it. The proofs Node uses to
// judge another writer answer as on a phone: no process table to read, no Windows program, storage on the device.
import type * as Platform from "../platform/writer-lease.js";
import { join } from "./node/path.js";
import type { WebVersionOf } from "./shape.js";
import type * as Web from "./writer-lease.js";

export type Shape = WebVersionOf<typeof Web, typeof Platform>;

export const STORAGE_WRITER_LEASE_FILENAME: typeof Platform.STORAGE_WRITER_LEASE_FILENAME = ".writer-lease";
export const STORAGE_WRITER_OWNER_FILENAME: typeof Platform.STORAGE_WRITER_OWNER_FILENAME = "owner.json";
export const STORAGE_WRITER_LIVENESS_FILENAME: typeof Platform.STORAGE_WRITER_LIVENESS_FILENAME = "live.sock";

export class StorageWriterLeaseError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "StorageWriterLeaseError";
  }
}

export const writerLeasePath: typeof Platform.writerLeasePath = (rootDir) =>
  join(rootDir, STORAGE_WRITER_LEASE_FILENAME);

export const writerLeaseLivenessPath: typeof Platform.writerLeaseLivenessPath = (leasePath) =>
  join(leasePath, STORAGE_WRITER_LIVENESS_FILENAME);

export const writerLeaseBootIdsMatch: typeof Platform.writerLeaseBootIdsMatch = (recorded, current) =>
  recorded === current;

export const linuxProcessStartTimeMs: typeof Platform.linuxProcessStartTimeMs = () => null;
export const isWindowsWriterProgram: typeof Platform.isWindowsWriterProgram = () => false;
export const writerLeaseStorageIsMachineLocal: typeof Platform.writerLeaseStorageIsMachineLocal = () => true;
export const writerLeaseWindowsStorageIsMachineLocal: typeof Platform.writerLeaseWindowsStorageIsMachineLocal = () =>
  false;

export const acquireWriterLease: typeof Platform.acquireWriterLease = async (rootDir) => ({
  path: writerLeasePath(rootDir),
  token: "phone",
  liveness: null,
});

export const releaseWriterLease: typeof Platform.releaseWriterLease = async () => undefined;
