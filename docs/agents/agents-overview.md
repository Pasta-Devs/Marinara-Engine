# Agents: AI Helpers for Your Chats

Agents are small AI helpers that run before, during or after your main chat reply. One tracks the time and weather, another picks a character expression, another draws an image for an important moment. This guide shows how to install agents, turn them on for a chat, and check that they ran.

## What agents are

Agents are turned on per chat, not per character. Two chats with the same character can run different agents.

A fresh install has no optional agents. Install them from **Library → Agents**, the store for official one-click packages. In Chat settings and the classic layout, the **Browse agents** button opens it, under the title **Agents**. The source and catalog are public in [Pasta-Devs/Marinara-Agents](https://github.com/Pasta-Devs/Marinara-Agents). Install through that page, so Marinara can check compatibility, permissions and file hashes. For what each agent does, see [Downloadable Agents Reference](built-in-agents.md). To make your own, see [Creating Custom Agents](custom-agents.md).

## Add an agent to a chat

Before you start: install the agent first. Open **Library → Agents**, find the agent on the **All** tab and click **Get**. See [Install and update agents](#install-and-update-agents).

1. Open the chat.
2. Open **Chat settings** and find the **Agents** section.
3. Turn on **Enable agents**. This is the master switch: when it is off, no agent runs in this chat.
4. Click **Add agent**, open the group the agent belongs to (such as **Writing help** or **Pictures & sound**, the same sections as on the Agents page) and choose it.

The agents you added appear as active, each with a small remove button. You can add or remove agents at any time.

> **Note:** Each chat mode shows only the agents that work in that mode. In Conversation, installed games appear in the games picker and **Calls** adds toolbar controls. In Game mode, pick agents when you create the game or add them later.

If an agent did not run, check that **Enable agents** is on, that the agent is active in this chat, and that its mode matches your chat.

### More controls in the Agents section

These controls are in the same **Agents** section. An agent's settings card, such as **Trackers control** or **Illustrator**, starts folded to one line: its name and what it does. Click it to open it. One card is open at a time, so opening another folds the first, and the groups for adding agents stay in view. Each chat remembers which card you left open.

- **Agent menus** (Roleplay only): click an agent's name to open its settings card and jump to it.
- **Trackers control** (Roleplay only): a folded card with the tracker options below.
- **Agent suite**: opens a viewer where you read and edit what agents stored for this chat.
- **Review agent outputs**: makes lorebook, summary and character card changes wait for your approval. In Roleplay it is inside **Trackers control**. See [Agent Approvals and the Agent Suite](approvals-and-agent-suite.md).

Options inside **Trackers control**:

- **Attach chat summaries**: off by default. Adds saved chat summaries to agent requests, including retries. It does not remove summaries from the main reply or stop summary generation. Agents with full main-prompt access can still read summaries there.
- **Attach lorebooks to trackers**: tracker agents also get the lorebook entries used for the main reply. This option appears once the chat has a tracker agent.
- **Individual tracker schedule**: stops a tracker from running after every reply. You run it by hand from the HUD (the on-screen status overlay in Roleplay).

### Give one agent a reference lorebook

1. In **Chat settings**, open **Agents**, then open the agent's settings.
2. Turn on **Attach lorebook for the specific agent**. It starts off.
3. Choose a book in **Reference lorebook**.

The choice belongs to this agent in this chat. Matching entries follow the normal lorebook trigger rules and go to this agent, including manual retries. This setting does not add the book to the main reply or to unrelated agents, but agents running together may also see the same entries. Deleted or unavailable books supply nothing.

## When agents run

Each agent runs at one point around your reply, called its **Pipeline phase**. Every built-in agent has a default. You can change it in the agent editor.

| Phase | When it runs | Examples |
| --- | --- | --- |
| **Pre-generation** | Before the reply. It can add context to the prompt. | Knowledge lookup |
| **Parallel** | At the same time as the reply. It cannot change the reply. | Live audience reactions |
| **Post-processing** | After the reply. It can read the reply, and rewrite agents can edit it. | Most trackers, prose cleanup, images |

When you retry an agent on an earlier reply, the engine works backwards from the saved [chat variables](../prompts/macros.md#chat-variables) using the changes recorded with each reply. A manual edit in Chat settings has no recorded reply history, so the retry can still include it.

## Tell whether an agent ran

- Tracker agents write into the HUD and tracker panels. If the time, location, mood or stats changed, a tracker ran.
- **Agent activity** in **Chat settings** lists short notes from agents. The **Agent activity** icon spins while agents work and shows a dot when an agent fails. See [Agent activity](../roleplay/getting-started.md#agent-activity).
- **Prose Guardian** and **Continuity Checker** change the reply text. If the reply was cleaned up or corrected, they ran.
- For a full trace, turn on **Debug mode** in **Settings → Advanced → Troubleshooting**. It logs each agent's prompt and response to the server console, and agent debug entries also appear in the browser console. Cached prompt injections show in the **Injections** tab of **Agent activity**.

### Read what an agent thought

Some models think before they answer. Their thoughts show why an agent decided what it did, which helps when you tune its prompt or pick a model for it.

1. Turn on **Debug mode** in **Settings → Advanced → Troubleshooting**.
2. Send a message, or re-run the agent.
3. Open the **Injections** tab of **Agent activity**.
4. Under **Agent thoughts**, click an agent. When it made several calls, each call has its own label.

If the list says an agent sent no thoughts, its model did not think or did not share its thoughts. Most agents think only when the account they use has a **Reasoning effort** level. See [Parameters for agents](../prompts/generation-parameters.md#parameters-for-agents).

Marinara shows the last 20,000 characters of each call's thoughts and does not save them with the chat. The thoughts are cleared when the next reply starts, when you use **Clear all**, when you open another chat and when you reload the page. The server console shows them too.

## See which model each agent uses

In the new layout, open an agent from **Library → Agents**. **Model override** in its editor shows the agent's own model. Left empty, the agent uses the model on the **Agents** job (**Library → Connections → Jobs ›**), or the chat's model. The **Agents** list itself does not show models.

The classic layout's **Agents** panel shows the model on each agent's row, so you can check every agent without opening its editor. With a chat open, its **In this chat** group shows the agents in that chat. Each row has:

- The tag before the model says where the model comes from. **Override** is the agent's own **Model override**. **Inherited** is the model with the **Agents** job in **Connections**, or the chat's model. **Chat override** is a model chosen for this agent in this chat's settings.
- **If it fails** names the model set up to take over when the agent's model fails, or **none**. It shows what you set up, which can differ from the model that answered last time.
- **Max output** is the most tokens (small pieces of text) the agent can write in one answer. When the model allows fewer, the row shows that lower number beside the one you set. **Context** is how many recent chat messages the agent reads.
- **Model: N/A** marks an agent whose own workflow or package picks the model, such as **Gacha Forge**, or one that makes no model calls, such as **3D Avatars**.
- A **Skipped** warning means the agent does not run until you fix its model.

When an agent's model fails and its **If it fails** model takes over, a notice names the agents, the model that failed with its error code, and the model that took over. **Fix** opens **Connections**. **Agent settings** opens the agent. When several agents shared the request, **Agents panel** opens the list instead.

## Watch the cost

Each agent adds its own instructions and often its own model call. Marinara groups agents that share a connection into one call when it can.

A readout above the agent list estimates the extra tokens and calls per turn. Tap the help icon beside it for details. It turns amber with a warning icon when the load is heavy. The real cost is higher than the estimate, because every call also sends chat history, and many also send character details.

If you see the warning, remove agents you do not need or move some to a cheaper or local connection. A **Reasoning effort** saved on a connection also applies to the agents that use it. See [Parameters for agents](../prompts/generation-parameters.md#parameters-for-agents).

## Install and update agents

Open **Library → Agents**. It works on desktop and mobile.

- **Installed** lists everything you have, **All** lists every agent in the catalog, installed or not, and **Updates** lists installed agents with a newer version.
- **All sections** narrows the list to one section, such as **Apps**, **Chat games**, **Writing help** or **Trackers**, and **All modes** to one chat mode. **Search agents**, the sort menu and **List** / **Gallery** work on every list.
- **Starter kits** installs a ready-made set of agents in one go. **New agent** starts a [custom agent](custom-agents.md).
- Select an agent to see its description, download size, permissions, compatibility and **Version history**. Click **Get** to install it. The **⋯** menu offers **Uninstall**.
- An agent made for a newer version of Marinara shows **Needs app update** instead of **Get**. Update the app, then get it. **Install all** skips it.
- The **⋯** menu next to the title has **Update all** (when updates exist), **Install all**, **Custom sources** (when your server allows them, see [Agent Repositories and External Extensions](agent-repositories.md)), **Refresh catalog** and **Uninstall all**.

The new chat form and **Chat settings → agents** group installed agents in these same sections, plus **Custom agents** for ones you make. **Apps** are packages with their own Home tab, such as Noodle and Slurp. You use them on their own instead of adding them to a chat.

A package marked **Rules** is not an agent. It adds a Game mode ruleset, such as 5e (SRD 5.1), which you pick under **Rules** when you create a game. See [Playing with a Ruleset](../game/rulesets.md). The 5e package is in preview, so only an Engine on the `staging` branch lists it.

Uninstalling a package removes its code and settings but keeps your chat messages and history. Deleting a custom agent removes it for good.

### Read an agent's guides

Open the agent's page in **Library → Agents** and click **Read how this agent works**. Its overview opens in the documentation window. You can also open the same window from the book button in the header of a downloaded agent's page. Choose a topic in the list to read more. On a phone, use the back arrow to return to the topic list. Close the window to return to the agent's page.

**View source** opens the original guide. Some agents still have only a short summary or an external link while their authors add topic guides. If a guide cannot load, try again when you are online. Previously opened guides can be available for up to seven days; a saved guide may be out of date.

**Version history** shows the three newest entries. Click **Show older versions** to expand it, or **Show fewer versions** to shorten it again. The latest release also appears under **What's new**.

### Update agents

When a newer compatible version of an installed package exists, an **Agent updates available** window opens. It lists each update with its version and whether it needs a restart.

1. Clear the box of any update you want to skip. Every update starts selected.
2. Read **What's new** if the package published notes. **More** shows a long note in full. A dot marks a change you will notice.
3. Click **Update all** (or **Update 2 of 3** when you cleared some). Each row shows **Updated** or **Failed**. A failed row shows the reason and **Retry**.
4. If an update needs a restart, click **Restart now**, or restart Marinara later.

Click **Not now** to keep your versions. Marinara does not ask again about a version you skipped. You can update from the **Updates** tab of **Library → Agents** at any time. Installed packages keep working at their current version, even when the catalog cannot be reached. **See on the Agents page** opens the agent's page.

Updates apply only to packages you installed. Packages live on the Marinara server, so browser clients use what the server has installed.

When you upgrade from an Engine version that bundled these features, Marinara downloads the matching packages once and keeps your chat selections, settings and history. If it cannot reach the catalog, it retries at the next startup.

## Related guides

- [Downloadable Agents Reference](built-in-agents.md)
- [2D and 3D Avatars](avatars.md)
- [Creating Custom Agents](custom-agents.md)
- [Agent Repositories and External Extensions](agent-repositories.md)
- [Agent Approvals and the Agent Suite](approvals-and-agent-suite.md)
- [Roleplay HUD and Trackers](../roleplay/hud-and-trackers.md)
