# File-Native Storage

This guide describes Marinara Engine's local persistence architecture. For the user-facing folder layout, see [Where Your Data Is Stored](../data/where-data-is-stored.md).

## Source of truth

Marinara stores application rows as JSON snapshots under `DATA_DIR/storage`:

```text
storage/
├── manifest.json
├── message-index-cache.json
└── tables/
    ├── chats/
    │   ├── <encoded-chat-id>.json
    │   └── ...
    ├── characters/
    │   ├── <encoded-character-id>.json
    │   └── ...
    ├── messages/
    │   ├── <encoded-chat-id>.json
    │   └── ...
    ├── message_swipes/
    │   └── <encoded-chat-id>.json
    └── ...
```

`FILE_STORAGE_DIR` can override the `storage` directory. Each table file contains a JSON array. `manifest.json` records the storage format version, save time, backend identifier, and row count for every registered table.

`message-index-cache.json` is a cache that makes startup faster. The store must know which chat each message belongs to, and reads that from the `messages` files. A few seconds after startup, the server saves the result in this file, and the next start reads only the `messages` files whose size or modification time changed. The `messages` files stay the source of truth. You can delete the cache at any time. The next start then reads every `messages` file and writes the cache again. Backups do not include it.

### Sharded tables

Since storage format 5, the Engine persists **every file-backed table as ownership-keyed shard files** instead of rewriting a table-wide JSON monolith. Child rows group under the entity that owns their lifecycle and access pattern: messages, memory, Agent runs, and game state by chat; card history and galleries by character or persona; lorebook entries, folders, and links by lorebook; prompt children by preset; and social rows by their account or post. Standalone records use one file per primary key. `message_swipes` is the sole indirect case and resolves ownership through its parent message. `FILE_BACKED_TABLES` and `getFileTableShardStrategy()` in `file-table-rows.ts` are authoritative; the offline `unshard` command in `scripts/protect-launcher-data.mjs` mirrors the complete table list for safe downgrades, and a regression checks that the two lists match.

Dirty tracking runs at shard granularity, so a flush touches only the owners that changed; a shard whose row count reaches zero is deleted rather than written as an empty array. Shard filenames are percent-encoded from the ownership key (with hash fallbacks for overlong or reserved names) — the encoding is a security boundary, since imported profiles can carry arbitrary ids. A filename only groups rows; each row stores its own keys.

On first boot of a build with newly sharded tables, existing monoliths migrate automatically: rows are grouped by owner and written as shards, then the monolith **and its `.bak`** are renamed to `.pre-shard` — those renamed files are the automatic pre-migration backup and are never deleted by the Engine. A `.migrating` sentinel tells crash recovery which copy to trust: the monolith is authoritative until the sentinel is removed. If an older build later recreates a monolith beside the shards (a downgrade session), the shards are used and the conflicting monolith is quarantined with a timestamped `.post-downgrade-` suffix — never merged. Orphaned child rows land in the `orphaned-rows` shard instead of being dropped. A manifest written by a newer storage format refuses to load.

### Card libraries (format 12)

Characters and personas share one set of tables: `characters`, `character_card_versions`, `character_images` and `character_groups`. The `library` column (`"character"` or `"persona"`) says which library a card or group is filed in. Lists, searches and name lookups filter by it; reads by id don't, so a card can still be found whichever library it is in. The persona API (`/api/characters/personas/...`) is a view over the persona library: it answers only for persona cards, lists saved versions as the flat persona snapshot and groups with `personaIds`, and reports `isActive: "false"` (the active persona lives in settings).

The card list routes (`GET /api/characters`, `/catalog`, `/catalog/tags`, `/groups/list`) take `?library=character|persona` and default to `character`. `POST /api/characters/:id/move` files a card in the other library under the same id, so its versions, gallery and chats stay attached. Two folders are kept per library and move with the card: `avatar-models/<library>/<id>` and `gallery/<library>-videos/<id>` (`services/storage/card-library-folders.ts`). The move renames them before it writes `library`, and each start puts a folder filed under the wrong library back under its card's (`reconcileCardLibraryFolders`). Restoring a saved persona version restores the whole card, unless the version is exactly the card rebuilt from its flat fields, as every version migrated from format 11 is; those keep the current card's card-only fields.

