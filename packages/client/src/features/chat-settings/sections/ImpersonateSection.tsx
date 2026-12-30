import { ArrowRight, Drama } from "lucide-react";
import { useTranslation as useUiTranslation } from "react-i18next";
import { HelpTooltip } from "../../../components/ui/HelpTooltip";
import { ConnectionSelect } from "../../../components/connections/ConnectionSelect";
import { SettingsSwitch } from "../../../components/panels/settings/SettingControls";
import { AgentSettingsSegmentedControl } from "../../../components/chat/AgentSettingsControls";
import { useFeatureModels, useSetFeatureModels } from "../../../hooks/use-connection-accounts";
import { QUICK_REPLIES_SETTINGS_CONTROL_ID, useUIStore, type ImpersonateResult } from "../../../stores/ui.store";
import { Select } from "../../../components/ui/Select";
import { ChatSettingsSection } from "../ChatSettingsSection";
import { ImpersonatePromptTemplateField } from "./ImpersonatePromptTemplateField";
import { describedSelectOptions } from "../../../lib/select-options";

interface ImpersonateSectionProps {
  presets: Array<{ id: string; name: string; description?: string }>;
}

export function ImpersonateSection({ presets }: ImpersonateSectionProps) {
  const { t: localizeUi } = useUiTranslation();
  const cyoaChoices = useUIStore((state) => state.impersonateCyoaChoices);
  const setCyoaChoices = useUIStore((state) => state.setImpersonateCyoaChoices);
  const presetId = useUIStore((state) => state.impersonatePresetId);
  const setPresetId = useUIStore((state) => state.setImpersonatePresetId);
  const { data: featureModels } = useFeatureModels();
  const setFeatureModels = useSetFeatureModels();
  const connectionId = featureModels?.impersonateConnectionId ?? null;
  const setConnectionId = (id: string | null) => {
    setFeatureModels.mutate({ impersonateConnectionId: id });
  };
  const blockAgents = useUIStore((state) => state.impersonateBlockAgents);
  const setBlockAgents = useUIStore((state) => state.setImpersonateBlockAgents);
  const publicFaces = useUIStore((state) => state.impersonatePublicFaces);
  const setPublicFaces = useUIStore((state) => state.setImpersonatePublicFaces);
  const impersonateResult = useUIStore((state) => state.impersonateResult);
  const setImpersonateResult = useUIStore((state) => state.setImpersonateResult);
  const openRightPanel = useUIStore((state) => state.openRightPanel);
  const setSettingsTargetControlId = useUIStore((state) => state.setSettingsTargetControlId);

  const handleOpenQuickReplySettings = () => {
    setSettingsTargetControlId(QUICK_REPLIES_SETTINGS_CONTROL_ID);
    openRightPanel("settings");
  };

  return (
    <ChatSettingsSection
      id="impersonate"
      label={localizeUi("settings.quickReplies.impersonate.label")}
      icon={<Drama size="0.875rem" />}
      help={localizeUi("ui.chatSettings.impersonatesection.globalSettingsAppliedToEveryImpersonateGenerationAcrossAll")}
      contentClassName="pt-1.5"
    >
      <div className="space-y-2.5">
        <div id="impersonate-result" className="space-y-1.5">
          <div className="flex items-center gap-1.5">
            <span className="text-[0.6875rem] font-semibold">
              {localizeUi("ui.chatSettings.impersonatesection.resultGoesTo")}
            </span>
            <HelpTooltip text={localizeUi("ui.chatSettings.impersonatesection.resultGoesToHelp")} />
          </div>
          <AgentSettingsSegmentedControl<ImpersonateResult>
            value={impersonateResult}
            options={[
              { id: "post", label: localizeUi("ui.chatSettings.impersonatesection.resultPost") },
              { id: "draft", label: localizeUi("ui.chatSettings.impersonatesection.resultDraft") },
            ]}
            onChange={setImpersonateResult}
          />
          <p className="text-[0.625rem] leading-relaxed text-[var(--muted-foreground)]">
            {impersonateResult === "draft"
              ? localizeUi("ui.chatSettings.impersonatesection.resultDraftDescription")
              : localizeUi("ui.chatSettings.impersonatesection.resultPostDescription")}
          </p>
        </div>

        <div className="border-t border-[var(--border)]/60 pt-2.5">
          <ImpersonatePromptTemplateField />
        </div>

        <div className="border-t border-[var(--border)]/60 pt-2.5">
          <div className="grid gap-3 pb-2.5 @lg:grid-cols-2">
            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-1.5">
                <span className="text-[0.6875rem] font-semibold">{localizeUi("chat.toolbar.preset")}</span>
                <HelpTooltip
                  text={localizeUi(
                    "ui.chatSettings.impersonatesection.useASpecificPromptPresetForRoleplayImpersonateGenerations",
                  )}
                />
              </div>
              <Select
                label={localizeUi("chat.toolbar.preset")}
                value={presetId ?? ""}
                options={[
                  { value: "", label: localizeUi("ui.chatSettings.impersonatesection.useChatDefault") },
                  ...describedSelectOptions(presets),
                ]}
                onChange={(value) => setPresetId(value || null)}
                className="w-full rounded-lg bg-[var(--secondary)]/70 px-2.5 py-1.5 text-xs outline-none ring-1 ring-[var(--border)] transition-colors hover:bg-[var(--secondary)] focus:ring-2 focus:ring-[var(--ring)]"
              />
            </div>

            <label className="min-w-0 space-y-1">
              <div className="flex items-center gap-1.5">
                <span className="text-[0.6875rem] font-semibold">
                  {localizeUi("ui.chatSettings.connectionsection.connection")}
                </span>
                <HelpTooltip
                  text={localizeUi(
                    "ui.chatSettings.impersonatesection.useASpecificConnectionModelProviderForImpersonateGenerations",
                  )}
                />
              </div>
              <ConnectionSelect
                compact
                job={localizeUi("connections.picker.job.impersonate")}
                value={connectionId || null}
                onChange={setConnectionId}
                defaultLabel={localizeUi("ui.chatSettings.impersonatesection.useChatDefault")}
                extraOptions={[{ value: "random", label: localizeUi("ui.game.gamesurfacecomponent.random") }]}
              />
            </label>
          </div>

          <div className="grid gap-1 border-t border-[var(--border)]/60 py-2">
            <SettingsSwitch
              label={localizeUi("ui.chatSettings.impersonatesection.skipAgents")}
              help={localizeUi(
                "ui.chatSettings.impersonatesection.whenEnabledTheAgentPipelineTrackersLorebookRoutersEtc",
              )}
              description={localizeUi("ui.chatSettings.impersonatesection.suppressTrackersRoutersAndOtherAgentWork")}
              helpPosition="label"
              checked={blockAgents}
              onChange={setBlockAgents}
              labelPosition="start"
              className="justify-between rounded-md px-2 py-1.5 text-left"
              labelClassName="text-xs font-semibold"
            />

            <SettingsSwitch
              label={localizeUi("ui.chatSettings.impersonatesection.sendPublicFaces")}
              help={localizeUi("ui.chatSettings.impersonatesection.sendPublicFacesHelp")}
              description={localizeUi("ui.chatSettings.impersonatesection.sendPublicFacesDescription")}
              helpPosition="label"
              checked={publicFaces}
              onChange={setPublicFaces}
              labelPosition="start"
              className="justify-between rounded-md px-2 py-1.5 text-left"
              labelClassName="text-xs font-semibold"
            />

            <SettingsSwitch
              label={localizeUi("ui.chatSettings.impersonatesection.useCyoaAsDirection")}
              help={localizeUi("ui.chatSettings.impersonatesection.whenEnabledClickingACyoaOptionUsesItAs")}
              description={localizeUi("ui.chatSettings.impersonatesection.treatChoicesAsImpersonateGuidance")}
              helpPosition="label"
              checked={cyoaChoices}
              onChange={setCyoaChoices}
              labelPosition="start"
              className="justify-between rounded-md px-2 py-1.5 text-left"
              labelClassName="text-xs font-semibold"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)]/60 px-2 pt-2">
            <p className="min-w-0 flex-1 text-[0.65rem] leading-snug text-[var(--muted-foreground)]">
              {localizeUi("ui.chatSettings.impersonatesection.enableQuickSendInSettingsGeneralInputEditingQuick")}
            </p>
            <button
              type="button"
              onClick={handleOpenQuickReplySettings}
              className="inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-[0.65rem] font-medium text-[var(--primary)] transition-colors hover:bg-[var(--primary)]/10"
            >
              {localizeUi("ui.chatSettings.impersonatesection.openSettings")}
              <ArrowRight size="0.6875rem" />
            </button>
          </div>
        </div>
      </div>
    </ChatSettingsSection>
  );
}
