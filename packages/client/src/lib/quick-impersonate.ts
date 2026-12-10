// The composer's Quick replies Impersonate actions. The direction is optional, as with /impersonate: the typed text
// guides the model and an empty box lets it choose, so nothing here depends on typed text.

export type QuickImpersonateResult = "post" | "draft";

export interface QuickImpersonateState {
  hasChat: boolean;
  isInputBusy: boolean;
  /** Why the input is busy, when it is. */
  inputBusyReason: string | null;
  hasPendingAttachments: boolean;
}

/** Whether a Quick replies Impersonate action can run now, and why not. */
export function quickImpersonateAvailability(
  state: QuickImpersonateState,
  messages: { noChat: string; clearAttachments: string },
): { disabled: boolean; disabledReason?: string } {
  const disabled = !state.hasChat || state.isInputBusy || state.hasPendingAttachments;
  const disabledReason = !state.hasChat
    ? messages.noChat
    : (state.inputBusyReason ?? (state.hasPendingAttachments ? messages.clearAttachments : undefined));
  return { disabled, disabledReason };
}

/** The slash command the Impersonate (post) quick reply runs for what is typed in the box. */
export function quickImpersonatePostCommand(typed: string): string {
  const text = typed.trim();
  return text ? `/impersonate_post ${text}` : "/impersonate_post";
}