The by-id card routes (`/api/characters/:id/...`) serve a card from either library. The persona routes (`/api/characters/personas/:id/...`) stay until the Agents packages move off them: their gallery, clip and version routes are the same handlers registered for the persona routes (`registerCardMediaRoutes` in `characters.routes.ts`), and their flat saves go through the persona codec on the same queue and checks. Saves to one card wait on one queue (`withCardUpdateQueue` in `characters.storage.ts`), whichever route they came through; the lock order is queue, then the card lock or the avatar file lock, then the store transaction. A card `data` write replaces whole settings instead of merging into them (`WHOLE_VALUE_CARD_EXTENSIONS`, `null` clears one), and checks new colours, tracker paint and the avatar crop for both libraries; values the write doesn't change are not re-checked, so a card with an older stored value can still be saved whole. A saved version whose stored JSON can't be read appears in the list as an empty card and cannot be restored. What a card owns in chats follows its role there, not its library: a delete clears its lorebook links and Noodle accounts of both kinds, and its scene clips and card field alternatives count the chats where it is a cast member or the player. Creating (`POST /api/characters` with `library`), duplicating and exporting go through the card's own library, so a persona exported through the card route imports back as a persona.

Format 11 and older kept personas in `personas`, `persona_card_versions`, `persona_images` and `persona_groups`. Those tables stay registered as `RETIRED_FILE_BACKED_TABLES` so the normal per-file recovery can load them, and `mergeLegacyPersonaTables()` merges them into the character tables once at startup, without changing ids (`db/persona-library-migration.ts`). An id a character already uses blocks the start with the storage-blocked page before anything is written; otherwise the manifest is raised to 12, the rows are flushed into the character tables, `storage/persona-library-merge.done` records the merged keys, and each old directory is kept as `tables/<name>.pre-v12`. Profile backups still carry personas in the four persona tables, in their format-11 shape, so an older install can import them; importing maps them back (`services/backup/profile-card-tables.ts`).

### Chat summary entries (format 13)

Format 13 moved chat summary entries: they live in the `chat_summary_entries` table, one row per entry, sharded by `chatId`, instead of in the chat row's `metadata.summaryEntries`. `moveSummaryEntriesOutOfChatRows()` in `db/summary-entries-migration.ts` moves any entries still in chat metadata into rows, merged by entry id. It runs at every startup, not once, because a format-12 build writes entries back into the metadata after a downgrade. A failed chat is logged and retried on the next start. A format-12 build would show the compiled summary as one made-up entry, which is why the format was raised.

### Grouped package tables (format 14)

`STORAGE_VERSION` is 14. A capability package may register its tables with `registerTables(tables, { groupRows: true })`. Such a table keeps its rows in 32 files per table instead of one file per row, because a large package table is slow to open one file at a time. Without the option a table is stored as before. A format-13 build would not read the new files and would show the table as empty, which is why the format was raised.

`tables/<table>/` then holds `group_0000.jsonl` to `group_0031.jsonl`, each with a `.bak` of the same content, and `layout.marker` with its copy `layout.marker.bak`. A row's file is the FNV-1a hash of its primary key modulo 32 (`platform/grouped-table-files.ts`). Rows whose key is missing, empty or not text stay in `orphaned-rows.json`.

Each line is one record: a CRC-32, a tab, and JSON with a rising number `n`, the key `k` and the row `r`. A record without a row is a delete. A rewritten file starts with a line naming the `n` it is complete up to (`upTo`) and the number of bytes that follow it (`rest`), so that a cut file is not taken for complete. A rewrite pads that line with a space when the new file would have the size the `.bak` already has, so that an unfinished rewrite always shows as a size difference. A save appends to the file, syncs it, then does the same to the `.bak`. A file is rewritten from memory, both copies atomically, when it would pass twice its live size (or 64 KB), after a failed write or sync, and after a load found damage. The load takes the highest `n` per key, skips a damaged line, reads the `.bak` when the primary is damaged, cut or a different size, and keeps a `.corrupt` copy of a file with a damaged line no other copy replaces. Group files are never deleted.

The folder decides the layout: a grouped folder is read and written as grouped even when the package registers it without the option. The option only starts a conversion, which runs in the background, one table at a time:

1. Check the free space. With too little, the table stays on row files and the next start tries again.
2. Raise `manifest.json` and `manifest.json.bak` to 14, and write `layout.converting`.
3. Write the archive `tables/<table>.json.pre-v14` from the row files as they are on disk, then all 32 group files from the committed rows. Saves still write row files meanwhile.
4. In a save with no transaction open, append what changed since to the group files, then write the marker. From then on the group files are the truth.
5. Delete the row files. A row file newer than the marker is kept, is not read, and is reported in the log.

A table with no files is grouped from its first save. The conversion and the deletion of row files wait while a ZIP or folder backup copies the storage folder, and a ZIP backup takes a growing group file as it is when opened.

To restore an archive, stop the server and empty `tables/<table>/`, but keep `orphaned-rows.json` and `orphaned-rows.json.bak`, which hold the rows without a text key and are not in the archive. Put a copy of the archive in the folder as `restored_archive.json` and start. The Engine reads that copy only when the folder has no layout marker and no row files. It writes the rows straight into group files, also for a table without `groupRows`, and removes the copy afterwards. Until the marker is written the copy is what loads, so a stopped restore starts over. Beside a marker or row files the copy is not read: the Engine renames it to `restored_archive.json.unused-<time>` and logs a warning. The Engine reads a file as one string, so an archive over about 512 MB cannot be restored this way. The archive itself is never deleted automatically.

