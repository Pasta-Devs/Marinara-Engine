// Atlas Cloud image and video generation: the API URL, request bodies, prediction responses and the model lists.
import assert from "node:assert/strict";
import {
  atlasCloudImageModelTakesReference,
  buildAtlasCloudImageRequest,
  buildAtlasCloudUrl,
  buildAtlasCloudVideoRequest,
  parseAtlasCloudPrediction,
} from "../../../packages/server/src/services/media/atlas-cloud.js";
import { parseAtlasCloudModelSchema } from "../../../packages/server/src/services/media/atlas-cloud-video-schema.js";
import {
  ATLAS_CLOUD_IMAGE_MODELS,
  ATLAS_CLOUD_VIDEO_MODELS,
} from "../../../packages/shared/src/constants/model-lists.js";

assert.equal(
  buildAtlasCloudUrl("https://api.atlascloud.ai/v1/", "generateImage"),
  "https://api.atlascloud.ai/api/v1/model/generateImage",
);
assert.equal(
  buildAtlasCloudUrl("https://api.atlascloud.ai/api/v1/model", "prediction/prediction-123"),
  "https://api.atlascloud.ai/api/v1/model/prediction/prediction-123",
);
assert.deepEqual(
  buildAtlasCloudImageRequest({
    model: "google/nano-banana/text-to-image",
    prompt: "marinara laboratory",
    width: 1600,
    height: 900,
  }),
  {
    model: "google/nano-banana/text-to-image",
    prompt: "marinara laboratory",
    aspect_ratio: "16:9",
  },
);
assert.deepEqual(
  buildAtlasCloudImageRequest({
    model: "google/nano-banana-2.1/text-to-image",
    prompt: "marinara laboratory",
    width: 2048,
    height: 1152,
  }),
  {
    model: "google/nano-banana-2.1/text-to-image",
    prompt: "marinara laboratory",
    aspect_ratio: "16:9",
    resolution: "2k",
  },
);
assert.deepEqual(
  buildAtlasCloudImageRequest({
    model: "black-forest-labs/flux-kontext-pro/image-to-image",
    prompt: "add blue light",
    width: 1024,
    height: 768,
    referenceImages: ["data:image/png;base64,atlas-reference"],
  }),
  {
    model: "black-forest-labs/flux-kontext-pro/image-to-image",
    prompt: "add blue light",
    size: "1024*768",
    image: "data:image/png;base64,atlas-reference",
  },
);
// The model's own schema says which shapes and sizes it takes, and which field carries the pictures.
const pictureSchema = (required: string[], properties: Record<string, unknown>) =>
  parseAtlasCloudModelSchema({ components: { schemas: { Input: { required, properties } } } });
const pictures = Array.from({ length: 12 }, (_, index) => `data:image/png;base64,picture-${index}`);
const shapes = { type: "string", enum: ["auto", "21:9", "16:9", "1:1", "9:16"] };
assert.deepEqual(
  buildAtlasCloudImageRequest(
    {
      model: "black-forest-labs/flux-3.1/edit",
      prompt: "add rain",
      width: 1920,
      height: 1080,
      referenceImages: pictures,
    },
    pictureSchema(["model", "prompt", "reference_images"], {
      prompt: { type: "string" },
      reference_images: { type: "array", minItems: 1, maxItems: 10 },
      aspect_ratio: shapes,
      resolution: { type: "string", enum: ["1k", "2k", "4k"] },
    }),
  ),
  {
    model: "black-forest-labs/flux-3.1/edit",
    prompt: "add rain",
    aspect_ratio: "16:9",
    resolution: "2k",
    reference_images: pictures.slice(0, 10),
  },
);
assert.deepEqual(
  buildAtlasCloudImageRequest(
    { model: "tencent/vega-image-1.5-pro/edit", prompt: "add rain", referenceImages: pictures },
    pictureSchema(["model", "prompt", "image"], { image: { type: "string" }, images: { type: "array" } }),
  ),
  { model: "tencent/vega-image-1.5-pro/edit", prompt: "add rain", image: pictures[0] },
  "the picture field a model requires is filled first",
);
const banana = { model: "google/nano-banana-3/text-to-image", prompt: "marinara", width: 3840, height: 2160 };
assert.deepEqual(
  buildAtlasCloudImageRequest(
    { ...banana, referenceImages: pictures },
    pictureSchema(["model", "prompt"], {
      prompt: { type: "string" },
      aspect_ratio: shapes,
      resolution: { type: "string", enum: ["1k", "2k", "4k", "8k"] },
    }),
  ),
  { model: banana.model, prompt: "marinara", aspect_ratio: "16:9", resolution: "4k" },
);
// Without a readable schema the names known here still give the right shape and size.
assert.equal(buildAtlasCloudImageRequest(banana).resolution, "4k");
assert.equal(atlasCloudImageModelTakesReference("google/nano-banana-3/edit"), true);
assert.equal(atlasCloudImageModelTakesReference("google/nano-banana-2.1-developer/edit"), true);
assert.equal(atlasCloudImageModelTakesReference("google/nano-banana-3/reference-to-image"), true);
assert.equal(atlasCloudImageModelTakesReference(banana.model), false);
assert.deepEqual(
  buildAtlasCloudVideoRequest({
    model: "google/veo3.1/image-to-video",
    prompt: "slow camera push",
    durationSeconds: 8,
    aspectRatio: "16:9",
    resolution: "720p",
    referenceImageDataUrl: "data:image/png;base64,atlas-reference",
  }),
  {
    model: "google/veo3.1/image-to-video",
    prompt: "slow camera push",
    duration: 8,
    aspect_ratio: "16:9",
    resolution: "720p",
    image: "data:image/png;base64,atlas-reference",
  },
);
assert.deepEqual(parseAtlasCloudPrediction({ data: { id: "prediction-123", status: "processing" } }), {
  id: "prediction-123",
  status: "processing",
  output: null,
  error: null,
});
assert.deepEqual(
  parseAtlasCloudPrediction({ data: { status: "completed", outputs: ["https://cdn.example/out.mp4"] } }),
  {
    id: null,
    status: "completed",
    output: "https://cdn.example/out.mp4",
    error: null,
  },
);
assert.ok(ATLAS_CLOUD_IMAGE_MODELS.some((model) => model.id === "google/nano-banana/text-to-image"));
assert.ok(ATLAS_CLOUD_VIDEO_MODELS.some((model) => model.id === "google/veo3.1/text-to-video"));
