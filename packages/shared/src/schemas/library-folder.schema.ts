import { z } from "zod";

const libraryFolderIdSchema = z.string().min(1).max(256);
const libraryFolderItemIdsSchema = z
  .array(libraryFolderIdSchema)
  .max(10_000)
  .superRefine((ids, ctx) => {
    if (new Set(ids).size !== ids.length) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Item IDs must be unique" });
    }
  });
const nonEmptyLibraryFolderItemIdsSchema = z
  .array(libraryFolderIdSchema)
  .min(1)
  .max(10_000)
  .superRefine((ids, ctx) => {
    if (new Set(ids).size !== ids.length) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Item IDs must be unique" });
    }
  });

/** A folder's colour ("#rrggbb"); null puts back the theme's own. */
export const folderColorSchema = z
  .string()
  .regex(/^#[0-9a-f]{6}$/i, "Use a #rrggbb color")
  .nullable();
/** A folder's front picture: a small PNG, JPEG or WebP data URL (the client shrinks it first); null removes it. */
export const folderCoverSchema = z
  .string()
  .max(400_000)
  .regex(/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/, "Use a PNG, JPEG or WebP picture")
  .nullable();

// "lorebook-sets" rows are saved lorebook sets (#9672): named lists of lorebook ids. Unlike a folder, a lorebook can
// sit in any number of sets, so nothing moves ids between them.
export const libraryFolderScopeSchema = z.enum([
  "lorebooks",
  "presets",
  "agents",
  "regex",
  "functions",
  "profiles",
  "lorebook-sets",
]);

export const libraryFolderScopeParamsSchema = z.object({
  scope: libraryFolderScopeSchema,
});

export const libraryFolderParamsSchema = libraryFolderScopeParamsSchema.extend({
  id: libraryFolderIdSchema,
});

export const createLibraryFolderSchema = z.object({
  name: z.string().trim().min(1).max(200),
  /** The folder it goes inside (#10402); null or absent: the top level. */
  parentId: libraryFolderIdSchema.nullable().optional(),
});

export const updateLibraryFolderSchema = z.object({
  name: z.string().trim().min(1).max(200).optional(),
  collapsed: z.boolean().optional(),
  paused: z.boolean().optional(),
  sortOrder: z.number().int().nonnegative().optional(),
  /** Move it inside another folder of the same scope (#10402); null: the top level. */
  parentId: libraryFolderIdSchema.nullable().optional(),
  itemIds: libraryFolderItemIdsSchema.optional(),
  color: folderColorSchema.optional(),
  cover: folderCoverSchema.optional(),
  // Changes to the stored list, so a client holding an older copy can't drop ids added elsewhere.
  addItemIds: libraryFolderItemIdsSchema.optional(),
  removeItemIds: libraryFolderItemIdsSchema.optional(),
});

export const moveLibraryItemsSchema = z.object({
  itemIds: nonEmptyLibraryFolderItemIdsSchema,
  folderId: libraryFolderIdSchema.nullable(),
});

export const migrateLibraryFolderSchema = z.object({
  id: libraryFolderIdSchema,
  name: z.string().trim().min(1).max(200),
  collapsed: z.boolean().optional().default(false),
  paused: z.boolean().optional(),
  sortOrder: z.number().int().nonnegative(),
  itemIds: libraryFolderItemIdsSchema,
});

export const migrateLibraryFoldersSchema = z
  .object({
    folders: z.array(migrateLibraryFolderSchema).max(1_000),
  })
  .superRefine(({ folders }, ctx) => {
    const seen = new Set<string>();
    folders.forEach((folder, index) => {
      if (seen.has(folder.id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["folders", index, "id"],
          message: "Folder IDs must be unique",
        });
      }
      seen.add(folder.id);
    });
  });

export type LibraryFolderScope = z.infer<typeof libraryFolderScopeSchema>;
export type CreateLibraryFolderInput = z.infer<typeof createLibraryFolderSchema>;
export type UpdateLibraryFolderInput = z.infer<typeof updateLibraryFolderSchema>;
export type MoveLibraryItemsInput = z.infer<typeof moveLibraryItemsSchema>;
export type MigrateLibraryFolderInput = z.infer<typeof migrateLibraryFolderSchema>;
export type MigrateLibraryFoldersInput = z.infer<typeof migrateLibraryFoldersSchema>;