## Runtime model

`createFileNativeDB()` in `packages/server/src/db/file-backed-store.ts` loads table snapshots into memory at startup. `db/file-table-store.ts` keeps the rows in memory and runs the queries and transactions without importing a Node module, and `platform/file-table-disk.ts` reads and writes the files. The server reads and changes those rows through the file-native operations exposed by `db/file-query.ts`. `db/file-schema.ts` supplies collision-safe table and column metadata for the definitions in `db/schema/`.

The fluent `select`, `insert`, `update`, and `delete` API keeps storage services compact while remaining independent of an external database or ORM. Supported filters and ordering are explicit expression objects, so the store never parses query strings.

Tables declare natural keys with `fileTable(..., { uniqueBy: [...] })`. Inserts and updates validate primary and declared natural keys against the complete candidate change before mutating in-memory rows, so a failed constraint leaves the table untouched. A rule may include a `when` predicate when uniqueness applies only to a subset of rows.

Downloaded capability packages may carry their own file-table instances. The store resolves those instances by registered table name after checking object identity, allowing package-owned storage code to use Engine tables safely.

## Persistence and recovery

Writes mark affected tables dirty. A short debounce coalesces nearby changes, while a safety timer periodically flushes pending work. Graceful shutdown waits for active writes and then persists any rows changed during that write.

Each snapshot is written to a temporary file, flushed, and atomically renamed. Before replacement, the previous healthy snapshot is refreshed as a `.bak` file. On startup, an unreadable primary is recovered from its backup when possible. If neither copy is usable, Marinara quarantines the corrupt files with a timestamped suffix and starts only that table empty so the UI remains reachable for recovery.

## Writer lease

Only one server process writes a storage directory at a time. At startup the store creates the `.writer-lease` directory in it, with an `owner.json` that records the writer's PID, host id, boot id, PID namespace, hostname and a random token, and removes it on shutdown. A second process that finds a lease refuses to start with a `StorageWriterLeaseError` unless it can prove the previous writer is gone.

To prove that, the second process first has to establish that both ran on the same machine: a matching host id, Termux's app-private home, or, when one side has no host id, storage only this machine can reach. On Linux and Android that is a local filesystem. On Windows it is a `Fixed` drive (not a network, removable or UNC path), and the lease must come from a native Windows writer with this computer's name. A lease on the same machine is reclaimed when it belongs to an earlier boot (on Windows, boot times up to 5 minutes apart count as the same boot), when its liveness socket no longer answers (Docker and Termux), or when its PID has exited or (except on the Windows drive proof) now belongs to a newer process. Shared or network storage stays locked, and the error names the lease to remove by hand once every process is stopped.

`scripts/regressions/server/storage-writer-lock.regression.ts` covers the proofs.

## Transactions

Transactions use copy-on-write snapshots scoped with `AsyncLocalStorage`. A table is cloned only when that transaction first mutates it. If the callback throws, only tables changed by that transaction are restored; unrelated concurrent writes survive.

## Adding a table

When adding persistent data:

1. Define the table in `packages/server/src/db/schema/` with `fileTable` and the file-native column builders.
2. Export it from `db/schema/index.ts`.
3. Declare any natural keys with the `uniqueBy` table option.
4. Register its name in `FILE_BACKED_TABLES`; add its stable parent column to `SHARD_KEY_COLUMNS` when it should group with an owner instead of using its primary key.
5. Define cascade or set-null relationships in `file-table-rows.ts` when required. A table that keeps rows per swipe of a message (a `swipeIndex` column) goes in `SWIPE_KEYED_TABLES` in `services/storage/swipe-state.ts`, so deleting a swipe drops its rows and renumbers the later ones, or in `SWIPE_INDEX_EXEMPT_TABLES` with the reason. The swipe-state regression fails until it is in one of them. State that changes other rows while its swipe is shown goes in the shown-swipe handler list in `chats.storage.ts`; those handlers run inside the message transaction. Two effects are written after it commits, because they take the chat's metadata queue: the chat-variable and lorebook timing changes the handlers collect (replayed once the message queues are released), and the Game mode inventory, which `setActiveSwipe` and `removeSwipe` switch themselves.
6. Include JSON-column metadata in `services/mari-db/mari-db.service.ts` when a text field contains structured JSON.
7. Confirm profile backup and restore behavior.
8. Run `pnpm check` and the relevant storage regressions.

Keep table definitions, relation metadata, profile portability, and Mari DB validation aligned in the same change.
