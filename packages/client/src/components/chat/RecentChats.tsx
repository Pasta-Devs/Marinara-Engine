import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { avatarInitial } from "../../lib/avatar-initial";
import { MessageCircleQuestion, MessageSquare, RefreshCw } from "lucide-react";
import { CHAT_IMAGE_PREVIEW_WIDTH, normalizeAvatarCrop, type AvatarCrop } from "@marinara-engine/shared";
import { useCharacterSpritePreviews, useCharacterSummaries, type SpriteInfo } from "../../hooks/use-characters";
import { useHomeFeed } from "../../hooks/use-home-feed";
import { scheduleBackgroundPreload } from "../../lib/background-preload";
import { preloadChatSurface } from "./chat-surface-preload";
import { useGameAssetManifest } from "../../hooks/use-game-assets";
import { resolveAssetTag } from "../../lib/asset-fuzzy-match";
import { chatBackgroundMetadataToUrl } from "../../lib/backgrounds";
import { gameAssetFileUrl } from "../../lib/game-asset-urls";
import { resolveSpriteExpression } from "../../lib/sprite-expression-match";
import { HOME_CHAT_MODE_ACCENTS } from "../../lib/home-chat-mode-style";
import { cn, getAvatarCropStyle } from "../../lib/utils";
import { usePrefetchChatMessages } from "../../hooks/use-chats";
import { useChatStore } from "../../stores/chat.store";
import { useUIStore } from "../../stores/ui.store";
import { useTranslation } from "react-i18next";
import { useOverhaulLook } from "../../stores/overhaul.store";
import { ChatModeIcon } from "./ChatModeIcon";
import { requestProfessorMariOpen } from "../../lib/professor-mari-open";
import { stripInlineMarkdown } from "../../lib/docs-command-search";
import { stripChatDateSuffix } from "../../lib/chat-display";
import { avatarPreviewSrc } from "../../lib/avatar-preview";
import { formatRelativeContact } from "../../lib/relative-time";

const MODE_BADGE = {
  conversation: {
    labelKey: "home.recentChats.mode.conversation",
    accent: HOME_CHAT_MODE_ACCENTS.conversation,
  },
  roleplay: {
    labelKey: "home.recentChats.mode.roleplay",
    accent: HOME_CHAT_MODE_ACCENTS.roleplay,
  },
  game: {
    labelKey: "home.recentChats.mode.game",
    accent: HOME_CHAT_MODE_ACCENTS.game,
  },
} as const;

