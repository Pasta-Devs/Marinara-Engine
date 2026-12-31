import { lazy, Suspense } from "react";
import { useUIStore } from "../../stores/ui.store";
import type { ServiceId } from "../modals/CreateConnectionModal";
import type { AddFor, ModelsFor } from "../../lib/add-connection";
import { JOB, type JobKey } from "../../lib/connection-jobs";
import {
  normalizeAvatarCrop,
  type LorebookCategory,
  type LorebookScope,
  type ScenePromptPreferences,
} from "@marinara-engine/shared";
import type { GameCheckpoint } from "@marinara-engine/shared";

const CreateCharacterModal = lazy(() =>
  import("../modals/CreateCharacterModal").then((module) => ({ default: module.CreateCharacterModal })),
);
const ImportCharacterModal = lazy(() =>
  import("../modals/ImportCharacterModal").then((module) => ({ default: module.ImportCharacterModal })),
);
const CreateLorebookModal = lazy(() =>
  import("../modals/CreateLorebookModal").then((module) => ({ default: module.CreateLorebookModal })),
);
const ImportLorebookModal = lazy(() =>
  import("../modals/ImportLorebookModal").then((module) => ({ default: module.ImportLorebookModal })),
);
const CreatePresetModal = lazy(() =>
  import("../modals/CreatePresetModal").then((module) => ({ default: module.CreatePresetModal })),
);
const ImportPresetModal = lazy(() =>
  import("../modals/ImportPresetModal").then((module) => ({ default: module.ImportPresetModal })),
);
const STBulkImportModal = lazy(() =>
  import("../modals/STBulkImportModal").then((module) => ({ default: module.STBulkImportModal })),
);
const ImportPersonaModal = lazy(() =>
  import("../modals/ImportPersonaModal").then((module) => ({ default: module.ImportPersonaModal })),
);
const JobPickerWindow = lazy(() =>
  import("../connections/ConnectionDefaults").then((module) => ({ default: module.JobPickerWindow })),
);
const CreateConnectionModal = lazy(() =>
  import("../modals/CreateConnectionModal").then((module) => ({ default: module.CreateConnectionModal })),
);
// The window waits for the Connection editor's code too, so its fields render with it rather than growing it under
// a tap a moment later (#10105, #10108). A failed preload never holds the window back.
const JobSettingsWindow = lazy(() =>
  import("../connections/DeviceDetail").then(async (module) => {
    await module.preloadConnectionEditor();
    return { default: module.JobSettingsWindow };
  }),
);
const DeviceDetailWindow = lazy(() =>
  import("../connections/DeviceDetail").then((module) => ({ default: module.DeviceDetailWindow })),
);
const ConnectionAccountEditor = lazy(() =>
  import("../connections/ConnectionAccountEditor").then((module) => ({ default: module.ConnectionAccountEditor })),
);
const ImportConnectionModal = lazy(() =>
  import("../modals/ImportConnectionModal").then((module) => ({ default: module.ImportConnectionModal })),
);
const CreatePersonaModal = lazy(() =>
  import("../modals/CreatePersonaModal").then((module) => ({ default: module.CreatePersonaModal })),
);
const CharacterCardUpdateModal = lazy(() =>
  import("../modals/CharacterCardUpdateModal").then((module) => ({ default: module.CharacterCardUpdateModal })),
);
const AgentWriteApprovalModal = lazy(() =>
  import("../modals/AgentWriteApprovalModal").then((module) => ({ default: module.AgentWriteApprovalModal })),
);
const DocsViewerModal = lazy(() =>
  import("../modals/DocsViewerModal").then((module) => ({ default: module.DocsViewerModal })),
);
const ReportProblemModal = lazy(() =>
  import("../modals/ReportProblemModal").then((module) => ({ default: module.ReportProblemModal })),
);
const FaqViewerModal = lazy(() =>
  import("../modals/FaqViewerModal").then((module) => ({ default: module.FaqViewerModal })),
);
const AboutMeViewerModal = lazy(() =>
  import("../modals/AboutMeViewerModal").then((module) => ({ default: module.AboutMeViewerModal })),
);
const ScenePromptPreferencesModal = lazy(() =>
  import("../modals/ScenePromptPreferencesModal").then((module) => ({
    default: module.ScenePromptPreferencesModal,
  })),
);
const ChoiceSelectionModal = lazy(() =>
  import("../presets/ChoiceSelectionModal").then((module) => ({ default: module.ChoiceSelectionModal })),
);
const KeyboardShortcutsModal = lazy(() =>
  import("../modals/KeyboardShortcutsModal").then((module) => ({ default: module.KeyboardShortcutsModal })),
);
const StartCharacterChatModal = lazy(() =>
  import("../modals/StartCharacterChatModal").then((module) => ({
    default: module.StartCharacterChatModal,
  })),
);
const GlobalSearchModal = lazy(() =>
  import("../modals/GlobalSearchModal").then((module) => ({ default: module.GlobalSearchModal })),
);
const ChatStatsModal = lazy(() =>
  import("../modals/ChatStatsModal").then((module) => ({ default: module.ChatStatsModal })),
);
const GameStateEditorModal = lazy(() =>
  import("../modals/GameStateEditorModal").then((module) => ({ default: module.GameStateEditorModal })),
);
const TrackerBackfillModal = lazy(() =>
  import("../modals/TrackerBackfillModal").then((module) => ({ default: module.TrackerBackfillModal })),
);
const ChatVariablesEditorModal = lazy(() =>
  import("../modals/ChatVariablesEditorModal").then((module) => ({ default: module.ChatVariablesEditorModal })),
);
const GameDataEditorModal = lazy(() =>
  import("../modals/GameDataEditorModal").then((module) => ({ default: module.GameDataEditorModal })),
);
const GameCheckpointsModal = lazy(() =>
  import("../modals/GameCheckpointsModal").then((module) => ({ default: module.GameCheckpointsModal })),
);
const ActivityOverviewModal = lazy(() =>
  import("../modals/ActivityOverviewModal").then((module) => ({ default: module.ActivityOverviewModal })),
);

