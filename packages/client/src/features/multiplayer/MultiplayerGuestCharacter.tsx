import { useRef, useState } from "react";
import { Plus, X } from "lucide-react";
import {
  multiplayerGameSheetSchema,
  type MultiplayerAction,
  type MultiplayerGameSheet,
  type MultiplayerGameState,
  type MultiplayerSnapshot,
} from "@marinara-engine/shared";
import { generateClientId } from "../../lib/utils";
import type { MultiplayerGuestLabels } from "./multiplayer-guest-labels";

type ItemCommand = Extract<MultiplayerAction, { type: "game-item" }>["command"];
type Change =
  | { type: "game-item"; version: string; command: ItemCommand }
  | { type: "edit-sheet"; version: string; sheet: MultiplayerGameSheet };

interface Props {
  visible: boolean;
  snapshot: MultiplayerSnapshot | null;
  labels: MultiplayerGuestLabels;
  canManage: boolean;
  pending: boolean;
  dispatch: (action: MultiplayerAction) => Promise<boolean>;
  onItemUsed: (roundId: string) => void;
}

const BUTTON =
  "inline-flex min-h-10 max-w-full shrink-0 items-center justify-center gap-1 rounded-lg border border-[var(--border)] px-3 py-1.5 text-sm font-medium hover:bg-[var(--accent)] aria-pressed:bg-[var(--accent)] focus-visible:ring-2 focus-visible:ring-[var(--ring)] disabled:cursor-not-allowed disabled:opacity-50";
const FIELD =
  "min-h-10 min-w-0 w-full rounded-lg border border-[var(--border)] bg-[var(--card)] px-2 py-1.5 text-base text-[var(--foreground)] focus-visible:outline-[var(--ring)] disabled:opacity-60 sm:text-sm";

