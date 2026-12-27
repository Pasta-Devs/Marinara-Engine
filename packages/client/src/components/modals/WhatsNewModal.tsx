import { useEffect, useState } from "react";
import { ExternalLink, type LucideIcon } from "lucide-react";
import { APP_VERSION } from "@marinara-engine/shared";
import { readStoredText, writeStoredText } from "../../lib/stored-settings";
import { videoPreview } from "../../lib/video-preview";
import { useUIStore } from "../../stores/ui.store";
import { useOverhaulActive } from "../../stores/overhaul.store";
import { Modal } from "../ui/Modal";
import { Trans, useTranslation as useUiTranslation } from "react-i18next";

const WHATS_NEW_SEEN_VERSION_KEY = "marinara:whats-new:seen-version";

const RELEASES_URL = "https://github.com/Pasta-Devs/Marinara-Engine/releases";
/** Story sections about the classic layout's floating panels and full-width top bar, which the new layout doesn't have. */
const CLASSIC_LAYOUT_STORY_IDS = new Set(["sidebars", "panel-places", "settings"]);

type ReleaseHighlight = {
  id: string;
  label: ReleaseCopy;
  title: ReleaseCopy;
  description: ReleaseCopy;
  icon: LucideIcon;
  media?: Array<{
    url: string;
    alt: ReleaseCopy;
  }>;
};

type ReleaseStorySection = {
  id: string;
  copyKey: string;
  linkUrl?: string;
  media?: Array<{
    url: string;
    altKey: string;
    kind?: "image" | "video";
  }>;
};

type ReleaseAnnouncement = {
  headline: ReleaseCopy;
  intro?: ReleaseCopy;
  outro?: ReleaseCopy;
  highlights: ReleaseHighlight[];
  story?: ReleaseStorySection[];
};

type ReleaseCopy = string | { key: string };

function localizedCopy(key: string): ReleaseCopy {
  return { key };
}

