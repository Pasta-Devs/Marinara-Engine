import { memoryRecallSlot } from "./prompt-slot.js";

/** Put `block` where the Memory Recall marker is. Returns false when the prompt has no marker. */
export const fillMemoryRecallSlot = memoryRecallSlot.fill;

/** Remove an unfilled Memory Recall marker, and any message left with no text, images or files (#9765). */
export const stripMemoryRecallSlot = memoryRecallSlot.strip;
