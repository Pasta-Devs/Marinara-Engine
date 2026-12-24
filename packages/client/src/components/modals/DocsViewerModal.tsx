import { useCodeBlockCopy } from "../../hooks/use-code-block-copy";
import { useFeatureShow } from "../../hooks/use-feature-show";
import { findDocHeading, splitDocTarget } from "../../lib/docs-anchors";
// ──────────────────────────────────────────────
// DocsViewerModal: Browse the guides shipped in docs/
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ArrowLeft, BookOpen, ExternalLink, FileText } from "lucide-react";
import { SearchInput } from "../ui/SearchInput";
import { Modal } from "../ui/Modal";
import { RUNS_ON_PHONE } from "../../lib/build-flags";
import { cn } from "../../lib/utils";
import { renderMarkdownBlocks, applyInlineMarkdown } from "../../lib/markdown";
import {
  useDocContent,
  useDocsIndex,
  useDocsSearch,
  type DocSummary,
  type DocContent,
  type DocsIndex,
} from "../../hooks/use-docs";
import { usePackageDocumentation } from "../../hooks/use-capability-packages";
import { GuideCardMount } from "../docs/GuideCard";
import { useTranslation as useUiTranslation } from "react-i18next";
import { docsLanguageDirection } from "@marinara-engine/shared";

/**
 * Sidebar category headers, keyed by the ACTIVE DOCS LANGUAGE (not the UI
 * language): a user can run an English UI with Spanish docs, and the headers
 * must match the content they sit above. Unlisted folders fall back to the
 * English map, then to title-cased folder names, so new categories and new
 * languages degrade gracefully. Each language's labels follow its docs
 * translation glossary (loanwords like "roleplay"/"lorebooks"/"prompts" and
 * the mode names stay English, matching the UI).
 */
const DIR_LABELS_BY_DOCS_LANG: Record<string, Record<string, string>> = {
  en: {
    "": "Guides",
    home: "Getting started",
    installation: "Installation",
    integrations: "Integrations",
  },
  es: {
    "": "Guías",
    home: "Inicio",
    installation: "Instalación",
    connections: "Conexiones",
    conversation: "Conversación",
    roleplay: "Roleplay",
    game: "Game Mode",
    characters: "Personajes",
    chats: "Chats",
    lorebooks: "Lorebooks",
    agents: "Agentes",
    media: "Medios",
    prompts: "Prompts",
    appearance: "Apariencia",
    settings: "Configuración",
    data: "Datos",
    extending: "Extensiones",
    integrations: "Integraciones",
    development: "Desarrollo",
  },
  de: {
    "": "Anleitungen",
    home: "Start",
    installation: "Installation",
    connections: "Verbindungen",
    conversation: "Conversation",
    roleplay: "Roleplay",
    game: "Game Mode",
    characters: "Charaktere",
    chats: "Chats",
    lorebooks: "Lorebooks",
    agents: "Agenten",
    media: "Medien",
    prompts: "Prompts",
    appearance: "Darstellung",
    settings: "Einstellungen",
    data: "Daten",
    extending: "Erweiterungen",
    integrations: "Integrationen",
    development: "Entwicklung",
  },
  fr: {
    "": "Guides",
    home: "Accueil",
    installation: "Installation",
    connections: "Connexions",
    conversation: "Conversation",
    roleplay: "Roleplay",
    game: "Game Mode",
    characters: "Personnages",
    chats: "Chats",
    lorebooks: "Lorebooks",
    agents: "Agents",
    media: "Médias",
    prompts: "Prompts",
    appearance: "Apparence",
    settings: "Paramètres",
    data: "Données",
    extending: "Extensions",
    integrations: "Intégrations",
    development: "Développement",
  },
  "pt-br": {
    "": "Guias",
    home: "Início",
    installation: "Instalação",
    connections: "Conexões",
    conversation: "Conversation",
    roleplay: "Roleplay",
    game: "Game Mode",
    characters: "Personagens",
    chats: "Chats",
    lorebooks: "Lorebooks",
    agents: "Agentes",
    media: "Mídia",
    prompts: "Prompts",
    appearance: "Aparência",
    settings: "Configurações",
    data: "Dados",
    extending: "Extensões",
    integrations: "Integrações",
    development: "Desenvolvimento",
  },
  pl: {
    "": "Przewodniki",
    home: "Start",
    installation: "Instalacja",
    connections: "Połączenia",
    conversation: "Conversation",
    roleplay: "Roleplay",
    game: "Game Mode",
    characters: "Postacie",
    chats: "Czaty",
    lorebooks: "Lorebooki",
    agents: "Agenci",
    media: "Multimedia",
    prompts: "Prompty",
    appearance: "Wygląd",
    settings: "Ustawienia",
    data: "Dane",
    extending: "Rozszerzenia",
    integrations: "Integracje",
    development: "Rozwój",
  },
  ru: {
    "": "Руководства",
    home: "Главная",
    installation: "Установка",
    connections: "Подключения",
    conversation: "Conversation",
    roleplay: "Roleplay",
    game: "Game Mode",
    characters: "Персонажи",
    chats: "Чаты",
    lorebooks: "Лорбуки",
    agents: "Агенты",
    media: "Медиа",
    prompts: "Промпты",
    appearance: "Оформление",
    settings: "Настройки",
    data: "Данные",
    extending: "Расширения",
    integrations: "Интеграции",
    development: "Разработка",
  },
  ja: {
    "": "ガイド",
    home: "ホーム",
    installation: "インストール",
    connections: "接続",
    conversation: "Conversation",
    roleplay: "Roleplay",
    game: "Game Mode",
    characters: "キャラクター",
    chats: "チャット",
    lorebooks: "ロアブック",
    agents: "エージェント",
    media: "メディア",
    prompts: "プロンプト",
    appearance: "外観",
    settings: "設定",
    data: "データ",
    extending: "拡張機能",
    integrations: "連携",
    development: "開発",
  },
  ko: {
    "": "가이드",
    home: "홈",
    installation: "설치",
    connections: "연결",
    conversation: "Conversation",
    roleplay: "Roleplay",
    game: "Game Mode",
    characters: "캐릭터",
    chats: "채팅",
    lorebooks: "로어북",
    agents: "에이전트",
    media: "미디어",
    prompts: "프롬프트",
    appearance: "모양",
    settings: "설정",
    data: "데이터",
    extending: "확장",
    integrations: "연동",
    development: "개발",
  },
  "zh-hans": {
    "": "指南",
    home: "主页",
    installation: "安装",
    connections: "连接",
    conversation: "Conversation",
    roleplay: "Roleplay",
    game: "Game Mode",
    characters: "角色",
    chats: "聊天",
    lorebooks: "世界书",
    agents: "智能体",
    media: "媒体",
    prompts: "提示词",
    appearance: "外观",
    settings: "设置",
    data: "数据",
    extending: "扩展",
    integrations: "集成",
    development: "开发",
  },
  hi: {
    "": "गाइड",
    home: "होम",
    installation: "इंस्टॉलेशन",
    connections: "कनेक्शन",
    conversation: "Conversation",
    roleplay: "Roleplay",
    game: "Game Mode",
    characters: "कैरेक्टर",
    chats: "चैट",
    lorebooks: "लोरबुक",
    agents: "एजेंट",
    media: "मीडिया",
    prompts: "प्रॉम्प्ट",
    appearance: "अपीयरेंस",
    settings: "सेटिंग्स",
    data: "डेटा",
    extending: "एक्सटेंशन",
    integrations: "इंटीग्रेशन",
    development: "डेवलपमेंट",
  },
};