export function ModalRenderer() {
  const modal = useUIStore((s) => s.modal);
  const closeModal = useUIStore((s) => s.closeModal);

  const type = modal?.type ?? null;
  if (!type) return null;

  let content: React.ReactNode;
  switch (type) {
    case "create-character":
      content = (
        <CreateCharacterModal
          open
          onClose={closeModal}
          defaultName={(modal?.props?.defaultName as string | undefined) ?? undefined}
          stepAside={modal?.props?.stepAside === true}
        />
      );
      break;
    case "import-character":
      content = <ImportCharacterModal open onClose={closeModal} />;
      break;
    case "create-lorebook":
      content = (
        <CreateLorebookModal
          open
          onClose={closeModal}
          defaultCategory={(modal?.props?.defaultCategory as LorebookCategory | undefined) ?? undefined}
          characterId={(modal?.props?.characterId as string | null | undefined) ?? null}
          personaId={(modal?.props?.personaId as string | null | undefined) ?? null}
          defaultScope={(modal?.props?.defaultScope as LorebookScope | null | undefined) ?? null}
          defaultName={(modal?.props?.defaultName as string | undefined) ?? undefined}
        />
      );
      break;
    case "import-lorebook":
      content = <ImportLorebookModal open onClose={closeModal} />;
      break;
    case "create-preset":
      content = (
        <CreatePresetModal
          open
          onClose={closeModal}
          defaultName={(modal?.props?.defaultName as string | undefined) ?? undefined}
          stepAside={modal?.props?.stepAside === true}
        />
      );
      break;
    case "import-preset":
      content = <ImportPresetModal open onClose={closeModal} />;
      break;
    case "import-persona":
      content = <ImportPersonaModal open onClose={closeModal} />;
      break;
    case "create-connection":
      content = (
        <CreateConnectionModal
          open
          onClose={closeModal}
          initialService={(modal?.props?.service ?? modal?.props?.provider) as ServiceId | undefined}
          modelsFor={modal?.props?.modelsFor as ModelsFor | undefined}
          forJob={modal?.props?.forJob as AddFor | undefined}
          initialBaseUrl={modal?.props?.baseUrl as string | undefined}
          initialName={modal?.props?.name as string | undefined}
        />
      );
      break;
    case "import-connection":
      content = <ImportConnectionModal open onClose={closeModal} />;
      break;
    case "job-settings":
      content = <JobSettingsWindow job={modal?.props?.job as "voice" | "stt"} onClose={closeModal} />;
      break;
    case "device-detail":
      content = <DeviceDetailWindow onClose={closeModal} />;
      break;
    case "job-picker":
      content = <JobPickerWindow job={JOB[modal?.props?.job as JobKey]} onClose={closeModal} />;
      break;
    case "connection-account":
      content = (
        <ConnectionAccountEditor
          accountId={(modal?.props?.accountId as string) ?? ""}
          replaceKey={modal?.props?.replaceKey === true}
          stepAside={modal?.props?.stepAside === true}
          onClose={closeModal}
        />
      );
      break;
    case "create-persona":
      content = (
        <CreatePersonaModal
          open
          onClose={closeModal}
          defaultName={(modal?.props?.defaultName as string | undefined) ?? undefined}
          stepAside={modal?.props?.stepAside === true}
        />
      );
      break;
    case "st-bulk-import":
      content = <STBulkImportModal open onClose={closeModal} />;
      break;
    case "character-card-update":
      content = <CharacterCardUpdateModal open onClose={closeModal} />;
      break;
    case "agent-write-approval":
      content = <AgentWriteApprovalModal open onClose={closeModal} />;
      break;
    case "keyboard-shortcuts":
      content = <KeyboardShortcutsModal open onClose={closeModal} />;
      break;
    case "docs-viewer":
      content = (
        <DocsViewerModal
          key={
            modal?.props?.packageId
              ? `package:${String(modal.props.packageId)}:${typeof modal.props.initialDoc === "string" ? modal.props.initialDoc : "overview"}`
              : "docs"
          }
          open
          onClose={closeModal}
          initialDoc={(modal?.props?.initialDoc as string | null) ?? null}
          initialHeading={(modal?.props?.initialHeading as string | null) ?? null}
          initialSearchTerm={(modal?.props?.initialSearchTerm as string) ?? ""}
          packageId={modal?.props?.packageId as string | undefined}
          packageName={modal?.props?.packageName as string | undefined}
        />
      );
      break;
    case "report-problem":
      content = <ReportProblemModal open onClose={closeModal} />;
      break;
    case "faq-viewer":
      content = (
        <FaqViewerModal
          open
          onClose={closeModal}
          initialItemId={(modal?.props?.initialItemId as string | null) ?? null}
        />
      );
      break;
    case "about-me-viewer":
      content = (
        <AboutMeViewerModal
          open
          onClose={closeModal}
          kind={(modal?.props?.kind as "character" | "persona") ?? "character"}
          id={(modal?.props?.id as string) ?? ""}
          anchorRect={
            (modal?.props?.anchorRect as {
              top: number;
              left: number;
              right: number;
              bottom: number;
              width: number;
              height: number;
            } | null) ?? null
          }
          avatarUrl={(modal?.props?.avatarUrl as string | null) ?? null}
          avatarCrop={normalizeAvatarCrop(modal?.props?.avatarCrop)}
          displayName={(modal?.props?.displayName as string | null) ?? null}
          nameColor={(modal?.props?.nameColor as string | null) ?? null}
          status={(modal?.props?.status as "online" | "idle" | "dnd" | "offline" | null) ?? null}
          activity={(modal?.props?.activity as string | null) ?? null}
        />
      );
      break;
    case "scene-prompt-preferences":
      content = (
        <ScenePromptPreferencesModal
          key={modal?.props?.chatId as string | undefined}
          open
          onClose={closeModal}
          initialPreferences={modal?.props?.initialPreferences as ScenePromptPreferences}
          chatId={modal?.props?.chatId as string | undefined}
          sourceLabel={(modal?.props?.sourceLabel as string | null) ?? null}
          onSubmit={modal?.props?.onSubmit as (preferences: ScenePromptPreferences) => void}
          onCancel={modal?.props?.onCancel as (() => void) | undefined}
        />
      );
      break;
    case "preset-choices":
      content = (
        <ChoiceSelectionModal
          open
          onClose={modal?.props?.onClose as () => void}
          chatId={modal?.props?.chatId as string}
          presetId={modal?.props?.presetId as string}
        />
      );
      break;
    case "start-character-chat":
      content = (
        <StartCharacterChatModal
          open
          onClose={closeModal}
          characterId={(modal?.props?.characterId as string) ?? ""}
          characterName={(modal?.props?.characterName as string) ?? ""}
        />
      );
      break;
    case "global-chat-search":
      content = (
        <GlobalSearchModal open onClose={closeModal} initialQuery={(modal?.props?.initialQuery as string) ?? ""} />
      );
      break;
    case "chat-stats":
      content = <ChatStatsModal open onClose={closeModal} chatId={(modal?.props?.chatId as string) ?? ""} />;
      break;
    case "game-state-editor":
      content = (
        <GameStateEditorModal
          open
          onClose={closeModal}
          chatId={(modal?.props?.chatId as string) ?? ""}
          initialSectionId={(modal?.props?.initialSectionId as string) ?? undefined}
        />
      );
      break;
    case "tracker-backfill":
      content = <TrackerBackfillModal open onClose={closeModal} chatId={(modal?.props?.chatId as string) ?? ""} />;
      break;
    case "chat-variables-editor":
      content = <ChatVariablesEditorModal open onClose={closeModal} chatId={(modal?.props?.chatId as string) ?? ""} />;
      break;
    case "game-data-editor":
      content = (
        <GameDataEditorModal
          open
          onClose={closeModal}
          chatId={(modal?.props?.chatId as string) ?? ""}
          initialSectionId={(modal?.props?.section as string | undefined) ?? undefined}
        />
      );
      break;
    case "game-checkpoints":
      content = (
        <GameCheckpointsModal
          open
          onClose={closeModal}
          chatId={(modal?.props?.chatId as string) ?? ""}
          highlight={modal?.props?.highlight as GameCheckpoint["triggerType"] | undefined}
        />
      );
      break;
    case "activity-overview":
      content = <ActivityOverviewModal open onClose={closeModal} />;
      break;
    default:
      content = null;
  }

  return <Suspense fallback={null}>{content}</Suspense>;
}