// Add each release here before its version ships. Versions without a tailored
// entry still get a one-time update notice and a link to their full release.
const RELEASE_ANNOUNCEMENTS: Record<string, ReleaseAnnouncement> = {
  "2.5.4": {
    headline: localizedCopy("ui.modals.whatsnewmodal.release254.headline"),
    intro: localizedCopy("ui.modals.whatsnewmodal.release254.intro"),
    highlights: [],
    story: [
      {
        id: "departure",
        copyKey: "ui.modals.whatsnewmodal.release254.paragraphs.departure",
        media: [
          {
            url: "/releases/2.5.4/last-departure.jpg",
            altKey: "ui.modals.whatsnewmodal.release254.media.departureImage",
          },
        ],
      },
      {
        id: "sidebars",
        copyKey: "ui.modals.whatsnewmodal.release254.paragraphs.sidebars",
        media: [
          {
            url: "/releases/2.5.4/sidebars.mp4",
            altKey: "ui.modals.whatsnewmodal.release254.media.sidebarsVideo",
            kind: "video",
          },
          {
            url: "/releases/2.5.4/sidebars.jpg",
            altKey: "ui.modals.whatsnewmodal.release254.media.sidebarsImage",
          },
        ],
      },
      {
        id: "panel-places",
        copyKey: "ui.modals.whatsnewmodal.release254.paragraphs.panelPlaces",
      },
      {
        id: "messages",
        copyKey: "ui.modals.whatsnewmodal.release254.paragraphs.messages",
        media: [
          {
            url: "/releases/2.5.4/text-a-character.mp4",
            altKey: "ui.modals.whatsnewmodal.release254.media.messagesVideo",
            kind: "video",
          },
          {
            url: "/releases/2.5.4/text-a-character.jpg",
            altKey: "ui.modals.whatsnewmodal.release254.media.messagesImage",
          },
        ],
      },
      {
        id: "story-phone",
        copyKey: "ui.modals.whatsnewmodal.release254.paragraphs.storyPhone",
        media: [
          {
            url: "/releases/2.5.4/story-phone.mp4",
            altKey: "ui.modals.whatsnewmodal.release254.media.storyPhoneVideo",
            kind: "video",
          },
          {
            url: "/releases/2.5.4/story-phone.jpg",
            altKey: "ui.modals.whatsnewmodal.release254.media.storyPhoneImage",
          },
        ],
      },
      {
        id: "voice",
        copyKey: "ui.modals.whatsnewmodal.release254.paragraphs.voice",
        media: [
          {
            url: "/releases/2.5.4/voice-takes.jpg",
            altKey: "ui.modals.whatsnewmodal.release254.media.voiceImage",
          },
        ],
      },
      {
        id: "summaries",
        copyKey: "ui.modals.whatsnewmodal.release254.paragraphs.summaries",
        media: [
          {
            url: "/releases/2.5.4/summary-private-notes.jpg",
            altKey: "ui.modals.whatsnewmodal.release254.media.summariesImage",
          },
        ],
      },
      {
        id: "schedules",
        copyKey: "ui.modals.whatsnewmodal.release254.paragraphs.schedules",
        media: [
          {
            url: "/releases/2.5.4/shared-time.mp4",
            altKey: "ui.modals.whatsnewmodal.release254.media.schedulesVideo",
            kind: "video",
          },
          {
            url: "/releases/2.5.4/shared-time.jpg",
            altKey: "ui.modals.whatsnewmodal.release254.media.schedulesImage",
          },
        ],
      },
      {
        id: "exchanges",
        copyKey: "ui.modals.whatsnewmodal.release254.paragraphs.exchanges",
      },
      {
        id: "replies",
        copyKey: "ui.modals.whatsnewmodal.release254.paragraphs.replies",
      },
      {
        id: "wardrobe",
        copyKey: "ui.modals.whatsnewmodal.release254.paragraphs.wardrobe",
        media: [
          {
            url: "/releases/2.5.4/wardrobe.mp4",
            altKey: "ui.modals.whatsnewmodal.release254.media.wardrobeVideo",
            kind: "video",
          },
          {
            url: "/releases/2.5.4/wardrobe.jpg",
            altKey: "ui.modals.whatsnewmodal.release254.media.wardrobeImage",
          },
        ],
      },
      {
        id: "party",
        copyKey: "ui.modals.whatsnewmodal.release254.paragraphs.party",
        media: [
          {
            url: "/releases/2.5.4/multiplayer-party.jpg",
            altKey: "ui.modals.whatsnewmodal.release254.media.partyImage",
          },
        ],
      },
      {
        id: "combat",
        copyKey: "ui.modals.whatsnewmodal.release254.paragraphs.combat",
        media: [
          {
            url: "/releases/2.5.4/multiplayer-offer.mp4",
            altKey: "ui.modals.whatsnewmodal.release254.media.combatVideo",
            kind: "video",
          },
          {
            url: "/releases/2.5.4/multiplayer-fight.jpg",
            altKey: "ui.modals.whatsnewmodal.release254.media.combatImage",
          },
        ],
      },
      {
        id: "rulesets",
        copyKey: "ui.modals.whatsnewmodal.release254.paragraphs.rulesets",
      },
      {
        id: "settings",
        copyKey: "ui.modals.whatsnewmodal.release254.paragraphs.settings",
        media: [
          {
            url: "/releases/2.5.4/settings.mp4",
            altKey: "ui.modals.whatsnewmodal.release254.media.settingsVideo",
            kind: "video",
          },
          {
            url: "/releases/2.5.4/settings.jpg",
            altKey: "ui.modals.whatsnewmodal.release254.media.settingsImage",
          },
        ],
      },
      {
        id: "connections-sidebar",
        copyKey: "ui.modals.whatsnewmodal.release254.paragraphs.connectionsSidebar",
        media: [
          {
            url: "/releases/2.5.4/connections-sidebar.jpg",
            altKey: "ui.modals.whatsnewmodal.release254.media.connectionsSidebarImage",
          },
        ],
      },
      {
        id: "connections",
        copyKey: "ui.modals.whatsnewmodal.release254.paragraphs.connections",
        media: [
          {
            url: "/releases/2.5.4/connections.mp4",
            altKey: "ui.modals.whatsnewmodal.release254.media.connectionsVideo",
            kind: "video",
          },
          {
            url: "/releases/2.5.4/connections.jpg",
            altKey: "ui.modals.whatsnewmodal.release254.media.connectionsImage",
          },
        ],
      },
      {
        id: "knowledge",
        copyKey: "ui.modals.whatsnewmodal.release254.paragraphs.knowledge",
      },
      {
        id: "shortcuts",
        copyKey: "ui.modals.whatsnewmodal.release254.paragraphs.shortcuts",
      },
      {
        id: "tabs",
        copyKey: "ui.modals.whatsnewmodal.release254.paragraphs.tabs",
      },
      {
        id: "pictures",
        copyKey: "ui.modals.whatsnewmodal.release254.paragraphs.pictures",
      },
      {
        id: "fixes",
        copyKey: "ui.modals.whatsnewmodal.release254.paragraphs.fixes",
      },
      {
        id: "mari-presets",
        copyKey: "ui.modals.whatsnewmodal.release254.paragraphs.mariPresets",
        media: [
          {
            url: "/releases/2.5.4/mari-presets.jpg",
            altKey: "ui.modals.whatsnewmodal.release254.media.mariPresetsImage",
          },
        ],
      },
      {
        id: "your-draft",
        copyKey: "ui.modals.whatsnewmodal.release254.paragraphs.yourDraft",
      },
      {
        id: "storage",
        copyKey: "ui.modals.whatsnewmodal.release254.paragraphs.storage",
      },
      {
        id: "thanks",
        copyKey: "ui.modals.whatsnewmodal.release254.paragraphs.thanks",
      },
    ],
    outro: localizedCopy("ui.modals.whatsnewmodal.release254.outro"),
  },
  "2.5.3": {
    headline: localizedCopy("ui.modals.whatsnewmodal.release253.headline"),
    intro: localizedCopy("ui.modals.whatsnewmodal.release253.intro"),
    highlights: [],
    story: [
      {
        id: "pictureEditing",
        copyKey: "ui.modals.whatsnewmodal.release253.paragraphs.pictureEditing",
        media: [
          {
            url: "/releases/2.5.3/picture-edit.mp4",
            altKey: "ui.modals.whatsnewmodal.release253.media.pictureEditing",
            kind: "video",
          },
          {
            url: "/releases/2.5.3/picture-versions.jpg",
            altKey: "ui.modals.whatsnewmodal.release253.media.pictureEditing2",
          },
        ],
      },
      {
        id: "lorebooks",
        copyKey: "ui.modals.whatsnewmodal.release253.paragraphs.lorebooks",
        media: [
          {
            url: "/releases/2.5.3/lorebook-library.jpg",
            altKey: "ui.modals.whatsnewmodal.release253.media.lorebooks",
          },
          {
            url: "/releases/2.5.3/lorebook-sets.jpg",
            altKey: "ui.modals.whatsnewmodal.release253.media.lorebooks2",
          },
        ],
      },
      {
        id: "rulesets",
        copyKey: "ui.modals.whatsnewmodal.release253.paragraphs.rulesets",
        media: [
          {
            url: "/releases/2.5.3/rulesets-builder.jpg",
            altKey: "ui.modals.whatsnewmodal.release253.media.rulesets",
          },
          {
            url: "/releases/2.5.3/rulesets-chat.jpg",
            altKey: "ui.modals.whatsnewmodal.release253.media.rulesets2",
          },
        ],
      },
      {
        id: "publicFace",
        copyKey: "ui.modals.whatsnewmodal.release253.paragraphs.publicFace",
      },
      {
        id: "agents",
        copyKey: "ui.modals.whatsnewmodal.release253.paragraphs.agents",
      },
      {
        id: "smallerThings",
        copyKey: "ui.modals.whatsnewmodal.release253.paragraphs.smallerThings",
      },
      {
        id: "moreThings",
        copyKey: "ui.modals.whatsnewmodal.release253.paragraphs.moreThings",
      },
      {
        id: "headsUp",
        copyKey: "ui.modals.whatsnewmodal.release253.paragraphs.headsUp",
      },
      {
        id: "thanks",
        copyKey: "ui.modals.whatsnewmodal.release253.paragraphs.thanks",
      },
    ],
    outro: localizedCopy("ui.modals.whatsnewmodal.release253.outro"),
  },
};