export function dirLabel(dir: string, docsLanguage: string) {
  return (
    DIR_LABELS_BY_DOCS_LANG[docsLanguage]?.[dir] ??
    DIR_LABELS_BY_DOCS_LANG.en[dir] ??
    dir.charAt(0).toUpperCase() + dir.slice(1)
  );
}

function formatUpdatedAt(iso: string, locale: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  // The UI locale, not the browser locale: the surrounding sentence is
  // rendered in the UI language, and the two must agree on digits/format.
  return date.toLocaleDateString(locale, { year: "numeric", month: "short", day: "numeric" });
}

/**
 * Letter-spacing is safe for alphabets whose glyphs stand alone; it visibly
 * severs Arabic cursive joining and misfits CJK/Indic labels. Latin, Greek,
 * and Cyrillic (plus digits/punctuation) keep the tracked small-caps look.
 */
const TRACKING_SAFE_LABEL_RE = /^[\u0020-\u024F\u0370-\u03FF\u0400-\u04FF\u1E00-\u1EFF\u2010-\u2027\s]*$/;

/** Resolve a link target relative to the doc it appears in (e.g. "../FAQ.md" from "installation/windows.md"). */
function resolveDocPath(currentPath: string, target: string): string {
  const clean = target.replace(/\\/g, "/").replace(/^\.\//, "");
  const segments = currentPath.split("/").slice(0, -1);
  for (const part of clean.split("/")) {
    if (part === "" || part === ".") continue;
    if (part === "..") {
      segments.pop();
      continue;
    }
    segments.push(part);
  }
  return segments.join("/");
}

/**
 * The shipped docs use a little structural HTML (FAQ.md's <details> blocks,
 * anchor targets) and relative cross-doc links, neither of which the chat
 * markdown renderer understands. Rewrite both into forms it can render:
 * summaries become headings, structural tags are dropped, and relative .md
 * links point at the content endpoint so the click handler below can follow
 * them inside the modal.
 */
export function prepareDocMarkdown(raw: string, docPath: string, sourceUrl?: string): string {
  const rewriteLinks = (markdown: string) => {
    if (sourceUrl) {
      return markdown.replace(/(!?\[[^\]]*\])\(([^\s()]+)\)/gu, (_match, label: string, target: string) => {
        try {
          const base = label.startsWith("!")
            ? sourceUrl.replace("https://github.com/", "https://raw.githubusercontent.com/").replace("/blob/", "/")
            : sourceUrl;
          const url = new URL(target, base);
          return url.protocol === "https:" && !url.username && !url.password ? `${label}(${url.href})` : label;
        } catch {
          return label;
        }
      });
    }
    return (
      markdown
        // "Show me" links (#show-<feature>) run that feature's step in the app (lib/feature-finder.ts).
        .replace(/\[([^\]]+)\]\(#show-([A-Za-z0-9]+)\)/g, "[$1](/api/docs/show?feature=$2)")
        // Same-page anchors and cross-doc links keep their #fragment, so the viewer can land on that heading (AU-15).
        .replace(
          /\[([^\]]+)\]\(#([^)\s]+)\)/g,
          (_match, text: string, fragment: string) =>
            `[${text}](/api/docs/content?path=${encodeURIComponent(docPath)}#${fragment})`,
        )
        .replace(
          /\[([^\]]+)\]\((?!(?:https?|card):\/\/|\/api\/|#|mailto:)([^()\s#]+\.md)(#[^)\s]*)?\)/gi,
          (_match, text: string, target: string, fragment?: string) =>
            `[${text}](/api/docs/content?path=${encodeURIComponent(resolveDocPath(docPath, target))}${fragment && fragment.length > 1 ? fragment : ""})`,
        )
    );
  };
  const rewriteInline = (line: string) =>
    line.replace(/`[^`]*`|!?\[[^[\]]*\]\([^\s()]+\)/gu, (part) => (part.startsWith("`") ? part : rewriteLinks(part)));
  const out: string[] = [];
  let inCode = false;
  for (const line of raw.replace(/\r\n/g, "\n").split("\n")) {
    const trimmed = line.trim();
    if (inCode ? /^`{3,}\s*$/u.test(trimmed) : /^`{3,}[^`]*$/u.test(trimmed)) {
      inCode = !inCode;
      out.push(line);
      continue;
    }
    if (inCode) {
      out.push(line);
      continue;
    }
    if (/^<\/?details>$/i.test(trimmed) || /^<br\s*\/?>$/i.test(trimmed) || /^<\/?p(\s[^>]*)?>$/i.test(trimmed)) {
      continue;
    }
    if (/^(<a id="[^"]*"><\/a>\s*)+$/i.test(trimmed)) continue;
    const summary = trimmed.match(/^<summary>(?:<strong>)?(.+?)(?:<\/strong>)?<\/summary>$/i);
    if (summary) {
      out.push(rewriteInline(`## ${summary[1]}`));
      continue;
    }
    const img = trimmed.match(/^<img\b[^>]*\bsrc="(https?:\/\/[^"]+)"[^>]*>$/i);
    if (img) {
      out.push(rewriteLinks(`![](${img[1]})`));
      continue;
    }
    if (/^<img\b[^>]*>$/i.test(trimmed)) continue;
    out.push(rewriteInline(line));
  }
  return (
    out
      .join("\n")
      // Keys (<kbd>Enter</kbd>) show as small code chips; the renderer has no raw HTML.
      .replace(/<kbd>([^<]{1,40})<\/kbd>/gi, "`$1`")
  );
}

function guideUrlIdentity(value: string): string {
  const url = new URL(value);
  if (url.hostname === "github.com" && /^\/[^/]+\/[^/]+\/blob\//u.test(url.pathname)) {
    url.hostname = "raw.githubusercontent.com";
    url.pathname = url.pathname.replace(/^(\/[^/]+\/[^/]+)\/blob\//u, "$1/");
  }
  return url.href;
}

// Upper bound on injected search marks per doc: a 2-char needle ("in", "to")
// can match hundreds of times, and unbounded wrapping bloats the DOM and makes
// the cleanup normalize() pass expensive. 500 covers every shipped guide.
const MAX_SEARCH_MARKS = 500;

/**
 * Split `text` into plain segments and <mark>ed matches of `term`.
 * Mirrors the server's docs-search semantics exactly: literal, case-insensitive,
 * whole-query substring via toLowerCase()+indexOf — never a regex, so metachars
 * (`c++`, `a|b`) match literally and highlights agree with the match counts.
 */
function highlightTermNodes(text: string, term: string): ReactNode[] {
  if (term.length < 2) return [text];
  const needle = term.toLowerCase();
  const lower = text.toLowerCase();
  // A few Unicode chars grow under toLowerCase() (e.g. İ -> i + U+0307), which
  // would misalign indexes found in `lower` when sliced out of `text`. Degrade
  // to no highlight rather than marking the wrong characters.
  if (lower.length !== text.length || needle.length !== term.length) return [text];
  const out: ReactNode[] = [];
  let last = 0;
  let idx = lower.indexOf(needle);
  let key = 0;
  while (idx !== -1) {
    if (idx > last) out.push(text.slice(last, idx));
    out.push(
      <mark key={key++} className="docs-search-mark">
        {text.slice(idx, idx + needle.length)}
      </mark>,
    );
    last = idx + needle.length;
    idx = lower.indexOf(needle, last);
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

// Session memory so reopening the viewer resumes where the user left off
// (people bounce in and out while referencing macros, CSS, etc.).
const PLACE_KEY = "marinara-docs-viewer-place";
const PACKAGE_GUIDE_ID_RE = /^[a-z0-9][a-z0-9-]{0,63}$/u;

interface SavedPlace {
  doc: string | null;
  scrollTop: number;
}

function readSavedPlace(): SavedPlace {
  try {
    const raw = sessionStorage.getItem(PLACE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SavedPlace>;
      return {
        doc: typeof parsed.doc === "string" ? parsed.doc : null,
        scrollTop: typeof parsed.scrollTop === "number" ? parsed.scrollTop : 0,
      };
    }
  } catch {
    // Ignore unavailable/corrupt sessionStorage; start fresh.
  }
  return { doc: null, scrollTop: 0 };
}

function writeSavedPlace(place: SavedPlace) {
  try {
    sessionStorage.setItem(PLACE_KEY, JSON.stringify(place));
  } catch {
    // Ignore unavailable sessionStorage.
  }
}

export function DocsViewerModal({
  open,
  onClose,
  initialDoc = null,
  initialHeading = null,
  initialSearchTerm = "",
  packageId,
  packageName,
}: {
  open: boolean;
  onClose: () => void;
  initialDoc?: string | null;
  initialHeading?: string | null;
  initialSearchTerm?: string;
  packageId?: string;
  packageName?: string;
}) {
  const { t: localizeUi, i18n: uiI18n } = useUiTranslation();
  const savedPlaceRef = useRef(readSavedPlace());
  const showFeature = useFeatureShow();
  // "guide.md#heading" opens the guide at that heading.
  const initialTarget = initialDoc ? splitDocTarget(initialDoc) : null;
  const [selected, setSelectedState] = useState<string | null>(
    packageId
      ? initialDoc && PACKAGE_GUIDE_ID_RE.test(initialDoc)
        ? initialDoc
        : "overview"
      : (initialTarget?.path ?? (initialSearchTerm ? null : savedPlaceRef.current.doc)),
  );
  const [searchQuery, setSearchQuery] = useState(initialSearchTerm);
  const [debouncedQuery, setDebouncedQuery] = useState(initialSearchTerm);
  const [pendingScrollTerm, setPendingScrollTerm] = useState<string | null>(initialSearchTerm.trim() || null);
  const [pendingHeading, setPendingHeading] = useState<string | null>(
    initialTarget?.fragment ?? initialHeading ?? null,
  );
  const [useEnglishGuide, setUseEnglishGuide] = useState(false);
  // State (not a plain ref) so effects re-run when the reader actually mounts:
  // the Modal shell renders null on its first frame while its enter animation
  // arms, and a cached doc means no later dep change would re-fire them.
  const [scrollEl, setScrollEl] = useState<HTMLDivElement | null>(null);
  const [contentEl, setContentEl] = useState<HTMLDivElement | null>(null);
  const restoreScrollRef = useRef(
    !packageId && !initialSearchTerm && initialDoc === null && savedPlaceRef.current.doc !== null,
  );

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(searchQuery), 250);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const localIndex = useDocsIndex(open && !packageId);
  const localDoc = useDocContent(packageId ? null : selected, useEnglishGuide ? "en" : undefined);
  const packageOverview = usePackageDocumentation(packageId, "overview", open);
  const packageDoc = usePackageDocumentation(packageId, selected ?? "overview", open);
  const index: DocsIndex | undefined = packageId
    ? {
        root: "",
        language: "en",
        docs: (packageOverview.data?.topics ?? [])
          .map((topic) => ({
            path: topic.id,
            title: topic.id === "overview" ? localizeUi("ui.modals.docsviewermodal.packageOverview") : topic.title,
            dir: "",
            updatedAt: "",
            language: "en",
          }))
          .filter(
            (topic) =>
              !debouncedQuery.trim() || topic.title.toLowerCase().includes(debouncedQuery.trim().toLowerCase()),
          ),
      }
    : localIndex.data;
  const doc = useMemo<DocContent | undefined>(
    () =>
      packageId
        ? packageDoc.data?.content !== undefined
          ? {
              path: packageDoc.data.guideId,
              title: packageDoc.data.title,
              content: packageDoc.data.content,
              language: "en",
              updatedAt: packageDoc.data.retrievedAt ?? "",
            }
          : undefined
        : localDoc.data,
    [packageId, packageDoc.data, localDoc.data],
  );
  const indexLoading = packageId ? packageOverview.isLoading : localIndex.isLoading;
  const indexError = packageId ? packageOverview.isError : localIndex.isError;
  const docLoading = packageId ? packageDoc.isLoading : localDoc.isLoading;
  const docError = packageId ? packageDoc.isError : localDoc.isError;
  const trimmedQuery = debouncedQuery.trim();
  const searching = !packageId && trimmedQuery.length >= 2;
  const { data: search, isFetching: searchFetching } = useDocsSearch(packageId ? "" : trimmedQuery);
  // Live highlight target: the active (debounced) query while a search is on,
  // capped at 200 chars to mirror the server's needle truncation.
  const highlightTerm = searching ? trimmedQuery.slice(0, 200) : "";

  const groups: { dir: string; docs: DocSummary[] }[] = [];
  for (const entry of index?.docs ?? []) {
    const group = groups.find((g) => g.dir === entry.dir);
    if (group) group.docs.push(entry);
    else groups.push({ dir: entry.dir, docs: [entry] });
  }

  const rendered = useMemo(
    () =>
      doc
        ? renderMarkdownBlocks(
            prepareDocMarkdown(doc.content, doc.path, packageId ? packageDoc.data?.sourceUrl : undefined),
            applyInlineMarkdown,
            "docs-viewer",
          )
        : null,
    [doc, packageId, packageDoc.data?.sourceUrl],
  );

  const selectDoc = (path: string, scrollTerm: string | null = null, heading: string | null = null) => {
    const changingGuide = path !== selected;
    if (changingGuide) {
      if (!packageId) writeSavedPlace({ doc: path, scrollTop: 0 });
      setSelectedState(path);
    }
    // Search results use the configured language, including results for the guide already open.
    if (changingGuide || scrollTerm !== null) setUseEnglishGuide(false);
    restoreScrollRef.current = false;
    setPendingScrollTerm(scrollTerm);
    setPendingHeading(heading);
    if (!heading && packageId && scrollEl) scrollEl.scrollTop = 0;
  };

  // The DOM-augmentation effects below (highlight + Copy buttons) mutate the
  // committed DOM under `rendered`. That is only safe if React never RECONCILES
  // the mutated subtree — it must always REMOUNT it. key={selected} alone does
  // not guarantee that: useDocContent keeps the previous doc as placeholderData,
  // so `doc` (and therefore `rendered`) can change identity without `selected`
  // changing — when a newly-selected doc's fetch resolves, or when a refetch
  // returns changed content. Reconciling against mutated DOM would patch
  // detached text nodes (stale text) or crash on insertBefore. Keying the
  // content container by the document revision closes that gap without
  // mutating render-time refs or relying on React's memo cache semantics.
  const renderedKey = doc ? `${doc.path}:${doc.updatedAt}` : "no-doc";

  // Highlight every occurrence of the live search term in the rendered doc by
  // wrapping matches in <mark> elements (docs-viewer only — the markdown
  // renderer is shared with chat, so like the Copy buttons below we augment
  // the committed DOM instead). Mutating the tree is safe because the content
  // container is keyed on the tree's identity (renderedKey above): any change
  // remounts, so React never reconciles a mutated subtree. Declared BEFORE
  // the scroll effect so marks exist when it looks for them in the same commit.
  useEffect(() => {
    if (!scrollEl || !rendered || highlightTerm.length < 2) return;
    const needle = highlightTerm.toLowerCase();
    // Skip entirely if lowercasing changed the query's own length (see the
    // walker filter below) — offsets couldn't be mapped back reliably.
    if (needle.length !== highlightTerm.length) return;
    const created: HTMLElement[] = [];

    // Phase 1: walk read-only and collect matching text nodes — mutating
    // while walking would invalidate the TreeWalker.
    const walker = document.createTreeWalker(scrollEl, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        const parent = node.parentElement;
        if (!parent) return NodeFilter.FILTER_REJECT;
        // Never wrap our own injected chrome (Copy buttons) or existing marks.
        if (parent.closest(".docs-copy-button") || parent.closest("mark.docs-search-mark")) {
          return NodeFilter.FILTER_REJECT;
        }
        const text = node.textContent ?? "";
        const lower = text.toLowerCase();
        // A few Unicode chars grow under toLowerCase() (e.g. İ -> i + U+0307),
        // which would misalign indexes found in `lower` when sliced out of the
        // original. Skip such nodes rather than marking the wrong characters.
        if (lower.length !== text.length) return NodeFilter.FILTER_REJECT;
        return lower.includes(needle) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
      },
    });
    const targets: Text[] = [];
    let walked: Node | null;
    let budget = MAX_SEARCH_MARKS;
    while (budget > 0 && (walked = walker.nextNode())) {
      targets.push(walked as Text);
      const lower = (walked.textContent ?? "").toLowerCase();
      for (let i = lower.indexOf(needle); i !== -1; i = lower.indexOf(needle, i + needle.length)) budget--;
    }

    // Phase 2: split each collected text node around its matches. Matched
    // slices come from the original text, preserving the doc's casing.
    const parentsToNormalize = new Set<Node>();
    for (const textNode of targets) {
      const text = textNode.textContent ?? "";
      const lower = text.toLowerCase();
      const frag = document.createDocumentFragment();
      let last = 0;
      let idx = lower.indexOf(needle);
      while (idx !== -1 && created.length < MAX_SEARCH_MARKS) {
        if (idx > last) frag.appendChild(document.createTextNode(text.slice(last, idx)));
        const mark = document.createElement("mark");
        mark.className = "docs-search-mark";
        mark.appendChild(document.createTextNode(text.slice(idx, idx + needle.length)));
        frag.appendChild(mark);
        created.push(mark);
        last = idx + needle.length;
        idx = lower.indexOf(needle, last);
      }
      if (last < text.length) frag.appendChild(document.createTextNode(text.slice(last)));
      const parent = textNode.parentNode;
      if (parent) {
        parent.replaceChild(frag, textNode);
        parentsToNormalize.add(parent);
      }
    }

    // Cleanup unwraps exactly the marks this run created (never a fresh query,
    // so re-runs can't touch another run's marks), then merges the split text
    // nodes back so the scroll/copy effects see the original DOM shape. Both
    // steps are harmless if React already detached the tree (doc switch).
    return () => {
      for (const mark of created) {
        const parent = mark.parentNode;
        if (!parent) continue;
        parent.replaceChild(document.createTextNode(mark.textContent ?? ""), mark);
      }
      for (const parent of parentsToNormalize) parent.normalize();
    };
  }, [scrollEl, rendered, highlightTerm]);

  // Restore the saved reading position on reopen, or jump to the first
  // occurrence of the search term after opening a doc from search results.
  useEffect(() => {
    if (!scrollEl || !rendered) return;
    if (pendingHeading && doc?.path === selected) {
      const heading = findDocHeading(scrollEl, doc.content, pendingHeading);
      // Localized guides may translate the heading. Keep the exact destination using the bundled guide.
      if (!heading && !packageId && doc.language !== "en" && !useEnglishGuide) {
        setUseEnglishGuide(true);
        return;
      }
      heading?.scrollIntoView({ block: "start" });
      setPendingHeading(null);
      return;
    }
    if (restoreScrollRef.current && selected === savedPlaceRef.current.doc) {
      scrollEl.scrollTop = savedPlaceRef.current.scrollTop;
      restoreScrollRef.current = false;
      return;
    }
    if (!pendingScrollTerm) return;
    // Prefer the first injected highlight (exists whenever the live term
    // matches); fall back to a raw text walk for terms the highlighter
    // couldn't wrap (e.g. a stale pendingScrollTerm after the query changed).
    const firstMark = scrollEl.querySelector<HTMLElement>("mark.docs-search-mark");
    if (firstMark) {
      firstMark.scrollIntoView({ block: "center" });
    } else {
      const term = pendingScrollTerm.toLowerCase();
      const walker = document.createTreeWalker(scrollEl, NodeFilter.SHOW_TEXT);
      let node: Node | null;
      while ((node = walker.nextNode())) {
        if (node.textContent?.toLowerCase().includes(term)) {
          (node.parentElement ?? scrollEl).scrollIntoView({ block: "center" });
          break;
        }
      }
    }
    setPendingScrollTerm(null);
  }, [
    scrollEl,
    rendered,
    selected,
    pendingScrollTerm,
    pendingHeading,
    doc?.path,
    doc?.language,
    packageId,
    useEnglishGuide,
  ]);

  useCodeBlockCopy(scrollEl, rendered);

  /** Follow rewritten cross-doc links inside the modal instead of opening a new tab. */
  const handleContentClick = (event: React.MouseEvent<HTMLDivElement>) => {
    const anchor = (event.target as HTMLElement).closest?.("a");
    if (!anchor) return;
    let url: URL;
    try {
      url = new URL(anchor.href, window.location.origin);
    } catch {
      return;
    }
    if (packageId) {
      const topics = packageOverview.data?.topics ?? [];
      const identity = guideUrlIdentity(url.href);
      const topic =
        topics.find((candidate) => candidate.sourceUrl && guideUrlIdentity(candidate.sourceUrl) === identity) ??
        topics.find(
          (candidate) =>
            candidate.sourceUrl && guideUrlIdentity(candidate.sourceUrl).split("#")[0] === identity.split("#")[0],
        );
      if (topic) {
        event.preventDefault();
        let heading: string | null = null;
        try {
          heading = url.hash ? decodeURIComponent(url.hash.slice(1)) : null;
        } catch {
          /* Invalid fragments open the guide at the top. */
        }
        selectDoc(topic.id, null, heading);
      }
      return;
    }
    if (url.origin !== window.location.origin) return;
    if (url.pathname.endsWith("/api/docs/show")) {
      event.preventDefault();
      if (showFeature(url.searchParams.get("feature") ?? "")) onClose();
      return;
    }
    if (!url.pathname.endsWith("/api/docs/content")) return;
    const target = url.searchParams.get("path");
    if (!target) return;
    event.preventDefault();
    selectDoc(target, null, splitDocTarget(url.hash).fragment);
  };

  const searchResults = search?.results ?? [];

  // Active docs language; "en" until the index loads. A doc whose served
  // language differs from it is an English fallback and gets an "EN" badge.
  const docsLanguage = index?.language ?? "en";
  const uiLocale = uiI18n.resolvedLanguage ?? uiI18n.language;
  // Tracked small-caps headers are all-or-nothing per pack: gating per label
  // would mix tracked English and untracked native headers in one sidebar.
  const sidebarHeaderTracked = groups.every((group) => TRACKING_SAFE_LABEL_RE.test(dirLabel(group.dir, docsLanguage)));
  const englishBadge = (
    <span
      className="shrink-0 rounded-full border border-[var(--border)]/60 bg-black/5 px-1.5 py-0.5 text-[0.5625rem] font-medium text-[var(--muted-foreground)]/80 dark:bg-white/6"
      title={localizeUi("ui.modals.docsviewermodal.notYetTranslatedShowingEnglish")}
    >
      {localizeUi("ui.modals.docsviewermodal.englishBadge")}
    </span>
  );

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={
        packageId
          ? localizeUi("ui.modals.docsviewermodal.packageTitle", { name: packageName ?? packageId })
          : localizeUi("home.actions.documentation")
      }
      width="max-w-6xl"
      mobileFullscreen
    >
      <div className="flex h-full min-h-0 gap-3 sm:h-[min(46rem,calc(90dvh-6.5rem))]">
        {/* Guide list / search */}
        <aside
          className={cn("flex w-full min-w-0 flex-col sm:w-64 sm:shrink-0", selected !== null && "hidden sm:flex")}
        >
          <SearchInput
            dir="auto"
            value={searchQuery}
            onChange={setSearchQuery}
            label={localizeUi("ui.modals.docsviewermodal.searchDocumentation")}
            placeholder={localizeUi(
              packageId ? "ui.modals.docsviewermodal.filterTopics" : "ui.modals.docsviewermodal.searchAllGuides",
            )}
            className="mb-2 shrink-0"
          />

          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto pe-1">
            {indexLoading ? (
              <p className="px-1 py-2 text-xs text-[var(--muted-foreground)]">
                {localizeUi("ui.modals.docsviewermodal.loadingGuides")}
              </p>
            ) : indexError || !index ? (
              <p className="px-1 py-2 text-xs text-[var(--muted-foreground)]">
                {localizeUi(
                  packageId
                    ? "ui.modals.docsviewermodal.packageUnavailable"
                    : "ui.modals.docsviewermodal.couldNotLoadTheDocumentationListTheDocsFolder",
                )}
              </p>
            ) : searching ? (
              searchResults.length === 0 ? (
                <p className="px-1 py-2 text-xs text-[var(--muted-foreground)]">
                  {searchFetching
                    ? localizeUi("ui.modals.docsviewermodal.searching")
                    : localizeUi("ui.modals.docsviewermodal.noMatchesForValue1", { value1: trimmedQuery })}
                </p>
              ) : (
                <div className={cn("space-y-1.5", searchFetching && "opacity-60")}>
                  {searchResults.map((result) => (
                    <button
                      key={result.path}
                      type="button"
                      onClick={() => selectDoc(result.path, highlightTerm)}
                      className={cn(
                        "flex w-full flex-col gap-1 rounded-lg border px-2.5 py-2 text-start transition-colors",
                        selected === result.path
                          ? "border-[var(--primary)]/40 bg-[var(--accent)]"
                          : "border-transparent hover:border-[var(--border)] hover:bg-[var(--accent)]/60",
                      )}
                    >
                      <span className="flex items-center gap-2">
                        <FileText size="0.875rem" className="shrink-0 text-[var(--muted-foreground)]" />
                        <span
                          dir="auto"
                          className="min-w-0 flex-1 truncate text-xs font-medium text-[var(--foreground)]"
                        >
                          {highlightTermNodes(result.title, highlightTerm)}
                        </span>
                        {docsLanguage !== "en" && result.language === "en" ? englishBadge : null}
                        <span className="shrink-0 rounded-full border border-[var(--border)]/60 bg-black/5 px-1.5 py-0.5 text-[0.5625rem] text-[var(--muted-foreground)]/80 dark:bg-white/6">
                          {result.matches}
                        </span>
                      </span>
                      {result.snippets.map((snippet) => (
                        <span
                          key={`${result.path}-${snippet.line}`}
                          dir="auto"
                          className="block truncate ps-6 text-[0.625rem] leading-snug text-[var(--muted-foreground)]/80"
                        >
                          {highlightTermNodes(snippet.text, highlightTerm)}
                        </span>
                      ))}
                    </button>
                  ))}
                </div>
              )
            ) : groups.length === 0 ? (
              <p className="px-1 py-2 text-xs text-[var(--muted-foreground)]">
                {localizeUi(
                  packageId
                    ? "ui.modals.docsviewermodal.noPackageTopics"
                    : "ui.modals.docsviewermodal.noGuidesFoundInTheDocsFolder",
                )}
              </p>
            ) : (
              groups.map((group) => (
                <div key={group.dir || "root"}>
                  <p
                    dir="auto"
                    className={cn(
                      "px-1 pb-1 text-[0.625rem] font-medium text-[var(--muted-foreground)]/70",
                      sidebarHeaderTracked && "uppercase tracking-[0.16em]",
                    )}
                  >
                    {packageId
                      ? localizeUi("ui.modals.docsviewermodal.packageTopics")
                      : dirLabel(group.dir, docsLanguage)}
                  </p>
                  <div className="space-y-1">
                    {group.docs.map((entry) => (
                      <button
                        key={entry.path}
                        type="button"
                        onClick={() => selectDoc(entry.path)}
                        title={
                          entry.updatedAt
                            ? localizeUi("ui.modals.docsviewermodal.lastUpdatedValue1", {
                                value1: formatUpdatedAt(entry.updatedAt, uiLocale),
                              })
                            : undefined
                        }
                        className={cn(
                          "flex w-full items-start gap-2 rounded-lg border px-2.5 py-2 text-start transition-colors",
                          packageId && "min-h-13",
                          selected === entry.path
                            ? "border-[var(--primary)]/40 bg-[var(--accent)] text-[var(--foreground)]"
                            : "border-transparent text-[var(--muted-foreground)] hover:border-[var(--border)] hover:bg-[var(--accent)]/60 hover:text-[var(--foreground)]",
                        )}
                      >
                        <FileText size="0.875rem" className="mt-0.5 shrink-0" />
                        <span className="min-w-0 flex-1">
                          <span dir="auto" className="block break-words text-xs font-medium leading-snug">
                            {entry.title}
                          </span>
                          <span dir="ltr" className="block truncate text-[0.625rem] text-[var(--muted-foreground)]/70">
                            {packageId ? "" : entry.path}
                          </span>
                        </span>
                        {docsLanguage !== "en" && entry.language === "en" ? englishBadge : null}
                      </button>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>
          {index && !packageId && !RUNS_ON_PHONE ? (
            <div className="mt-2 shrink-0 border-t border-[var(--border)]/60 pt-2">
              <p className="text-[0.625rem] text-[var(--muted-foreground)]/70">
                {localizeUi("ui.modals.docsviewermodal.alsoOnDiskAt")}
              </p>
              <code
                dir="ltr"
                className="block break-all text-[0.625rem] text-[var(--muted-foreground)]"
                title={index.root}
              >
                {index.root}
              </code>
            </div>
          ) : null}
        </aside>

        {/* Reader */}
        <div
          className={cn(
            "min-w-0 flex-1 flex-col sm:flex sm:border-s sm:border-[var(--border)]/60 sm:ps-3",
            selected === null ? "hidden sm:flex" : "flex",
          )}
        >
          {selected === null ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-2 text-[var(--muted-foreground)]">
              <BookOpen size="1.5rem" className="opacity-60" />
              <p className="text-xs">{localizeUi("ui.modals.docsviewermodal.pickAGuideFromTheListToStartReading")}</p>
            </div>
          ) : (
            <>
              <div className="mb-2 flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (!packageId) writeSavedPlace({ doc: null, scrollTop: 0 });
                    setSelectedState(null);
                  }}
                  className="flex h-11 w-11 items-center justify-center rounded-lg text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)] sm:hidden"
                  aria-label={localizeUi("ui.modals.docsviewermodal.backToGuideList")}
                >
                  <ArrowLeft size="0.875rem" />
                </button>
                <p className="min-w-0 truncate text-[0.625rem] text-[var(--muted-foreground)]/70">
                  {/* The path is an LTR isolate so an RTL UI locale cannot
                      reorder it against the updated-at clause beside it. */}
                  <span dir="ltr" className="[unicode-bidi:isolate]">
                    {packageId ? (
                      (index?.docs.find((entry) => entry.path === selected)?.title ?? packageName ?? packageId)
                    ) : (
                      <>
                        {localizeUi("ui.modals.docsviewermodal.docs")}
                        {selected}
                      </>
                    )}
                  </span>
                  <span>
                    {!packageId && doc?.updatedAt
                      ? localizeUi("ui.modals.docsviewermodal.lastUpdatedValue1_f97aff7", {
                          value1: formatUpdatedAt(doc.updatedAt, uiLocale),
                        })
                      : ""}
                  </span>
                </p>
                {doc && docsLanguage !== "en" && doc.language === "en" ? englishBadge : null}
              </div>
              {packageId && (
                <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--muted-foreground)]">
                  <span>{localizeUi("ui.modals.docsviewermodal.packageLanguage")}</span>
                  {packageDoc.data?.status === "cached" && (
                    <span role="status">{localizeUi("ui.modals.docsviewermodal.cachedPackageGuide")}</span>
                  )}
                  {packageDoc.data?.sourceUrl?.startsWith("https://") && (
                    <a
                      href={packageDoc.data.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-11 items-center gap-1 text-[var(--primary)] hover:underline"
                    >
                      <ExternalLink size="0.875rem" aria-hidden="true" />
                      {localizeUi("ui.modals.docsviewermodal.viewSource")}
                    </a>
                  )}
                </div>
              )}
              <div
                key={selected}
                ref={setScrollEl}
                onScroll={(event) => {
                  if (selected && !packageId)
                    writeSavedPlace({ doc: selected, scrollTop: event.currentTarget.scrollTop });
                }}
                className="min-h-0 flex-1 overflow-y-auto pe-1"
              >
                {docLoading ? (
                  <p className="py-2 text-xs text-[var(--muted-foreground)]">
                    {localizeUi("ui.panels.ttsconfigcard.loading")}
                  </p>
                ) : docError || !doc ? (
                  <p className="py-2 text-xs text-[var(--muted-foreground)]">
                    {localizeUi(
                      packageId
                        ? "ui.modals.docsviewermodal.packageUnavailable"
                        : "ui.modals.docsviewermodal.couldNotLoadThisGuide",
                    )}
                  </p>
                ) : (
                  <div
                    // Keyed on the rendered tree's identity so React remounts
                    // (never reconciles) the subtree the highlight/copy effects
                    // mutate — see renderedKey above.
                    key={renderedKey}
                    ref={setContentEl}
                    // Direction follows the SERVED doc, not the pack: an English
                    // fallback file inside an RTL pack must stay LTR.
                    dir={docsLanguageDirection(doc.language)}
                    // Code blocks wrap instead of scrolling horizontally: the shared
                    // .mari-md-codeblock rule is unlayered CSS (beats the utilities
                    // layer, hence the !), and the corner-anchored lang tag + Copy
                    // button would float over the text of a scrolled block.
                    className="mari-message-content docs-reader-content whitespace-pre-wrap break-words text-sm text-[var(--foreground)] [&_.mari-md-codeblock]:whitespace-pre-wrap! [&_.mari-md-codeblock]:[overflow-wrap:anywhere]! [&_.mari-md-codeblock]:pb-12!"
                    onClick={handleContentClick}
                  >
                    {rendered}
                  </div>
                )}
                {doc ? <GuideCardMount container={contentEl} path={doc.path} revision={rendered} /> : null}
              </div>
            </>
          )}
        </div>
      </div>
    </Modal>
  );
}
