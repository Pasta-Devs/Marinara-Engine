import type { SlashCommandContext, SlashCommandResult } from "../../lib/slash-commands";
import { useChatStore } from "../../stores/chat.store";

/** `edited`: the save comes from typing in this window (see the chat store's setInputDraft). */
type DraftSaveOptions = { edited?: boolean };

export interface InputDraftStore {
  get: (chatId: string) => string | undefined;
  set: (chatId: string, text: string, options?: DraftSaveOptions) => void;
  clear: (chatId: string, options?: DraftSaveOptions) => void;
}

/** `text` is empty when a newer draft took its place; the files and the reason are still handed over. */
type GivenBackDraft = (text: string, why?: string) => void;

/**
 * Slash commands still running, by chat: the text that was sent. The box clears on send, but the stored draft keeps
 * this text until the command succeeds, so a failed or lost run (a reload, or a mobile app killed in the background)
 * can still hand it back. An empty box does not clear a held draft.
 */
export function createSubmittedDraftHold(drafts: InputDraftStore) {
  const held = new Map<string, string>();
  const openBoxes = new Map<string, GivenBackDraft>();
  return {
    hold(chatId: string, text: string) {
      if (!text.trim()) {
        drafts.clear(chatId);
        return;
      }
      held.set(chatId, text);
      drafts.set(chatId, text);
    },
    /** Ends a hold. A success clears the stored draft unless the user has typed a new one since. */
    release(chatId: string, text: string, succeeded: boolean) {
      if (held.get(chatId) === text) held.delete(chatId);
      if (succeeded && drafts.get(chatId) === text) drafts.clear(chatId);
    },
    /** Stores an empty box's draft: nothing, or the held text of a command still running in that chat. */
    storeEmpty(chatId: string, options?: DraftSaveOptions) {
      const text = held.get(chatId);
      if (text) drafts.set(chatId, text, options);
      else drafts.clear(chatId, options);
    },
    /** The draft to show on opening a chat. A held draft comes back only if its command fails. */
    shownDraft(chatId: string, storedDraft: string) {
      return held.get(chatId) === storedDraft ? "" : storedDraft;
    },
    /** The box open on a chat listens here for text given back; returns how to stop. */
    onGivenBack(chatId: string, show: GivenBackDraft) {
      openBoxes.set(chatId, show);
      return () => {
        if (openBoxes.get(chatId) === show) openBoxes.delete(chatId);
      };
    },
    /** Tells the box open on the chat, which may not be the one that sent the text. */
    giveBack(chatId: string, text: string, why?: string) {
      openBoxes.get(chatId)?.(drafts.get(chatId) === text ? text : "", why);
    },
  };
}

export type SubmittedDraftHold = ReturnType<typeof createSubmittedDraftHold>;

/** The hold both message boxes use, over the chat store's drafts. */
export const submittedDrafts = createSubmittedDraftHold({
  get: (chatId) => useChatStore.getState().inputDrafts.get(chatId),
  set: (chatId, text, options) => useChatStore.getState().setInputDraft(chatId, text, options),
  clear: (chatId, options) => useChatStore.getState().clearInputDraft(chatId, options),
});

/**
 * Runs a slash command with its typed text held. A command that did not do what was asked says so with
 * `restoreDraft`, and a generating one reports failure as `false` instead of throwing; on either or a throw,
 * `restore` hands the text back (a throw is then rethrown). Only a success clears the stored draft.
 *
 * `restore` changes the box, which dismisses the command's feedback, so show the feedback after this returns. The
 * stored draft holds the text already, or what was typed since: `restore` leaves another chat's alone. A chat that was
 * left and opened again has a new box, which `restore` cannot reach, so the text then goes there with the feedback.
 */
export async function runHeldSlashCommand(input: {
  drafts: SubmittedDraftHold;
  chatId: string;
  text: string;
  ctx: SlashCommandContext;
  execute: (ctx: SlashCommandContext) => Promise<SlashCommandResult>;
  restore: () => void;
}): Promise<SlashCommandResult> {
  const { drafts, chatId, text, ctx } = input;
  let generationSucceeded: boolean | undefined;
  const trackedCtx: SlashCommandContext = {
    ...ctx,
    generate: async (params) => {
      const succeeded = await ctx.generate(params);
      if (succeeded !== undefined) generationSucceeded = succeeded;
      return succeeded;
    },
    ...(ctx.impersonateDraft
      ? {
          impersonateDraft: async (direction: string) => {
            const started = await ctx.impersonateDraft!(direction);
            if (started === false) generationSucceeded = false;
            return started;
          },
        }
      : {}),
  };
  const restore = (why?: string) => {
    drafts.release(chatId, text, false);
    input.restore();
    drafts.giveBack(chatId, text, why);
  };

  drafts.hold(chatId, text);
  let result: SlashCommandResult;
  try {
    result = await input.execute(trackedCtx);
  } catch (error) {
    restore();
    throw error;
  }
  if (generationSucceeded === false || result.restoreDraft) restore(result.feedback);
  else drafts.release(chatId, text, true);
  return result;
}
