// ──────────────────────────────────────────────
// UI overhaul: Docs as a tab
//
// The guide reads on the left in a calm, wide column; the right column holds
// search, the open guide's outline ("On this page") and the guide list, folded
// by folder. Searching highlights every hit inside the open guide and steps
// through them. Guides can carry screenshots of the new layout (docs-shots.ts).
// Opened from the top bar's Docs button, the Home page, Macro Reference, or
// anything that used to open the Docs modal. Phones show the list, then the
// open guide with a back button.
// ──────────────────────────────────────────────
import { scrollBehavior } from "../../lib/reduced-motion";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Search,
  X,
} from "lucide-react";
import { useCodeBlockCopy } from "../../hooks/use-code-block-copy";
import { useDocContent, useDocsIndex, useDocsSearch, type DocContent, type DocSummary } from "../../hooks/use-docs";
import { usePackageDocumentation } from "../../hooks/use-capability-packages";
import { useDocsFind } from "../../hooks/use-docs-find";
import { applyInlineMarkdown, renderMarkdownBlocks } from "../../lib/markdown";
import { cn } from "../../lib/utils";
import { translate } from "../../localization/i18n";
import { useLocalizedUiText } from "../../localization/use-localized-ui-text";
import { useOverhaulMobile, useOverhaulStore } from "../../stores/overhaul.store";
import { useMatchMedia } from "../../hooks/use-match-media";
import { useBackSteps } from "../../hooks/use-back-steps";
import { dirLabel, prepareDocMarkdown } from "../modals/DocsViewerModal";
import { findDocHeading, splitDocTarget } from "../../lib/docs-anchors";
import { splitDocAtShots, type DocShot } from "./docs-shots";
import { useFeatureShow } from "../../hooks/use-feature-show";
import { GuideCardMount } from "../docs/GuideCard";
import { GUIDE_QUEST_BY_ID } from "../../lib/guide-quests";
import { keepPlaceWhileSettling, scrollTargetToTop } from "../../lib/settle-scroll";
import { useGuideCardStore } from "../../stores/guide-card.store";
import { claimTabScroll } from "./use-tab-scroll-memory";
import { matchFeatures } from "../../lib/feature-finder";
import { requestProfessorMariOpen } from "../../lib/professor-mari-open";
import { UwShowPanel, useUwPanelHidden, useUwPanelOn } from "./ultrawide/UwPanel";

/** The page key Docs' side panes remember "Hide panel" under, like the other wide pages' panels. */
const DOCS_PANES_PAGE_KEY = "docs";

const ELLIPSIS = "\u2026";

type OutlineItem = { id: string; text: string; level: 2 | 3 };

