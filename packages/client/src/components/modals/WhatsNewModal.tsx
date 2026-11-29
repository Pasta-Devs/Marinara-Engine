import { useEffect, useState } from "react";
import { ExternalLink, MapPinned, Swords, type LucideIcon } from "lucide-react";
import { APP_VERSION } from "@marinara-engine/shared";
import { useUIStore } from "../../stores/ui.store";
import { Modal } from "../ui/Modal";
import { Trans, useTranslation as useUiTranslation } from "react-i18next";

export const WHATS_NEW_SEEN_VERSION_KEY = "marinara:whats-new:seen-version";

const RELEASES_URL = "https://github.com/Pasta-Devs/Marinara-Engine/releases";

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
  "2.5.3": {
    headline: localizedCopy("ui.modals.whatsnewmodal.release253.headline"),
    intro: localizedCopy("ui.modals.whatsnewmodal.release253.intro"),
    highlights: [],
    story: [
      {
        id: "oneSidebar",
        copyKey: "ui.modals.whatsnewmodal.release253.paragraphs.oneSidebar",
        media: [
          {
            url: "/releases/2.5.3/one-sidebar.mp4",
            altKey: "ui.modals.whatsnewmodal.release253.media.oneSidebar",
            kind: "video",
          },
          {
            url: "/releases/2.5.3/one-sidebar.jpg",
            altKey: "ui.modals.whatsnewmodal.release253.media.oneSidebar2",
          },
        ],
      },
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
        id: "mariFloat",
        copyKey: "ui.modals.whatsnewmodal.release253.paragraphs.mariFloat",
        media: [
          {
            url: "/releases/2.5.3/mari-float.mp4",
            altKey: "ui.modals.whatsnewmodal.release253.media.mariFloat",
            kind: "video",
          },
          {
            url: "/releases/2.5.3/mari-float.jpg",
            altKey: "ui.modals.whatsnewmodal.release253.media.mariFloat2",
          },
        ],
      },
      {
        id: "uiEditor",
        copyKey: "ui.modals.whatsnewmodal.release253.paragraphs.uiEditor",
        media: [
          {
            url: "/releases/2.5.3/ui-editor.mp4",
            altKey: "ui.modals.whatsnewmodal.release253.media.uiEditor",
            kind: "video",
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
  "2.5.2": {
    headline: localizedCopy("ui.modals.whatsnewmodal.release252.headline"),
    intro: localizedCopy("ui.modals.whatsnewmodal.release252.intro"),
    highlights: [],
    story: [
      {
        id: "otomeHearth",
        copyKey: "ui.modals.whatsnewmodal.release252.paragraphs.otomeHearth",
        media: [
          {
            url: "/releases/2.5.2/otome-home.jpg",
            altKey: "ui.modals.whatsnewmodal.release252.media.otomeHearth",
          },
        ],
      },
      {
        id: "otomeStory",
        copyKey: "ui.modals.whatsnewmodal.release252.paragraphs.otomeStory",
        media: [
          {
            url: "/releases/2.5.2/otome-reader.jpg",
            altKey: "ui.modals.whatsnewmodal.release252.media.otomeStory",
          },
          {
            url: "/releases/2.5.2/otome-reader.mp4",
            altKey: "ui.modals.whatsnewmodal.release252.media.otomeStory2",
            kind: "video",
          },
        ],
      },
      {
        id: "otomeDates",
        copyKey: "ui.modals.whatsnewmodal.release252.paragraphs.otomeDates",
        media: [
          {
            url: "/releases/2.5.2/otome-claw.jpg",
            altKey: "ui.modals.whatsnewmodal.release252.media.otomeDates",
          },
        ],
      },
      {
        id: "connections",
        copyKey: "ui.modals.whatsnewmodal.release252.paragraphs.connections",
        media: [
          {
            url: "/releases/2.5.2/connections-add.mp4",
            altKey: "ui.modals.whatsnewmodal.release252.media.connections",
            kind: "video",
          },
          {
            url: "/releases/2.5.2/connections-account.jpg",
            altKey: "ui.modals.whatsnewmodal.release252.media.connections2",
          },
        ],
      },
      {
        id: "connectionsPicker",
        copyKey: "ui.modals.whatsnewmodal.release252.paragraphs.connectionsPicker",
        media: [
          {
            url: "/releases/2.5.2/connections-model-picker.jpg",
            altKey: "ui.modals.whatsnewmodal.release252.media.connectionsPicker",
          },
        ],
      },
      {
        id: "saucelings",
        copyKey: "ui.modals.whatsnewmodal.release252.paragraphs.saucelings",
        media: [
          {
            url: "/releases/2.5.2/saucelings-nook.jpg",
            altKey: "ui.modals.whatsnewmodal.release252.media.saucelings",
          },
        ],
      },
      {
        id: "saucelingsCare",
        copyKey: "ui.modals.whatsnewmodal.release252.paragraphs.saucelingsCare",
        media: [
          {
            url: "/releases/2.5.2/saucelings-care.mp4",
            altKey: "ui.modals.whatsnewmodal.release252.media.saucelingsCare",
            kind: "video",
          },
        ],
      },
      {
        id: "storyWriter",
        copyKey: "ui.modals.whatsnewmodal.release252.paragraphs.storyWriter",
        media: [
          {
            url: "/releases/2.5.2/story-writer.jpg",
            altKey: "ui.modals.whatsnewmodal.release252.media.storyWriter",
          },
        ],
      },
      {
        id: "agentOrganizer",
        copyKey: "ui.modals.whatsnewmodal.release252.paragraphs.agentOrganizer",
      },
      {
        id: "mari",
        copyKey: "ui.modals.whatsnewmodal.release252.paragraphs.mari",
      },
      {
        id: "signIn",
        copyKey: "ui.modals.whatsnewmodal.release252.paragraphs.signIn",
      },
      {
        id: "gachaForge",
        copyKey: "ui.modals.whatsnewmodal.release252.paragraphs.gachaForge",
      },
      {
        id: "memory",
        copyKey: "ui.modals.whatsnewmodal.release252.paragraphs.memory",
      },
      {
        id: "videoAndSound",
        copyKey: "ui.modals.whatsnewmodal.release252.paragraphs.videoAndSound",
      },
      {
        id: "avatars3d",
        copyKey: "ui.modals.whatsnewmodal.release252.paragraphs.avatars3d",
      },
      {
        id: "smallerThings",
        copyKey: "ui.modals.whatsnewmodal.release252.paragraphs.smallerThings",
      },
      {
        id: "headsUp",
        copyKey: "ui.modals.whatsnewmodal.release252.paragraphs.headsUp",
      },
      {
        id: "thanks",
        copyKey: "ui.modals.whatsnewmodal.release252.paragraphs.thanks",
      },
    ],
    outro: localizedCopy("ui.modals.whatsnewmodal.release252.outro"),
  },
  "2.5.1": {
    headline: localizedCopy("ui.modals.whatsnewmodal.release251.headline"),
    intro: localizedCopy("ui.modals.whatsnewmodal.release251.intro"),
    highlights: [],
    story: [
      {
        id: "avatars2d",
        copyKey: "ui.modals.whatsnewmodal.release251.paragraphs.avatars2d",
        media: [
          {
            url: "/releases/2.5.1/avatar-2d.mp4",
            altKey: "ui.modals.whatsnewmodal.release251.media.avatars2d",
            kind: "video",
          },
          {
            url: "/releases/2.5.1/avatar-mesh.mp4",
            altKey: "ui.modals.whatsnewmodal.release251.media.avatarsMesh",
            kind: "video",
          },
        ],
      },
      {
        id: "avatars2dSetup",
        copyKey: "ui.modals.whatsnewmodal.release251.paragraphs.avatars2dSetup",
        media: [
          {
            url: "/releases/2.5.1/avatar-2d-setup.jpg",
            altKey: "ui.modals.whatsnewmodal.release251.media.avatars2dSetup",
          },
        ],
      },
      {
        id: "avatars3d",
        copyKey: "ui.modals.whatsnewmodal.release251.paragraphs.avatars3d",
        media: [
          {
            url: "/releases/2.5.1/avatar-3d.mp4",
            altKey: "ui.modals.whatsnewmodal.release251.media.avatars3d",
            kind: "video",
          },
        ],
      },
      {
        id: "avatars3dSetup",
        copyKey: "ui.modals.whatsnewmodal.release251.paragraphs.avatars3dSetup",
      },
      {
        id: "video",
        copyKey: "ui.modals.whatsnewmodal.release251.paragraphs.video",
        media: [
          {
            url: "/releases/2.5.1/video-message.jpg",
            altKey: "ui.modals.whatsnewmodal.release251.media.video",
          },
        ],
      },
      {
        id: "search",
        copyKey: "ui.modals.whatsnewmodal.release251.paragraphs.search",
        media: [
          {
            url: "/releases/2.5.1/search.mp4",
            altKey: "ui.modals.whatsnewmodal.release251.media.search",
            kind: "video",
          },
        ],
      },
      {
        id: "mari",
        copyKey: "ui.modals.whatsnewmodal.release251.paragraphs.mari",
        media: [
          {
            url: "/releases/2.5.1/professor-mari.mp4",
            altKey: "ui.modals.whatsnewmodal.release251.media.mari",
            kind: "video",
          },
        ],
      },
      {
        id: "mariMore",
        copyKey: "ui.modals.whatsnewmodal.release251.paragraphs.mariMore",
      },
      {
        id: "onboarding",
        copyKey: "ui.modals.whatsnewmodal.release251.paragraphs.onboarding",
        media: [
          {
            url: "/releases/2.5.1/onboarding.jpg",
            altKey: "ui.modals.whatsnewmodal.release251.media.onboarding",
          },
        ],
      },
      {
        id: "onboardingPlayers",
        copyKey: "ui.modals.whatsnewmodal.release251.paragraphs.onboardingPlayers",
      },
      {
        id: "stateEditor",
        copyKey: "ui.modals.whatsnewmodal.release251.paragraphs.stateEditor",
        media: [
          {
            url: "/releases/2.5.1/state-editor.jpg",
            altKey: "ui.modals.whatsnewmodal.release251.media.stateEditor",
          },
        ],
      },
      {
        id: "memory",
        copyKey: "ui.modals.whatsnewmodal.release251.paragraphs.memory",
        media: [
          {
            url: "/releases/2.5.1/recollections.jpg",
            altKey: "ui.modals.whatsnewmodal.release251.media.memory",
          },
        ],
      },
      {
        id: "memoryMore",
        copyKey: "ui.modals.whatsnewmodal.release251.paragraphs.memoryMore",
      },
      {
        id: "connections",
        copyKey: "ui.modals.whatsnewmodal.release251.paragraphs.connections",
      },
      {
        id: "smallerImprovements",
        copyKey: "ui.modals.whatsnewmodal.release251.paragraphs.smallerImprovements",
      },
      {
        id: "thanks",
        copyKey: "ui.modals.whatsnewmodal.release251.paragraphs.thanks",
      },
    ],
    outro: localizedCopy("ui.modals.whatsnewmodal.release251.outro"),
  },
  "2.5.0": {
    headline: localizedCopy("ui.modals.whatsnewmodal.release250.headline"),
    intro: localizedCopy("ui.modals.whatsnewmodal.release250.intro"),
    highlights: [],
    story: [
      {
        id: "chat-window",
        copyKey: "ui.modals.whatsnewmodal.release250.paragraphs.chatWindow",
        media: [
          {
            url: "/releases/2.5.0/chat-ui.mp4",
            altKey: "ui.modals.whatsnewmodal.release250.media.chatWindow",
            kind: "video",
          },
        ],
      },
      {
        id: "chat-layouts",
        copyKey: "ui.modals.whatsnewmodal.release250.paragraphs.chatLayouts",
      },
      {
        id: "chat-phones",
        copyKey: "ui.modals.whatsnewmodal.release250.paragraphs.chatPhones",
        media: [
          {
            url: "/releases/2.5.0/chat-ui-phone.jpg",
            altKey: "ui.modals.whatsnewmodal.release250.media.chatPhone",
          },
        ],
      },
      {
        id: "widget-styles",
        copyKey: "ui.modals.whatsnewmodal.release250.paragraphs.widgetStyles",
        media: [
          {
            url: "/releases/2.5.0/chat-ui-dottore.jpg",
            altKey: "ui.modals.whatsnewmodal.release250.media.widgetStyleDottore",
          },
          {
            url: "/releases/2.5.0/chat-ui-mari.jpg",
            altKey: "ui.modals.whatsnewmodal.release250.media.widgetStyleMari",
          },
        ],
      },
      {
        id: "widget-customizing",
        copyKey: "ui.modals.whatsnewmodal.release250.paragraphs.widgetCustomizing",
      },
      {
        id: "gacha-forge",
        copyKey: "ui.modals.whatsnewmodal.release250.paragraphs.gachaForge",
        media: [
          {
            url: "/releases/2.5.0/gacha-forge.jpg",
            altKey: "ui.modals.whatsnewmodal.release250.media.gachaForgeBanner",
          },
          {
            url: "/releases/2.5.0/gacha-forge.mp4",
            altKey: "ui.modals.whatsnewmodal.release250.media.gachaForgePull",
            kind: "video",
          },
        ],
      },
      {
        id: "quartermaster",
        copyKey: "ui.modals.whatsnewmodal.release250.paragraphs.quartermaster",
        media: [
          {
            url: "/releases/2.5.0/quartermaster.jpg",
            altKey: "ui.modals.whatsnewmodal.release250.media.quartermaster",
          },
        ],
      },
      {
        id: "relationship-tracker",
        copyKey: "ui.modals.whatsnewmodal.release250.paragraphs.relationshipTracker",
        media: [
          {
            url: "/releases/2.5.0/relationship-tracker.jpg",
            altKey: "ui.modals.whatsnewmodal.release250.media.relationshipTracker",
          },
        ],
      },
      {
        id: "agents-setup",
        copyKey: "ui.modals.whatsnewmodal.release250.paragraphs.agentsSetup",
      },
      {
        id: "decision-models",
        copyKey: "ui.modals.whatsnewmodal.release250.paragraphs.decisionModels",
      },
      {
        id: "decision-setup",
        copyKey: "ui.modals.whatsnewmodal.release250.paragraphs.decisionSetup",
        media: [
          {
            url: "/releases/2.5.0/decision-models.jpg",
            altKey: "ui.modals.whatsnewmodal.release250.media.decisionModels",
          },
        ],
      },
      {
        id: "open-jev",
        copyKey: "ui.modals.whatsnewmodal.release250.paragraphs.openJev",
      },
      {
        id: "advanced-memory",
        copyKey: "ui.modals.whatsnewmodal.release250.paragraphs.advancedMemory",
        media: [
          {
            url: "/releases/2.5.0/advanced-memory.jpg",
            altKey: "ui.modals.whatsnewmodal.release250.media.advancedMemory",
          },
        ],
      },
      {
        id: "advanced-memory-setup",
        copyKey: "ui.modals.whatsnewmodal.release250.paragraphs.advancedMemorySetup",
      },
      {
        id: "bookmarks",
        copyKey: "ui.modals.whatsnewmodal.release250.paragraphs.bookmarks",
      },
      {
        id: "smaller-improvements",
        copyKey: "ui.modals.whatsnewmodal.release250.paragraphs.smallerImprovements",
      },
      {
        id: "thanks",
        copyKey: "ui.modals.whatsnewmodal.release250.paragraphs.thanks",
      },
    ],
    outro: localizedCopy("ui.modals.whatsnewmodal.release250.outro"),
  },
  "2.4.6": {
    headline: localizedCopy("ui.modals.whatsnewmodal.release246.headline"),
    intro: localizedCopy("ui.modals.whatsnewmodal.release246.intro"),
    highlights: [],
    story: [
      {
        id: "advanced-memory",
        copyKey: "ui.modals.whatsnewmodal.release246.paragraphs.advancedMemory",
        media: [
          {
            url: "/releases/2.4.6/mari-memory-wheel.mp4",
            altKey: "ui.modals.whatsnewmodal.release246.media.memoryWheel",
            kind: "video",
          },
        ],
      },
      {
        id: "advanced-memory-setup",
        copyKey: "ui.modals.whatsnewmodal.release246.paragraphs.advancedMemorySetup",
        media: [
          {
            url: "/releases/2.4.6/advanced-memory.jpeg",
            altKey: "ui.modals.whatsnewmodal.release246.media.advancedMemory",
          },
        ],
      },
      {
        id: "roleplay-commands",
        copyKey: "ui.modals.whatsnewmodal.release246.paragraphs.roleplayCommands",
        media: [
          {
            url: "/releases/2.4.6/roleplay-commands.jpeg",
            altKey: "ui.modals.whatsnewmodal.release246.media.roleplayCommands",
          },
        ],
      },
      {
        id: "interrupt",
        copyKey: "ui.modals.whatsnewmodal.release246.paragraphs.interrupt",
      },
      {
        id: "visual-novel",
        copyKey: "ui.modals.whatsnewmodal.release246.paragraphs.visualNovel",
        media: [
          {
            url: "/releases/2.4.6/roleplay-vn.mp4",
            altKey: "ui.modals.whatsnewmodal.release246.media.visualNovelSetup",
            kind: "video",
          },
          {
            url: "/releases/2.4.6/roleplay-vn.jpeg",
            altKey: "ui.modals.whatsnewmodal.release246.media.visualNovel",
          },
        ],
      },
      {
        id: "character-library",
        copyKey: "ui.modals.whatsnewmodal.release246.paragraphs.characterLibrary",
        media: [
          {
            url: "/releases/2.4.6/character-library.png",
            altKey: "ui.modals.whatsnewmodal.release246.media.characterLibrary",
          },
        ],
      },
      {
        id: "scrollable-editors",
        copyKey: "ui.modals.whatsnewmodal.release246.paragraphs.scrollableEditors",
        media: [
          {
            url: "/releases/2.4.6/scrollable-editors.mp4",
            altKey: "ui.modals.whatsnewmodal.release246.media.scrollableEditors",
            kind: "video",
          },
        ],
      },
      {
        id: "conversation",
        copyKey: "ui.modals.whatsnewmodal.release246.paragraphs.conversation",
      },
      {
        id: "game",
        copyKey: "ui.modals.whatsnewmodal.release246.paragraphs.game",
      },
      {
        id: "slurp",
        copyKey: "ui.modals.whatsnewmodal.release246.paragraphs.slurp",
        media: [
          {
            url: "/releases/2.4.6/slurp.png",
            altKey: "ui.modals.whatsnewmodal.release246.media.slurp",
          },
        ],
      },
      {
        id: "smaller-improvements",
        copyKey: "ui.modals.whatsnewmodal.release246.paragraphs.smallerImprovements",
      },
      {
        id: "thanks",
        copyKey: "ui.modals.whatsnewmodal.release246.paragraphs.thanks",
      },
    ],
    outro: localizedCopy("ui.modals.whatsnewmodal.release246.outro"),
  },
  "2.4.4": {
    headline: localizedCopy("ui.modals.whatsnewmodal.release244.headline"),
    intro: localizedCopy("ui.modals.whatsnewmodal.release244.intro"),
    highlights: [],
    story: [
      {
        id: "help-overlay",
        copyKey: "ui.modals.whatsnewmodal.release244.paragraphs.helpOverlay",
        media: [
          {
            url: "https://i.imgur.com/YUFXyhq.mp4",
            altKey: "ui.modals.whatsnewmodal.release244.media.helpOverlay",
            kind: "video",
          },
        ],
      },
      {
        id: "memory-nag",
        copyKey: "ui.modals.whatsnewmodal.release244.paragraphs.memoryNag",
      },
      {
        id: "memory-nag-setup",
        copyKey: "ui.modals.whatsnewmodal.release244.paragraphs.memoryNagSetup",
        media: [
          {
            url: "https://i.imgur.com/uLIjEnU.png",
            altKey: "ui.modals.whatsnewmodal.release244.media.memoryNag",
          },
        ],
      },
      {
        id: "thinking-in-messages",
        copyKey: "ui.modals.whatsnewmodal.release244.paragraphs.thinkingInMessages",
        media: [
          {
            url: "https://i.imgur.com/OzRFKHp.png",
            altKey: "ui.modals.whatsnewmodal.release244.media.thinkingInMessages",
          },
        ],
      },
      {
        id: "ui-ux",
        copyKey: "ui.modals.whatsnewmodal.release244.paragraphs.uiUx",
      },
      {
        id: "agent-library",
        copyKey: "ui.modals.whatsnewmodal.release244.paragraphs.agentLibrary",
      },
      {
        id: "game-mode",
        copyKey: "ui.modals.whatsnewmodal.release244.paragraphs.gameMode",
      },
      {
        id: "preview-agents",
        copyKey: "ui.modals.whatsnewmodal.release244.paragraphs.previewAgents",
      },
      {
        id: "additional-improvements",
        copyKey: "ui.modals.whatsnewmodal.release244.paragraphs.additionalImprovements",
      },
      {
        id: "thanks",
        copyKey: "ui.modals.whatsnewmodal.release244.paragraphs.thanks",
      },
    ],
    outro: localizedCopy("ui.modals.whatsnewmodal.release244.outro"),
  },
  "2.4.3": {
    headline: localizedCopy("ui.modals.whatsnewmodal.release243.headline"),
    intro: localizedCopy("ui.modals.whatsnewmodal.release243.intro"),
    highlights: [],
    story: [
      {
        id: "inventory-tracker",
        copyKey: "ui.modals.whatsnewmodal.release243.paragraphs.inventoryTracker",
        media: [
          {
            url: "https://i.imgur.com/EhkASR2.png",
            altKey: "ui.modals.whatsnewmodal.release243.media.inventoryTrackerCatalog",
          },
          {
            url: "https://i.imgur.com/AmhEOED.png",
            altKey: "ui.modals.whatsnewmodal.release243.media.inventoryTrackerPanel",
          },
        ],
      },
      {
        id: "full-changelog",
        copyKey: "ui.modals.whatsnewmodal.release243.paragraphs.fullChangelog",
      },
      {
        id: "release-link",
        copyKey: "ui.modals.whatsnewmodal.release243.paragraphs.releaseLink",
        linkUrl: "https://github.com/Pasta-Devs/Marinara-Engine/releases/tag/v2.4.3",
      },
    ],
    outro: localizedCopy("ui.modals.whatsnewmodal.release243.outro"),
  },
  "2.4.2": {
    headline: localizedCopy("ui.modals.whatsnewmodal.release242.headline"),
    intro: localizedCopy("ui.modals.whatsnewmodal.release242.intro"),
    highlights: [],
    story: [
      {
        id: "home-widgets",
        copyKey: "ui.modals.whatsnewmodal.release242.paragraphs.homeWidgets",
        media: [
          {
            url: "/releases/2.4.2/home-widgets.mp4",
            altKey: "ui.modals.whatsnewmodal.release242.media.homeWidgets",
            kind: "video",
          },
          {
            url: "/releases/2.4.2/home-widgets-custom.mp4",
            altKey: "ui.modals.whatsnewmodal.release242.media.homeWidgetsCustom",
            kind: "video",
          },
        ],
      },
      {
        id: "home-navigator",
        copyKey: "ui.modals.whatsnewmodal.release242.paragraphs.homeNavigator",
        media: [
          {
            url: "/releases/2.4.2/home-navigator.mp4",
            altKey: "ui.modals.whatsnewmodal.release242.media.homeNavigator",
            kind: "video",
          },
        ],
      },
      {
        id: "handle-with-care",
        copyKey: "ui.modals.whatsnewmodal.release242.paragraphs.handleWithCare",
      },
      {
        id: "professor-mari-memories",
        copyKey: "ui.modals.whatsnewmodal.release242.paragraphs.professorMariMemories",
        media: [
          {
            url: "/releases/2.4.2/professor-mari-memories.png",
            altKey: "ui.modals.whatsnewmodal.release242.media.professorMariMemories",
          },
        ],
      },
      {
        id: "noodle-agent",
        copyKey: "ui.modals.whatsnewmodal.release242.paragraphs.noodleAgent",
        media: [
          {
            url: "/releases/2.4.2/noodle-agent.png",
            altKey: "ui.modals.whatsnewmodal.release242.media.noodleAgent",
          },
        ],
      },
      {
        id: "character-downloads",
        copyKey: "ui.modals.whatsnewmodal.release242.paragraphs.characterDownloads",
        media: [
          {
            url: "/releases/2.4.2/character-downloads.png",
            altKey: "ui.modals.whatsnewmodal.release242.media.characterDownloads",
          },
        ],
      },
      {
        id: "full-changelog",
        copyKey: "ui.modals.whatsnewmodal.release242.paragraphs.fullChangelog",
      },
      {
        id: "release-link",
        copyKey: "ui.modals.whatsnewmodal.release242.paragraphs.releaseLink",
        linkUrl: "https://github.com/Pasta-Devs/Marinara-Engine/releases/tag/v2.4.2",
      },
    ],
    outro: localizedCopy("ui.modals.whatsnewmodal.release242.outro"),
  },
  "2.4.1": {
    headline: localizedCopy("ui.modals.whatsnewmodal.release241.headline"),
    intro: localizedCopy("ui.modals.whatsnewmodal.release241.intro"),
    highlights: [],
  },
  "2.4.0": {
    headline: localizedCopy("ui.modals.whatsnewmodal.release240.headline"),
    highlights: [],
    story: [
      {
        id: "extensions",
        copyKey: "ui.modals.whatsnewmodal.release240.paragraphs.extensions",
      },
      {
        id: "personas",
        copyKey: "ui.modals.whatsnewmodal.release240.paragraphs.personas",
        media: [
          {
            url: "https://i.imgur.com/K4Z9rSA.png",
            altKey: "ui.modals.whatsnewmodal.release240.media.personasIcon",
          },
        ],
      },
      {
        id: "direct-editing",
        copyKey: "ui.modals.whatsnewmodal.release240.paragraphs.directEditing",
        media: [
          {
            url: "https://i.imgur.com/HI1lGvM.gif",
            altKey: "ui.modals.whatsnewmodal.release240.media.directEditingFirst",
          },
          {
            url: "https://i.imgur.com/FHh9LNz.gif",
            altKey: "ui.modals.whatsnewmodal.release240.media.directEditingSecond",
          },
        ],
      },
      {
        id: "drag-and-drop",
        copyKey: "ui.modals.whatsnewmodal.release240.paragraphs.dragAndDrop",
        media: [
          {
            url: "https://i.imgur.com/xnFqaJO.gif",
            altKey: "ui.modals.whatsnewmodal.release240.media.dragAndDrop",
          },
        ],
      },
      {
        id: "custom-parameters",
        copyKey: "ui.modals.whatsnewmodal.release240.paragraphs.customParameters",
        media: [
          {
            url: "https://i.imgur.com/NxRyymz.png",
            altKey: "ui.modals.whatsnewmodal.release240.media.customParameters",
          },
        ],
      },
      {
        id: "bulk-lorebooks",
        copyKey: "ui.modals.whatsnewmodal.release240.paragraphs.bulkLorebooks",
        media: [
          {
            url: "https://i.imgur.com/FkWaDdZ.gif",
            altKey: "ui.modals.whatsnewmodal.release240.media.bulkLorebooks",
          },
        ],
      },
      {
        id: "agent-intro",
        copyKey: "ui.modals.whatsnewmodal.release240.paragraphs.agentIntro",
      },
      {
        id: "world-maps",
        copyKey: "ui.modals.whatsnewmodal.release240.paragraphs.worldMaps",
        media: [
          {
            url: "https://i.imgur.com/Q7IGDN0.png",
            altKey: "ui.modals.whatsnewmodal.release240.media.worldMapsFirst",
          },
          {
            url: "https://i.imgur.com/a0N8bKP.png",
            altKey: "ui.modals.whatsnewmodal.release240.media.worldMapsSecond",
          },
        ],
      },
      {
        id: "storyboard",
        copyKey: "ui.modals.whatsnewmodal.release240.paragraphs.storyboard",
        media: [
          {
            url: "https://i.imgur.com/TFQddVx.png",
            altKey: "ui.modals.whatsnewmodal.release240.media.storyboardFirst",
          },
          {
            url: "https://i.imgur.com/zcqJuI2.jpeg",
            altKey: "ui.modals.whatsnewmodal.release240.media.storyboardSecond",
          },
        ],
      },
      {
        id: "long-term-memory",
        copyKey: "ui.modals.whatsnewmodal.release240.paragraphs.longTermMemory",
        media: [
          {
            url: "https://i.imgur.com/wVFQNbC.png",
            altKey: "ui.modals.whatsnewmodal.release240.media.longTermMemoryFirst",
          },
          {
            url: "https://i.imgur.com/3ymbbOm.png",
            altKey: "ui.modals.whatsnewmodal.release240.media.longTermMemorySecond",
          },
        ],
      },
      {
        id: "download-agents",
        copyKey: "ui.modals.whatsnewmodal.release240.paragraphs.downloadAgents",
      },
      {
        id: "fixes-and-qol",
        copyKey: "ui.modals.whatsnewmodal.release240.paragraphs.fixesAndQol",
      },
      {
        id: "thanks",
        copyKey: "ui.modals.whatsnewmodal.release240.paragraphs.thanks",
      },
    ],
  },
  "2.3.5": {
    headline: "More control, polished down to the card.",
    intro:
      "Professor Mari here! This release adds custom quick replies, richer translation controls, Atlas image and video generation, interface localization, stronger update and extension protections, and a substantial collection of chat, card, launcher, image, and settings fixes. Character and Persona cards also keep their creator and version neatly beside the name, even when space is tight.",
    highlights: [],
  },
  "2.3.4": {
    headline: "A safer engine with finer control.",
    intro:
      "Professor Mari here! I removed Extensions, sealed their unsafe code path, and arranged for every old record to be cleared automatically. I also added new prompt macros, character-specific Hide From AI controls, and Grouped or Individual response handling for multi-character Conversations, then corrected a generous stack of smaller regressions. Every good experiment deserves a clean bench.",
    highlights: [],
  },
  "2.3.3": {
    headline: "We fixed the most glaring issues.",
    intro:
      "We’re sorry for the inconvenience caused by the last update. This release fixes the most disruptive Hierarchical Maps, Game message sending, Character library, and Accent Pulse problems, along with several smaller regressions.",
    highlights: [],
  },
  "2.3.2": {
    headline: "A quick patch with bug fixes!",
    highlights: [],
  },
  "2.3.1": {
    headline: "A quick patch with bug fixes!",
    highlights: [],
  },
  "2.3.0": {
    headline: "Choose the Agents you want.",
    intro:
      "We reworked how Agents work! You can now browse and install only the Agents you would like to use, then uninstall any you no longer want. Fresh installs start with no Agents, so be sure to head to Agents → Download Agents to get them!",
    highlights: [
      {
        id: "hierarchical-maps",
        label: "New Agent",
        title: "Hierarchical Maps",
        description:
          "Adds persistent hierarchical locations, spatial context, map authoring, and movement to Roleplay and Game modes.",
        icon: MapPinned,
      },
      {
        id: "tactical-combat",
        label: "New Feature",
        title: "Tactical Combat Mode in Games",
        description:
          "Completely new way to handle battles in game mode, inspired by the Fire Emblem series, with a grid, movements, terrain and forecasts.",
        icon: Swords,
        media: [
          {
            url: "https://i.imgur.com/tMhfbej.jpeg",
            alt: "Tactical Combat Mode battlefield with a terrain grid, units, and battle controls",
          },
        ],
      },
    ],
  },
};

const FALLBACK_ANNOUNCEMENT: ReleaseAnnouncement = {
  headline: "Marinara Engine has been updated.",
  intro: "Marinara Engine has been updated! Read the release notes for everything included in this version.",
  highlights: [],
};

function rememberAnnouncementWasShown() {
  try {
    window.localStorage.setItem(WHATS_NEW_SEEN_VERSION_KEY, APP_VERSION);
  } catch {
    // Storage may be unavailable in private or restricted browser contexts.
  }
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
  try {
    return window.localStorage.getItem(WHATS_NEW_SEEN_VERSION_KEY) === APP_VERSION;
  } catch {
    return false;
  }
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
  const announcement = RELEASE_ANNOUNCEMENTS[APP_VERSION] ?? FALLBACK_ANNOUNCEMENT;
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
                            src={media.url}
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
