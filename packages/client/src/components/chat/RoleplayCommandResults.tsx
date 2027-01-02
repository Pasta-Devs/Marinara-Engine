import {
  cloneElement,
  isValidElement,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { ChevronDown, Eye, EyeOff, LockKeyhole, MessageSquare, Pencil, RotateCcw, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  getRoleplayCommandActivity,
  getRoleplayCommandNoticeVisibility,
  type RoleplayCommandActivity,
  type RoleplayCommandNoticeDisplay,
} from "@marinara-engine/shared";
import { useChat, useUpdateMessageExtra } from "../../hooks/use-chats";
import { useRestoreRoleplayInterrupt, useRoleplayHtmlArtifactRunning } from "../../hooks/use-roleplay-commands";
import { useChatStore } from "../../stores/chat.store";
import { showConfirmDialog } from "../../lib/app-dialogs";
import { textFromTitle } from "../../lib/linked-chat-title";
import { ExpandedTextarea } from "../ui/ExpandedTextarea";
import { RoleplayDocument } from "./RoleplayDocument";
import { LinkedChatCard } from "./LinkedChatCard";
import { AnimatedDiceRoll, shouldAnimateDiceRollMessage } from "../dice/AnimatedDiceRoll";
import { isDiceRollResult } from "../../lib/dice-roll-result";
import { rollTone, type RollOutcomeToneMode } from "../dice/dice-tone";
import { extractChatStyleBlocks, sanitizeChatHtml } from "../../lib/chat-html";
import type { MessageStyleSheet } from "../../lib/message-style-sheets";
import { scopeChatMessageCss } from "../../lib/chat-message-css";
import { handleRemoteImageClick, useRemoteImagePolicy } from "../../lib/remote-image-policy";

const loadedAt = Date.now();

/** A DM the narrator sent from this reply, at the place it was written (#10825). */
export function RoleplayDirectMessage({
  characterName,
  text,
  chatId,
  avatar,
}: {
  characterName: string;
  text: string;
  chatId: string;
  /** The sender's avatar, in place of the message icon. */
  avatar?: ReactNode;
}) {
  const { t } = useTranslation();
  const { data: chat } = useChat(chatId);
  return (
    <LinkedChatCard
      kind="dm"
      icon={avatar ?? <MessageSquare size="0.875rem" className="shrink-0" aria-hidden />}
      title={textFromTitle(t, characterName, chat)}
      text={text}
      chatId={chatId}
    />
  );
}

export function RoleplayWhisper({
  chatId,
  messageId,
  swipeIndex,
  activityIndex,
  extra,
  isStreaming,
  character,
  text,
  knownToUser,
}: {
  chatId: string;
  messageId: string;
  swipeIndex: number;
  activityIndex: number;
  extra: Record<string, unknown>;
  isStreaming: boolean;
  character: string;
  text: string;
  knownToUser: boolean;
}) {
  const { t } = useTranslation();
  const id = useId();
  const mutation = useUpdateMessageExtra(chatId);
  const chatGenerating = useChatStore(
    (state) => state.abortControllers.has(chatId) || (state.isStreaming && state.streamingChatId === chatId),
  );
  const [revealed, setRevealed] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const visible = knownToUser || revealed;
  const artifactRunning = useRoleplayHtmlArtifactRunning(chatId);
  const pending = isStreaming || chatGenerating || artifactRunning || mutation.isPending;
  const limit = 16000;
  const closeEditor = () => {
    if (!mutation.isPending) setEditing(false);
  };
  const save = async () => {
    if (pending || draft.length > limit) return;
    setError("");
    try {
      await mutation.mutateAsync({
        messageId,
        swipeIndex,
        extra: {
          // Saving an empty whisper removes it from the message.
          roleplayCommandActivity: getRoleplayCommandActivity(extra).flatMap((item, index) =>
            index !== activityIndex || item.command.type !== "whisper"
              ? [item]
              : draft.trim()
                ? [{ ...item, command: { ...item.command, text: draft } }]
                : [],
          ),
        },
      });
      setEditing(false);
    } catch {
      setError(t("roleplay.commands.activity.saveFailed"));
    }
  };
  return (
    <span
      className="my-3 block min-w-0 max-w-full rounded-lg border border-[var(--primary)]/25 bg-[var(--card)] px-4 py-3 text-[var(--foreground)] whitespace-normal [text-shadow:none] [-webkit-text-stroke:0px]"
      data-roleplay-whisper
      onDoubleClick={(event) => event.stopPropagation()}
    >
      <span className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <span className="flex min-w-0 items-center gap-2 text-xs font-medium text-[var(--muted-foreground)]">
          <LockKeyhole size="0.875rem" className="shrink-0" aria-hidden />
          <span id={`${id}-recipient`} className="break-words">
            {t("roleplay.commands.whisper.to", { character })}
          </span>
        </span>
        <span className="flex flex-wrap items-center gap-1">
          {visible && (
            <button
              type="button"
              className={actionClass}
              aria-describedby={`${id}-recipient`}
              disabled={pending}
              onClick={() => {
                setDraft(text);
                setError("");
                setEditing(true);
              }}
            >
              <Pencil size="0.875rem" aria-hidden className="mr-1 inline" />
              {t("roleplay.commands.whisper.edit")}
            </button>
          )}
          {!knownToUser && (
            <button
              type="button"
              aria-expanded={visible}
              aria-describedby={`${id}-recipient`}
              aria-controls={visible ? `${id}-secret` : undefined}
              className="flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm text-[var(--primary)] hover:bg-[var(--primary)]/10 focus-visible:outline focus-visible:outline-[var(--primary)]"
              onClick={() => setRevealed(!revealed)}
            >
              {visible ? <EyeOff size="0.875rem" aria-hidden /> : <Eye size="0.875rem" aria-hidden />}
              <span>{t(visible ? "roleplay.commands.whisper.hide" : "roleplay.commands.whisper.reveal")}</span>
            </button>
          )}
        </span>
      </span>
      {visible && (
        <span id={`${id}-secret`} className="mt-2 block whitespace-pre-wrap break-words text-sm italic leading-relaxed">
          {text}
        </span>
      )}
      {!knownToUser && visible && (
        <span className="mt-2 block text-xs text-[var(--muted-foreground)]">
          {t("roleplay.commands.whisper.revealedHint")}
        </span>
      )}
      {editing && (
        <ExpandedTextarea
          open
          onClose={closeEditor}
          title={t("roleplay.commands.whisper.edit")}
          value={draft}
          onChange={setDraft}
          placeholder={t("roleplay.commands.whisper.emptyRemoves")}
          readOnly={mutation.isPending}
          closeLabel={t("roleplay.commands.activity.cancel")}
          footer={
            <div className="flex flex-wrap items-center justify-end gap-2">
              {error && (
                <p role="alert" className="mr-auto text-sm">
                  {error}
                </p>
              )}
              {draft.length > limit && (
                <p role="alert" className="mr-auto text-sm">
                  {t("roleplay.commands.activity.tooLong", { limit })}
                </p>
              )}
              <button type="button" className={actionClass} disabled={mutation.isPending} onClick={closeEditor}>
                {t("roleplay.commands.activity.cancel")}
              </button>
              <button
                type="button"
                className={actionClass}
                disabled={pending || draft.length > limit}
                onClick={() => void save()}
              >
                {t("roleplay.commands.activity.save")}
              </button>
            </div>
          }
        />
      )}
    </span>
  );
}

/** An html command's artifact, sanitized and scoped like HTML in a message, plus drawing SVG and no dialogue styling. */
export function RoleplayArtifact({ html, scopeClass }: { html: string; scopeClass: string }) {
  const remoteImages = useRemoteImagePolicy();
  const markup = useMemo(() => {
    const { html: body, css } = extractChatStyleBlocks(html);
    const clean = sanitizeChatHtml(body, { allowStyle: true, remoteImages, artifactSvgIdPrefix: `${scopeClass}-` });
    const scoped = scopeChatMessageCss(css, `.${scopeClass}`, { remoteUrls: remoteImages.loadAll });
    return scoped ? `<style>${scoped}</style>${clean}` : clean;
  }, [html, scopeClass, remoteImages]);
  return (
    <div
      className={`mari-html-content relative mx-auto mb-4 w-full max-w-[28rem] whitespace-normal !overflow-hidden !contain-paint [&_svg]:max-w-full ${scopeClass}`}
      data-roleplay-artifact
      onClick={handleRemoteImageClick}
      dangerouslySetInnerHTML={{ __html: markup }}
    />
  );
}

export function RoleplayDiceRoll({
  result,
  createdAt,
  toneMode,
}: {
  result: string;
  createdAt: string;
  toneMode: RollOutcomeToneMode;
}) {
  const roll = useMemo(() => {
    try {
      const value: unknown = JSON.parse(result);
      return isDiceRollResult(value) ? value : null;
    } catch {
      return null;
    }
  }, [result]);
  const [animate] = useState(() => Date.parse(createdAt) >= loadedAt && shouldAnimateDiceRollMessage(createdAt));
  return roll ? (
    <div className="my-3 min-w-0 max-w-full whitespace-normal" data-roleplay-inline-roll>
      <AnimatedDiceRoll {...roll} tone={rollTone(roll, toneMode)} animate={animate} />
    </div>
  ) : null;
}

/** A masked phrase is part of its sentence; every other command shows as a card between lines. */
const isInlineMarker = (marker: string) => /mask-\d+-\d+\uE001$/u.test(marker);

// The HTML has already passed ChatMessage's sanitizer. Insert only text-node
// slots into that complete document, so an inline roll cannot break its tags.
function RoleplayCommandHtml({ element, slots }: { element: ReactElement; slots: Map<string, ReactNode> }) {
  const ref = useRef<HTMLDivElement>(null);
  // Keep the host element identical while portals mount. Reapplying
  // dangerouslySetInnerHTML would discard their DOM targets.
  const [host] = useState(() => cloneElement(element, { ref } as Record<string, unknown>));
  const processed = useRef(false);
  const [targets, setTargets] = useState<Array<{ marker: string; element: HTMLElement }>>([]);
  useLayoutEffect(() => {
    if (!ref.current || processed.current) return;
    processed.current = true;
    const walker = document.createTreeWalker(ref.current, NodeFilter.SHOW_TEXT);
    const nodes: Text[] = [];
    while (walker.nextNode()) nodes.push(walker.currentNode as Text);
    const next: typeof targets = [];
    for (const node of nodes) {
      if (node.parentElement?.closest("style, script")) continue;
      const parts = node.data.split(new RegExp(`(${[...slots.keys()].join("|")})`, "u"));
      if (parts.length === 1) continue;
      const fragment = document.createDocumentFragment();
      for (const part of parts) {
        if (slots.has(part)) {
          const target = document.createElement("span");
          target.dataset.messageSlot = "";
          target.style.display = isInlineMarker(part) ? "inline" : "block";
          fragment.append(target);
          next.push({ marker: part, element: target });
        } else fragment.append(document.createTextNode(part));
      }
      node.replaceWith(fragment);
    }
    setTargets(next);
  }, [slots]);
  return (
    <>
      {host}
      {targets.map((target) => createPortal(slots.get(target.marker), target.element, target.marker))}
      {[...slots].filter(([marker]) => !targets.some((target) => target.marker === marker)).map(([, roll]) => roll)}
    </>
  );
}

/** Replace private, render-only text markers after parsing the complete prose once. */
export function replaceRoleplayCommandMarkers(content: ReactNode, slots: Map<string, ReactNode>): ReactNode {
  if (!slots.size) return content;
  const pattern = new RegExp(`(${[...slots.keys()].join("|")})`, "u");
  const used = new Set<string>();
  let blocks = 0;
  const visit = (node: ReactNode): ReactNode => {
    if (typeof node === "string")
      return node.split(pattern).map((part) => {
        if (!slots.has(part)) return part;
        used.add(part);
        if (!isInlineMarker(part)) blocks++;
        return slots.get(part);
      });
    if (Array.isArray(node)) return node.map(visit);
    if (
      !isValidElement<{
        children?: ReactNode;
        className?: string;
        dangerouslySetInnerHTML?: { __html: string };
        html?: string;
        sheet?: MessageStyleSheet | null;
        text?: string;
      }>(node)
    )
      return node;
    // A MessageHtml has `html`, `sheet` and `text`.
    const { className, sheet, text } = node.props;
    const html = node.props.dangerouslySetInnerHTML?.__html ?? node.props.html;
    if (html !== undefined) {
      for (const marker of slots.keys()) used.add(marker);
      blocks++;
      // Remount when the sanitized document or its style sheet changes; React owns the surrounding
      // element, while portals own only the empty slots created inside it.
      const key = [className, sheet?.scopeClass, text, html].join(":");
      return <RoleplayCommandHtml key={key} element={node} slots={slots} />;
    }
    if (node.props.children === undefined) return node;
    const before = blocks;
    const children = visit(node.props.children);
    // Command cards can contain block elements, which cannot live inside a paragraph.
    if (node.type === "p" && blocks > before) {
      return (
        <div key={node.key} className={node.props.className}>
          {children}
        </div>
      );
    }
    return cloneElement(node, {}, children);
  };
  const rendered = visit(content);
  return (
    <>
      {rendered}
      {[...slots].filter(([marker]) => !used.has(marker)).map(([, roll]) => roll)}
    </>
  );
}

const actionClass =
  "min-h-11 rounded-lg px-3 text-sm text-[var(--primary)] hover:bg-[var(--primary)]/10 focus-visible:outline focus-visible:outline-[var(--primary)] disabled:opacity-40";

function CommandNotice({
  item,
  characterName,
  soundUrl,
  pending,
  update,
  restore,
}: {
  item: RoleplayCommandActivity;
  characterName: string;
  soundUrl?: string;
  pending: boolean;
  update: (item: RoleplayCommandActivity) => Promise<unknown>;
  restore: () => Promise<unknown>;
}) {
  const { t } = useTranslation();
  // A private tag that failed has lost its place in the message, so show why and the original text right away.
  const [open, setOpen] = useState(!!item.error && ["whisper", "notes", "mask"].includes(item.command.type));
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const { command } = item;
  // An artifact's editable part is what the narrator remembers; its markup is not hand-edited.
  const content =
    command.type === "html"
      ? (item.artifact?.memory ?? null)
      : (command.type === "notes" || command.type === "memory" || command.type === "document") &&
          typeof command.content === "string"
        ? command.content
        : null;
  const limit = command.type === "memory" || command.type === "html" ? 1000 : command.type === "notes" ? 8000 : 16000;
  const save = async (next: RoleplayCommandActivity) => {
    setError("");
    try {
      await update(next);
      setEditing(false);
    } catch {
      setError(t("roleplay.commands.activity.saveFailed"));
    }
  };
  return (
    <div className="min-w-0 space-y-2 whitespace-normal" data-roleplay-command={command.type}>
      <div
        className="overflow-hidden rounded-lg border border-[var(--primary)]/20 text-[var(--marinara-chat-chrome-panel-text)]"
        style={{ WebkitTextStroke: "0px", textShadow: "none" }}
      >
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="flex min-h-11 w-full items-center gap-2 px-3 py-3 text-left text-sm text-[var(--primary)] focus-visible:outline focus-visible:outline-[var(--primary)]"
        >
          <ChevronDown size="1rem" aria-hidden className={`shrink-0 ${open ? "rotate-180" : ""}`} />
          <span className="min-w-0 break-words">
            {t("roleplay.commands.activity.used", { character: characterName, command: command.type })}
          </span>
        </button>
        {open && (
          <div className="space-y-3 border-t border-[var(--primary)]/20 px-3 py-3 text-sm">
            {item.deleted ? (
              <p>{t("roleplay.commands.activity.deleted")}</p>
            ) : (
              content !== null && (
                <div>
                  {command.type !== "document" && (
                    <>
                      <p className="mb-1 font-medium">{t("roleplay.commands.activity.context")}</p>
                      <div className="max-h-[40vh] overflow-y-auto whitespace-pre-wrap break-words">{content}</div>
                    </>
                  )}
                  {!item.error && (
                    <div className="mt-2 flex flex-wrap gap-1">
                      <button
                        type="button"
                        className={actionClass}
                        disabled={pending}
                        onClick={() => {
                          setDraft(content);
                          setEditing(true);
                        }}
                      >
                        <Pencil size="0.875rem" aria-hidden className="mr-1 inline" />
                        {t("roleplay.commands.activity.edit")}
                      </button>
                      <button
                        type="button"
                        className={actionClass}
                        disabled={pending}
                        onClick={async () => {
                          if (
                            await showConfirmDialog({
                              title: t("roleplay.commands.activity.deleteTitle"),
                              message: t("roleplay.commands.activity.deleteDescription"),
                              confirmLabel: t("roleplay.commands.activity.delete"),
                              cancelLabel: t("roleplay.commands.activity.cancel"),
                              tone: "destructive",
                            })
                          )
                            await save({ ...item, deleted: true });
                        }}
                      >
                        <Trash2 size="0.875rem" aria-hidden className="mr-1 inline" />
                        {t("roleplay.commands.activity.delete")}
                      </button>
                    </div>
                  )}
                </div>
              )
            )}
            <div>
              <p className="mb-1 font-medium">{t("roleplay.commands.activity.original")}</p>
              <pre className="max-h-[40vh] overflow-y-auto whitespace-pre-wrap break-words font-mono text-xs">
                {item.raw}
              </pre>
            </div>
            {item.result && (
              <div>
                <p className="mb-1 font-medium">{t("roleplay.commands.activity.result")}</p>
                <pre className="max-h-[40vh] overflow-y-auto whitespace-pre-wrap break-words font-mono text-xs">
                  {item.result}
                </pre>
              </div>
            )}
            {item.error && (
              <p>{t("roleplay.commands.failed", { error: t(item.error, { defaultValue: item.error }) })}</p>
            )}
            {command.type === "interrupt" &&
              item.interruption &&
              !item.deleted &&
              !item.error &&
              (item.interruption.restored ? (
                <p role="status">{t("roleplay.commands.interrupt.restored")}</p>
              ) : (
                <button
                  type="button"
                  className={actionClass}
                  disabled={pending}
                  onClick={async () => {
                    setError("");
                    try {
                      await restore();
                    } catch (error) {
                      setError(
                        t("roleplay.commands.interrupt.restoreFailed", {
                          error: error instanceof Error ? error.message : t("roleplay.commands.activity.saveFailed"),
                        }),
                      );
                    }
                  }}
                >
                  <RotateCcw size="0.875rem" aria-hidden className="mr-1 inline" />
                  {t("roleplay.commands.interrupt.restore")}
                </button>
              ))}
            {soundUrl && (
              <audio
                controls
                preload="none"
                src={soundUrl}
                className="w-full max-w-full"
                aria-label={t("roleplay.commands.sound.play")}
              />
            )}
            {error && <p role="alert">{error}</p>}
          </div>
        )}
      </div>
      {editing && (
        <ExpandedTextarea
          open
          onClose={() => setEditing(false)}
          title={t("roleplay.commands.activity.editTitle")}
          value={draft}
          onChange={setDraft}
          closeLabel={t("roleplay.commands.activity.cancel")}
          footer={
            <div className="flex flex-wrap items-center justify-end gap-2">
              {error && (
                <p role="alert" className="mr-auto text-sm">
                  {error}
                </p>
              )}
              {draft.length > limit && (
                <p role="alert" className="mr-auto text-sm">
                  {t("roleplay.commands.activity.tooLong", { limit })}
                </p>
              )}
              <button type="button" className={actionClass} disabled={pending} onClick={() => setEditing(false)}>
                {t("roleplay.commands.activity.cancel")}
              </button>
              <button
                type="button"
                className={actionClass}
                disabled={pending || !draft.trim() || draft.length > limit}
                onClick={() => {
                  if (content !== null)
                    void save(
                      command.type === "html" && item.artifact
                        ? { ...item, artifact: { ...item.artifact, memory: draft } }
                        : { ...item, command: { ...command, content: draft } as typeof command },
                    );
                }}
              >
                {t("roleplay.commands.activity.save")}
              </button>
            </div>
          }
        />
      )}
    </div>
  );
}

function CollapsedCommandNotices({
  characterName,
  count,
  startExpanded,
  children,
}: {
  characterName: string;
  count: number;
  startExpanded: boolean;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(startExpanded);
  useEffect(() => {
    if (startExpanded) setOpen(true);
  }, [startExpanded]);
  return (
    <div
      className="overflow-hidden rounded-lg border border-[var(--primary)]/20 text-[var(--marinara-chat-chrome-panel-text)]"
      style={{ WebkitTextStroke: "0px", textShadow: "none" }}
      data-roleplay-command-group
    >
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex min-h-11 w-full items-center gap-2 px-3 py-3 text-left text-sm text-[var(--primary)] focus-visible:outline focus-visible:outline-[var(--primary)]"
      >
        <ChevronDown size="1rem" aria-hidden className={`shrink-0 ${open ? "rotate-180" : ""}`} />
        <span className="min-w-0 break-words">
          {t("roleplay.commands.activity.usedMultiple", { character: characterName, count })}
        </span>
      </button>
      {open && <div className="space-y-2 border-t border-[var(--primary)]/20 p-2">{children}</div>}
    </div>
  );
}

export function RoleplayCommandResults({
  chatId,
  messageId,
  swipeIndex,
  characterName,
  extra,
  isStreaming,
  noticeDisplay = "show",
}: {
  chatId: string;
  messageId: string;
  swipeIndex: number;
  characterName: string;
  extra: Record<string, unknown>;
  isStreaming: boolean;
  noticeDisplay?: RoleplayCommandNoticeDisplay;
}) {
  const { t } = useTranslation();
  const mutation = useUpdateMessageExtra(chatId);
  const restore = useRestoreRoleplayInterrupt(chatId);
  const chatGenerating = useChatStore(
    (state) => state.abortControllers.has(chatId) || (state.isStreaming && state.streamingChatId === chatId),
  );
  const artifactRunning = useRoleplayHtmlArtifactRunning(chatId);
  const activity = getRoleplayCommandActivity(extra);
  const sounds = Array.isArray(extra.attachments)
    ? extra.attachments.filter(
        (attachment) =>
          attachment?.roleplaySound === true &&
          typeof attachment.name === "string" &&
          typeof attachment.url === "string" &&
          attachment.url.startsWith("/api/game-assets/file/sfx/"),
      )
    : [];
  const documents = activity.flatMap((item, index) =>
    !item.deleted &&
    !item.error &&
    item.command.type === "document" &&
    typeof item.command.title === "string" &&
    typeof item.command.content === "string"
      ? [{ index, command: item.command, documentStyle: item.documentStyle }]
      : [],
  );
  const { noticeIndices, collapsed, startExpanded } = getRoleplayCommandNoticeVisibility(activity, noticeDisplay);
  const showFallbackSounds = !activity.some((item) => item.command.type === "sound") && sounds.length > 0;
  if (!documents.length && !noticeIndices.length && !showFallbackSounds) return null;
  const renderNotice = (index: number) => {
    const item = activity[index]!;
    return (
      <CommandNotice
        key={`${messageId}:${swipeIndex}:${index}`}
        item={item}
        characterName={characterName}
        pending={isStreaming || chatGenerating || artifactRunning || mutation.isPending || restore.isPending}
        restore={() => restore.mutateAsync({ messageId, swipeIndex, activityIndex: index })}
        soundUrl={
          item.command.type === "sound"
            ? sounds.find((sound) => sound.name === (item.command as { description: string }).description)?.url
            : undefined
        }
        update={(next) =>
          mutation.mutateAsync({
            messageId,
            swipeIndex,
            extra: {
              roleplayCommandActivity: activity.map((record, i) => (i === index ? next : record)),
              roleplayPrivateCommands: null,
              roleplayDocuments: null,
            },
          })
        }
      />
    );
  };
  return (
    <div className="mt-3 space-y-2" data-roleplay-command-results onDoubleClick={(event) => event.stopPropagation()}>
      {documents.map(({ index, command, documentStyle }) => (
        <RoleplayDocument
          key={`${messageId}:${swipeIndex}:doc:${index}`}
          document={command}
          styleVariant={documentStyle}
        />
      ))}
      {collapsed ? (
        <CollapsedCommandNotices
          key={`${messageId}:${swipeIndex}`}
          characterName={characterName}
          count={noticeIndices.length}
          startExpanded={startExpanded}
        >
          {noticeIndices.map(renderNotice)}
        </CollapsedCommandNotices>
      ) : (
        noticeIndices.map(renderNotice)
      )}
      {showFallbackSounds &&
        sounds.map((sound, index) => (
          <audio
            key={index}
            controls
            preload="none"
            src={sound.url}
            className="w-full max-w-full"
            aria-label={t("roleplay.commands.sound.play")}
          />
        ))}
    </div>
  );
}