/** Only the host's projection of this seat is editable. No card ID or item owner is sent. */
export function MultiplayerGuestCharacter({
  visible,
  snapshot,
  labels,
  canManage,
  pending,
  dispatch,
  onItemUsed,
}: Props) {
  const [bagOpen, setBagOpen] = useState(false);
  // Keep the original version with the edits across polls, reconnects and visits to the story or bag.
  const [draft, setDraft] = useState<{ version: string; sheet: MultiplayerGameSheet } | null>(null);
  const attempt = useRef<{ signature: string; operationId: string } | null>(null);
  const [acceptedSequence, setAcceptedSequence] = useState<number | null>(null);
  if (!visible || !snapshot?.game) return null;
  const { game, players, round, nextSequence, selfId } = snapshot;
  const character = game.adventure?.character;
  const form = draft ?? character;
  const stale = !!draft && draft.version !== character?.version;
  const result = draft && multiplayerGameSheetSchema.safeParse(draft.sheet);
  const updating = nextSequence === acceptedSequence;
  const locked = !canManage || pending || updating;
  const recipients = players.filter((player) => player.id !== selfId && !player.joinsNextRound);

  const save = async (change: Change) => {
    if (locked || !round) return;
    // A retry after an acknowledgement was lost must not split or give another item.
    const signature = JSON.stringify([round.id, nextSequence, change]);
    if (attempt.current?.signature !== signature) attempt.current = { signature, operationId: generateClientId() };
    const accepted = await dispatch({
      ...change,
      roundId: round.id,
      sequence: nextSequence,
      operationId: attempt.current.operationId,
    });
    if (accepted) {
      attempt.current = null;
      setAcceptedSequence(nextSequence);
      if (change.type === "edit-sheet") setDraft(null);
      else if (change.command.op === "use") onItemUsed(round.id);
    }
  };
  const edit = (patch: Partial<MultiplayerGameSheet>) => {
    if (form && !locked && !stale) setDraft({ version: form.version, sheet: { ...form.sheet, ...patch } });
  };
  return (
    <section aria-label={labels.character} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3">
      <div className="mx-auto max-w-2xl space-y-3 text-sm [overflow-wrap:anywhere]">
        <div className="sticky top-0 z-10 flex flex-wrap items-center gap-2 border-b border-[var(--border)] bg-[var(--background)] py-2">
          <h2 className="mr-auto min-w-0 font-semibold">{players.find((p) => p.id === selfId)?.personaName}</h2>
          {form && (
            <button type="button" className={BUTTON} aria-pressed={!bagOpen} onClick={() => setBagOpen(false)}>
              {labels.sheet}
              {draft && <span aria-label={labels.sheetUnsaved}>•</span>}
            </button>
          )}
          <button type="button" className={BUTTON} aria-pressed={bagOpen || !form} onClick={() => setBagOpen(true)}>
            {labels.bag}
          </button>
        </div>
        {!canManage && <p className="text-[var(--muted-foreground)]">{labels.characterLocked}</p>}
        {updating && <p role="status">{labels.characterUpdating}</p>}
        {form && !bagOpen ? (
          <>
            <fieldset disabled={locked} className="min-w-0 space-y-4">
              <label className="block space-y-1">
                <span>{labels.sheetClass}</span>
                <input
                  className={FIELD}
                  value={form.sheet.class}
                  maxLength={100}
                  readOnly={stale}
                  onChange={(event) => edit({ class: event.target.value })}
                />
              </label>
              <label className="block space-y-1">
                <span>{labels.sheetDescription}</span>
                <textarea
                  className={FIELD}
                  rows={4}
                  maxLength={1600}
                  readOnly={stale}
                  value={form.sheet.shortDescription}
                  onChange={(event) => edit({ shortDescription: event.target.value })}
                />
              </label>
              {(["abilities", "strengths", "weaknesses"] as const).map((field) => {
                const title = {
                  abilities: labels.gameAbilities,
                  strengths: labels.sheetStrengths,
                  weaknesses: labels.sheetWeaknesses,
                }[field];
                const values = form.sheet[field];
                return (
                  <div key={field} className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-semibold">{title}</h3>
                      <button
                        type="button"
                        className={BUTTON}
                        aria-label={[labels.sheetAdd, title].join(" · ")}
                        disabled={stale || values.length >= 16}
                        onClick={() => edit({ [field]: [...values, ""] })}
                      >
                        <Plus size={14} />
                        {labels.sheetAdd}
                      </button>
                    </div>
                    {values.map((entry, index) => (
                      <div key={index} className="flex items-start gap-2">
                        <textarea
                          className={FIELD}
                          rows={2}
                          maxLength={140}
                          readOnly={stale}
                          value={entry}
                          aria-label={[title, index + 1].join(" ")}
                          onChange={(event) =>
                            edit({ [field]: values.map((value, i) => (i === index ? event.target.value : value)) })
                          }
                        />
                        <button
                          type="button"
                          className={BUTTON}
                          aria-label={[labels.sheetRemove, [title, index + 1].join(" ")].join(" · ")}
                          disabled={stale}
                          onClick={() => edit({ [field]: values.filter((_, i) => i !== index) })}
                        >
                          <X size={16} />
                        </button>
                      </div>
                    ))}
                  </div>
                );
              })}
            </fieldset>
            <div className="sticky bottom-0 space-y-2 border-t border-[var(--border)] bg-[var(--background)] pt-2 pb-[calc(0.5rem+var(--mari-safe-area-inset-bottom,env(safe-area-inset-bottom)))]">
              {stale ? (
                <p role="alert">{labels.sheetChanged}</p>
              ) : (
                result && !result.success && <p role="status">{labels.sheetInvalid}</p>
              )}
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className={BUTTON}
                  disabled={locked || stale || !result?.success}
                  onClick={() => {
                    if (result?.success && !stale)
                      void save({ type: "edit-sheet", version: form.version, sheet: result.data });
                  }}
                >
                  {labels.sheetSave}
                </button>
                {draft && (
                  <button type="button" className={BUTTON} disabled={pending} onClick={() => setDraft(null)}>
                    {labels.sheetDiscard}
                  </button>
                )}
              </div>
            </div>
          </>
        ) : (
          <div className="divide-y divide-[var(--border)] pb-6">
            {!game.bag.length && <p>{labels.bagEmpty}</p>}
            {game.bag.map((item, index) => (
              <BagItem
                key={item.control?.version ?? index}
                item={item}
                labels={labels}
                recipients={recipients}
                locked={locked}
                send={(command) => {
                  if (item.control) void save({ type: "game-item", version: item.control.version, command });
                }}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

function BagItem({
  item,
  labels,
  recipients,
  locked,
  send,
}: {
  item: MultiplayerGameState["bag"][number];
  labels: MultiplayerGuestLabels;
  recipients: MultiplayerSnapshot["players"];
  locked: boolean;
  send: (command: ItemCommand) => void;
}) {
  const [name, setName] = useState(item.name);
  const [amount, setAmount] = useState("1");
  const [recipientId, setRecipientId] = useState("");
  const count = Number(amount);
  const validCount = Number.isSafeInteger(count) && count >= 1 && count <= item.quantity;
  const { control } = item;
  const title = [item.name, item.quantity > 1 && `×${item.quantity}`, item.equipped && labels.bagEquipped]
    .filter(Boolean)
    .join(" ");
  if (!control) return <p className="py-3">{title}</p>;
  const canGive = !control.gear && recipients.length > 0;
  return (
    <details>
      <summary className="cursor-pointer py-3 font-medium focus-visible:outline-[var(--ring)]">{title}</summary>
      <fieldset disabled={locked} className="min-w-0 space-y-3 pb-4">
        <div className="flex flex-wrap gap-2 empty:hidden">
          {control.actions.includes("wear") && (
            <button type="button" className={BUTTON} onClick={() => send({ op: item.equipped ? "unequip" : "equip" })}>
              {item.equipped ? labels.bagUnequip : labels.bagEquip}
            </button>
          )}
          {control.actions.includes("bind") && (
            <button type="button" className={BUTTON} onClick={() => send({ op: control.bound ? "unbind" : "bind" })}>
              {control.bound ? labels.bagUnbind : labels.bagBind}
            </button>
          )}
          {control.actions.includes("switch") && (
            <button type="button" className={BUTTON} onClick={() => send({ op: "switch", on: !control.on })}>
              {control.on ? labels.bagSwitchOff : labels.bagSwitchOn}
            </button>
          )}
        </div>
        {control.actions.includes("use") && (
          <div className="space-y-2">
            <p className="text-xs leading-relaxed text-[var(--muted-foreground)]">{labels.bagUseHelp}</p>
            <button type="button" className={BUTTON} onClick={() => send({ op: "use" })}>
              {labels.bagUseAndSubmit}
            </button>
          </div>
        )}
        <div className="flex items-center gap-2">
          <input
            className={FIELD}
            aria-label={labels.bagName}
            maxLength={120}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
          <button
            type="button"
            className={BUTTON}
            disabled={!name.trim() || name.trim() === item.name}
            onClick={() => send({ op: "rename", name: name.trim() })}
          >
            {labels.bagRename}
          </button>
        </div>
        {item.quantity > 1 && (
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex min-w-0 items-center gap-2">
              {labels.bagCount}
              <input
                type="number"
                inputMode="numeric"
                min={1}
                max={item.quantity}
                value={amount}
                className={`${FIELD} !w-24 shrink-0`}
                onChange={(event) => setAmount(event.target.value)}
              />
            </label>
            <button
              type="button"
              className={BUTTON}
              disabled={!validCount || count >= item.quantity}
              onClick={() => send({ op: "split", size: count })}
            >
              {labels.bagSplit}
            </button>
          </div>
        )}
        {canGive && (
          <div className="flex items-center gap-2">
            <select
              className={`${FIELD} h-10`}
              aria-label={labels.bagRecipient}
              value={recipientId}
              onChange={(event) => setRecipientId(event.target.value)}
            >
              <option value="">{labels.bagRecipient}</option>
              {recipients.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.personaName || p.displayName}
                </option>
              ))}
            </select>
            <button
              type="button"
              className={BUTTON}
              disabled={!validCount || !recipients.some((p) => p.id === recipientId)}
              onClick={() => send({ op: "give", recipientId, count })}
            >
              {labels.bagGive}
            </button>
          </div>
        )}
      </fieldset>
    </details>
  );
}
