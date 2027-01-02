export const COMFYUI_MAX_REFERENCE_IMAGES = 4;

export type ComfyReferencePlaceholderBase = "reference_image" | "reference_image_name";

export function numberedComfyReferencePlaceholder(
  baseName: ComfyReferencePlaceholderBase | "character_image" | "character_image_name",
  index: number,
): string {
  return `%${baseName}_${String(index + 1).padStart(2, "0")}%`;
}

/**
 * Whether a workflow has a slot for the one picture an edit sends; one without draws from the prompt alone.
 * That picture fills only the first slot, so a workflow with only a later numbered slot never gets it.
 */
export function comfyWorkflowTakesReference(
  workflowText: string,
  baseNames: readonly ComfyReferencePlaceholderBase[] = ["reference_image", "reference_image_name"],
): boolean {
  return baseNames.some(
    (baseName) =>
      workflowText.includes(`%${baseName}%`) || workflowText.includes(numberedComfyReferencePlaceholder(baseName, 0)),
  );
}

/** The slots a video workflow can have for its last frame and for pictures of people, each for image data or a file name. */
export const COMFY_LAST_FRAME_SLOT = { data: "%last_frame_image%", name: "%last_frame_image_name%" };
export const COMFY_CHARACTER_SLOTS = Array.from({ length: COMFYUI_MAX_REFERENCE_IMAGES }, (_, index) => ({
  data: numberedComfyReferencePlaceholder("character_image", index),
  name: numberedComfyReferencePlaceholder("character_image_name", index),
}));

/** What a video workflow has slots for beside the first frame. SwarmUI fills only the slots for image data. */
export function comfyVideoPictures(workflowText: string, dataOnly: boolean) {
  const has = (slot: { data: string; name: string }) =>
    workflowText.includes(slot.data) || (!dataOnly && workflowText.includes(slot.name));
  const people = COMFY_CHARACTER_SLOTS.map(has).lastIndexOf(true) + 1;
  return { lastFrame: has(COMFY_LAST_FRAME_SLOT), people, peopleWithLastFrame: people };
}

/** Return only missing reference slots that the workflow actually declares. */
export function findMissingComfyReferenceSlots(
  workflowText: string,
  baseName: ComfyReferencePlaceholderBase,
  referenceCount: number,
): number[] {
  const slots: number[] = [];
  for (let index = Math.max(0, referenceCount); index < COMFYUI_MAX_REFERENCE_IMAGES; index++) {
    if (workflowText.includes(numberedComfyReferencePlaceholder(baseName, index))) slots.push(index);
  }
  return slots;
}