function messagePreview(role: string, content: string, fallback: string, youLabel: string) {
  // Plain text: no list numbers, headings, scene breaks or **bold** marks in a one-line preview.
  const plain = content
    .split(/\r?\n/)
    .filter((line) => !/^\s*([-*_])(?:\s*\1){2,}\s*$/.test(line))
    .map((line) => stripInlineMarkdown(line.replace(/^\s*(?:[-*+]|\d+[.)]|#{1,6}|>)\s+/, "")))
    .join(" ");
  const normalized = plain.replace(/\s+/g, " ").trim();
  if (!normalized) return fallback;
  return role === "user" ? `${youLabel}: ${normalized}` : normalized;
}

type PreviewSprite = {
  asset: SpriteInfo;
  layout: "expression" | "full-body";
};

function selectPreviewSprite(
  sprites: SpriteInfo[],
  expression: string | null,
  displayModes: Array<"expressions" | "full-body">,
): PreviewSprite | null {
  const expressionSprites = sprites.filter((sprite) => !sprite.expression.toLowerCase().startsWith("full_"));
  const fullBodySprites = sprites.filter((sprite) => sprite.expression.toLowerCase().startsWith("full_"));
  const requested = expression?.trim() || "neutral";

  if (displayModes.includes("full-body")) {
    const fullBody =
      resolveSpriteExpression(fullBodySprites, `full_${requested}`) ??
      resolveSpriteExpression(fullBodySprites, "full_neutral") ??
      fullBodySprites[0] ??
      null;
    if (fullBody) return { asset: fullBody, layout: "full-body" };
  }

  if (displayModes.includes("expressions")) {
    const expressionSprite = resolveSpriteExpression(expressionSprites, requested) ?? expressionSprites[0] ?? null;
    return expressionSprite ? { asset: expressionSprite, layout: "expression" } : null;
  }

  return null;
}

function resolveGameBackground(
  tag: string | null,
  assets: Record<string, { path: string }> | null | undefined,
): string | null {
  const value = tag?.trim();
  if (!value || value === "black" || value === "none") return null;
  if (/^(?:https?:|data:|blob:|\/)/iu.test(value)) return chatBackgroundMetadataToUrl(value, CHAT_IMAGE_PREVIEW_WIDTH);
  if (!assets) return null;
  const resolvedTag = resolveAssetTag(value, "backgrounds", assets);
  return gameAssetFileUrl(assets[resolvedTag]?.path ?? assets[value]?.path, CHAT_IMAGE_PREVIEW_WIDTH);
}

export function RecentChats() {
  const { t } = useTranslation();
  const feed = useHomeFeed();
  const overhaul = useOverhaulLook();
  const gameAssets = useGameAssetManifest();
  const setActiveChatId = useChatStore((state) => state.setActiveChatId);
  const prefetchChatMessages = usePrefetchChatMessages();
  const recentChats = useMemo(() => feed.data?.recentChats ?? [], [feed.data?.recentChats]);
  // The last chat is the likeliest first tap: its surface's code comes right after the first paint (tier 0 of
  // the background queue), so opening it needs no code download (QC panel 3, speed H1).
  const lastChatMode = recentChats[0]?.chat.mode;
  useEffect(() => {
    if (lastChatMode)
      scheduleBackgroundPreload(`chat-surface:${lastChatMode}`, () => preloadChatSurface(lastChatMode), 0);
  }, [lastChatMode]);
  // New layout: as many rows as the widget has room for (it can be resized), so a tall widget isn't
  // left with an empty band under six rows.
  const listRef = useRef<HTMLUListElement | null>(null);
  const overhaulRowsRef = useRef(0);
  const [fitRows, setFitRows] = useState(6);
  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list || typeof ResizeObserver === "undefined") return;
    // Three or more chats that all fit: the card ends under its last row instead of keeping the two-row size made
    // for upstream's picture gallery (QC panel 3, F5). Home packs the widgets below it up. The card's standard
    // size still caps it, so a long list keeps its "all chats" row.
    const card = list.closest<HTMLElement>(".mari-home-widget");
    card?.style.removeProperty("--recent-fit-height");
    let standardFit = 0;
    // The Home row height and fill state the fit was made for. A resize that changes either (a window going from
    // 1440x900 to 3440x1440 and back) drops the fit and measures the card at its new standard size, so the fit of
    // the old size neither keeps the card short on a page Home fills nor too tall once the page shrinks again.
    let fittedFor = "";
    const feed = card?.parentElement ?? null;
    const layoutKey = () =>
      feed
        ? `${feed.style.getPropertyValue("--home-grid-row-height")}|${feed.hasAttribute("data-home-fill-page")}`
        : "";
    const measure = () => {
      const row = list.firstElementChild as HTMLElement | null;
      const rowHeight = row?.getBoundingClientRect().height ?? 0;
      if (rowHeight < 8) return;
      const key = layoutKey();
      if (card?.style.getPropertyValue("--recent-fit-height") && key !== fittedFor)
        card.style.removeProperty("--recent-fit-height");
      const listBox = list.getBoundingClientRect();
      const fitted = card?.style.getPropertyValue("--recent-fit-height");
      // Rows shown for a taller size can stretch the card past its standard size (the grid row grows with its
      // content), and the list then measures room for all of them: count only the room the standard size gives.
      let overflow = 0;
      if (card && feed && !fitted) {
        const feedStyle = getComputedStyle(feed);
        const standardRows = Number.parseFloat(getComputedStyle(card).getPropertyValue("--home-widget-rows")) || 1;
        const standard =
          (Number.parseFloat(feedStyle.getPropertyValue("--home-grid-row-height")) || 0) * standardRows +
          (Number.parseFloat(feedStyle.rowGap) || 0) * (standardRows - 1);
        if (standard > 0) overflow = Math.max(0, card.getBoundingClientRect().height - standard);
      }
      const fits = Math.max(1, Math.floor((listBox.height - overflow + 0.5) / rowHeight));
      if (!fitted) standardFit = fits;
      setFitRows((current) => (fitted ? Math.max(current, fits) : current === fits ? current : fits));
      // On a page Home fills (data-home-fill-page), the card keeps its standard size so the widgets reach the bottom.
      if (!card || fitted || feed?.hasAttribute("data-home-fill-page")) return;
      if (overhaulRowsRef.current < 3 || overhaulRowsRef.current > standardFit) return;
      const last = list.lastElementChild as HTMLElement | null;
      if (!last || list.children.length < overhaulRowsRef.current) return;
      const emptyBelow = listBox.bottom - last.getBoundingClientRect().bottom;
      if (emptyBelow <= 24) return;
      card.style.setProperty(
        "--recent-fit-height",
        `${Math.ceil(card.getBoundingClientRect().height - emptyBelow + 8)}px`,
      );
      fittedFor = key;
    };
    // No measure() here: the observer's first report comes after layout and before paint, when reading
    // sizes is free. Measuring in this effect made Safari lay out the page again on every Home visit.
    const observer = new ResizeObserver(measure);
    observer.observe(list);
    // A fitted card keeps its size when Home's rows change, so the list reports nothing: the feed does (it is
    // repacked to the new rows), which lets measure() see the change.
    if (feed) observer.observe(feed);
    return () => {
      observer.disconnect();
      card?.style.removeProperty("--recent-fit-height");
    };
  }, [overhaul, recentChats.length]);
  const characterIds = useMemo(
    () => Array.from(new Set(recentChats.flatMap(({ chat }) => chat.characterIds))),
    [recentChats],
  );
  const summaries = useCharacterSummaries(characterIds);
  const gameBackgrounds = useMemo(
    () =>
      new Map(
        recentChats.map(({ chat }) => [
          chat.id,
          chat.mode === "game" ? resolveGameBackground(chat.gameBackgroundTag, gameAssets.data?.assets) : null,
        ]),
      ),
    [gameAssets.data?.assets, recentChats],
  );
  const characterLookup = useMemo(() => {
    const lookup = new Map<string, { name: string; avatarUrl: string | null; avatarCrop: AvatarCrop | null }>();
    for (const character of summaries.data ?? []) {
      lookup.set(character.id, {
        name: character.name,
        avatarUrl: character.avatarUrl,
        avatarCrop: normalizeAvatarCrop(character.avatarCrop),
      });
    }
    return lookup;
  }, [summaries.data]);
  const previewCharacterIds = useMemo(
    () =>
      recentChats.flatMap(({ chat }) => {
        const stagedCharacterIds =
          chat.spriteCharacterIds.length > 0
            ? chat.spriteCharacterIds.filter((id) => chat.characterIds.includes(id))
            : chat.characterIds;
        const characterId =
          stagedCharacterIds.find((id) => characterLookup.has(id)) ??
          stagedCharacterIds[0] ??
          chat.characterIds.find((id) => characterLookup.has(id)) ??
          chat.characterIds[0];
        return characterId ? [characterId] : [];
      }),
    [characterLookup, recentChats],
  );
  const spritePreviews = useCharacterSpritePreviews(previewCharacterIds);

  if (feed.isPending) {
    return (
      <div
        className="grid h-full min-h-0 grid-rows-3 gap-1.5 md:auto-rows-fr md:grid-rows-none md:gap-2.5 md:grid-cols-2 xl:grid-cols-3"
        role="status"
        aria-label={t("home.recentChats.loading")}
      >
        {[0, 1, 2].map((item) => (
          <div key={item} className="min-h-0 animate-pulse rounded-xl bg-[var(--muted)]/45 md:h-36 md:rounded-2xl" />
        ))}
      </div>
    );
  }

  if (feed.isError) {
    return (
      <div
        className="flex h-full min-h-36 flex-col justify-end rounded-2xl border border-dashed border-[color-mix(in_srgb,var(--destructive)_55%,var(--border))] p-4"
        role="alert"
      >
        <MessageSquare className="mb-3 text-[var(--destructive)]" size="1.25rem" aria-hidden="true" />
        <p className="text-sm font-semibold text-[var(--foreground)]">{t("home.recentChats.errorTitle")}</p>
        <p className="mt-1 text-xs leading-relaxed text-[var(--muted-foreground)]">
          {t("home.recentChats.errorDescription")}
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void feed.refetch()}
            className="inline-flex min-h-8 w-fit items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--secondary)] px-3 text-xs font-bold text-[var(--foreground)] hover:bg-[var(--accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--marinara-app-accent-solid)]"
          >
            <RefreshCw size="0.78rem" aria-hidden="true" />
            {t("home.recentChats.retry")}
          </button>
          <button
            type="button"
            onClick={() =>
              requestProfessorMariOpen({
                draft: t("professorMari.handoff.recentChatsErrorDraft"),
                context: {
                  source: "chat-error",
                  capability: "repair",
                  error: { message: t("home.recentChats.errorDescription") },
                  action: "Troubleshoot the Recent Chats load failure",
                },
              })
            }
            className="inline-flex min-h-8 w-fit items-center gap-1.5 rounded-lg border border-[var(--primary)]/35 bg-[var(--primary)]/10 px-3 text-xs font-bold text-[var(--primary)] hover:bg-[var(--primary)]/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--marinara-app-accent-solid)]"
          >
            <MessageCircleQuestion size="0.78rem" aria-hidden="true" />
            {t("professorMari.handoff.ask")}
          </button>
        </div>
      </div>
    );
  }

  if (recentChats.length === 0) {
    return (
      <div
        className="flex h-full min-h-36 flex-col justify-end rounded-2xl border border-dashed border-[var(--border)]/70 p-4"
        data-recent-short=""
      >
        <MessageSquare className="mb-3 text-[var(--mari-mode-conversation)]" size="1.25rem" aria-hidden="true" />
        <p className="text-sm font-semibold text-[var(--foreground)]">{t("home.recentChats.emptyTitle")}</p>
        <p className="mt-1 text-xs leading-relaxed text-[var(--muted-foreground)]">
          {t("home.recentChats.emptyDescription")}
        </p>
      </div>
    );
  }

  if (overhaul) {
    // One row per chat and its branches (the newest of them), so a branch doesn't show as a second
    // row with the same name. When more chats than rows exist, the last row opens the full list.
    const seenGroups = new Set<string>();
    const rows = recentChats.filter(({ chat }) => {
      const key = chat.groupId ?? chat.id;
      if (seenGroups.has(key)) return false;
      seenGroups.add(key);
      return true;
    });
    const limit = Math.min(12, fitRows);
    const more = rows.length > limit;
    const shown = rows.slice(0, more ? Math.max(1, limit - 1) : limit);
    overhaulRowsRef.current = rows.length;
    return (
      <ul
        ref={listRef}
        className="ov-recent"
        data-component="RecentChats"
        data-variant="list"
        // One or two chats fit a one-row card; Home shrinks the widget to that (overhaul.css, QC IA17).
        data-recent-short={rows.length <= 2 ? "" : undefined}
        data-recent-rows={shown.length}
      >
        {shown.map(({ chat, latestMessage }) => {
          const mode = MODE_BADGE[chat.mode];
          const activityAt = chat.activityAt ?? latestMessage?.createdAt;
          const when = activityAt ? formatRelativeContact(activityAt) : null;
          const preview = latestMessage
            ? messagePreview(latestMessage.role, latestMessage.content, "", t("home.recentChats.you"))
            : "";
          const characterId = chat.characterIds.find((id) => characterLookup.has(id)) ?? null;
          const character = characterId ? characterLookup.get(characterId) : null;
          return (
            <li key={chat.id}>
              <button
                type="button"
                onClick={() => setActiveChatId(chat.id)}
                style={{ "--recent-chat-accent": mode.accent } as CSSProperties}
              >
                <span
                  className="ov-recent__avatar"
                  aria-hidden="true"
                  data-mari-part={character?.avatarUrl ? undefined : "avatar-placeholder"}
                  data-role={character?.avatarUrl ? undefined : "assistant"}
                >
                  {character?.avatarUrl ? (
                    <img
                      src={avatarPreviewSrc(character.avatarUrl, "row")}
                      alt=""
                      style={getAvatarCropStyle(character.avatarCrop)}
                      loading="lazy"
                    />
                  ) : (
                    // The character's initial, as in the Chats list (audit C2); the chat's name without one.
                    avatarInitial(character?.name ?? chat.name)
                  )}
                </span>
                {/* The name, then when it was last played and its last line, so chats with the same characters
                    can be told apart (QC panel 3 #12). */}
                <span className="ov-recent__text">
                  <strong title={stripChatDateSuffix(chat.name)}>{stripChatDateSuffix(chat.name)}</strong>
                  {when || preview ? (
                    <small data-recent-preview="">{[when, preview].filter(Boolean).join(" · ")}</small>
                  ) : null}
                </span>
                {/* At large text sizes the row is too narrow for the word: the badge keeps the mode's symbol and
                    the name gets the room (overhaul.css, QC panel 3 p7-04). */}
                <span className="ov-recent__mode">
                  <ChatModeIcon mode={chat.mode} size="0.875rem" aria-hidden="true" className="ov-recent__mode-icon" />
                  <span className="ov-recent__mode-word">{t(mode.labelKey)}</span>
                </span>
              </button>
            </li>
          );
        })}
        {more && (
          <li>
            <button type="button" className="ov-recent__all" onClick={() => useUIStore.getState().setSidebarOpen(true)}>
              <span className="ov-recent__all-label">{t("home.recentChats.seeAll", "See all chats")}</span>
            </button>
          </li>
        )}
      </ul>
    );
  }

  return (
    <div
      className="grid h-full min-h-0 grid-rows-3 gap-1.5 md:auto-rows-fr md:grid-rows-none md:grid-cols-2 md:gap-2.5"
      data-component="RecentChats"
      data-mobile-limit="3"
      data-narrow-desktop-limit="4"
    >
      {recentChats.slice(0, 6).map(({ chat, latestMessage }, index) => {
        const chatMode = chat.mode;
        const mode = MODE_BADGE[chatMode];
        const chatCharacterIds = chat.characterIds;
        const spriteCharacterIds = chat.spriteCharacterIds;
        const spriteDisplayModes = chat.spriteDisplayModes;
        const spriteExpressions = chat.spriteExpressions;
        const stagedCharacterIds =
          spriteCharacterIds.length > 0
            ? spriteCharacterIds.filter((id) => chatCharacterIds.includes(id))
            : chatCharacterIds;
        const characterId =
          stagedCharacterIds.find((id) => characterLookup.has(id)) ??
          stagedCharacterIds[0] ??
          chatCharacterIds.find((id) => characterLookup.has(id)) ??
          chatCharacterIds[0] ??
          null;
        const character = characterId ? characterLookup.get(characterId) : null;
        const displayModes =
          spriteDisplayModes.length > 0 ? spriteDisplayModes : (["expressions", "full-body"] as const);
        const sprite = characterId
          ? selectPreviewSprite(spritePreviews.get(characterId) ?? [], spriteExpressions[characterId] ?? null, [
              ...displayModes,
            ])
          : null;
        const background =
          gameBackgrounds.get(chat.id) ?? chatBackgroundMetadataToUrl(chat.background, CHAT_IMAGE_PREVIEW_WIDTH);
        const style = { "--recent-chat-accent": mode.accent } as CSSProperties;

        return (
          <button
            key={chat.id}
            type="button"
            onClick={() => setActiveChatId(chat.id)}
            onPointerDown={() => prefetchChatMessages(chat.id)}
            style={style}
            data-chat-mode={chatMode}
            data-recent-chat-index={index}
            data-has-sprite={sprite ? "true" : "false"}
            data-sprite-layout={sprite?.layout}
            className={cn(
              "group relative min-h-0 overflow-hidden rounded-xl border border-[color-mix(in_srgb,var(--recent-chat-accent)_45%,var(--border))] bg-[color-mix(in_srgb,var(--recent-chat-accent)_10%,var(--card))] p-2 text-left shadow-[0_16px_34px_-28px_color-mix(in_srgb,var(--recent-chat-accent)_60%,transparent)] transition-[border-color,background-color,box-shadow] hover:border-[color-mix(in_srgb,var(--recent-chat-accent)_76%,var(--border))] hover:bg-[color-mix(in_srgb,var(--recent-chat-accent)_15%,var(--card))] hover:shadow-[0_19px_36px_-25px_color-mix(in_srgb,var(--recent-chat-accent)_72%,transparent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--recent-chat-accent)] motion-reduce:transform-none md:min-h-36 md:rounded-2xl md:p-3.5",
              index === 3 && "hidden md:block",
              index >= 4 && "hidden",
            )}
          >
            {background ? (
              <img
                src={background}
                alt=""
                loading="lazy"
                decoding="async"
                className="absolute inset-0 h-full w-full scale-[1.02] object-cover opacity-20 blur-[0.75px] saturate-[0.9] transition-opacity duration-300 group-hover:opacity-30"
                data-recent-chat-background
              />
            ) : null}
            <span
              className="absolute inset-0 bg-[color-mix(in_srgb,var(--card)_68%,transparent)]"
              data-recent-chat-veil
            />
            <span className="absolute inset-y-0 left-0 w-1 bg-[var(--recent-chat-accent)] shadow-[0_0_20px_color-mix(in_srgb,var(--recent-chat-accent)_72%,transparent)]" />

            {sprite ? (
              <img
                src={sprite.asset.url}
                alt=""
                loading="lazy"
                decoding="async"
                className={cn(
                  "absolute bottom-0 right-0 origin-bottom object-contain object-center opacity-95 drop-shadow-[0_10px_18px_rgba(0,0,0,0.48)]",
                  // Expression pictures are often opaque, so their width matches the text's right padding below.
                  sprite.layout === "full-body"
                    ? "h-[96%] w-[46%] px-1 pt-1"
                    : "h-[90%] w-[25%] object-bottom-right pb-1 pr-1 md:w-[30%]",
                )}
              />
            ) : character?.avatarUrl ? (
              <span className="absolute bottom-2 right-2 h-14 w-14 overflow-hidden rounded-full border-2 border-[var(--recent-chat-accent)]/60 bg-[var(--card)] shadow-lg shadow-black/30 md:bottom-3 md:right-3 md:h-20 md:w-20">
                <img
                  src={avatarPreviewSrc(character.avatarUrl, "row")}
                  alt=""
                  className="h-full w-full object-cover"
                  style={getAvatarCropStyle(character.avatarCrop)}
                  loading="lazy"
                />
              </span>
            ) : (
              <ChatModeIcon
                mode={chatMode}
                size="3rem"
                className="mari-rgb-static-icon absolute -bottom-1 right-1 text-[var(--recent-chat-accent)] opacity-15 md:-bottom-2 md:[width:4.5rem] md:[height:4.5rem]"
                aria-hidden="true"
              />
            )}

            <span
              className={cn(
                "relative z-10 block min-w-0",
                sprite || character?.avatarUrl ? "pr-[25%] md:pr-[30%]" : "pr-2 md:pr-3",
              )}
            >
              <span className="inline-flex items-center gap-1 rounded-full border border-[color-mix(in_srgb,var(--recent-chat-accent)_48%,transparent)] bg-[color-mix(in_srgb,var(--recent-chat-accent)_14%,var(--card))] px-1.5 py-0.5 text-[0.52rem] font-bold uppercase tracking-[0.1em] text-[var(--recent-chat-accent)] md:gap-1.5 md:px-2 md:py-1 md:text-[0.625rem] md:tracking-[0.12em]">
                <ChatModeIcon mode={chatMode} size="0.7rem" className="mari-rgb-static-icon" aria-hidden="true" />{" "}
                {t(mode.labelKey)}
              </span>
              <span className="mt-1 block truncate text-xs font-semibold leading-tight text-[var(--foreground)] md:mt-2 md:line-clamp-2 md:whitespace-normal md:text-sm">
                {stripChatDateSuffix(chat.name)}
              </span>
              <span className="mt-0.5 line-clamp-1 text-[0.625rem] leading-snug text-[var(--muted-foreground)] md:mt-1.5 md:line-clamp-3 md:text-xs md:leading-relaxed">
                {latestMessage
                  ? messagePreview(
                      latestMessage.role,
                      latestMessage.content,
                      t("home.recentChats.noPreview"),
                      t("home.recentChats.you"),
                    )
                  : t("home.recentChats.noPreview")}
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
