// ConnectionGroup — a Connection card: a heading that folds the card (name, model count, host, one status
// word), its ⋯ menu ("Edit connection" first) and its model well. What is left on the account shows on the
// Connection's page; the card only warns when it is gone or nearly gone.
import { useEffect, useId, useState, type ComponentProps, type HTMLAttributes, type ReactNode } from "react";
import { ConnectionModelList } from "./ConnectionModelList";
import { ServiceRow } from "./ServiceRow";
import { getConnectionIdentity, modelKindOf, modelSubtitle } from "../../lib/connection-identity";
import {
  Check,
  ChevronDown,
  Copy,
  Folder,
  ListChecks,
  KeyRound,
  MoreHorizontal,
  Plus,
  Power,
  Settings2,
  Trash2,
  Wifi,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import { toast } from "sonner";
import { askAfterPermissionRefusal, toastError } from "../../lib/error-text";
import {
  isChatProvider,
  isLocalAuthProvider,
  PROVIDERS,
  supportsSubscriptionUsageWidget,
  type APIProvider,
  type ConnectionAccountListItem,
} from "@marinara-engine/shared";
import {
  useCachedCatalogFacts,
  useConnections,
  useDeleteConnection,
  useMoveConnection,
  useSubscriptionUsage,
  useTestConnection,
  type CachedCatalogFacts,
} from "../../hooks/use-connections";
import {
  useConnectionAccounts,
  useConnectionBalance,
  useDeleteConnectionAccount,
  useDuplicateConnectionAccount,
  useUpdateConnectionAccount,
} from "../../hooks/use-connection-accounts";
import { starAnchorOf } from "../../hooks/use-model-star";
import { useProvidersOf } from "../../hooks/use-provider-permissions";
import { aiProviderDetails } from "../../lib/ai-provider-details";
import { askProviderPermission } from "../../stores/provider-permission.store";
import { sortByModelId } from "../../lib/connection-groups";
import { useUIStore } from "../../stores/ui.store";
import { openAddModels } from "../../lib/add-connection";
import { cn } from "../../lib/utils";
import { ContextMenu } from "../ui/ContextMenu";
import { useContextMenu } from "../../hooks/use-context-menu";
import { showConfirmDialog } from "../../lib/app-dialogs";
import { Modal } from "../ui/Modal";
import { CompactUsageMeter } from "./SubscriptionUsageWidget";
import { resolveUsageConnection } from "../../lib/connection-filters";
import { SMALL_ACTION } from "./DeviceDetail";
import { MODEL_TEXT_INSET } from "./connection-row-layout";
import { balanceWarning } from "../../lib/connection-balance-warning";
import { useFolderChooser } from "./ConnectionFolderGroup";
import {
  confirmAccountDelete,
  deleteAccountModels,
  isMediaRow,
  loadAccountDeletionRows,
  ROW_BUTTON,
  type ConnectionRowData,
} from "./ConnectionRow";
import { ModelRow, ModelTile, mediaService, menuAt, modelRoleLabels, type MenuAt } from "./ModelRow";
import { useVoiceRowId } from "../../hooks/use-tts";

/** A block in the Connections list: a tint and spacing, no outline. */
export const GROUP_SURFACE = "rounded-(--mp-radius-surface) bg-(--mp-surface)";

/** The host a Connection talks to. */
export function hostOf(url: string | null | undefined): string {
  try {
    return url ? new URL(url).host : "";
  } catch {
    return url?.trim() ?? "";
  }
}

function originOf(url: string): string {
  try {
    return new URL(url).origin;
  } catch {
    return url.trim();
  }
}

/**
 * The Connections one Model can move to without picking a model: another Connection of the same service (media
 * kinds can share access, for example ComfyUI image + video), at the same address for a custom endpoint or a media
 * Model. A Model that borrows another row's key never moves. The server verifies the vendor.
 */
export function sameServiceTargets(
  row: ConnectionRowData,
  account: ConnectionAccountListItem,
  accounts: readonly ConnectionAccountListItem[],
  allRows: readonly ConnectionRowData[],
): ConnectionAccountListItem[] {
  if (row.credentialsFromConnectionId) return [];
  const source = mediaService(row);
  return accounts.filter(
    (item) =>
      item.id !== account.id &&
      (item.provider === account.provider ||
        (source &&
          allRows.some((candidate) => candidate.accountId === item.id && mediaService(candidate) === source))) &&
      (!(account.provider === "custom" || isMediaRow(row)) || originOf(item.baseUrl) === originOf(account.baseUrl)),
  );
}

/**
 * Where one Model can move: `same` moves instantly (same service); `other` needs the Move dialog's
 * per-Model step. Mirrors the server: chat Models move to chat Connections of other services;
 * media, decision and local-login (subscription) Models and Connections never change service.
 * Bulk move offers only `same` targets valid for every picked Model.
 */
export function moveTargetsFor(
  row: ConnectionRowData,
  account: ConnectionAccountListItem | undefined,
  accounts: readonly ConnectionAccountListItem[],
  allRows: readonly ConnectionRowData[],
) {
  if (!account) return { same: [], other: [] };
  const same = sameServiceTargets(row, account, accounts, allRows);
  const portable = (provider: string) => isChatProvider(provider) && !isLocalAuthProvider(provider);
  const other =
    !row.credentialsFromConnectionId && portable(row.provider) && portable(account.provider)
      ? accounts.filter((item) => item.id !== account.id && portable(item.provider) && !same.includes(item))
      : [];
  return { same, other };
}

/** Why a Model can never move (the menu shows Move greyed out), or null. */
export function moveBlockedKey(row: ConnectionRowData): string | null {
  if (row.credentialsFromConnectionId) return "connections.move.blockedBorrowed";
  if (isLocalAuthProvider(row.provider)) return "connections.move.blockedSubscription";
  return isChatProvider(row.provider) ? null : "connections.move.blockedService";
}

/** Moves `rows` to `target` one by one, toasting the outcome; returns the rows that failed. */
export async function moveRowsTo(
  rows: ConnectionRowData[],
  target: ConnectionAccountListItem,
  moveRow: (input: { id: string; accountId: string }) => Promise<unknown>,
  t: TFunction,
): Promise<ConnectionRowData[]> {
  const nameOf = (row: ConnectionRowData) => row.name?.trim() || row.model || row.id;
  const failed: ConnectionRowData[] = [];
  let lastError: unknown;
  for (const row of rows) {
    try {
      await moveRow({ id: row.id, accountId: target.id });
    } catch (error) {
      failed.push(row);
      lastError = error;
    }
  }
  if (rows.length > 1) {
    if (failed.length)
      toast.error(t("connections.accounts.select.partialFailed", { names: failed.map(nameOf).join(", ") }));
  } else if (failed.length) {
    toast.error(
      t("connections.accounts.row.moveFailed", {
        error: String(lastError instanceof Error ? lastError.message : (lastError ?? "")),
      }),
    );
  } else {
    toast.success(t("connections.accounts.row.moved", { model: nameOf(rows[0]!), connection: target.name }));
  }
  return failed;
}

/** What dropping `row` on `target` does: `same` moves at once, `other` opens the Move dialog, null refuses. */
export function dropKindFor(
  row: ConnectionRowData,
  target: ConnectionAccountListItem,
  accounts: readonly ConnectionAccountListItem[],
  allRows: readonly ConnectionRowData[],
): "same" | "other" | null {
  const { same, other } = moveTargetsFor(
    row,
    accounts.find((item) => item.id === row.accountId),
    accounts,
    allRows,
  );
  return same.includes(target) ? "same" : other.includes(target) ? "other" : null;
}

export function ConnectionGroup({
  account,
  rows,
  visibleRows = rows,
  renderRow,
  open,
  onToggle,
  tile,
  onPictureClick,
  dragBindings,
  draggedIds,
  modelDragProps,
  panelSelectionMode,
  folderLabel,
  onChooseFolder,
}: {
  account: ConnectionAccountListItem;
  rows: ConnectionRowData[];
  /** The Models the filter and search keep; `rows` still picks the anchor Model for Add model and the stars. */
  visibleRows?: ConnectionRowData[];
  renderRow: (row: ConnectionRowData, subtitle: string, catalog: CachedCatalogFacts) => ReactNode;
  open: boolean;
  onToggle: () => void;
  tile: ReactNode;
  /** The heading's tile becomes its own button that opens the picture menu. */
  onPictureClick?: (at: MenuAt) => void;
  /** Provider identity is part of each account heading, without an enclosing family header. */
  providerName?: string;
  /** Models being dragged by the panel: valid drop cards tint while it lasts. */
  draggedIds?: string[] | null;
  /** Drag bindings for a Model row of this card; `pick` is the checked set in select mode. */
  modelDragProps?: (row: ConnectionRowData, pick: string[] | null) => ComponentProps<typeof ModelRow>["rowProps"];
  dragBindings?: HTMLAttributes<HTMLDivElement> & Record<`data-${string}`, string | undefined>;
  /** Toolbar-level multi-select is active on the parent panel; keeps card-level model selection exclusive. */
  panelSelectionMode?: boolean;
  /** The card's folder, shown under the menu's Folder item, which moves the whole account (#10799). */
  folderLabel?: string;
  onChooseFolder?: () => void;
}) {
  const { t } = useTranslation();
  const voiceRowId = useVoiceRowId();
  const openModal = useUIStore((s) => s.openModal);
  const updateAccount = useUpdateConnectionAccount();
  // Services with a balance endpoint warn when little or nothing is left; a failed check says nothing.
  const { data: balanceData } = useConnectionBalance(account.id, account.state === "ok" && !!account.balanceSource);
  const lowBalance = balanceWarning(balanceData?.balance);
  const removeAccount = useDeleteConnectionAccount();
  const duplicateAccount = useDuplicateConnectionAccount();
  const { data: accounts } = useConnectionAccounts();
  const allRows = useConnections().data as ConnectionRowData[] | undefined;
  const moveModel = useMoveConnection();
  // Drag a Model row onto another card: valid cards tint while it lasts.
  const dragRows = (draggedIds ?? []).flatMap((id) => allRows?.find((row) => row.id === id) ?? []);
  const dropValid =
    dragRows.length > 0 &&
    dragRows.every((row) => {
      const kind = dropKindFor(row, account, accounts ?? [], allRows ?? []);
      return dragRows.length > 1 ? kind === "same" : kind;
    });
  const deleteModel = useDeleteConnection();
  /** Select mode: the ids of the checked Models; null while the card shows its normal rows. */
  const [picked, setPicked] = useState<Set<string> | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [moveDialogOpen, setMoveDialogOpen] = useState(false);
  const chooseFolder = useFolderChooser();
  const test = useTestConnection(account.id);
  // On a phone: a provider that nothing is sent to yet. A test could not say more, so its result is left out.
  const waitsFor = useProvidersOf({ accountId: account.id }).find((provider) => !provider.allowed);
  const lastTestFailure = useUIStore((state) => state.connectionTestFailures[account.id]);
  const testFailure = waitsFor ? undefined : lastTestFailure;
  const testErrorCode = useUIStore((state) => state.connectionTestErrorCodes[account.id]);
  const [menu, setMenu] = useState<MenuAt | null>(null);
  const accountContextMenu = useContextMenu<void>({ surface: "library" });
  // Cost badges read this Connection's saved model list (one request per card, answered from the server's copy).
  const [catalog] = useCachedCatalogFacts([rows.map((row) => row.id)]);
  const usage = resolveUsageConnection([account], account.id);

  // The anchor Model: Add model shows and keeps the Connection's stars on it.
  const chatRow = starAnchorOf(rows) ?? null;
  const firstRow = chatRow ?? rows[0] ?? null;
  const addModels = () => openAddModels({ accountId: account.id, connectionId: chatRow?.id });
  const rolesOf = (row: ConnectionRowData) => modelRoleLabels(row, t, voiceRowId);
  const editAccount = () => openModal("connection-account", { accountId: account.id, stepAside: true });
  const replaceKey = () =>
    openModal("connection-account", { accountId: account.id, replaceKey: true, stepAside: true });
  const runTest = () =>
    firstRow &&
    test.mutate(firstRow.id, {
      onSuccess: (result) =>
        result.success
          ? toast.success(t("connections.accounts.testOk", { latency: result.latencyMs }))
          : toast.error(result.message || t("connections.accounts.testFailed")),
      onError: (error) => {
        if (!askAfterPermissionRefusal(error)) toast.error(t("connections.accounts.testFailed"));
      },
    });
  const deleteAccount = async () => {
    try {
      const deletionRows = await loadAccountDeletionRows(account.id);
      if (!(await confirmAccountDelete(account.name, deletionRows, t))) return;
      await deleteAccountModels(deletionRows);
      await removeAccount.mutateAsync(account.id);
    } catch (error) {
      toastError(error, t("connections.accounts.editor.deleteFailed"));
    }
  };
  // Leave card-level model selection when the panel enters toolbar Select mode so only one selection state is active.
  useEffect(() => {
    if (panelSelectionMode) setPicked(null);
  }, [panelSelectionMode]);
  // A drag move takes Models out of this card: forget them, and leave select mode when none are left.
  useEffect(() => {
    if (!picked) return;
    const here = new Set(rows.map((row) => row.id));
    const kept = [...picked].filter((id) => here.has(id));
    if (kept.length !== picked.size) setPicked(kept.length ? new Set(kept) : null);
  }, [rows, picked]);
  const pickedRows = picked ? rows.filter((row) => picked.has(row.id)) : [];
  const nameOf = (row: ConnectionRowData) => row.name?.trim() || row.model || row.id;
  // ponytail: same-service targets only; a move to another service needs a catalog model per Model, which the
  // single-Model Move dialog asks for. A target must take every picked Model (every Model while none is picked).
  const moveTargets = (accounts ?? []).filter((item) =>
    (pickedRows.length ? pickedRows : rows).every((row) =>
      moveTargetsFor(row, account, accounts ?? [], allRows ?? rows).same.includes(item),
    ),
  );
  const runBulk = async (each: (row: ConnectionRowData) => Promise<unknown>): Promise<boolean> => {
    setBulkBusy(true);
    const failed: ConnectionRowData[] = [];
    try {
      for (const row of pickedRows) {
        try {
          await each(row);
        } catch (error) {
          console.warn("[connections] Bulk Connection action failed", row.id, error);
          failed.push(row);
        }
      }
      // Done rows leave the pick; failed ones stay checked so the user can retry or inspect them.
      setPicked(failed.length ? new Set(failed.map((row) => row.id)) : null);
      if (failed.length) {
        toast.error(t("connections.accounts.select.partialFailed", { names: failed.map(nameOf).join(", ") }));
      }
      return failed.length === 0;
    } finally {
      setBulkBusy(false);
    }
  };
  const moveSelected = async () => {
    setMoveDialogOpen(true);
  };
  const moveToAccount = async (target: ConnectionAccountListItem) => {
    setBulkBusy(true);
    try {
      const failed = await moveRowsTo(pickedRows, target, moveModel.mutateAsync, t);
      setPicked(failed.length ? new Set(failed.map((row) => row.id)) : null);
      if (!failed.length) setMoveDialogOpen(false);
    } finally {
      setBulkBusy(false);
    }
  };
  const deleteSelected = async () => {
    const ok = await showConfirmDialog({
      title: t("connections.accounts.select.deleteTitle", { count: pickedRows.length }),
      message: t("connections.accounts.select.deleteMessage", {
        count: pickedRows.length,
        models: pickedRows.map(nameOf).join(", "),
      }),
      confirmLabel: t("lorebook.editor.batch.delete"),
      tone: "destructive",
    });
    if (ok) await runBulk((row) => deleteModel.mutateAsync(row.id));
  };
  const service = PROVIDERS[account.provider as APIProvider]?.name ?? account.provider;
  const state = t(`connections.accounts.state.${account.state}`);
  const identity = getConnectionIdentity(account, rows);
  const heading = identity.name;
  const accountLabel = identity.accountLabel;
  const endpoint = identity.endpoint;
  // No starred models yet: the card says nothing rather than "0 starred" while every job lists the account's catalog.
  const count = visibleRows.length ? t("connections.list.starred", { count: visibleRows.length }) : undefined;
  // Per card: a split card (#10799) lists the same account next to its home card.
  const modelsId = `connection-models-${useId()}`;
  // One status word: Ready is plain text; Needs key and Off are the word itself as the fix.
  const keyRejected = testErrorCode === "AUTH_REJECTED";
  const testLabel = keyRejected ? t("connections.accounts.lastTestFailedLabel") : t("connections.accounts.testFailed");
  const fix =
    account.state === "off"
      ? {
          label: state,
          aria: t("connections.list.turnOn", { name: account.name }),
          run: () => updateAccount.mutate({ id: account.id, enabled: true }),
        }
      : testFailure && keyRejected
        ? {
            label: t("connections.accounts.replaceKey"),
            aria: t("connections.accounts.replaceKeyFor", { name: account.name }),
            run: replaceKey,
          }
        : account.state === "needs_key"
          ? {
              label: state,
              aria: t("connections.list.addKeyFor", { name: account.name }),
              run: editAccount,
            }
          : waitsFor
            ? {
                label: t("connections.permission.allow"),
                aria: t("connections.permission.allowProvider", { provider: aiProviderDetails(waitsFor.host).name }),
                run: () => askProviderPermission(waitsFor.host),
              }
            : testFailure
              ? {
                  label: t("connections.accounts.testAgain"),
                  aria: t("connections.accounts.testAgainFor", { name: account.name }),
                  run: runTest,
                }
              : null;
  // A key or test problem outranks the balance: only a Connection that works says its credit is running out.
  // A subscriber's pay-as-you-go credit can be 0 while the plan covers their models, so an active plan means no
  // warning. Asked by what the service offers, not by whether its meter shows; the meter reads the same query.
  const { data: plan } = useSubscriptionUsage(
    firstRow?.id ?? null,
    supportsSubscriptionUsageWidget(account.provider) && !!lowBalance && account.state === "ok",
  );
  const planActive = !!plan && "active" in plan && plan.active;
  const warning =
    account.state !== "ok"
      ? null
      : waitsFor
        ? t("connections.permission.needed")
        : lowBalance && !planActive && !testFailure
          ? t(`connections.balance.warning.${lowBalance}`)
          : null;
  const headingName = [heading, accountLabel, endpoint, count].filter(Boolean).join(", ");
  const statusWord = testFailure ? testLabel : account.state !== "ok" ? state : warning;
  return (
    <div
      {...dragBindings}
      role="group"
      className={cn(
        "mari-connection-group !rounded-(--mp-radius-surface) flex min-w-0 flex-col transition-colors",
        dropValid && "ring-1 ring-[var(--primary)]/25 hover:bg-[var(--primary)]/10 hover:ring-[var(--primary)]/60",
      )}
      data-connection-account-id={account.id}
      // A split card (#10799) brings its own drag id.
      data-drag-id={dragBindings?.["data-drag-id"] ?? account.id}
      data-drag-order-id={dragBindings ? dragBindings["data-drag-order-id"] : account.id}
      data-drag-kind="connection"
      aria-label={account.name}
    >
      <ServiceRow
        account={account}
        rows={rows}
        count={count}
        state={testFailure ? "needs_key" : fix ? undefined : account.state}
        stateLabel={testFailure ? testLabel : state}
        warning={warning}
        hint={testFailure ? t("connections.accounts.lastTestFailed", { reason: testFailure }) : undefined}
        tile={tile}
        onPictureClick={onPictureClick}
        data-connections-row={`account:${account.id}`}
        data-connection-group-heading
        data-drag-surface
        // The heading is the fold.
        data-connections-toggle={account.id}
        onClick={onToggle}
        onContextMenu={(event) => {
          if (accountContextMenu.open(event, undefined)) {
            setMenu(null);
          }
        }}
        aria-expanded={open}
        // The model list is only in the page while it shows.
        aria-controls={open && !picked ? modelsId : undefined}
        aria-label={statusWord ? t("connections.list.rowLabel", { name: headingName, state: statusWord }) : headingName}
        end={
          <>
            {fix && (
              <button type="button" onClick={fix.run} aria-label={fix.aria} className={cn(SMALL_ACTION, "shrink-0")}>
                {fix.label}
              </button>
            )}
            <button
              type="button"
              onClick={(event) => setMenu(menuAt(event))}
              className={ROW_BUTTON}
              title={t("connections.accounts.row.actions", { name: account.name })}
              aria-label={t("connections.accounts.row.actions", { name: account.name })}
              aria-haspopup="menu"
              aria-expanded={!!menu}
            >
              <MoreHorizontal size="1rem" aria-hidden />
            </button>
            {/* Last, like the upstream headings' chevrons below it. The heading button is the keyboard and screen
            reader fold; this is a second pointer target for the same toggle. */}
            <button type="button" tabIndex={-1} aria-hidden onClick={onToggle} className={ROW_BUTTON}>
              <ChevronDown
                size="0.875rem"
                className={cn("transition-transform motion-reduce:transition-none", !open && "-rotate-90")}
              />
            </button>
          </>
        }
      />
      {(menu || accountContextMenu.menu) && (
        <ContextMenu
          x={menu ? menu.x : accountContextMenu.menu!.x}
          y={menu ? menu.y : accountContextMenu.menu!.y}
          targetDocument={menu ? undefined : accountContextMenu.menu?.targetDocument}
          autoFocus={menu ? menu.keyboard : false}
          onClose={() => {
            setMenu(null);
            accountContextMenu.close();
          }}
          items={[
            {
              label: t("connections.accounts.editor.editTitle"),
              icon: <Settings2 size="0.75rem" />,
              onSelect: editAccount,
            },
            ...(account.hasApiKey
              ? [
                  {
                    label: t("connections.accounts.replaceKey"),
                    icon: <KeyRound size="0.75rem" />,
                    onSelect: replaceKey,
                  },
                ]
              : []),
            {
              label: t("connections.accounts.test"),
              icon: <Wifi size="0.75rem" />,
              disabled: !firstRow || test.isPending,
              onSelect: runTest,
            },
            {
              label: t("connections.accounts.addModel"),
              icon: <Plus size="0.75rem" />,
              onSelect: addModels,
            },
            {
              label: t("connections.accounts.select.start"),
              icon: <ListChecks size="0.75rem" />,
              disabled: rows.length < 2 || Boolean(panelSelectionMode),
              onSelect: () => {
                if (!panelSelectionMode) setPicked(new Set());
              },
            },
            {
              label: t("connections.accounts.duplicate"),
              icon: <Copy size="0.75rem" />,
              disabled: duplicateAccount.isPending,
              onSelect: () =>
                duplicateAccount.mutate(account.id, {
                  onSuccess: ({ account: copy }) =>
                    toast.success(t("connections.accounts.duplicated", { name: copy.name })),
                  onError: (error) => toast.error(t("connections.accounts.duplicateFailed", { error: error.message })),
                }),
            },
            ...(onChooseFolder
              ? [
                  {
                    label: t("connections.folders.folder"),
                    hint: folderLabel,
                    icon: <Folder size="0.75rem" />,
                    onSelect: onChooseFolder,
                  },
                ]
              : []),
            {
              // Off in one step: its models stop running and chats fall back, without opening the editor.
              label: t(account.enabled ? "connections.accounts.turnOff" : "connections.accounts.turnOn"),
              icon: <Power size="0.75rem" />,
              onSelect: () => updateAccount.mutate({ id: account.id, enabled: !account.enabled }),
            },
            {
              label: t("connections.accounts.editor.delete"),
              icon: <Trash2 size="0.75rem" />,
              destructive: true,
              disabled: removeAccount.isPending,
              onSelect: () => void deleteAccount(),
            },
          ]}
        />
      )}

      {moveDialogOpen && (
        <Modal
          open
          onClose={() => setMoveDialogOpen(false)}
          closeDisabled={bulkBusy}
          title={t("connections.accounts.select.moveTitle", { count: pickedRows.length })}
          width="max-w-md"
          opaque
          panelClassName="mari-connection-scope"
        >
          <div className="flex flex-col gap-3" data-bulk-move-targets>
            <ul className="flex flex-col gap-2">
              {moveTargets.map((target) => (
                <li key={target.id} className="mari-connection-group !rounded-(--mp-radius-surface)">
                  <ServiceRow
                    account={target}
                    rows={(allRows ?? []).filter((row) => row.accountId === target.id)}
                    count={t("connections.list.models", {
                      count: (allRows ?? []).filter((row) => row.accountId === target.id).length,
                    })}
                    state={target.state}
                    stateLabel={t(`connections.accounts.state.${target.state}`)}
                    billing={target.billing}
                    data-move-target={target.id}
                    onClick={() => void moveToAccount(target)}
                    disabled={bulkBusy}
                  />
                </li>
              ))}
            </ul>
          </div>
        </Modal>
      )}

      {chooseFolder.dialog}

      {/* The meter stays when the card folds: it is the card's live state, not part of its model list. */}
      {usage && firstRow && (
        <CompactUsageMeter
          connectionId={firstRow.id}
          showFiveHour={usage.showUsageFiveHour}
          showWeekly={usage.showUsageWeekly}
          className={`${MODEL_TEXT_INSET} pe-2 pb-1.5`}
        />
      )}
      {picked && (
        <div
          data-connection-select
          className="mari-connection-model-list min-w-0"
          onKeyDown={(event) => {
            if (event.key === "Escape" && !bulkBusy) {
              event.stopPropagation();
              setPicked(null);
            }
          }}
        >
          <div className="mari-connection-model-well min-w-0">
            {sortByModelId(rows).map((row) => {
              const checked = picked.has(row.id);
              return (
                <div key={row.id} className="mari-connection-model-slot min-w-0">
                  <ModelRow
                    rowProps={modelDragProps?.(row, [...(picked ?? [])])}
                    role="checkbox"
                    aria-checked={checked}
                    onClick={() =>
                      setPicked((current) => {
                        const next = new Set(current);
                        if (!next.delete(row.id)) next.add(row.id);
                        return next;
                      })
                    }
                    tile={<ModelTile row={row} account={account} />}
                    title={nameOf(row)}
                    subtitle={modelSubtitle(row, null, account.loadedModel)}
                    kind={modelKindOf(row.provider)}
                    roles={rolesOf(row)}
                    facts={catalog?.of(row.model)}
                    showPaid={catalog?.showPaid}
                    trailing={
                      <span
                        aria-hidden
                        className={cn(
                          "me-1 flex size-4 shrink-0 items-center justify-center rounded border",
                          checked
                            ? "border-[var(--primary)] text-[var(--primary)]"
                            : "border-[var(--muted-foreground)]",
                        )}
                      >
                        {checked && <Check size="0.75rem" strokeWidth={3} />}
                      </span>
                    }
                  />
                </div>
              );
            })}
          </div>
          <div className="flex flex-wrap items-center gap-2 px-2 pt-1">
            <span className="me-auto text-[0.6875rem] text-[var(--muted-foreground)]" role="status">
              {t("connections.accounts.select.count", { count: pickedRows.length })}
            </span>
            <button
              type="button"
              className={SMALL_ACTION}
              disabled={!pickedRows.length || !moveTargets.length || bulkBusy}
              title={moveTargets.length ? undefined : t("connections.accounts.select.noTarget")}
              onClick={() => void moveSelected()}
            >
              {t("connections.accounts.select.move")}
            </button>
            <button
              type="button"
              className={SMALL_ACTION}
              disabled={!pickedRows.length || bulkBusy}
              onClick={() => void chooseFolder(pickedRows).then((moved) => moved && setPicked(null))}
            >
              {t("connections.folders.moveSelected")}
            </button>
            <button
              type="button"
              className={cn(SMALL_ACTION, "!text-[var(--destructive)]")}
              disabled={!pickedRows.length || bulkBusy}
              onClick={() => void deleteSelected()}
            >
              {t("connections.accounts.select.delete")}
            </button>
            <button type="button" className={SMALL_ACTION} disabled={bulkBusy} onClick={() => setPicked(null)}>
              {t("connections.accounts.editor.cancel")}
            </button>
          </div>
        </div>
      )}
      {open && !picked && (
        <ConnectionModelList
          id={modelsId}
          ariaLabel={t("ui.agents.featureagentdetailhost.value1Value2", { value1: account.name, value2: service })}
          provider={account.provider}
          rows={sortByModelId(visibleRows)}
          getKey={(row) => row.id}
          renderRow={(row, upstream) => renderRow(row, modelSubtitle(row, upstream, account.loadedModel), catalog)}
          rolesOf={rolesOf}
          // A search keeps every hit in view.
          autoFold={visibleRows.length === rows.length}
          empty={
            <p className="px-2 py-1 text-[0.6875rem] text-[var(--muted-foreground)]">
              {t("connections.accounts.noModels")}
            </p>
          }
        />
      )}
    </div>
  );
}
