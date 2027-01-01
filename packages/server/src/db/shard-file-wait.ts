// The contract between the table store and a host whose file reads are asynchronous (the phone apps, #11270). The
// store reads a chat's shard files synchronously the first time the chat is touched; such a host gives the store a
// waitForShardFiles step (FileTableStore), and the store waits for the files there before it reads them. Node has no
// step. No Node imports here: the store, the JSON loader and the host's file stand-in all import this module.

/** One shard file of a table: `tables/<table>/<name>.json` under the storage root, together with its `.bak`. */
export type ShardFileRef = {
  table: string;
  /** The file name without `.json`: encodeShardKey of the chat id. */
  name: string;
  /** An exact file name in the table's folder, instead of `name`.json and its `.bak`. */
  file?: string;
};

/** The chats (units) and whole lazy tables an operation has to load before it can run synchronously. */
export type ShardFileNeeds = {
  units: readonly string[];
  tables: readonly string[];
};

/**
 * A shard file was needed synchronously before it could be read. The store throws it before reading or marking
 * anything; a host's file stand-in throws it for a read of a file it was not asked to make readable, and the JSON
 * loader passes it on instead of treating the file as corrupt. It never stands for an empty file or "no rows".
 */
export class ShardFilesNotReadyError extends Error {
  readonly needs: ShardFileNeeds;

  constructor(message: string, needs: ShardFileNeeds = { units: [], tables: [] }) {
    super(message);
    this.name = "ShardFilesNotReadyError";
    this.needs = needs;
  }
}
