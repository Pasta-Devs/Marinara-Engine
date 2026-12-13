import { memoryRecallSlot } from "./prompt-slot.js";

/**
 * Where a preset's Memory Recall marker puts recalled memories. The assembler emits this token; generation fills it
 * with the memories block, and every prompt that does not run Memory Recall drops it.
 */
export const MEMORY_RECALL_SLOT_TOKEN = memoryRecallSlot.token;

/** Put `block` where the Memory Recall marker is. Returns false when the prompt has no marker. */
export const fillMemoryRecallSlot = memoryRecallSlot.fill;

/** Remove an unfilled Memory Recall marker, and any message left with no text, images or files (#9765). */
export const stripMemoryRecallSlot = memoryRecallSlot.strip;