const FALLBACK_ANNOUNCEMENT: ReleaseAnnouncement = {
  headline: "Marinara Engine has been updated.",
  intro: "Marinara Engine has been updated! Read the release notes for everything included in this version.",
  highlights: [],
};

export function rememberAnnouncementWasShown() {
  writeStoredText(WHATS_NEW_SEEN_VERSION_KEY, APP_VERSION);
}

/** No release has ever been recorded in this browser, so this is its first visit (any earlier one would have stored it). */
function isFirstVisitOnThisDevice() {
  try {
    return window.localStorage.getItem(WHATS_NEW_SEEN_VERSION_KEY) === null;
  } catch {
    return false;
  }
}

function hasSeenCurrentAnnouncement() {
  return readStoredText(WHATS_NEW_SEEN_VERSION_KEY) === APP_VERSION;
}

export function WhatsNewModal({
  presentationAllowed,
  onOpenChange,
  onResolved,
}: {
  presentationAllowed: boolean;
  onOpenChange?: (open: boolean) => void;
  onResolved?: () => void;
}) {
  const { t: localizeUi } = useUiTranslation();
  const hasCompletedOnboarding = useUIStore((state) => state.hasCompletedOnboarding);
  const whatsNewRequested = useUIStore((state) => state.whatsNewRequested);
  const [open, setOpen] = useState(false);
  const overhaulActive = useOverhaulActive();
  const releaseAnnouncement = RELEASE_ANNOUNCEMENTS[APP_VERSION] ?? FALLBACK_ANNOUNCEMENT;
  const announcement =
    overhaulActive && releaseAnnouncement.story
      ? {
          ...releaseAnnouncement,
          story: releaseAnnouncement.story.filter((section) => !CLASSIC_LAYOUT_STORY_IDS.has(section.id)),
        }
      : releaseAnnouncement;
  const releaseUrl = `${RELEASES_URL}/tag/v${encodeURIComponent(APP_VERSION)}`;
  const releaseCopy = (copy: ReleaseCopy) => (typeof copy === "string" ? copy : localizeUi(copy.key));

  useEffect(() => {
    if (!presentationAllowed || !hasCompletedOnboarding) return;
    if (isFirstVisitOnThisDevice()) {
      // This browser has never opened Marinara: there's nothing "new" for it yet, so record the release
      // quietly instead of greeting a brand-new device with a returning-user popup.
      rememberAnnouncementWasShown();
    } else if (!hasSeenCurrentAnnouncement()) {
      // Record presentation immediately so closing the app without pressing a
      // button cannot make the same release announcement reappear next launch.
      rememberAnnouncementWasShown();
      setOpen(true);
    }
    onResolved?.();
  }, [hasCompletedOnboarding, presentationAllowed, onResolved]);

  // Reopened on request (the Home widget): the same window, and the seen marker stays as it is.
  useEffect(() => {
    if (!whatsNewRequested) return;
    useUIStore.getState().consumeWhatsNewRequest();
    setOpen(true);
  }, [whatsNewRequested]);

  useEffect(() => {
    onOpenChange?.(open);
  }, [onOpenChange, open]);

  return (
    <Modal
      open={open}
      onClose={() => setOpen(false)}
      title={localizeUi("ui.modals.whatsnewmodal.whatSNew")}
      width="max-w-3xl"
      mobileFullscreen
      panelClassName="overflow-hidden"
      // No scroll padding, so the Got it bar sits flush on the window's bottom edge with nothing under it.
      contentClassName="!p-0"
    >
      <div data-component="WhatsNewModal" className="flex min-h-full flex-col">
        <div className="relative overflow-hidden border-b border-[var(--marinara-chat-chrome-panel-divider)] bg-[var(--marinara-chat-chrome-highlight-bg)] px-5 pt-3">
          <div
            aria-hidden="true"
            className="absolute left-1/2 top-1/2 h-32 w-64 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[var(--marinara-chat-chrome-accent)] opacity-10 blur-3xl"
          />
          <img
            src="/illustrations/professor-mari-whats-new.webp"
            alt={localizeUi("ui.modals.whatsnewmodal.professorMariWinkingAndWaving")}
            className="relative mx-auto h-44 w-auto max-w-full object-contain object-bottom drop-shadow-[0_12px_24px_rgba(0,0,0,0.28)] sm:h-52"
          />
        </div>

        <div className="space-y-5 px-5 py-5 sm:px-6 sm:py-6">
          <header>
            <span className="inline-flex rounded-full border border-[var(--marinara-chat-chrome-button-border-active)] bg-[var(--marinara-chat-chrome-button-bg-active)] px-2.5 py-1 text-[0.625rem] font-bold uppercase tracking-[0.14em] text-[var(--marinara-chat-chrome-button-text-active)]">
              {localizeUi("ui.characters.metadatatab.version")} {APP_VERSION}
            </span>
            <h3
              data-release-copy
              className="mt-3 text-balance text-2xl font-bold tracking-tight text-[var(--marinara-chat-chrome-panel-title)] sm:text-3xl"
            >
              {releaseCopy(announcement.headline)}
            </h3>
            {announcement.intro ? (
              <p data-release-copy className="mt-2 text-sm leading-6 text-[var(--marinara-chat-chrome-panel-muted)]">
                {releaseCopy(announcement.intro)}
              </p>
            ) : null}
          </header>

          {announcement.story?.length ? (
            <div className="space-y-6" data-release-story={APP_VERSION}>
              {announcement.story.map((section) => (
                <section key={section.id} className="space-y-3">
                  <p data-release-copy className="text-sm leading-6 text-[var(--marinara-chat-chrome-panel-muted)]">
                    {section.linkUrl ? (
                      <a
                        href={section.linkUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="break-all text-[var(--marinara-chat-chrome-accent)] underline decoration-current/40 underline-offset-2 hover:decoration-current"
                      >
                        {localizeUi(section.copyKey)}
                      </a>
                    ) : (
                      <Trans
                        i18nKey={section.copyKey}
                        components={{
                          strong: <strong className="font-semibold text-[var(--marinara-chat-chrome-panel-title)]" />,
                          env: (
                            <code className="rounded bg-[var(--marinara-chat-chrome-highlight-bg)] px-1 py-0.5 text-[0.8125rem] text-[var(--marinara-chat-chrome-highlight-text)]" />
                          ),
                        }}
                      />
                    )}
                  </p>
                  {section.media?.length ? (
                    <div className="grid grid-cols-1 gap-3" data-release-media-group={section.id}>
                      {section.media.map((media) =>
                        media.kind === "video" ? (
                          <video
                            key={media.url}
                            {...videoPreview(media.url)}
                            aria-label={localizeUi(media.altKey)}
                            autoPlay
                            controls
                            loop
                            muted
                            playsInline
                            preload="metadata"
                            data-release-media-kind="video"
                            className="mx-auto max-h-[30rem] w-full rounded-xl border border-[var(--marinara-chat-chrome-panel-divider)] bg-[var(--marinara-chat-chrome-highlight-bg)] object-contain shadow-sm"
                          />
                        ) : (
                          <img
                            key={media.url}
                            src={media.url}
                            alt={localizeUi(media.altKey)}
                            loading="lazy"
                            data-release-media-kind="image"
                            className="mx-auto max-h-[30rem] w-full rounded-xl border border-[var(--marinara-chat-chrome-panel-divider)] bg-[var(--marinara-chat-chrome-highlight-bg)] object-contain shadow-sm"
                          />
                        ),
                      )}
                    </div>
                  ) : null}
                </section>
              ))}
            </div>
          ) : null}

          {announcement.highlights.length > 0 ? (
            <div className="divide-y divide-[var(--marinara-chat-chrome-panel-divider)] border-y border-[var(--marinara-chat-chrome-panel-divider)]">
              {announcement.highlights.map((highlight) => {
                const HighlightIcon = highlight.icon;
                return (
                  <article key={highlight.id} className="py-4">
                    <div className="flex gap-3.5">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--marinara-chat-chrome-button-border-active)] bg-[var(--marinara-chat-chrome-button-bg-active)] text-[var(--marinara-chat-chrome-button-text-active)]">
                        <HighlightIcon size="1.25rem" aria-hidden="true" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-[0.625rem] font-bold uppercase tracking-[0.14em] text-[var(--marinara-chat-chrome-accent)]">
                          {releaseCopy(highlight.label)}
                        </p>
                        <h4 className="mt-1 text-base font-semibold text-[var(--marinara-chat-chrome-panel-title)]">
                          {releaseCopy(highlight.title)}
                        </h4>
                        <p className="mt-1 text-sm leading-5 text-[var(--marinara-chat-chrome-panel-muted)]">
                          {releaseCopy(highlight.description)}
                        </p>
                      </div>
                    </div>
                    {highlight.media?.length ? (
                      <div
                        className={`mt-3 grid gap-3 ${highlight.media.length > 1 ? "sm:grid-cols-2" : "grid-cols-1"}`}
                      >
                        {highlight.media.map((media) => (
                          <img
                            key={media.url}
                            src={media.url}
                            alt={releaseCopy(media.alt)}
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            className="mx-auto max-h-64 w-auto max-w-full rounded-lg border border-[var(--marinara-chat-chrome-panel-divider)] bg-[var(--marinara-chat-chrome-highlight-bg)] object-contain shadow-sm"
                          />
                        ))}
                      </div>
                    ) : null}
                  </article>
                );
              })}
            </div>
          ) : null}

          {announcement.outro ? (
            <p data-release-copy className="text-sm leading-6 text-[var(--marinara-chat-chrome-panel-muted)]">
              {releaseCopy(announcement.outro)}
            </p>
          ) : null}
        </div>
        <footer className="sticky bottom-0 z-10 mt-auto flex flex-col-reverse gap-2 border-t border-[var(--marinara-chat-chrome-panel-divider)] bg-[var(--mari-modal-opaque-bg)] [background-image:linear-gradient(var(--marinara-chat-chrome-panel-bg),var(--marinara-chat-chrome-panel-bg))] px-5 py-3 shadow-[0_-10px_24px_rgba(0,0,0,0.12)] sm:flex-row sm:justify-end sm:px-6">
          <a
            href={releaseUrl}
            target="_blank"
            rel="noreferrer"
            className="mari-chrome-control min-h-10 justify-center px-4 py-2 text-sm"
          >
            {localizeUi("ui.modals.whatsnewmodal.viewRelease")}
            <ExternalLink size="0.875rem" aria-hidden="true" />
          </a>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="mari-chrome-control mari-chrome-control--primary min-h-10 justify-center px-5 py-2 text-sm"
          >
            {localizeUi("ui.modals.whatsnewmodal.gotIt")}
          </button>
        </footer>
      </div>
    </Modal>
  );
}
