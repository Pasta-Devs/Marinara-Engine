import { useState, type ComponentProps, type MouseEvent, type ReactNode } from "react";
import { ArrowUpRight, BookOpen, ChevronDown } from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  mariDocSources,
  withoutRepeatedMariSources,
  type MariDocSource,
  type MariDocSources,
} from "@marinara-engine/shared";
import { docHeadingSlug, useDocsIndex, type DocSummary } from "../../../hooks/use-docs";
import { useUIStore } from "../../../stores/ui.store";
import { CompactMarkdown } from "./MariReplyContent";

type Link = MariDocSource & { title: string; unavailable?: boolean };

function resolveSource(source: MariDocSource, docs: DocSummary[]): Link | null {
  const doc = docs.find((item) => item.path === source?.path);
  if (!doc || (source.heading !== undefined && typeof source.heading !== "string")) return null;
  return { path: doc.path, heading: source.heading, title: doc.title };
}

function openGuide(event: MouseEvent, link: Link) {
  // A step's label opens its guide. The rest of the summary still toggles technical details.
  event.preventDefault();
  event.stopPropagation();
  useUIStore.getState().openModal("docs-viewer", {
    initialDoc: link.path,
    initialHeading: link.heading ? docHeadingSlug(link.heading) : null,
  });
}

function SourceList({ links, showLabel }: { links: Link[]; showLabel: boolean }) {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const hidden = links.length - 2;
  return (
    <div className="mari-doc-sources" data-in-step={!showLabel || undefined}>
      {showLabel && (
        <div className="mari-doc-sources__label">
          {t("mari.reply.sources")} <span>· {links.length}</span>
        </div>
      )}
      <div role="list">
        {(expanded ? links : links.slice(0, 2)).map((link) => (
          <div role="listitem" key={link.path + "#" + link.heading}>
            <button
              type="button"
              className="mari-doc-source"
              title={"docs/" + link.path}
              disabled={link.unavailable}
              onClick={(event) => openGuide(event, link)}
            >
              <BookOpen size="0.95rem" aria-hidden="true" />
              <span>
                <span className="mari-doc-source__title">{link.heading || link.title}</span>
                {link.heading && link.heading !== link.title && (
                  <span className="mari-doc-source__guide">{link.title}</span>
                )}
              </span>
              {!link.unavailable && <ArrowUpRight size="0.85rem" aria-hidden="true" />}
            </button>
          </div>
        ))}
      </div>
      {hidden > 0 && (
        <button
          type="button"
          className="mari-doc-sources__more"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          <ChevronDown size="0.8rem" aria-hidden="true" />
          {expanded ? t("mari.reply.sourcesLess") : t("mari.reply.sourcesMore", { count: hidden })}
        </button>
      )}
    </div>
  );
}

type AnswerProps = ComponentProps<typeof CompactMarkdown>;

function CitedAnswer({ sources, ...props }: AnswerProps & { sources: MariDocSources }) {
  const { data } = useDocsIndex();
  // A missing guide or a slow index mustn't put the raw footer back in the answer.
  const links = sources.entries.map(
    (entry) =>
      resolveSource(entry, data?.docs ?? []) ?? {
        ...entry,
        title: entry.heading || entry.path.slice(entry.path.lastIndexOf("/") + 1).replace(/\.md$/iu, ""),
        unavailable: true,
      },
  );
  const body = props.content.trimEnd().slice(0, -sources.footer.length).trimEnd();
  return (
    <>
      <CompactMarkdown {...props} content={withoutRepeatedMariSources(body, sources.entries)} />
      <SourceList links={links} showLabel />
    </>
  );
}

/** Only a finished assistant answer can have a footer. User messages and draft prose stay verbatim. */
export function MariAnswerMarkdown({ savedSources, ...props }: AnswerProps & { savedSources?: MariDocSources }) {
  // Older messages may have saved an instruction as part of a heading.
  const parsed = mariDocSources(props.content);
  const sources =
    parsed &&
    savedSources?.footer === parsed.footer &&
    typeof savedSources.footer === "string" &&
    Array.isArray(savedSources.entries) &&
    savedSources.entries.length &&
    savedSources.entries.every(
      (entry) => typeof entry?.path === "string" && (entry.heading === undefined || typeof entry.heading === "string"),
    )
      ? savedSources
      : parsed;
  return sources ? <CitedAnswer sources={sources} {...props} /> : <CompactMarkdown {...props} />;
}

export function MariStepGuide({ source, children }: { source: MariDocSource; children: ReactNode }) {
  const { data } = useDocsIndex();
  const link = resolveSource(source, data?.docs ?? []);
  if (!link) return <>{children}</>;
  return (
    <button
      type="button"
      className="mari-step-doc"
      title={"docs/" + link.path}
      onClick={(event) => openGuide(event, link)}
    >
      {link.heading || link.title} <ArrowUpRight size="0.75rem" aria-hidden="true" />
    </button>
  );
}

export function MariSearchMatches({ entries }: { entries: MariDocSource[] }) {
  const { data } = useDocsIndex();
  const links = entries
    .map((entry) => resolveSource(entry, data?.docs ?? []))
    .filter((link): link is Link => link !== null);
  return links.length ? <SourceList links={links} showLabel={false} /> : null;
}

export function MariStepSearch({ query }: { query: string }) {
  const { t } = useTranslation();
  return (
    <button
      type="button"
      className="mari-step-doc"
      title={t("mari.reply.searchDocs", { query })}
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        useUIStore.getState().openModal("docs-viewer", { initialSearchTerm: query });
      }}
    >
      {query} <ArrowUpRight size="0.75rem" aria-hidden="true" />
    </button>
  );
}
