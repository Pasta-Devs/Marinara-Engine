// ConnectionRow — one saved Model in the Connections panel: the shared two-line ModelRow plus its ⋯ menu.
import { useState } from "react";
import {
  BadgeCheck,
  Camera,
  Check,
  Copy,
  Folder,
  MoreHorizontal,
  MoveRight,
  Pencil,
  Shuffle,
  Star,
  Trash2,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import { isChatProvider, type ConnectionAccountListItem } from "@marinara-engine/shared";
import {
  useConnections,
  useDeleteConnection,
  useDuplicateConnection,
  useUpdateConnection,
  type CachedCatalogFacts,
} from "../../hooks/use-connections";
import { useUIStore } from "../../stores/ui.store";
import { useAsideOpener } from "../../hooks/use-panel-aside";
import { showConfirmDialog } from "../../lib/app-dialogs";
import { toastError } from "../../lib/error-text";
import { api } from "../../lib/api-client";
import { cn } from "../../lib/utils";
import { isConnectionFlagTrue } from "../../lib/connection-filters";
import { JOB, JOBS, jobLabelKey, rowJobs } from "../../lib/connection-jobs";
import { modelKindOf, modelSubtitle } from "../../lib/connection-identity";
import { ContextMenu, type ContextMenuItem } from "../ui/ContextMenu";
import { useContextMenu } from "../../hooks/use-context-menu";
import type { ComponentProps } from "react";
import { MEDIA_KIND, ModelRow, ModelTile, menuAt, modelRoleLabels, type MenuAt } from "./ModelRow";
import { useFollowVoiceJob, useVoiceRowId } from "../../hooks/use-tts";
import { useFeatureModels, useSetFeatureModels } from "../../hooks/use-connection-accounts";
import { useDecisionOptions } from "../../hooks/use-decision-model";

type ModelRowProps = ComponentProps<typeof ModelRow>["rowProps"];

export type ConnectionRowData = {
  credentialsFromConnectionId?: string | null;
  profileImportReviewRequired?: boolean | string;
  id: string;
  name: string;
  provider: string;
  baseUrl?: string;
  model: string;
  imagePath?: string | null;
  icon?: string | null;
  useForRandom?: string;
  isDefault?: boolean | string;
  fallbackForMain?: boolean | string;
  defaultForAgents?: boolean | string;
  fallbackForAgents?: boolean | string;
  enableCaching?: boolean | string;
  anthropicExtendedCacheTtl?: boolean | string;
  cachingAtDepth?: number;
  embeddingModel?: string | null;
  embeddingBaseUrl?: string | null;
  embeddingConnectionId?: string | null;
  openrouterProvider?: string | null;
  imageGenerationSource?: string | null;
  comfyuiWorkflow?: string | null;
  imageService?: string | null;
  imageEndpointId?: string | null;
  videoGenerationSource?: string | null;
  videoService?: string | null;
  audioSource?: string | null;
  audioSoundEffects?: boolean | string;
  audioMusic?: boolean | string;
  audioGenerationSource?: string | null;
  audioSoundEffectsModel?: string | null;
  defaultParameters?: string | null;
  /** Whether this chat Model reads images; null lets its catalog decide. */
  imageInput?: string | null;
  promptPresetId?: string | null;
  maxContext?: number;
  maxTokensOverride?: number | null;
  maxParallelJobs?: number;
  claudeFastMode?: boolean | string;
  folderId?: string | null;
  sortOrder?: number;
  accountId?: string | null;
  pinnedModels?: unknown;
  showUsageWidget?: boolean | string;
  /** Settings of its own (a name, parameters, limits…): the Model stays without a star. */
  ownSettings?: boolean;
  createdAt?: string;
  updatedAt?: string;
};

export const isMediaRow = (row: Pick<ConnectionRowData, "provider">) => row.provider in MEDIA_KIND;

/** The ⋯ beside a row or card heading: the shared quiet icon button. */
export const ROW_BUTTON =
  "mari-chrome-control mari-chrome-control--tool !size-8 [@media(pointer:coarse)]:!size-11 aria-expanded:bg-(--mp-surface-hover) max-md:!size-11";

/** The menus are portalled, but React events still bubble to the row; keep them off its click. */
const stop = (event: { stopPropagation: () => void }) => event.stopPropagation();

/** Kept for callers that import it from here; the formatter lives in lib/connection-identity. */
export { modelSubtitle };

export function ConnectionRow({
  row,
  account,
  subtitle,
  connectionName,
  current = false,
  starred,
  onToggleStar,
  onUseInChat,
  moveTargets,
  moveBlocked,
  onMove,
  folderName,
  onChooseFolder,
  dragProps,
  onPictureClick,
  catalog,
  selectionMode = false,
  selected = false,
  onToggleSelect,
}: {
  row: ConnectionRowData;
  /** The Connection the Model runs on; a Connection without a key, or off, makes the Model unavailable. */
  account?: ConnectionAccountListItem;
  subtitle?: string;
  /** Search results name the Connection before the model id. */
  connectionName?: string;
  /** The active chat runs this Model. */
  current?: boolean;
  /** Chat Models only; media Models have no star. */
  starred?: boolean;
  onToggleStar?: () => void;
  onUseInChat?: () => void;
  /** Names of the Connections the Model can move to (the menu hint); `onMove` opens the move dialog. */
  moveTargets?: string[];
  onMove?: () => void;
  /** Why Move is unavailable; shows it greyed out with this reason. */
  moveBlocked?: string;
  /** The Model's folder (the menu hint); `onChooseFolder` asks for another. */
  folderName?: string;
  onChooseFolder?: () => void;
  /** Mouse/touch drag bindings from the panel (chat drop and moving between Connections). */
  dragProps?: ModelRowProps;
  /** The tile, and "Change picture" in ⋯, open the picture menu. */
  onPictureClick?: (at: MenuAt) => void;
  /** Cost and retirement from the Connection's cached catalogs. */
  catalog?: CachedCatalogFacts;
  selectionMode?: boolean;
  selected?: boolean;
  onToggleSelect?: () => void;
}) {
  const { t } = useTranslation();
  const voiceRowId = useVoiceRowId();
  const facts = catalog?.of(row.model);
  const duplicateConnection = useDuplicateConnection();
  const deleteConnection = useDeleteConnection();
  const updateConnection = useUpdateConnection();
  // Rows show only in the Connections panel: a model opened from its floating window steps it aside (#10124).
  const openConnectionDetail = useAsideOpener(
    "connections",
    useUIStore((s) => s.openConnectionDetail),
  );
  const [menu, setMenu] = useState<MenuAt | null>(null);
  // A pick closes the ⋯ menu, so "Use for…" opens a second menu at its place.
  const [subMenu, setSubMenu] = useState<{ at: MenuAt; items: ContextMenuItem[] } | null>(null);
  const rowContextMenu = useContextMenu<void>({ surface: "library", disabled: selectionMode });

  const chatModel = isChatProvider(row.provider);
  const unavailable = account && account.state !== "ok" ? account.state : null;
  const inRandomPool = row.useForRandom === "true";
  const canShuffle = row.provider !== "audio" && row.provider !== "audio_generation" && row.provider !== "decision";
  const title = row.name?.trim() || row.model?.trim() || row.id;
  const badges = modelRoleLabels(row, t, voiceRowId);
  // Display only: which Models show stays with the star, role and settings rules.
  const customSettings = chatModel && !!row.ownSettings;
  const detail = subtitle ?? modelSubtitle(row, null, !!account?.loadedModel);
  const sub = [connectionName, detail.trim().toLowerCase() === title.trim().toLowerCase() ? null : detail]
    .filter(Boolean)
    .join(" · ");

  const openEditor = () => openConnectionDetail(row.id);
  const duplicate = () =>
    duplicateConnection.mutate(row.id, {
      onSuccess: (data: unknown) => {
        const id = (data as { id?: string } | undefined)?.id;
        if (id) openConnectionDetail(id);
      },
    });
  const useFor = useUseFor(row);

  const remove = async () => {
    if (await confirmModelDelete(row.id, title, t)) deleteConnection.mutate(row.id);
  };

  const openSub = (items: ContextMenuItem[]) => {
    const at =
      menu ?? (rowContextMenu.menu ? { x: rowContextMenu.menu.x, y: rowContextMenu.menu.y, keyboard: false } : null);
    if (at) setSubMenu({ at, items });
  };

  const menuItems: ContextMenuItem[] = [
    ...(onUseInChat && !unavailable
      ? [
          {
            label: t("connections.row.useInChat"),
            icon: <Check size="0.75rem" />,
            onSelect: onUseInChat,
          },
        ]
      : []),
    ...(useFor.length
      ? [
          {
            label: t("connections.row.useFor"),
            icon: <BadgeCheck size="0.75rem" />,
            onSelect: () => openSub(useFor),
          },
        ]
      : []),
    // Every saved Model has a star, so the list shows none; a Model kept without one can get it back here.
    ...(onToggleStar && !starred
      ? [{ label: t("connections.accounts.row.star"), icon: <Star size="0.75rem" />, onSelect: onToggleStar }]
      : []),
    {
      label: t("connections.row.editModel"),
      icon: <Pencil size="0.75rem" />,
      onSelect: openEditor,
      dividerBefore: true,
    },
    ...(onMove && moveTargets?.length
      ? [
          {
            label: t("connections.accounts.row.moveTo"),
            hint: moveTargets.join(", "),
            icon: <MoveRight size="0.75rem" />,
            onSelect: onMove,
          },
        ]
      : moveBlocked
        ? [
            {
              label: t("connections.accounts.row.moveTo"),
              hint: moveBlocked,
              icon: <MoveRight size="0.75rem" />,
              onSelect: () => {},
              disabled: true,
            },
          ]
        : []),
    ...(onChooseFolder
      ? [
          {
            label: t("connections.folders.folder"),
            hint: folderName,
            icon: <Folder size="0.75rem" />,
            onSelect: onChooseFolder,
          },
        ]
      : []),
    { label: t("ui.presets.sectionstab.duplicate"), icon: <Copy size="0.75rem" />, onSelect: duplicate },
    ...(canShuffle
      ? [
          {
            label: inRandomPool
              ? t("connections.accounts.row.removeFromShuffle")
              : t("connections.accounts.row.addToShuffle"),
            icon: <Shuffle size="0.75rem" />,
            onSelect: () => updateConnection.mutate({ id: row.id, useForRandom: !inRandomPool }),
          },
        ]
      : []),
    ...(onPictureClick
      ? [
          {
            label: t("connections.accounts.editor.picture"),
            icon: <Camera size="0.75rem" />,
            onSelect: () => menu && onPictureClick(menu),
          },
        ]
      : []),
    {
      label: t("connections.row.remove"),
      icon: <Trash2 size="0.75rem" />,
      onSelect: () => void remove(),
      destructive: true,
      dividerBefore: true,
    },
  ];

  const unavailableLabel = unavailable ? t(`connections.accounts.state.${unavailable}`) : "";

  return (
    <ModelRow
      rowProps={{
        "data-connection-id": row.id,
        ...dragProps,
        onContextMenu: (event) => {
          if (rowContextMenu.open(event, undefined)) {
            setMenu(null);
            setSubMenu(null);
          }
        },
        className: cn(
          dragProps?.className,
          selectionMode &&
            selected &&
            "bg-[var(--marinara-chat-chrome-highlight-bg)] ring-1 ring-[var(--marinara-chat-chrome-button-border-active)]",
        ),
      }}
      role={selectionMode ? "checkbox" : undefined}
      onClick={selectionMode ? onToggleSelect : openEditor}
      aria-checked={selectionMode ? selected : undefined}
      aria-current={selectionMode ? undefined : current ? "true" : undefined}
      aria-label={
        selectionMode
          ? title
          : unavailable
            ? t("connections.row.editUnavailable", { name: title, state: unavailableLabel })
            : t("connections.row.edit", { name: title })
      }
      lead={
        selectionMode ? (
          <span
            aria-hidden
            className={cn(
              "flex h-5 w-5 shrink-0 items-center justify-center rounded border-2 transition-colors",
              selected
                ? "border-[var(--marinara-chat-chrome-button-border-active)] bg-[var(--marinara-chat-chrome-button-bg-active)] text-[var(--marinara-chat-chrome-button-text-active)]"
                : "border-[var(--muted-foreground)]/40 bg-[var(--secondary)] text-transparent",
            )}
          >
            {selected && <Check size="0.75rem" />}
          </span>
        ) : undefined
      }
      tile={<ModelTile row={row} account={account} dim={!!unavailable} />}
      onPictureClick={selectionMode ? undefined : onPictureClick}
      pictureLabel={t("connections.picture.change", { name: title })}
      title={title}
      // The full id, upstream prefix included, which the subtitle may drop.
      tooltip={row.model && row.model !== title ? [title, row.model].join("\n") : title}
      subtitle={sub}
      kind={modelKindOf(row.provider)}
      roles={badges}
      // A folder row names its Connection on line 2, so its badges move to a third line.
      badgesBelow={!!connectionName}
      status={unavailable ? { label: unavailableLabel, state: unavailable } : null}
      customized={customSettings}
      facts={facts}
      showPaid={catalog?.showPaid}
      current={selectionMode ? false : current}
      dim={!!unavailable}
      end={
        selectionMode ? undefined : (
          <>
            {/* The row opens the editor; "…" sits beside it, never inside it. */}
            <button
              type="button"
              onClick={(event) => {
                stop(event);
                setMenu(menuAt(event));
              }}
              className={ROW_BUTTON}
              title={t("connections.accounts.row.actions", { name: title })}
              aria-label={t("connections.accounts.row.actions", { name: title })}
              aria-haspopup="menu"
              aria-expanded={!!menu}
            >
              <MoreHorizontal size="1rem" />
            </button>
            {menu && (
              <span onClick={stop} onKeyDown={stop}>
                <ContextMenu
                  x={menu.x}
                  y={menu.y}
                  items={menuItems}
                  autoFocus={menu.keyboard}
                  onClose={() => setMenu(null)}
                />
              </span>
            )}
            {rowContextMenu.menu && (
              <span onClick={stop} onKeyDown={stop}>
                <ContextMenu
                  x={rowContextMenu.menu.x}
                  y={rowContextMenu.menu.y}
                  targetDocument={rowContextMenu.menu.targetDocument}
                  items={menuItems}
                  onClose={rowContextMenu.close}
                />
              </span>
            )}
            {subMenu && (
              <span onClick={stop} onKeyDown={stop}>
                <ContextMenu
                  x={subMenu.at.x}
                  y={subMenu.at.y}
                  items={subMenu.items}
                  autoFocus={subMenu.at.keyboard}
                  onClose={() => setSubMenu(null)}
                />
              </span>
            )}
          </>
        )
      }
    />
  );
}

type ModelUsage = {
  chats: Array<{ id: string; name: string }>;
  agents: Array<{ id: string; name: string }>;
  models: Array<{ id: string; name: string }>;
  settings: Array<"embedding" | "features">;
};

const listNames = (names: string[], t: TFunction) =>
  names.length > 5
    ? t("connections.delete.more", { names: names.slice(0, 5).join(", "), count: names.length - 5 })
    : names.join(", ");

/** "Used by" lines for the delete questions: the chats, agents, models and settings that use these Models. */
async function usageLines(ids: string[], skip: Set<string>, t: TFunction): Promise<string[]> {
  // A failed lookup still lets the user decide; the plain question stays.
  const all = await Promise.all(ids.map((id) => api.get<ModelUsage>(`/connections/${id}/usage`).catch(() => null)));
  const unique = (items: Array<{ name: string; id?: string }>) => [
    ...new Set(items.filter((item) => !item.id || !skip.has(item.id)).map((item) => item.name)),
  ];
  const chats = unique(all.flatMap((usage) => usage?.chats ?? []));
  const agents = unique(all.flatMap((usage) => usage?.agents ?? []));
  const models = unique(all.flatMap((usage) => usage?.models ?? []));
  const settings = [...new Set(all.flatMap((usage) => usage?.settings ?? []))];
  const lines = [
    chats.length ? t("connections.delete.chats", { names: listNames(chats, t) }) : "",
    agents.length ? t("connections.delete.agents", { names: listNames(agents, t) }) : "",
    models.length ? t("connections.delete.models", { names: listNames(models, t) }) : "",
    settings.length
      ? t("connections.delete.settings", {
          names: settings.map((key) => t(`connections.delete.setting.${key}`)).join(", "),
        })
      : "",
  ].filter(Boolean);
  return lines.length ? ["", t("connections.delete.usedBy"), ...lines, "", t("connections.delete.afterDelete")] : [];
}

/** The delete question for a saved Model; it names the chats, agents, models and settings that use it. */
export async function confirmModelDelete(id: string, title: string, t: TFunction): Promise<boolean> {
  return showConfirmDialog({
    title: t("ui.panels.connectionrow.deleteConnection"),
    message: [
      t("ui.panels.characterspanel.deleteValue1ThisCannotBeUndone", { value1: title }),
      ...(await usageLines([id], new Set([id]), t)),
    ].join("\n"),
    confirmLabel: t("lorebook.editor.batch.delete"),
    tone: "destructive",
  });
}

/** Deletes a Connection's Models one by one, so the Connection itself can go after them. */
export async function deleteAccountModels(models: Array<{ id: string }>) {
  for (const row of models) await api.delete(`/connections/${row.id}`);
}

/** Read the server's ownership before confirming deletion; the visible group can omit or relocate rows. */
export async function loadAccountDeletionRows(accountId: string) {
  const rows =
    await api.get<Array<{ id: string; name: string; model: string; accountId?: string | null }>>("/connections");
  return rows.filter((row) => row.accountId === accountId);
}

/**
 * The delete question for a Connection, asked before anything is deleted: it names its rows and what uses them.
 * True means: delete the Models, then the Connection.
 */
export async function confirmAccountDelete(
  name: string,
  models: Array<{ id: string; name?: string | null; model?: string | null }>,
  t: TFunction,
): Promise<boolean> {
  const ids = models.map((row) => row.id);
  return showConfirmDialog({
    title: t("connections.accounts.editor.delete"),
    message: models.length
      ? [
          t("connections.accounts.editor.deleteWithModels", {
            name,
            count: models.length,
          }),
          t("connections.accounts.editor.deleteModelsList", {
            names: models.map((row) => row.name?.trim() || row.model || row.id).join(", "),
          }),
          ...(await usageLines(ids, new Set(ids), t)),
        ].join("\n")
      : t("connections.accounts.editor.deleteConfirm", { name }),
    confirmLabel: models.length
      ? t("connections.accounts.editor.deleteAll", { count: models.length })
      : t("connections.accounts.editor.delete"),
    tone: "destructive",
  });
}

/** The jobs one Model can do, ticked where it already does them: its "Use for…" list. */
export function useUseFor(row: ConnectionRowData): ContextMenuItem[] {
  const { t } = useTranslation();
  const voiceRowId = useVoiceRowId();
  const followVoiceJob = useFollowVoiceJob();
  const { data: featureModels } = useFeatureModels();
  const setFeatureModels = useSetFeatureModels();
  const updateConnection = useUpdateConnection();
  const chatModel = isChatProvider(row.provider);
  const { data: decisionOptions } = useDecisionOptions();
  const connections = (useConnections().data ?? []) as ConnectionRowData[];
  const decisionPick = decisionOptions?.options.find((entry) => entry.selected);
  const decisionRow =
    decisionPick?.group === "connection" ? connections.find((entry) => entry.id === decisionPick.id) : undefined;
  // A chat Model lends itself to Decision through a decision row under the same account and model.
  const decides =
    !!decisionRow &&
    (decisionRow.id === row.id || (decisionRow.accountId === row.accountId && decisionRow.model === row.model));
  // The Add window's Decision job makes the decision row under this Model's Connection, with its key.
  const canLendToDecisions = row.provider === "openrouter" || (row.provider === "custom" && !!row.model?.trim());
  const useForDecisions = () =>
    useUIStore.getState().openModal(
      "create-connection",
      row.accountId
        ? {
            modelsFor: { accountId: row.accountId, connectionId: row.id, kind: "decision" },
            forJob: { job: "decision" },
          }
        : { service: row.provider, forJob: { job: "decision" } },
    );

  // "Use for…" is the one way to give this Model a job from its row; a tick marks the jobs it already does.
  const items: ContextMenuItem[] = [
    ...rowJobs(row).map((job) => ({
      label: t(jobLabelKey(job)),
      checked: job.key === "voice" ? voiceRowId === row.id : isConnectionFlagTrue(row[job.flag]),
      onSelect: () => {
        updateConnection.mutate({ id: row.id, [job.flag]: true });
        // The Voice job is the row saved in the speech settings, not only the audio flag.
        if (job.key === "voice")
          void followVoiceJob(row.id).catch((error) => toastError(error, t("connections.defaults.saveFailed")));
      },
    })),
    ...(chatModel ? JOBS.filter((job) => job.feature) : []).map((job) => ({
      label: t(jobLabelKey(job)),
      checked: featureModels?.[job.feature!] === row.id,
      onSelect: () => setFeatureModels.mutate({ [job.feature!]: row.id }),
    })),
    ...(canLendToDecisions
      ? [{ label: t(jobLabelKey(JOB.decision)), checked: decides, onSelect: useForDecisions }]
      : []),
  ];
  // A ticked job is already this Model's: choosing it again writes nothing. There is no unset here.
  return items.map((item) => (item.checked ? { ...item, onSelect: () => {} } : item));
}
