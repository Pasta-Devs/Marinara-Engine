import { MultiplayerGuestPicker } from "./MultiplayerGuestPicker";
import { useRef, useState } from "react";
import { Plus, X } from "lucide-react";
import {
  multiplayerGameSheetSchema,
  type MultiplayerAction,
  type MultiplayerGameProgression,
  type MultiplayerGameSheet,
  type MultiplayerGameState,
  type MultiplayerSnapshot,
} from "@marinara-engine/shared";
import { generateClientId } from "../../lib/utils";
import type { MultiplayerGuestLabels } from "./multiplayer-guest-labels";

type ItemCommand = Extract<MultiplayerAction, { type: "game-item" }>["command"];
type Change =
  | { type: "game-build"; version: string; field: number; value: number | string }
  | { type: "gear-offer"; version: string; recipientId: string; count: number }
  | { type: "game-item"; version: string; command: ItemCommand }
  | { type: "edit-sheet"; version: string; sheet: MultiplayerGameSheet };

interface Props {
  visible: boolean;
  snapshot: MultiplayerSnapshot | null;
  labels: MultiplayerGuestLabels;
  canManage: boolean;
  pending: boolean;
  dispatch: (action: MultiplayerAction) => Promise<boolean>;
  inspect: (item: string) => (() => void) | undefined;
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
  inspect,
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
  const progression = game.adventure?.progression;
  const hasSheet = form || progression;
  const stale = !!draft && draft.version !== character?.version;
  const result = draft && multiplayerGameSheetSchema.safeParse(draft.sheet);
  const updating = nextSequence === acceptedSequence;
  const locked = !canManage || pending || updating;
  const recipients = players.filter((player) => player.id !== selfId && !player.joinsNextRound);
  const gearRecipients = recipients.filter(
    (player) => round?.requiredParticipantIds.includes(player.id) && !round.submittedParticipantIds.includes(player.id),
  );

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
      else if (change.type === "game-item" && change.command.op === "use") onItemUsed(round.id);
    }
  };
  const edit = (patch: Partial<MultiplayerGameSheet>) => {
    if (form && !locked && !stale) setDraft({ version: form.version, sheet: { ...form.sheet, ...patch } });
  };
  return (
    <section aria-label={labels.character} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3">
      <div className="mx-auto max-w-2xl space-y-3 text-sm [overflow-wrap:anywhere]">
        <div className="sticky top-0 z-10 flex flex-wrap items-center gap-2 border-b border-[var(--border)] bg-[var(--marinara-editor-bg)] py-2">
          <h2 className="mr-auto min-w-0 font-semibold">{players.find((p) => p.id === selfId)?.personaName}</h2>
          {hasSheet && (
            <button type="button" className={BUTTON} aria-pressed={!bagOpen} onClick={() => setBagOpen(false)}>
              {labels.sheet}
              {draft && <span aria-label={labels.sheetUnsaved}>•</span>}
            </button>
          )}
          <button type="button" className={BUTTON} aria-pressed={bagOpen || !hasSheet} onClick={() => setBagOpen(true)}>
            {labels.bag}
          </button>
        </div>
        {!canManage && <p className="text-[var(--muted-foreground)]">{labels.characterLocked}</p>}
        {updating && <p role="status">{labels.characterUpdating}</p>}
        {progression && !bagOpen && (
          <BuildControls
            build={progression}
            labels={labels}
            locked={locked}
            change={(field, value) => void save({ type: "game-build", version: progression.version, field, value })}
          />
        )}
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
            <div className="sticky bottom-0 space-y-2 border-t border-[var(--border)] bg-[var(--marinara-editor-bg)] pt-2 pb-[calc(0.5rem+var(--mari-safe-area-inset-bottom,env(safe-area-inset-bottom)))]">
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
        ) : bagOpen || !hasSheet ? (
          <div className="divide-y divide-[var(--border)] pb-6">
            {!game.bag.length && <p>{labels.bagEmpty}</p>}
            {game.bag.map((item, index) => (
              <BagItem
                key={item.control?.version ?? index}
                item={item}
                labels={labels}
                budgetLeft={snapshot.usage.generations < snapshot.usage.maxGenerations}
                recipients={item.control?.gear ? gearRecipients : recipients}
                inspect={item.control?.inspect ? inspect(item.name) : undefined}
                locked={locked}
                send={(command) => {
                  if (!item.control) return;
                  if (command.op === "give" && item.control.gear)
                    void save({
                      type: "gear-offer",
                      version: item.control.version,
                      recipientId: command.recipientId,
                      count: command.count,
                    });
                  else void save({ type: "game-item", version: item.control.version, command });
                }}
              />
            ))}
          </div>
        ) : null}
      </div>
    </section>
  );
}

