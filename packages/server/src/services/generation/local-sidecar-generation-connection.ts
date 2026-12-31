import { LOCAL_SIDECAR_CONNECTION_ID } from "@marinara-engine/shared";

import { LOCAL_SIDECAR_MODEL } from "../llm/local-sidecar.js";
import { localModels } from "../sidecar/local-models.js";

export type LocalSidecarGenerationConnection = {
  id: typeof LOCAL_SIDECAR_CONNECTION_ID;
  name: string;
  provider: "local_sidecar";
  baseUrl: string;
  apiKey: string;
  apiKeyEncrypted: string;
  model: string;
  imagePath: null;
  maxContext: number;
  isDefault: "false";
  fallbackForMain: "false";
  useForRandom: "false";
  enableCaching: "false";
  anthropicExtendedCacheTtl: "false";
  cachingAtDepth: number;
  defaultForAgents: "false";
  fallbackForAgents: "false";
  embeddingModel: string;
  embeddingBaseUrl: string;
  embeddingConnectionId: null;
  imageReferenceConnectionId: null;
  openrouterProvider: null;
  imageGenerationSource: null;
  comfyuiWorkflow: null;
  imageService: null;
  imageEndpointId: null;
  imageGenerationQuality: "auto";
  defaultParameters: null;
  promptPresetId: null;
  maxTokensOverride: null;
  maxParallelJobs: number;
  treatAsLocalEndpoint: "true";
  claudeFastMode: "false";
  folderId: null;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
};

export function createLocalSidecarGenerationConnection(): LocalSidecarGenerationConnection {
  const config = localModels.chat.getConfig();
  return {
    id: LOCAL_SIDECAR_CONNECTION_ID,
    name: "Built-in model",
    provider: "local_sidecar",
    baseUrl: "local-sidecar://runtime",
    apiKey: "",
    apiKeyEncrypted: "",
    model: LOCAL_SIDECAR_MODEL,
    imagePath: null,
    maxContext: config.contextSize,
    isDefault: "false",
    fallbackForMain: "false",
    useForRandom: "false",
    enableCaching: "false",
    anthropicExtendedCacheTtl: "false",
    cachingAtDepth: 5,
    defaultForAgents: "false",
    fallbackForAgents: "false",
    embeddingModel: "",
    embeddingBaseUrl: "",
    embeddingConnectionId: null,
    imageReferenceConnectionId: null,
    openrouterProvider: null,
    imageGenerationSource: null,
    comfyuiWorkflow: null,
    imageService: null,
    imageEndpointId: null,
    imageGenerationQuality: "auto",
    defaultParameters: null,
    promptPresetId: null,
    maxTokensOverride: null,
    maxParallelJobs: localModels.chatServer.getEffectiveParallelJobs(),
    treatAsLocalEndpoint: "true",
    claudeFastMode: "false",
    folderId: null,
    sortOrder: 0,
    createdAt: "local-sidecar",
    updatedAt: "local-sidecar",
  };
}