/** A search snippet line without its Markdown marks, for the results list. */
function plainSnippet(text: string) {
  return (
    text
      .replace(/^(?:\.\.\.|\u2026)\S*\s+/, "\u2026")
      .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
      .replace(/<[^>]+>/g, "")
      .replace(/^\s*(?:#+|[-*+]|\d+\.|>)\s*/, "")
      // Code keeps its underscores ("BASIC_AUTH_USER"): the server already dropped the emphasis marks (V-45).
      .replace(/\*\*|`+/g, "")
      .trim()
  );
}

function Highlighted({ text, term }: { text: string; term: string }) {
  const lower = text.toLowerCase();
  const needle = term.toLowerCase();
  const at = needle.length >= 2 && lower.length === text.length ? lower.indexOf(needle) : -1;
  if (at < 0) return <>{text}</>;
  // Keep the hit in view when the line is long: start a little before it.
  const from = at > 48 ? text.lastIndexOf(" ", at - 32) + 1 : 0;
  return (
    <>
      {from > 0 ? ELLIPSIS : null}
      {text.slice(from, at)}
      <mark className="docs-search-mark">{text.slice(at, at + needle.length)}</mark>
      {text.slice(at + needle.length)}
    </>
  );
}

function ShotFigure({ shot, onOpen }: { shot: DocShot; onOpen: (shot: DocShot) => void }) {
  return (
    <figure className="ov-docs__shot">
      {/* A button shrinks to its content, so the width goes here rather than on the picture. */}
      <button
        type="button"
        onClick={() => onOpen(shot)}
        aria-label={shot.alt}
        style={{ width: `min(100%, ${Math.round(shot.width / 2)}px)` }}
      >
        <img
          src={`${import.meta.env.BASE_URL}docs-shots/${shot.name}.webp`}
          alt={shot.alt}
          width={shot.width}
          height={shot.height}
          loading="lazy"
          decoding="async"
        />
      </button>
    </figure>
  );
}

/** "pkg:<package id>/<guide id>": a downloadable agent's guide, read from its package (#9762). */
function parsePackageDocPath(path: string | null): { id: string; guide: string } | null {
  const match = path ? /^pkg:([^/]+)\/(.+)$/.exec(path) : null;
  return match ? { id: match[1]!, guide: match[2]! } : null;
}

/** The guide each Docs tab showed last, so a different guide opens at its own top. */
const lastDocsPath = new Map<string, string | null>();

/** Folders written for developers and contributors rather than people using the app: not in the guide list or
 * search (O-05, V-45). A link from a guide still opens them. */
const DEVELOPER_DOC_DIRS = new Set(["development", "contrib", "evidence", "pr-evidence"]);
const isDeveloperDir = (dir: string) => DEVELOPER_DOC_DIRS.has(dir.split("/")[0] ?? "");

/** The top-level guides (FAQ, install, upgrade, remote access) read as "Install & help", the FAQ and
 * Troubleshooting first (O-05). */
const ROOT_DOCS_FIRST = ["FAQ.md", "TROUBLESHOOTING.md"];

type DocGroup = { dir: string; docs: DocSummary[]; label?: string; dirs: string[] };

export function OverhaulDocsPage({ tabId }: { tabId: string }) {
  const localize = useLocalizedUiText();
  const target = useOverhaulStore((s) => s.docsTabs[tabId] ?? null);
  // "guide.md#heading" (a link, Things to try, a guide card) opens the guide at that heading (AU-15).
  const { path: targetPath, fragment } = target ? splitDocTarget(target) : { path: null, fragment: null };
  const path = targetPath || null;
  const setDocsPath = useOverhaulStore((s) => s.setDocsPath);
  // Phones show one pane at a time (the guide replaces the list, with its own back): back goes to the list first
  // (QC panel 3: Android's back skipped it).
  const overhaulMobile = useOverhaulMobile();
  const phoneWidth = useMatchMedia("(max-width: 767px)");
  useBackSteps(path && overhaulMobile && phoneWidth ? 1 : 0, () => setDocsPath(tabId, null));
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [scrollEl, setScrollEl] = useState<HTMLDivElement | null>(null);
  const [contentEl, setContentEl] = useState<HTMLDivElement | null>(null);
  const [outline, setOutline] = useState<OutlineItem[]>([]);
  const [activeHeading, setActiveHeading] = useState<string | null>(null);
  // Getting started is open from the first look on a phone or tablet, where the groups start folded.
  const [openGroups, setOpenGroups] = useState<Set<string>>(() => new Set(["home"]));
  const [zoomed, setZoomed] = useState<DocShot | null>(null);
  const jumpToFirstHit = useRef(false);
  const showFeature = useFeatureShow();
  // A wide main area (120rem and up): an open guide gets its guide list and "On this page" as panes beside it (V-82).
  const panesOn = useUwPanelOn(DOCS_PANES_PAGE_KEY) && path !== null;
  const [, setPanesHidden] = useUwPanelHidden(DOCS_PANES_PAGE_KEY);
  const hidePanesButton = (
    <button
      type="button"
      className="uw-panel__hide ov-docs__pane-hide"
      onClick={() => setPanesHidden(true)}
      title={translate("ui.overhaul.ultrawide.hidePanelHint")}
    >
      {translate("ui.overhaul.ultrawide.hidePanel")}
    </button>
  );

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(query), 250);
    return () => clearTimeout(timer);
  }, [query]);

  const { data: index, isLoading: indexLoading } = useDocsIndex(true);
  // A downloadable agent's help (#9762) opens here too: its path is "pkg:<package id>/<guide id>", and the package's
  // overview and topic guides show as their own group at the top of the list.
  const pkg = parsePackageDocPath(path);
  const localDoc = useDocContent(pkg ? null : path);
  const packageOverview = usePackageDocumentation(pkg?.id, "overview", !!pkg);
  const packageDoc = usePackageDocumentation(pkg?.id, pkg?.guide ?? "overview", !!pkg);
  const doc: DocContent | undefined = pkg
    ? packageDoc.data?.content !== undefined
      ? {
          path: path!,
          language: "en",
          title: packageDoc.data.title,
          content: packageDoc.data.content,
          updatedAt: packageDoc.data.retrievedAt ?? "",
        }
      : undefined
    : localDoc.data;
  const docLoading = pkg ? packageDoc.isLoading : localDoc.isLoading;
  const docError = pkg ? packageDoc.isError : localDoc.isError;
  const term = debounced.trim();
  const searching = term.length >= 2;
  const { data: search } = useDocsSearch(term);
  const docsLanguage = index?.language ?? "en";

  const groups = useMemo(() => {
    const out: DocGroup[] = [];
    if (pkg) {
      const topics = packageOverview.data?.topics ?? [];
      out.push({
        dir: `pkg:${pkg.id}`,
        label: packageOverview.data?.title || pkg.id,
        docs: (topics.length ? topics : [{ id: "overview", title: localize("Overview") }]).map((topic) => ({
          path: `pkg:${pkg.id}/${topic.id}`,
          dir: `pkg:${pkg.id}`,
          title: topic.id === "overview" ? localize("Overview") : topic.title,
        })) as DocSummary[],
        dirs: [`pkg:${pkg.id}`],
      });
    }
    const folders: DocGroup[] = [];
    for (const entry of index?.docs ?? []) {
      if (isDeveloperDir(entry.dir)) continue;
      const group = folders.find((g) => g.dir === entry.dir);
      if (group) group.docs.push(entry);
      else folders.push({ dir: entry.dir, docs: [entry], dirs: [entry.dir] });
    }
    const root = folders.find((g) => g.dir === "");
    if (root) {
      const rank = (entry: DocSummary) => {
        const at = ROOT_DOCS_FIRST.indexOf(entry.path);
        return at < 0 ? ROOT_DOCS_FIRST.length : at;
      };
      root.docs = root.docs
        .map((entry, i) => ({ entry, i }))
        .sort((a, b) => rank(a.entry) - rank(b.entry) || a.i - b.i)
        .map(({ entry }) => entry);
    }
    // No group is a single line (O-05): folders of one guide next to each other become one group under the
    // first one's name (Settings and Feature switches), and a lone one joins the group before it.
    const single = (group: DocGroup | undefined) => !!group && group.docs.length === 1 && group.dir !== "";
    let run: DocGroup | null = null;
    folders.forEach((group, i) => {
      const previous = out[out.length - 1];
      if (!single(group)) {
        run = null;
        out.push(group);
      } else if (run) {
        run.docs.push(...group.docs);
        run.dirs.push(group.dir);
      } else if (single(folders[i + 1]) || !previous || previous.dir.startsWith("pkg:")) {
        run = group;
        out.push(group);
      } else {
        previous.docs.push(...group.docs);
        previous.dirs.push(group.dir);
      }
    });
    return out;
  }, [index, pkg?.id, packageOverview.data, localize]);
  // The folder a guide is listed under, after single-guide folders joined their neighbour.
  const groupDirOf = (dir: string) => groups.find((group) => group.dirs.includes(dir))?.dir ?? dir;
  const groupLabel = (dir: string) =>
    dir === ""
      ? translate("ui.overhaul.docs.group.installHelp")
      : dirLabel(dir, docsLanguage) || localize("Start here");

  // The guide's title renders on its own, so the "On this page" outline can sit right under it (QC panel 3, F8).
  const [renderedTitle, rendered] = useMemo(() => {
    if (!doc) return [null, null];
    const prepared = prepareDocMarkdown(doc.content, doc.path, pkg ? packageDoc.data?.sourceUrl : undefined);
    const titleMatch = /^\s*#\s+[^\n]+(?:\n|$)/.exec(prepared);
    const title = titleMatch
      ? renderMarkdownBlocks(titleMatch[0].trim(), applyInlineMarkdown, "docs-viewer-title")
      : null;
    const body = titleMatch ? prepared.slice(titleMatch[0].length + titleMatch.index) : prepared;
    const pieces = splitDocAtShots(body, doc.path, doc.language);
    return [
      title,
      pieces.map((piece, i) =>
        piece.kind === "shot" ? (
          <ShotFigure key={`shot-${piece.shot.name}`} shot={piece.shot} onOpen={setZoomed} />
        ) : (
          <Fragment key={`md-${i}`}>
            {renderMarkdownBlocks(piece.text, applyInlineMarkdown, `docs-viewer-${i}`)}
          </Fragment>
        ),
      ),
    ];
  }, [doc, pkg?.id, packageDoc.data?.sourceUrl]);
  useCodeBlockCopy(contentEl, rendered);

  const minutes = useMemo(() => {
    if (!doc) return 0;
    const words = doc.content
      .replace(/```[\s\S]*?```/g, " ")
      .split(/\s+/)
      .filter(Boolean).length;
    return Math.max(1, Math.round(words / 220));
  }, [doc]);

  // Outline, callouts and heading ids come from the rendered guide.
  useEffect(() => {
    if (!contentEl || !rendered) {
      setOutline([]);
      return;
    }
    const items: OutlineItem[] = [];
    contentEl.querySelectorAll<HTMLElement>("h2, h3").forEach((heading, i) => {
      heading.id = `ov-doc-h${i}`;
      items.push({ id: heading.id, text: heading.textContent ?? "", level: heading.tagName === "H2" ? 2 : 3 });
    });
    setOutline(items);
    setActiveHeading(null);
    // "> **Note:** …" blockquotes read as tinted callouts, as on the website.
    contentEl.querySelectorAll<HTMLElement>("blockquote.mari-md-blockquote").forEach((quote) => {
      const label = quote.querySelector("strong")?.textContent?.trim().toLowerCase() ?? "";
      const kind = label.match(/^(note|tip|warning|important|caution)\b/)?.[1];
      if (kind && quote.textContent?.trim().toLowerCase().startsWith(kind)) quote.dataset.callout = kind;
    });
  }, [contentEl, rendered]);

  // Highlight the outline entry for the section being read.
  useEffect(() => {
    if (!scrollEl || !outline.length) return;
    const onScroll = () => {
      const top = scrollEl.getBoundingClientRect().top + 96;
      let active: string | null = null;
      // At the very end the last short sections can never reach the top: mark the last one.
      if (scrollEl.scrollTop + scrollEl.clientHeight >= scrollEl.scrollHeight - 4) {
        setActiveHeading(outline[outline.length - 1]!.id);
        return;
      }
      for (const item of outline) {
        const el = document.getElementById(item.id);
        if (el && el.getBoundingClientRect().top <= top) active = item.id;
      }
      setActiveHeading(active);
    };
    onScroll();
    scrollEl.addEventListener("scroll", onScroll, { passive: true });
    return () => scrollEl.removeEventListener("scroll", onScroll);
  }, [scrollEl, outline]);

  // A different guide opens at its top (or at its #heading or guide card below), not where the last one was read:
  // the tab's remembered scroll belongs to the guide that was open before (QC panel 8, p2-14). The search term
  // goes too, unless the guide was opened from its results, so the find bar doesn't follow you to the next
  // guide (p4-18).
  const keepQueryFor = useRef<string | null>(null);
  useEffect(() => {
    if (!scrollEl) return;
    const last = lastDocsPath.get(tabId);
    lastDocsPath.set(tabId, path);
    if (last === undefined || last === path) return;
    claimTabScroll();
    const quest = useGuideCardStore.getState().questId;
    const cardHere = !!quest && GUIDE_QUEST_BY_ID.get(quest)?.guide === path;
    if (!fragment && !cardHere) scrollEl.scrollTop = 0;
    if (keepQueryFor.current !== path) {
      setQuery("");
      setDebounced("");
    }
    keepQueryFor.current = null;
  }, [path, scrollEl, tabId, fragment]);

  // Land on the linked heading once the guide has rendered, and keep it there while the guide settles (late
  // screenshots and Copy buttons pushed it thousands of pixels down, V-62); then drop the fragment so it
  // doesn't pull back. The heading flashes so the eye finds it.
  const keepHeading = useRef<(() => void) | null>(null);
  useEffect(() => () => keepHeading.current?.(), []);
  useEffect(() => {
    if (!fragment || !contentEl || !scrollEl || !rendered || !doc || doc.path !== path) return;
    const heading = findDocHeading(contentEl, doc.content, fragment);
    setDocsPath(tabId, path);
    if (!heading) return;
    claimTabScroll();
    keepHeading.current?.();
    const margin = parseFloat(getComputedStyle(heading).scrollMarginTop) || 0;
    keepHeading.current = keepPlaceWhileSettling(contentEl, () => scrollTargetToTop(scrollEl, heading, margin));
    heading.classList.remove("ov-docs__flash");
    void heading.offsetWidth;
    heading.classList.add("ov-docs__flash");
  }, [fragment, contentEl, scrollEl, rendered, doc, path, tabId, setDocsPath]);

  const find = useDocsFind(contentEl, rendered, searching && path ? term.slice(0, 200) : "");
  const findFirst = find.first;
  // Jump to the first hit after opening a result, and while typing with a guide open.
  useEffect(() => {
    if (!find.count) return;
    if (jumpToFirstHit.current || find.current < 0) {
      jumpToFirstHit.current = false;
      findFirst();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [find.count, findFirst]);

  const current = index?.docs.find((entry) => entry.path === path);
  // Previous and next follow the guide list.
  const flat = groups.filter((group) => !group.dir.startsWith("pkg:")).flatMap((group) => group.docs);
  const at = current ? flat.indexOf(current) : -1;
  const previous = at > 0 ? flat[at - 1] : undefined;
  const next = at >= 0 && at < flat.length - 1 ? flat[at + 1] : undefined;

  // The open guide's folder stays unfolded in the list.
  useEffect(() => {
    const dir = current ? groupDirOf(current.dir) : null;
    if (dir !== null) setOpenGroups((prev) => (prev.has(dir) ? prev : new Set(prev).add(dir)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current, groups]);
  const pkgDir = pkg ? `pkg:${pkg.id}` : null;
  useEffect(() => {
    if (pkgDir) setOpenGroups((prev) => (prev.has(pkgDir) ? prev : new Set(prev).add(pkgDir)));
  }, [pkgDir]);

  const select = (target: string, fromSearch = false) => {
    jumpToFirstHit.current = fromSearch;
    keepQueryFor.current = fromSearch ? target : null;
    setDocsPath(tabId, target);
    scrollEl?.scrollTo({ top: 0 });
  };

  // Only the reader scrolls: scrollIntoView also moved the page around it.
  const scrollToOutlineItem = (id: string) => {
    const heading = document.getElementById(id);
    if (!heading || !scrollEl) return;
    const margin = parseFloat(getComputedStyle(heading).scrollMarginTop) || 0;
    scrollTargetToTop(scrollEl, heading, margin, scrollBehavior());
  };

  const toggleGroup = (dir: string) =>
    setOpenGroups((prev) => {
      const out = new Set(prev);
      if (out.has(dir)) out.delete(dir);
      else out.add(dir);
      return out;
    });

  const handleContentClick = (event: React.MouseEvent<HTMLDivElement>) => {
    const anchor = (event.target as HTMLElement).closest?.("a");
    if (!anchor) return;
    let url: URL;
    try {
      url = new URL(anchor.href, window.location.origin);
    } catch {
      return;
    }
    if (url.origin !== window.location.origin) return;
    if (url.pathname.endsWith("/api/docs/show")) {
      event.preventDefault();
      showFeature(url.searchParams.get("feature") ?? "");
      return;
    }
    if (!url.pathname.endsWith("/api/docs/content")) return;
    const linked = url.searchParams.get("path");
    if (!linked) return;
    event.preventDefault();
    if (url.hash.length > 1) setDocsPath(tabId, `${linked}${url.hash}`);
    else select(linked);
  };

  const clearSearch = () => {
    setQuery("");
    setDebounced("");
  };

  useEffect(() => {
    if (!zoomed) return;
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setZoomed(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [zoomed]);

  // Ctrl+K's feature rows come first: "world info" names Lorebooks, "who am I" Personas (V-45). Like Ctrl+K, a
  // second feature shows only when its word was named, not just started.
  const features = useMemo(
    () =>
      searching
        ? matchFeatures(term)
            .filter((match, i) => i === 0 || match.score >= 260)
            .slice(0, 2)
        : [],
    [searching, term],
  );
  // Guides for people using the app only: developer guides stay out of a user's search (V-45). A guide a feature
  // row already opens isn't listed twice.
  const results = useMemo(() => {
    const featureGuides = new Set(features.map((match) => match.feature.guide));
    return (search?.results ?? []).filter(
      (result) => !DEVELOPER_DOC_DIRS.has(result.dir.split("/")[0] ?? "") && !featureGuides.has(result.path),
    );
  }, [search?.results, features]);
  const firstResultPath = features[0]?.feature.guide ?? results[0]?.path;
  // ArrowDown from the search box goes into the results, and the arrows walk them; ArrowUp from the first goes back.
  // The box and its list share a sheet (the page's header, or the phone's guide list).
  const moveInResults = (event: React.KeyboardEvent<HTMLElement>, from: "input" | "list") => {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    if (from === "input" && event.key === "ArrowUp") return;
    const sheet = event.currentTarget.closest(".ov-docs__sheet");
    const list = sheet?.querySelector(".ov-docs__results");
    const buttons = list ? [...list.querySelectorAll<HTMLButtonElement>("button")] : [];
    if (!buttons.length) return;
    event.preventDefault();
    const at = from === "input" ? -1 : buttons.indexOf(document.activeElement as HTMLButtonElement);
    const next = at + (event.key === "ArrowDown" ? 1 : -1);
    if (next < 0) sheet?.querySelector<HTMLInputElement>("input[type=search]")?.focus();
    else buttons[Math.min(next, buttons.length - 1)]?.focus();
  };
  const askMari = () =>
    requestProfessorMariOpen({
      draft: term,
      context: { source: "faq", capability: "explain", query: term, action: `Docs search: ${term}` },
    });
  const findPosition = [Math.max(find.current + 1, 0), find.count].join(" / ");
  // One search box and one results list, shown in the page's own header on a computer and in the guide list on a
  // phone (QC panel 3, F8: the guide list beside the page was a second right-hand column next to the sidebar).
  const searchField = (
    <label className="ov-search">
      <Search size={14} aria-hidden="true" />
      <input
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        onKeyDown={(event) => {
          moveInResults(event, "input");
          if (event.key !== "Enter") return;
          event.preventDefault();
          if (path && find.count) {
            if (event.shiftKey) find.previous();
            else find.next();
          } else if (firstResultPath) {
            select(firstResultPath, !features.length);
          }
        }}
        placeholder={localize("Search all guides")}
        aria-label={localize("Search all guides")}
      />
      {query ? (
        <button type="button" onClick={clearSearch} aria-label={localize("Clear search")}>
          <X size={12} />
        </button>
      ) : null}
    </label>
  );
  const resultsList = (
    <ul className="ov-docs__list ov-docs__results" onKeyDown={(event) => moveInResults(event, "list")}>
      {features.map(({ feature, term: word, fromSillyTavern }) => (
        <li key={`feature:${feature.id}`}>
          <button type="button" className={cn(path === feature.guide && "is-on")} onClick={() => select(feature.guide)}>
            <span className="ov-docs__result-head">
              <span>{translate(feature.nameKey)}</span>
              {fromSillyTavern ? <small>{translate("featureFinder.sillyTavernBadge", { term: word })}</small> : null}
            </span>
            <span className="ov-docs__snippet">{translate(feature.summaryKey)}</span>
          </button>
        </li>
      ))}
      {results.map((result) => {
        // A first line that only repeats the guide's title says nothing new: show the next one (p3-20).
        const sameAsTitle = (text: string) =>
          text
            .replace(/^#+\s*/, "")
            .trim()
            .toLowerCase() === result.title.trim().toLowerCase();
        const shown = result.snippets.map((item) => plainSnippet(item.text)).find((text) => text && !sameAsTitle(text));
        const snippet = shown ?? "";
        return (
          <li key={result.path}>
            <button
              type="button"
              className={cn(path === result.path && "is-on")}
              onClick={() => select(result.path, true)}
            >
              <span className="ov-docs__result-head">
                <span>{result.title}</span>
                {/* A labelled count, not a bare number (p3-20). */}
                <small>{translate("ui.overhaul.docs.matchCount", { count: result.matches })}</small>
              </span>
              {snippet ? (
                <span className="ov-docs__snippet">
                  <Highlighted text={snippet} term={term} />
                </span>
              ) : null}
            </button>
          </li>
        );
      })}
      {search && results.length === 0 && features.length === 0 ? (
        <>
          <li className="ov-docs__none">{localize("No matches")}</li>
          {/* Nothing in the guides: she can still answer it (V-45). */}
          <li>
            <button type="button" className="ov-docs__ask" onClick={askMari}>
              {translate("omnibar.askProfessorMari")}
            </button>
          </li>
        </>
      ) : null}
    </ul>
  );

  return (
    <section
      className="ov-docs"
      data-component="OverhaulDocsPage"
      data-has-doc={path !== null ? "true" : undefined}
      data-uw-panes={panesOn ? "" : undefined}
    >
      <div className="ov-docs__reader" ref={setScrollEl}>
        {path !== null && searching && doc ? (
          <div className="ov-docs__find" role="status">
            <Search size={13} aria-hidden="true" />
            <span className="ov-docs__find-text">
              {find.count ? findPosition : localize("No matches in this guide")}
              <q>{term}</q>
            </span>
            <button
              type="button"
              onClick={find.previous}
              disabled={!find.count}
              aria-label={localize("Previous match")}
            >
              <ChevronUp size={15} />
            </button>
            <button type="button" onClick={find.next} disabled={!find.count} aria-label={localize("Next match")}>
              <ChevronDown size={15} />
            </button>
            <button type="button" onClick={clearSearch} aria-label={localize("Clear search")}>
              <X size={14} />
            </button>
          </div>
        ) : null}
        {path === null ? (
          <div className="ov-docs__empty ov-docs__sheet ov-table-wrap">
            <BookOpen size={28} aria-hidden="true" />
            <h1 data-mari-part="page-title">{localize("Docs")}</h1>
            <p>{localize("Pick a guide, or search all guides.")}</p>
            <div className="ov-docs__head">{searchField}</div>
            {searching ? <div className="ov-docs__head-results">{resultsList}</div> : null}
            <div className="ov-docs__landing" hidden={searching || undefined}>
              {groups.map((group) => (
                <div key={group.dir || "root"}>
                  <p className="ov-docs__eyebrow">{group.label ?? groupLabel(group.dir)}</p>
                  <ul>
                    {group.docs.map((entry) => (
                      <li key={entry.path}>
                        <button type="button" onClick={() => select(entry.path)}>
                          {entry.title}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        ) : docLoading ? (
          <p className="ov-gallery__note">{localize("Loading…")}</p>
        ) : docError || !doc ? (
          <p className="ov-gallery__note">{localize("Could not load this guide.")}</p>
        ) : (
          <article className="ov-docs__article ov-docs__sheet ov-table-wrap">
            <div className="ov-docs__head">
              {searchField}
              <UwShowPanel pageKey={DOCS_PANES_PAGE_KEY} className="ov-docs__show-panes" />
            </div>
            {searching ? <div className="ov-docs__head-results">{resultsList}</div> : null}
            {/* Back to the guide list (on a computer the list is the Docs landing, on a phone its own pane). */}
            <button
              type="button"
              className="ov-docs__back"
              aria-label={localize("All guides")}
              title={localize("All guides")}
              onClick={() => setDocsPath(tabId, null)}
            >
              <ChevronLeft size={18} aria-hidden="true" />
              <span className="ov-docs__back-label">{localize("All guides")}</span>
            </button>
            <p className="ov-docs__meta">
              {current ? <span>{groupLabel(groupDirOf(current.dir))}</span> : null}
              <span className="ov-docs__meta-time">
                <Clock size={12} aria-hidden="true" />
                {minutes} {localize("min read")}
              </span>
            </p>
            {renderedTitle ? (
              <div className="mari-message-content docs-reader-content ov-docs__content ov-docs__title">
                {renderedTitle}
              </div>
            ) : null}
            {outline.length > 1 ? (
              // The open guide's outline folds under its title, inside the page (QC panel 3, F8).
              <details className="ov-docs__toc">
                <summary>{localize("On this page")}</summary>
                <ul>
                  {outline.map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        className={cn(item.level === 3 && "is-sub", activeHeading === item.id && "is-on")}
                        onClick={() => scrollToOutlineItem(item.id)}
                      >
                        {item.text}
                      </button>
                    </li>
                  ))}
                </ul>
              </details>
            ) : null}
            <div
              key={`${doc.path}:${doc.updatedAt}`}
              ref={setContentEl}
              className="mari-message-content docs-reader-content ov-docs__content"
              onClick={handleContentClick}
            >
              {rendered}
            </div>
            <GuideCardMount container={contentEl} path={doc.path} revision={rendered} />
            {previous || next ? (
              <nav className="ov-docs__pager" aria-label={localize("More guides")}>
                {previous ? (
                  <button type="button" onClick={() => select(previous.path)}>
                    <small>
                      <ArrowLeft size={12} aria-hidden="true" />
                      {localize("Previous")}
                    </small>
                    {previous.title}
                  </button>
                ) : (
                  <span />
                )}
                {next ? (
                  <button type="button" className="is-next" onClick={() => select(next.path)}>
                    <small>
                      {localize("Next")}
                      <ArrowRight size={12} aria-hidden="true" />
                    </small>
                    {next.title}
                  </button>
                ) : null}
              </nav>
            ) : null}
          </article>
        )}
      </div>
      <aside className="ov-docs__nav">
        <div className="ov-docs__sheet ov-table-wrap">
          {searchField}
          {indexLoading ? <p className="ov-gallery__note">{localize("Loading…")}</p> : null}
          {searching ? (
            resultsList
          ) : (
            <>
              {path !== null && outline.length > 1 ? (
                <div className="ov-docs__outline">
                  <p className="ov-docs__eyebrow">{localize("On this page")}</p>
                  <ul>
                    {outline.map((item) => (
                      <li key={item.id}>
                        <button
                          type="button"
                          className={cn(item.level === 3 && "is-sub", activeHeading === item.id && "is-on")}
                          onClick={() => scrollToOutlineItem(item.id)}
                        >
                          {item.text}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
              <div className="ov-docs__groups">
                {path !== null && outline.length > 1 ? (
                  <p className="ov-docs__eyebrow">{localize("All guides")}</p>
                ) : null}
                {groups.map((group) => {
                  const open = openGroups.has(group.dir);
                  return (
                    <div key={group.dir || "root"} className="ov-docs__group" data-open={open ? "true" : undefined}>
                      <button
                        type="button"
                        className="ov-docs__group-head"
                        aria-expanded={open}
                        onClick={() => toggleGroup(group.dir)}
                      >
                        <ChevronRight size={13} aria-hidden="true" />
                        <span>{group.label ?? groupLabel(group.dir)}</span>
                        <small>{group.docs.length}</small>
                      </button>
                      {open ? (
                        <ul className="ov-docs__list">
                          {group.docs.map((entry) => (
                            <li key={entry.path}>
                              <button
                                type="button"
                                className={cn(path === entry.path && "is-on")}
                                onClick={() => select(entry.path)}
                              >
                                {entry.title}
                              </button>
                            </li>
                          ))}
                        </ul>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
        {panesOn ? hidePanesButton : null}
      </aside>
      {panesOn && outline.length > 1 ? (
        <aside className="ov-docs__side" aria-label={localize("On this page")}>
          <div className="ov-docs__outline">
            <p className="ov-docs__eyebrow">{localize("On this page")}</p>
            <ul>
              {outline.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    className={cn(item.level === 3 && "is-sub", activeHeading === item.id && "is-on")}
                    onClick={() => scrollToOutlineItem(item.id)}
                  >
                    {item.text}
                  </button>
                </li>
              ))}
            </ul>
          </div>
          {hidePanesButton}
        </aside>
      ) : null}
      {zoomed
        ? createPortal(
            <div className="ov-docs__zoom" role="dialog" aria-label={zoomed.alt} onClick={() => setZoomed(null)}>
              <img src={`${import.meta.env.BASE_URL}docs-shots/${zoomed.name}.webp`} alt={zoomed.alt} />
              <button type="button" aria-label={localize("Close")}>
                <X size={18} />
              </button>
            </div>,
            document.body,
          )
        : null}
    </section>
  );
}