function BagItem({
  item,
  labels,
  recipients,
  budgetLeft,
  inspect,
  locked,
  send,
}: {
  item: MultiplayerGameState["bag"][number];
  labels: MultiplayerGuestLabels;
  budgetLeft: boolean;
  recipients: MultiplayerSnapshot["players"];
  locked: boolean;
  inspect: (() => void) | undefined;
  send: (command: ItemCommand) => void;
}) {
  const [name, setName] = useState(item.name);
  const [amount, setAmount] = useState("1");
  const [recipientId, setRecipientId] = useState("");
  const count = Number(amount);
  const validCount = Number.isSafeInteger(count) && count >= 1 && count <= item.quantity;
  const { control } = item;
  const [useIndex, setUseIndex] = useState(0);
  const option = control?.useOptions?.[useIndex];
  const title = [item.name, item.quantity > 1 && `×${item.quantity}`, item.equipped && labels.bagEquipped]
    .filter(Boolean)
    .join(" ");
  if (!control) return <p className="py-3">{title}</p>;
  const canGive = (!control.gear || (!item.equipped && !control.bound)) && recipients.length > 0;
  return (
    <details>
      <summary className="cursor-pointer py-3 font-medium focus-visible:outline-[var(--ring)]">{title}</summary>
      <fieldset disabled={locked} className="min-w-0 space-y-3 pb-4">
        <div className="flex flex-wrap gap-2 empty:hidden">
          {control.inspect && (
            <button type="button" className={BUTTON} disabled={!inspect} onClick={inspect}>
              {labels.bagInspect}
            </button>
          )}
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
            {control.useOptions && (
              <MultiplayerGuestPicker
                label={labels.bagUseOption}
                value={useIndex}
                onChange={setUseIndex}
                options={control.useOptions.map((pick, value) => ({
                  value,
                  label: pick.label || labels.bagDefaultUse,
                }))}
              />
            )}
            <button
              type="button"
              className={BUTTON}
              disabled={!budgetLeft || (!!control.useOptions && !option)}
              onClick={() => send({ op: "use", more: option?.more, lasts: option?.lasts })}
            >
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
            <MultiplayerGuestPicker
              label={labels.bagRecipient}
              value={recipientId}
              onChange={setRecipientId}
              options={recipients.map((p) => ({ value: p.id, label: p.personaName || p.displayName }))}
            />
            <button
              type="button"
              className={BUTTON}
              disabled={!validCount || !recipients.some((p) => p.id === recipientId)}
              onClick={() => send({ op: "give", recipientId, count })}
            >
              {control.gear ? labels.gearOffer : labels.bagGive}
            </button>
          </div>
        )}
      </fieldset>
    </details>
  );
}

/** One change at a time so an incoming room update cannot apply a stale choice to a new field. */
function BuildControls({
  build,
  labels,
  locked,
  change,
}: {
  build: MultiplayerGameProgression;
  labels: MultiplayerGuestLabels;
  locked: boolean;
  change: (index: number, value: string | number) => void;
}) {
  const [selection, setSelection] = useState(0);
  const [edit, setEdit] = useState<{ version: string; field: number; text: string } | null>(null);
  const index = build.fields[selection] ? selection : 0;
  const field = build.fields[index]!;
  const titles = {
    tree: labels.buildTree,
    class: labels.buildClass,
    row: labels.buildRow,
    skill: labels.buildSkill,
    companion: labels.buildCompanion,
    weapon: labels.buildWeapon,
    armor: labels.buildArmor,
    accessory: labels.buildAccessory,
    ruleset: "",
  };
  const titleOf = (entry: typeof field) => [titles[entry.kind], entry.label].filter(Boolean).join(" ");
  const trees: Record<string, string> = {
    blade: labels.buildBlade,
    guard: labels.buildGuard,
    scout: labels.buildScout,
    marksman: labels.buildMarksman,
    channeler: labels.buildChanneler,
    hexer: labels.buildHexer,
    mender: labels.buildMender,
    herald: labels.buildHerald,
  };
  const choiceName = (name: string) => {
    if (field.kind === "tree" && Object.hasOwn(trees, name)) return trees[name];
    if (field.kind === "row")
      return name === "front" ? labels.buildFront : name === "back" ? labels.buildBack : labels.buildDefault;
    if (name === "true") return labels.buildYes;
    if (name === "false") return labels.buildNo;
    return name || labels.buildNone;
  };
  const changed = edit?.field === index && edit.version === build.version;
  const text = changed ? edit.text : String(field.value);
  const number = typeof field.value === "number";
  const value = number ? Number(text) : text;
  const invalid =
    typeof value === "number" &&
    (!text.trim() ||
      !Number.isFinite(value) ||
      (field.integer && !Number.isInteger(value)) ||
      value < (field.min ?? -Infinity) ||
      value > (field.max ?? Infinity));
  const update = (text: string) => setEdit({ version: build.version, field: index, text });
  return (
    <details className="border-b border-[var(--border)]">
      <summary className="cursor-pointer py-3 font-semibold focus-visible:outline-[var(--ring)]">
        {labels.build}
        {build.level != null && (
          <span className="ml-2 font-normal tabular-nums">
            {labels.buildLevel} {build.level} · {labels.buildXP} {build.xp}
          </span>
        )}
      </summary>
      <fieldset disabled={locked} className="min-w-0 space-y-3 pb-4">
        <MultiplayerGuestPicker
          label={labels.buildField}
          value={index}
          onChange={(i) => {
            setEdit(null);
            setSelection(i);
          }}
          options={build.fields.map((entry, value) => ({ value, label: titleOf(entry) }))}
        />
        <div className="flex items-center gap-2">
          {field.choices ? (
            <MultiplayerGuestPicker
              label={titleOf(field)}
              value={text}
              onChange={update}
              placeholder={labels.buildChoose}
              options={field.choices.map((choice, i) => ({ value: String(i), label: choiceName(choice) }))}
            />
          ) : field.multiline ? (
            <textarea
              aria-label={titleOf(field)}
              className={FIELD}
              rows={4}
              maxLength={field.max}
              value={text}
              onChange={(event) => update(event.target.value)}
            />
          ) : (
            <input
              aria-label={titleOf(field)}
              className={FIELD}
              type={number ? "number" : "text"}
              step={number ? (field.integer ? 1 : "any") : undefined}
              min={field.min}
              max={field.max}
              maxLength={number ? undefined : field.max}
              value={text}
              onChange={(event) => update(event.target.value)}
            />
          )}
          <button
            type="button"
            className={BUTTON}
            disabled={!changed || invalid || value === field.value}
            onClick={() => change(index, value)}
          >
            {labels.buildApply}
          </button>
        </div>
      </fieldset>
    </details>
  );
}
