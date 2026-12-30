# Custom Tools and Function Calling

A custom tool (also called a function) lets the AI run a small action during a chat. The action can return a fixed piece of text, call a web address, or run a short script on the server. Use one when you want the AI to look something up or calculate something instead of guessing.

Function calling means the AI asks the app to run an action and then uses the result in its reply. Marinara already ships built-in tools such as dice rolls, lorebook search and game state updates. Your custom tools work next to them. A custom tool is not attached to a character card. You turn it on for a chat, or attach it to an agent (a helper that runs alongside your chat).

> **Note:** Tools need a connection that supports them. Claude and Grok subscription connections ignore tool definitions, so **Chat settings** shows a notice and disables the tool controls for them. Text commands and dice tags still work.

## Create a tool

Before you start, open the **Presets** panel from the top bar. Tools live on its **Tools** tab. If you open Marinara from another device, save the admin secret first under **Settings → Advanced → Server & updates → Admin access**. It must match the server's `ADMIN_SECRET`; see the [Server Configuration Reference](../CONFIGURATION.md).

For a first try, pick **Static result**: it needs nothing else.

<a id="creating-a-tool"></a>

1. Open **Presets → Tools** from the top bar.
2. Click **Add**. A blank tool editor opens.
3. Type a name in lowercase snake_case, such as `check_weather`. This is the exact name the AI calls. It starts with a lowercase letter, then uses lowercase letters, numbers and underscores.
4. Fill in **Description**. Write it as an instruction to the AI, because the AI reads it to decide when to call the tool. Example: `Get the current weather for a city the user names.`
5. Add any parameters the tool needs (see [Add parameters](#add-parameters)).
6. Pick an **Execution type**: **Static result**, **Webhook** or **Script**.
7. Fill in the field for that type (see [Choose an execution type](#choose-an-execution-type)).
8. Click **Save**. A green **Saved** flash appears near the button.

Rules for names and descriptions:

- The name is 1 to 100 characters. The description is 1 to 500 characters.
- Two tools cannot share a name, and a tool cannot use a built-in name such as `roll_dice`, `update_game_state`, `set_expression`, `trigger_event`, `search_lorebook`, `web_search`, `web_fetch` or `update_about_me`. A clash shows a message such as `"your_name" is a reserved built-in tool name.`
- If you leave the editor with unsaved changes, a banner offers **Keep editing**, **Discard** or **Save & close**.

### Manage your tools

The buttons at the top of the **Tools** tab are:

- **Add**, which creates a tool
- **Import / Export**, which opens the **Import / Export tools** window

Below them, **Search tools** matches tool names and descriptions. **More actions** (**…**) next to it has **Select tools** and **Export tools to ZIP** (greyed out when you have no tools).

Each tool in the list shows:

- its name, type, parameter count and description
- an on/off switch
- **Edit tool** and **Delete tool**

Drag a tool by its handle to reorder the list. The order is for display only. You cannot drag tools while a search is active. With no tools, the list reads **No tools yet**.

### Organize tools in folders

1. Click **New folder** and name the folder.
2. Click the folder icon on a tool row to open **Move to folder**.
3. Pick the folder. To move a tool out, pick **No folder (top level)**.

Click a folder name to expand or collapse it. Turn the folder switch off to pause its tools: the AI is not offered any of them in any chat, and they cannot be picked in a chat's or agent's tool list. The header shows **Paused**. Each tool keeps its own switch position. A tool that is on but sits in a paused folder shows a gray switch and a **Paused by folder** label. When you resume the folder, the tools you had turned on are offered again and the ones you had turned off stay off. A folder inside a paused folder is paused too. Deleting the folder moves its tools to the folder above it, or to the top level, where they follow their own switches. You can put folders inside other folders: see [Folders inside folders](../characters/library-organization.md#folders-inside-folders).

With folders, the list is grouped by folder. Click **Manual order** to see the full list and drag tools by their handles.

### Change several tools at once

1. Open **More actions** (**…**) and choose **Select tools**.
2. Check the tools you want to change, or check **Select all**.
3. Click **Enable**, **Disable** or **Move**. You can also export or delete the selection.

**Enable** changes the individual switches. Resume a paused folder before its tools are offered again.

## Add parameters

Parameters are the inputs the AI sends when it calls your tool. Each has a name, a type, a required flag and a description.

1. In the **Parameters** group, click **Add parameter**.
2. Type a name, such as `city`.
3. Pick a type: `string`, `number`, `boolean`, `array` or `object`.
4. Turn on **Required** if the AI must always send this value.
5. Write a description that tells the AI what the value means, such as `The city name to look up, such as Tokyo.`
6. Optional: for a `string` or `number` parameter, list the values the AI may send in **Allowed values**. Type them with commas between them, such as `celsius, fahrenheit`, and press Enter. Leave it empty to accept any value.

The AI sees the list when it calls the tool. If it sends another value, Marinara refuses the call and tells the AI which values are allowed, so it can try again. Capital letters count: `Celsius` is not `celsius`. To remove a value, click the **×** next to it. Changing the type clears the list.

> **Note:** Gemini models cannot read a list of numbers. Write the numbers in the description too, so the AI knows them before its first call.

Add more rows with **Add parameter**, or remove a row with its minus button. A row with an empty name is dropped when you save.

If the AI never seems to call an imported tool, its parameters may be invalid, and the app then skips the tool without telling you. Delete the parameters and add them again by hand.

## Choose an execution type

### Static result

A **Static result** tool returns the same text every time. It needs no outside service. Its card reads **Returns a fixed string when called.**

The one field is **Static result**, a multi-line box. If you leave it empty, the tool returns `OK`.

Example: a tool named `store_hours` with no parameters and this **Static result**:

```text
We are open Monday to Friday, 9am to 5pm. We are closed on weekends.
```

When the AI calls `store_hours`, it receives that text with the tool name and any arguments it sent, and can tell the user your hours.

### Webhook

A **Webhook** tool sends the call to a web address and returns that service's reply to the AI. A webhook is an address that accepts data and sends data back. Its card reads **Sends a POST request to an external URL.**

The one field is **Webhook URL**. The app sends a POST request, which is a way to send data to a web service. The body is JSON, a plain-text format for structured data, shaped like this:

```json
{ "tool": "your_tool_name", "arguments": { ... } }
```

If you turn on **Include hidden chat context**, the body also has a `context` value. The service replies with JSON or plain text, and that reply goes back to the AI.

A webhook address often contains a secret token, so after you save, **Webhook URL** shows dots instead of the address. Leave the dots to keep the saved address, or replace them with a new one.

Example: a tool named `check_weather` with one required string parameter `city`, and this **Webhook URL**:

```text
https://api.example.com/weather
```

When the AI calls it with `city` set to Tokyo, your service looks up the weather and replies, and the AI uses the reply in its message.

Limits:

- The reply is capped at 512 KB.
- Each call has a time limit. The default is 60 seconds (`CUSTOM_TOOL_TIMEOUT_MS`).
- Only `https://` addresses are allowed by default. Private and local addresses such as `localhost` or a home network address are blocked until a server admin allows them. See the [Server Configuration Reference](../CONFIGURATION.md).
- If the call fails or times out, the AI receives an error result and the chat keeps going.

If it did not work: check the address starts with `https://` and is reachable. A local address stays blocked unless the admin allows it. A slow service can hit the 60-second limit.

### Script

A **Script** tool runs a short piece of JavaScript on the server and returns the result. JavaScript is a common programming language. Its card reads **Runs a JavaScript expression server-side.**

Script tools are off by default. If your server has not turned them on, the **Script** card is greyed out and a note under it says **Script tools are disabled on this server.** To turn them on, the server admin adds this line to the server's `.env` file. It applies within a moment, without a restart:

```text
CUSTOM_TOOL_SCRIPT_ENABLED=true
```

When the phone app runs Marinara on the phone itself, turn on **Run custom script tools** in **Settings → Advanced → Custom script tools** instead. It applies at once.

The one field is **Script body**. The script reads `args` (the values the AI sent) and must `return` a result. `JSON`, `Math` and `Date` are available.

Example: a tool named `add_numbers` with two required number parameters `x` and `y`, and this **Script body**:

```js
const result = args.x + args.y;
return { sum: result };
```

When the AI calls it with `x` set to 2 and `y` set to 3, the tool returns a sum of 5. If the script throws an error, the AI receives an error result.

To follow what a script does, write to its console with `console.log`, `console.info`, `console.debug`, `console.warn` or `console.error`:

```js
console.log("Adding", args);
```

The AI never sees this output. You find it in two places:

- In the server log, with the name of the tool. `console.warn` and `console.error` give a warning, which the log shows by default. The other three appear only at the `debug` level. See [Logging levels](../CONFIGURATION.md#logging-levels).
- With the error in the tool's **Recent failures**, if the call failed. See [See how a tool does in your chats](#see-how-a-tool-does-in-your-chats).

Marinara keeps the first 20 entries of each call and up to 512 characters of each entry, also when the script throws an error or reaches its time limit. `args` and `context` can hold text from your chat, so check the log before you share it.

A script runs real code on your server, inside a sandbox (a walled-off area that limits what code can do):

- No network access and no file access.
- No access to environment variables or server secrets.
- A time limit. The default is 60 seconds.

The sandbox is not full operating-system isolation. Someone who can create tools could still write a script that wastes CPU or memory. Turn script tools on only for servers you trust, and be careful with scripts written by other people.

If it did not work: when the **Script** card is greyed out, ask the admin to set `CUSTOM_TOOL_SCRIPT_ENABLED=true`. When Marinara runs on your phone, turn on **Run custom script tools** instead.

### Include hidden chat context

**Webhook** and **Script** tools can receive extra chat data that the AI does not see as tool inputs. Turn on **Include hidden chat context** in the tool editor (off by default). Your tool then receives a `context` value that can include:

- the chat mode
- the active persona name and the character names
- saved chat variables
- in Game mode, the game state

This lets a tool personalize its result without the AI passing all that data.

## Turn on tools for a chat

Creating a tool does not make the AI use it. You also turn tool use on for the chat.

1. Open a chat, then open **Chat settings**.
2. Open the **Function calling** section (wrench icon).
3. Turn on **Enable tool use**. Its description reads **Allow AI to call functions (dice rolls, game state, etc.)**. It is off by default for a new chat.
4. Check it works: ask the AI something your tool answers, such as "What are your store hours?" for the `store_hours` example. The reply should use the tool's text.

With **Enable tool use** on and nothing added below it, the chat can use every globally enabled tool it supports: the built-in tools plus each custom tool whose switch is on in the **Tools** tab. Game chats also need **Let the GM search lore** for `search_lorebook`.

> **Note:** A few built-in tools stay off until you tick them, even with **Enable tool use** on. `web_fetch` is one, because it lets the AI choose which web address to read. The Spotify tools work the same way.

To limit a chat to a chosen set:

1. Click **Add functions**. A picker opens with a search box that matches tool names only.
2. Check the tools you want. The list mixes built-in and custom tools. Each check applies at once.

Once you add any tools, only those tools work in that chat. **New custom function** beside **Add functions** opens the tool editor.

Game chats can use a separate connection for tool planning. See [Optional tool planning and lore searches](../game/getting-started.md#optional-tool-planning-and-lore-searches) for its cost and behavior.

If it did not work: confirm **Enable tool use** is on, the tool is in the chat's list if you added specific tools, and the tool's switch in the **Tools** tab is on. A clearer **Description** and clearer parameter descriptions help the AI decide when to call it.

## Attach tools to an agent

You can also give a tool to an agent instead of a chat.

1. Open the **Agents** panel and open an agent.
2. Open its **Tools / Function calling** group.
3. Turn on the tools that agent may use.

You still turn on **Enable tool use** in the chat's **Function calling** section. The agent editor's footer reminds you of this. For agents in general, see [Creating Custom Agents](../agents/custom-agents.md).

## See how a tool does in your chats

Marinara can count how often the AI calls each custom tool and how often a call fails. Use it to find out whether the AI sends wrong values or the tool itself breaks.

1. Go to **Settings → Advanced → Features** and turn on **Lorebook and tool stats**. It is off by default, and only calls made while it is on are counted.
2. Use the tool in a chat or through an agent.
3. Open **Presets → Tools** and click the tool. The **Usage** group at the bottom of the editor shows **Calls**, **Failed calls** and **Last call**.

**Recent failures** lists the last five errors, newest first. Each one shows its time and the arguments, which are the values the AI sent. Long arguments are cut. If a script wrote to its console before it failed, click **Console output** to read it. In the list of tools, a red mark appears next to every tool that has failed calls.

An error that starts with `Invalid arguments` means that the AI sent the wrong values, so the tool did not run. Describe the parameters more clearly, or turn off **Required** for a value the tool can do without. Then click **Clear stats** to start the counts again.

Deleting a tool deletes its stats. An exported tool does not include them.

The server log also gets a warning for every failed call, even while the switch is off. The warning names the tool, its type and the error, but never the address of a webhook. The arguments appear in the log only at the `debug` level. See [Logging levels](../CONFIGURATION.md#logging-levels).

## Export and import tools

- To export one tool, open it and click **Export tool**. This saves a `.json` file.
- To export some tools, click **Import / Export**, then **Export**, and check the tools. To export every tool, open **More actions** (**…**) and choose **Export tools to ZIP**.
- To import, click **Import / Export**, then **Import**, and pick a `.json` or `.zip` file. A message reports how many tools imported.

An export leaves out each saved **Webhook URL**. After you import a webhook tool, enter its address again.

Imported webhook and script tools are always saved turned off, with **Include hidden chat context** off, even if the file asks for either. Marinara then shows the type, the webhook address and the permissions the file asked for. Open each imported tool, inspect it, and turn it on only if you trust it. Static tools keep their imported on/off state.

An import skips any tool whose name clashes with an existing or built-in tool. Agent packages do not bundle custom tools: export and review them separately, then attach them after you import the agent.

## Related guides

- [Creating Custom Agents](../agents/custom-agents.md)
- [Home Assistant Integration](../integrations/home-assistant.md)
- [Server Configuration Reference](../CONFIGURATION.md)
