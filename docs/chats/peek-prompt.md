# Peek Prompt: See What the AI Received

Peek Prompt shows the exact text Marinara Engine sent to the model for a reply, or a live preview of the next one. Use it when a reply is not what you expected and you want to know what the model saw.

The prompt is the full block of instructions and chat history Marinara puts together and sends. The model reads it and writes the reply.

## Opening Peek Prompt

There are two ways to open the **Peek prompt** window.

From a message:

1. Under the newest AI reply, click **More actions** (**⋯**).
2. In the **Message actions** menu, choose **Peek prompt**.

It appears only on the last AI message. Older messages do not show it. In the classic layout, tap the newest AI message to show its action bar, then click **Peek prompt** (a magnifying glass).

From the plus menu or the input box, which also work before any AI reply:

- Click the plus button, then **Peek prompt**. See [The plus menu](sending-and-streaming.md#the-plus-menu).
- Type `/prompt` in the message box and send it.
- Or type this exact text and send it: `{{prompt}}`

Marinara clears the box and opens the window instead of sending a message. `{{prompt_preview}}` and `{{preview_prompt}}` do the same as `{{prompt}}`.

## What the window shows

The line under the title says which version of the prompt you are reading, then the model and the token count.

| Label | Meaning |
| --- | --- |
| **Exact request** | The literal request that was sent to the model. |
| **Live preview** | A preview built right now. |
| **Raw messages** | The raw list of messages. |
| **Prompt preview** | A general preview. |
| **Decision test preview** | A prompt built with the answers from a decision test. It was not sent to the chat model. |

In the classic layout the same labels are a badge next to the title: **Exact Text Model Request**, **Live preview**, **Raw Messages** and **Prompt preview**.

Below it, an info panel can show the connection and model (a server of your own shows the name it has on the **Connections** page, such as KoboldCpp), an estimated token count, and the real prompt token count after a reply finishes. For a reply it also shows how many tokens the reply took and why it ended: **Cut off at the output limit (Max output tokens)**, **Finished: end of reply or a stop string**, **Stopped at a stop string**, and the like. Most local servers report a stop string as a normal finish. A token is a small chunk of text that models count instead of words. It also shows tags for the values used, such as **Temperature**, **Max Output Tokens**, **Thinking**, **Reasoning**, **Verbosity**, **Service tier** and **Assistant prefill**, and sampling values like **Top P**, **Top K** and **Min P**. Tags such as **Service tier** and **Assistant prefill**, and the sampling values, are advanced model settings. You can ignore them at first. If the first model failed and your fallback wrote the reply, the panel names the failed model and a short reason, such as "key rejected" or "rate limited".

The header's **tokens sent (provider count)** is the count the provider reported for the request. Before a reply, or for a preview, it is **~tokens (estimate)** instead. The line under the outline, **Estimate: System · Replies · You**, adds up the sections' own estimates. When the provider counted more, **Other** is the rest: message formatting, tools, images and the provider's own way of counting tokens.

The rest is the prompt in collapsible sections, each with its own rough token estimate. Chat messages are grouped under **Chat History**. In an exact saved request, the service may have merged several chat turns into one block, so expand each block to see all the text. Click a section header to open or close it.

Some text is added at a depth in the chat: the **Author's Note**, World Info entries set to **@Depth** and a character's **Depth Prompt**. With **Post-processing messages** set to **Merge same-role messages** (the default), the model gets this text inside the message it lands after, yours or the AI's, so it shows in that **You** or AI message. Peek marks it there with its own heading, such as **Author's Note · sent inside this message**, **World Info @depth 4 · sent inside this message** or **Character depth prompt @depth 4 · sent inside this message**. **Post-History Instructions** join the last message the same way. Where nothing can take it (after a tool call, or right after the older part of a split history, which has to stay the same for caching), the text is sent as its own message from you. With **Don't apply**, it is sent as its own **System** message instead. An Author's Note with its **Role** set to **User** or **Assistant** is always sent inside a message of that role, and Peek marks it there the same way.

An **Exact request** is the request as sent for that reply. It was saved before anything that ran after the reply, such as an automatic summary or hiding messages, so it can contain messages the next reply will not receive. Click **Show current context** to build the prompt from the chat as it is now, without sending it. Click **Show sent request** to go back.

In a group Roleplay chat in Individual mode with **Others' Public summaries** on and more than one active character, a live preview shows every active character's Public summary where the next reply gets them, and a note says so. A character's own turn leaves out that character's Public summary, so open Peek Prompt on the newest reply to see exactly what that character got. With Advanced Memory on, the preview shows the first active character's turn instead, without that character's own Public summary. See [Group Chats](group-chats.md).

### Copy the prompt

The buttons at the top right, before the close button, are:

- **Copy request JSON** (the braces button): copies the whole request body as it went out. It shows only for an exact request from a chat completions service.
- **Copy assembled prompt** (the copy button): copies the prompt as plain text, described below.
- **Open in AIO** (the pancake button): opens this chat's prompt in [AIO](../prompts/prompt-viewer.md), where you can edit the pieces that build it.

**Copy assembled prompt** copies every section and message as plain text, in the order sent, including closed sections. Each message starts with a line naming its role, such as `[system]`, `[user]` or `[assistant]`. For an exact saved request, it copies the request as it was sent. Copying sends nothing.

### Find text in the prompt

Use the **Find** field at the top, or press <kbd>Ctrl</kbd>+<kbd>F</kbd> (<kbd>Cmd</kbd>+<kbd>F</kbd> on a Mac) inside the window. Find ignores letter case and searches the whole prompt, including closed sections and chat history. The counter shows the current match, such as "2 of 5". Use the up and down buttons, or <kbd>Enter</kbd> and <kbd>Shift</kbd>+<kbd>Enter</kbd>, to move between matches. From the last match it jumps back to the first, and from the first to the last. While **Find** has text, the window shows the full message text. Clear it to return to sections.

## Check a reply with Reply checkup

When Marinara spots a likely cause for a poor reply, the window shows a **Reply checkup** panel above the prompt. It can say:

- The character card is large and takes a big share of the prompt budget (**Large character card**).
- The reply hit its token limit and stopped mid-sentence (**Cut off**).
- The model sent back no visible text (**Empty reply**).
- Older messages were not sent because the prompt did not fit (**N older messages not sent**). Your newest message is always sent. If even that does not fit, the reply stops with an error that says so.
- Preset sections were left out because the prompt still did not fit after the older messages went (**N preset sections left out**). The checkup names them.
- Lorebook entries matched but did not fit the budget (**N lorebook entries left out**).
- The reply limit was lowered to make room for the prompt (**Reply limit cut**).

Where it helps, a link jumps to the setting to change, such as **Max output tokens** or **Lorebook token budget**.

## Debug an unexpected reply

Open **Peek prompt** and check:

- **Missing information.** If a lorebook entry, memory or persona detail is in no section, the model never saw it.
- **Parameter tags.** A high **Temperature** can make replies random, and a low **Max Output Tokens** can cut them short.
- **Chat History.** Confirm the messages you expect are there, in the right order.
- **Token count.** A large prompt can push older messages out of the model's limit.

Then fix the cause: edit a character card, adjust a lorebook entry, or change a generation setting. See [Generation Parameters](../prompts/generation-parameters.md).

To read the direction behind a steered reply, use **Stored guidance** on the message. See [Guided Generation and Impersonate](guided-and-impersonate.md#read-stored-guidance).

## Testing decision statements

A [Decision model](../connections/decision-models.md) answers yes-or-no questions for features such as lorebooks. **Decision diagnostics** inside Peek Prompt lets you inspect and test those questions for the current chat.

1. Open Peek Prompt and find **Decision diagnostics**.
2. Opening it, or clicking **Preview inputs**, prepares the request bodies without asking any model. Expand **Prepared request bodies** to see the recent messages, resolved statements, options and request format.
3. Click **Test decisions** to ask your Decision model the eligible questions.

**Test decisions** makes real requests, so a hosted model may charge for them. It does not write a chat reply, run agents, change game state, or save its answers or timers to the chat. Later lorebook statements may become reachable only after an earlier one is answered. An explicit test can wait for a local reasoning model even when ordinary pre-reply decisions are deferred. This does not change your setting for live replies.

Each result shows its score when there is one, the threshold for a yes-or-no statement, and the answer. A model that returns only "yes" or "no" is labeled so, and its answer is not shown as a probability. Choice results show the selected option. Held, deferred, over-limit, unavailable and failed decisions each have their own explanation.

After a test, the prompt below uses the test's answers. Click **Show original prompt** to return to what you opened, or **Show tested prompt** to switch back. **Requests sent and results** shows the actual request bodies and results, without authentication headers.

If it did not work: **Could not prepare the decision test. Check the chat connection and try again.** Check that the chat has a working model, then retry.

Tests use the current chat and settings, even when you opened Peek Prompt from an older reply. They do not rebuild the original decision requests. They cover prompt statements and lorebook decisions, not agent activation or post-reply decisions.

When **Use Decision model** is on for Advanced Memory (Marinara's long-term memory feature, see [Advanced Memory Recall](../agents/advanced-memory.md)), the panel also shows **Advanced Memory activity**. These saved reports show the latest recall and scene-end check with their model, time, scores, selections and fallback status. They describe past calls, not the current preview, and can appear even when the prompt has no decision statements. Compatible swipes can reuse an earlier recall report. Each report keeps up to 128 results, selected ones first, and counts the rest. New reports appear after the next eligible Decision model call. Viewing them makes no model requests.

## Related guides

- [Generation Parameters](../prompts/generation-parameters.md): the values sent with the prompt.
- [Lorebook Token Budgets and Recursion](../lorebooks/token-budgets.md): why an entry was left out.
- [Memory Recall and Chat Summaries](../agents/memory.md): the memories a prompt can hold.
- [Troubleshooting Marinara Engine](../TROUBLESHOOTING.md): fixes for common problems.
