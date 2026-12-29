# Generation Parameters

Generation parameters are the settings that control how the model writes each reply, such as **Temperature** and **Max output tokens**. Presets and connections provide defaults, and the **Advanced parameters** section of **Chat settings** overrides them for one chat. The defaults work well for normal chatting and roleplay, so change these only to fix a specific problem.

## Where to find them

| What | Where |
| --- | --- |
| Starting values for a preset | **Presets**, open a preset, **Parameters** tab |
| Values saved on a model | **Library → Connections**, open the model, **Default chat parameters** under **Parameters**, then turn on **Use custom defaults for this model** |
| Overrides for one chat | **Chat settings**, **Advanced parameters** section |

Presets do not set context or output token limits. Set the context window in **Connections**, and output limits in **Connections** or **Advanced parameters**. Older preset files still load, but their saved token limits are ignored. The built-in **Marinara's Universal Preset** contributes no generation parameters.

To override parameters for one chat:

1. Open the chat.
2. Open **Chat settings**.
3. Find **Advanced parameters** and click it to expand it. On a phone or tablet, tap **All settings**, then **Advanced parameters**, which opens as its own page.
4. Find the parameter, for example **Temperature**, and type a new value.
5. Check the small switch beside its name. If it is off, turn it on. A parameter whose switch is off is not sent, so your change does nothing (see [The Send switch](#the-send-switch)).

The **?** beside the section title explains it: changes apply to this chat only, the **In use** line under each parameter shows the value that wins (see [How defaults layer and override](#how-defaults-layer-and-override)), and extra numeric parameters such as Top A are added under **Settings**, then **Advanced**, then **Custom request parameters** (see [Custom request parameters](#custom-request-parameters)). Settings the chat's model doesn't use are hidden (see [Some models ignore some parameters](#some-models-ignore-some-parameters)). **Advanced parameters** is available in Conversation, Roleplay and Game chats.

## Each parameter in plain language

Each numeric parameter has an input box and, except **Min P**, a Send switch (see below).

| Parameter | What it does | Range |
| --- | --- | --- |
| **Temperature** | Randomness. Lower is more focused and predictable. Higher is more creative. Near 1 is a common middle. | 0 to 2 |
| **Max output tokens** | The longest reply to ask the model for in one turn. Tokens are small pieces of text. Raise it if replies are cut off. The model's own **Max output tokens (ceiling)**, in the Model section of its page, caps it. | No fixed upper limit |
| **Top P** | The model picks only from the most likely words whose combined chance reaches this value. 1 considers everything. | 0 to 1 |
| **Top K** | Limits the model to the top few likely words at each step. 0 turns it off. Many services ignore it. | 0 to 500 |
| **Min P** | Leaves out words less likely than this share of the most likely word. 0 turns it off. Sent only to the built-in model and to custom endpoints such as llama.cpp or KoboldCpp. | 0 to 1 |
| **Frequency penalty** | Penalizes words more the more often they already appeared. Positive values cut repeated words. | -2 to 2 |
| **Presence penalty** | Penalizes words that appeared at all. Positive values push toward new topics. | -2 to 2 |

**Frequency penalty** and **Presence penalty** are the repetition penalties.

**Reasoning effort** tells a thinking-capable model, one that works through a problem in hidden steps first, how much to reason before it answers. The choices are **Off**, **Low**, **Medium**, **High**, **Extra high** and **Maximum**. Gemini Helium also has **Minimal**. If the model does not take your level, Marinara sends the nearest one it takes. After you pick a model, the buttons are named after the level that model gets, so **Maximum** can show as **Max**, **Extra high** or **High**. OpenRouter, NanoGPT and Mistral report the levels of each model in their model list, and the buttons follow that list.

- With the Send switch on, **Off** asks the service to turn thinking off, when the model is known to support that. Some models cannot turn thinking off and may still return reasoning. Choose a non-reasoning model when thinking must be absent.
- With the Send switch off, no reasoning preference is sent, and the service uses its own default.

Some models always think, such as Mistral 5, Kimi K3 and MiniMax M4. They have no **Off** button, and Marinara sends **Low** for an **Off** you saved before. Their **Temperature** and **Top P** are fixed, so the panel leaves both out. MiniMax M4 thinks at **Max** when it receives no level.

**Verbosity** sets how long and detailed replies should be: **None**, **Low**, **Medium** or **High**. Only some models use it.

## Tuning tips

Change one setting at a time so you can tell what helped. These are rules of thumb, and models differ.

| Problem | Try |
| --- | --- |
| Replies feel stiff or repetitive | Raise **Temperature** a little, to between 1.1 and 1.3. |
| Replies feel chaotic or off-topic | Lower **Temperature**, to between 0.7 and 0.9. |
| Replies are cut off | Raise **Max output tokens**. |
| A character repeats the same phrasing | Raise **Frequency penalty** or **Presence penalty** a little, to between 0.3 and 0.6. |

To see which parameters were sent for a message, use **Peek prompt**. For a reply from a chat completions service (OpenAI-compatible servers, OpenAI, OpenRouter and similar), its header lists every setting the request carried under its request key, and **Copy request JSON** copies the whole request body as it went out. For other services it shows the model, temperature, max tokens, reasoning effort and more.

## The Send switch

Every numeric parameter except **Min P**, plus **Reasoning effort** and **Verbosity**, has a small switch by its name. It has no text label. Hover over it to see "This parameter is sent to the model" or "This parameter is not sent to the model."

- On: Marinara includes the parameter in the request.
- Off: Marinara leaves it out, and the service uses its own default. This differs from a value such as 0 or 1, which still tells the service what to use. **Min P** has no switch: 0 sends nothing, and any higher value is sent to the services that take it (see the table above).

Use it when a service says two settings cannot be used together (turn one off), or when an error says a parameter is not accepted (turn it off) or is required (turn it on).

Until a switch is changed, a chat follows the switches of its connection and preset. A number you set in a chat's own **Advanced parameters** (Temperature, Max output tokens, Top P, Top K, Min P, Frequency penalty, Presence penalty) is sent even when the model's own switch for it is off, and it stays sent when you switch the chat to another model. To stop sending it, turn its switch off in the chat. An account with no saved defaults sends every setting its model takes: **Temperature**, **Top P**, **Max output tokens** and **Reasoning effort**, plus **Top K**, **Min P**, **Frequency** and **Presence** when they are not 0. Turning on **Use custom defaults for this model** on a model with no saved defaults starts each setting as it is sent now: its Send switch on with the value in use, or off. So turning it on changes nothing that is sent until you change a setting.

The **In use** line ("In use: 0.95 · from preset") follows what is really sent and says where the value comes from: the preset, the connection, this chat, or the built-in default. It shows on every device, including the Chat settings pages on a phone or tablet. For example, a custom endpoint on your own server gets a Reasoning effort level only for a few model families, so for other models it reads **not sent** (**Off** is still sent, see [Connecting a Local or Self-Hosted Model](../connections/local-self-hosted.md#thinking-models)).

## Default values

These are the values the editor shows, not always what is sent. Without a preset, generation starts at 4096 output tokens before model and chat overrides. The **In use** line shows the resolved value. "Sent" below is for an account with no saved defaults (see [The Send switch](#the-send-switch)).

| Parameter | Starting value | Sent |
| --- | --- | --- |
| Temperature | 1 | Yes |
| Max output tokens | 4096, also on the Roleplay setup page and in a model's **Default chat parameters** | Yes: 4096 unless a model or chat saves another value |
| Top P | 1 | Yes |
| Top K | 0 (off) | Only when not 0 |
| Min P | 0 (off) | Only when not 0, and only to the built-in model and custom endpoints |
| Min P | 0 (off) | No; a value above 0 is sent where Min P is supported |
| Frequency | 0 | Only when not 0 |
| Presence | 0 | Only when not 0 |
| Reasoning effort | Maximum, shown as the strongest level the model takes (often **High**) | Where the model takes it |
| Verbosity | High | Where the model takes it. A custom or self-hosted endpoint gets it only for a GPT-5 or GPT-6 model id |

A value still shows in the box when its Send switch is off. It is not sent until you turn the switch on.

## Prefills and thinking tags

**Assistant prefill** is optional text added at the start of the AI's reply. Leave it empty unless a model supports it.

- It is the last thing sent, after your message and every instruction that follows it.
- If the chat ends on an AI reply and **Post-processing messages** is **Merge same-role messages**, the prefill is added to the end of that reply.
- Some models refuse a prompt that ends on the AI's own words, including **Claude (Subscription)** with any model. For them, Marinara adds the prefill to the start of the AI's last reply instead, so the new reply does not start with it.
- In a chat with no AI reply yet, the prefill is sent as your message at the end.

**Assistant reasoning prefill** is optional hidden text added at the start of the AI's reasoning, before the visible reply. Use it only with models that support a separate reasoning prefill, such as Kimi K3. It can be used with **Assistant prefill**.

**Thinking tags** tell Marinara how a model marks its hidden reasoning in plain text, so it can hide that reasoning behind **View model thoughts**. Write one wrapper per line, with a slot in the middle for the hidden text. Common wrappers such as think, thinking, thought, pipe, channel and bracket pairs are already recognized. You need this only for an unusual wrapper.

## Custom parameters

**Custom parameters** lets you add raw settings Marinara has no field for. Type a JSON object, and Marinara merges it into the request.

- Saved as connection defaults, they are sent for every text generation that uses the connection: Conversation, Roleplay, Game, Noodle, summaries, agents and installed agent packages. This includes custom endpoints on your own machine.
- Per-chat custom parameters are added for that chat and override matching connection keys.
- A wrong key can make the service reject the request. Use lowercase `true`, `false` and `null`. Leave this empty unless a service's guide tells you to add a key.

## Custom request parameters

**Settings → Advanced → Custom request parameters** adds numeric settings Marinara has no field for, such as Top A or a seed. Each one has a **Name**, a **Request key** (the exact key the service expects, such as `top_a`), a **Minimum value** and a **Maximum value**, and an optional tooltip. Once added, it shows in every chat's **Advanced parameters** and in each model's **Default chat parameters**, with a Send switch that starts off. Keys Marinara already sends itself, such as `temperature` or `stop`, can't be added.

A custom endpoint, and a server on your computer or network, also shows **Samplers for your own server**: repetition penalty and range, DRY, XTC, Typical P, Mirostat and smoothing factor, each off until you turn it on. See [Which samplers reach which server](../connections/local-self-hosted.md#which-samplers-reach-which-server) for their request keys.

## Stop sequences

**Stop sequences** in **Advanced parameters** ends the reply as soon as the model writes one of them. Write one per line, and `\n` for a line break: `\nUser:` stops before a new line that starts with "User:". A preset's stop sequences apply until a chat or connection sets its own. Agents don't use them.

## Service tier

**Service tier** appears only when the chat's connection uses OpenRouter or NanoGPT. It picks how the service routes your request. **Default** sends no tier. **Flex** can be cheaper and slower. **Priority** can be faster and cost more.

## Save as connection default

At the bottom of **Advanced parameters**, **Save as connection default** saves your current values to the connection. New chats that use that connection then start from them. It appears only when the chat has its own model on a saved, normal connection. It is hidden when the chat uses **Same as Main** (set the default on the Main model in **Connections** instead), for the random pool and for the built-in model.

**Reset to defaults** clears every per-chat change and returns the chat to its inherited settings. Inherited Send switches follow the selected connection. A Send switch you changed yourself stays a chat override until you reset it.

## How defaults layer and override

Marinara resolves each parameter through this list. Later items override earlier ones.

1. The preset's **Parameters**, or built-in defaults when no preset is used. Output starts at 4096 tokens, because presets cannot set output limits. In Roleplay, a connection's preset override beats the chat's selected preset.
2. The model's **Default chat parameters**.
3. This chat's **Advanced parameters**.
4. Output limits. Game applies the model's known output limit, and the connection's **Max output tokens (ceiling)** caps requests in every mode. Available context can reduce the budget further.

The **In use** line beside a parameter shows the value that is used and which layer it came from, for example **In use: 16384 · this chat**, or **In use: 4096 · output token cap** when a model cap applies. A disabled Send switch shows **not sent**. When the connection sets a lower Max output tokens than the field, the line reads **Capped by connection (400)**, with the connection's value. Top K, Min P and the two penalties at 0 are left out of the request, so their line reads **Sent: off (0)**. Services can still require parameters or adjust unsupported values. Custom parameters and context fitting may change the final request. Resetting chat parameters removes only this chat's override (item 3). The value then comes from the model's **Default chat parameters** if set, otherwise from the preset. Output limits (item 4) still apply afterwards.

No mode adds its own values on top. A [scene](../roleplay/scenes.md) follows these layers like any Roleplay chat. Game uses saved connection and chat parameters without forcing sampling, reasoning or a minimum output size.

## Some models ignore some parameters

Not every model accepts every parameter. When Marinara knows a model ignores or rejects a setting, it leaves it out of the request and hides its control, so **Advanced parameters** and a model's **Default chat parameters** only show what the model really receives. This is common with reasoning models, which refuse sampling settings such as temperature. For example, Gemini 3 and Gemini 4 models take no **Temperature**, **Top P**, **Top K**, **Frequency** or **Presence**, and a model Marinara doesn't know on a provider with a built-in model list gets only **Max output tokens** and Custom parameters.

Some services also block a setting whatever the model itself accepts. OpenRouter lists what each model takes, and Marinara hides the rest. Other services only say so by refusing a request. When a refusal names one of these settings, Marinara sends the message again without it, so the reply still arrives, and leaves that setting out for that service and model from then on. Its control is hidden like the others. Marinara remembers this for 30 days. A setting you add yourself under Custom parameters is always sent as written.

Click **Show unsupported parameters** to see the hidden controls anyway. Each says **Not sent to this model**, and changing it has no effect while this model answers.

The list depends on the model that will answer the chat:

- A chat with its own model uses that model, including a model picked from the connection's model list for this chat only.
- A chat with no model of its own answers with your Main model, so it shows Main's settings, and Advanced parameters says so ("This chat has no model of its own, so it uses your Main model…").
- A chat set to **Shuffle** shows every setting, because each reply can come from a different model. Each model ignores the settings it doesn't use.

With an auto-routing model that changes which model answers each time, parameters can behave differently from turn to turn. Pin one model to keep behavior steady.

## Parameters for agents

Agent calls use the **Default chat parameters** saved on the model they run on: the agent's own model, then the model with the **Agents** job, then the chat's model. The Send switches and model limits apply as for a chat reply. The rules below explain when agents use a chat's **Advanced parameters**.

In Roleplay, a chat's **Reasoning effort** and its Send switch also apply to Illustrator's **Prompt model**. Automatic illustrations, narrator commands and manual illustrations use that chat setting when you set it. The fallback model uses its own saved effort when it has one.

- **Sent to agents:** Temperature, Top P, Top K, Frequency, Presence, Reasoning effort, Verbosity, Service tier, Custom parameters, custom headers, and the extra parameters you add under **Settings**, then **Advanced**, then **Custom request parameters** (such as Top A or a seed). A parameter whose Send switch is off is not sent.
- **Not sent to agents:** Max output tokens, stop sequences, prefills, Thinking tags and other prompt-format settings. Each agent keeps its own **Max output tokens**.
- **Temperature:** an agent uses the connection's temperature, or 0.7 when none is saved. Beholder always uses 0, and the Illustrator's prompt writer uses its own value. During a chat reply, agents on the chat's connection take the temperature and Send switches the chat resolved. Retries use the connection's saved values.
- **Reasoning effort:** a level you pick, or **Off**, applies to every agent on that connection whose model takes it, once its Send switch is on. **Use custom defaults for this model** starts that switch as it is sent now. A high level makes agents slower and costlier, so pick a lower level, or leave the switch off, to make them think less. With no level saved, agents that answer in JSON ask for thinking off, and other agents leave the model's default. Gemini 4 Argon and Carbon can't turn thinking off, so on Google AI Studio and Vertex their agents send **Medium** instead, and Gemini 4 Hydrogen's, Gemini 4 Neon's and Gemini Helium's send **High**.
- **Extra room for thinking:** when the connection saves a reasoning effort, or the model is Gemini 4 Argon, Carbon, Hydrogen or Neon, or Gemini Helium, Marinara adds room for thinking on top of the agent's **Max output tokens**, within the connection's output cap, the model's limit and the free context. A custom endpoint gets it even when it does not send the level.

Installed agent packages follow the same connection values. A value the connection saves and sends replaces what the package asks for, and anything unset keeps the package's own setting. **Reasoning effort** or **Max output tokens** switched off on the connection is not sent, even if the package asks. Temperature and Verbosity start switched off, so the package's own value stays.

Planning a scene and the summary that **End scene** writes follow the model's saved values the same way. Planning keeps its own limit of 16384 output tokens unless the model saves a larger one, so a small saved **Max output tokens** does not cut the plan short.

## Chat history limits

These **Advanced parameters** settings decide how much of the chat history each prompt carries. They are not sent to the model as parameters.

### Context message limit

**Limit context messages** (also labeled **Context message limit**) sends only the last N messages instead of the whole chat. It is off by default. When you turn it on, the count starts at 50, and you can set 1 to 9999. Turning it on also turns on **Drop old messages in steps** at 10, unless you already set a step, because a limit that drops one message per reply keeps prompt caching from reusing the history. A smaller number lowers cost and speeds things up, and the AI remembers less.

In a Roleplay chat with **Advanced memory recall** on, this limit is not used. Advanced memory recall sets how much history is sent with **Maximum allowed context before compression (tokens)**. To send less, lower that setting in **Chat settings → Memory recall**. See [Advanced Memory Recall](../agents/advanced-memory.md).

### Drop old messages in steps

**Drop old messages in steps** is off by default. When it is on, Marinara removes old messages from the prompt in groups of this size instead of one per reply. The count starts at 10, and you can set 2 to 100.

Without it, a long chat drops its oldest message on every reply once it hits a limit. The start of the history then changes every turn, so prompt caching can't reuse it. With a step of 10, the history keeps the same start for about ten new messages, then drops ten at once. Most replies reuse the cached history, and one reply in about ten writes a new cache. For the rest of the prompt, see [Order sections for prompt caching](presets.md#order-sections-for-prompt-caching).

It applies to every place old messages are cut:

- **Limit context messages**.
- The connection's context size, when the prompt is too long to fit.
- **Max messages** on the preset's Chat history.
- Summarised messages, when **Hide summarised messages** is on. Here the step is the summary itself: summarised messages are removed from Chat history only on the turn when a new summary is saved, which is a turn when Past Events changes anyway. Between summaries, the history keeps the same starting point.

The cost: right after a step, the AI sees up to that many fewer old messages than would fit. A step larger than half of **Limit context messages** counts as half the limit, so a step never leaves only a few messages. Advanced memory recall sizes the history by scenes instead, so this setting is hidden while it is on.

With automatic summaries hiding summarised messages, keep **Limit context messages** at or above this sum: the **Recent message tail**, the summary's **Every** count, two messages for each reply in **Read behind**, one for the message being answered, and the step. With a tail of 10, Every 5, Read behind 1 and a step of 10, that is 28. A lower limit drops messages between summaries, and each drop is another cache rewrite. Advanced parameters shows the number when the limit is below it.

With **Memory recall** on, messages are stored for recall once they leave the limit. With steps on, that starts one step earlier, so a message a step drops early can still be recalled.

### Exclude past reasoning

**Exclude past reasoning** is on by default. It keeps saved reasoning from earlier turns out of new prompts. Leave it on unless you have a clear reason to feed old reasoning back.

Turning it off shows **Past reasoning blocks**. The default is 1, which keeps the most recent available reasoning block. A value of 0 includes all available blocks. This does not delete stored thoughts, and only reasoning the current connection supports can be replayed.

## Image captioning

**Image captioning** makes Marinara describe each attached image in words, using another model, instead of sending the image. Use it for models that cannot see images. It is off by default.

1. In **Advanced parameters**, turn on **Image captioning**.
2. Pick a model in the **Captioning model** dropdown.
3. Optionally edit the **Captioning prompt**, the instructions sent with each image. The reset button, or clearing the box, goes back to the engine-wide Image reading prompt. The prompt is saved for this chat only, and **Save as connection default** does not copy it.

The box also shows when the switch is off but an **Image reading** model is set in **Library › Connections**: that model then describes this chat's pictures whenever the chat's own model can't see them.

### What the reading model is asked

In **Library › Connections**, open **Image reading** in **Defaults** and choose **Image reading settings** under the model list. These apply to every chat:

- **Instructions**: the system prompt sent with every picture. A chat's own **Captioning prompt** replaces it.
- **Request**: the message sent with each picture. `{{filename}}` becomes the picture's file name.
- **Answer length (tokens)**: 700 by default. A thinking model spends part of it thinking, so give it more room (or turn its thinking off) if descriptions come back empty or cut off. A **Max output tokens** limit on the model still applies.
- **Temperature**: 0.2 by default.

**Instructions** and **Request** have a reset button that puts the built-in text back. Clear **Answer length** or **Temperature** to use its built-in value again. If a local model describes a picture well when you ask it directly but not through Marinara, copy the system prompt and question you use directly into **Instructions** and **Request**. A model's inline thinking (`<think>…</think>`) is removed from the description.

If it did not work: when captioning fails, because the captioning connection is broken, deleted or returns nothing, the reply stops with an **Image captioning failed** error. Marinara does not send the image instead. Fix or change the captioning model, or turn **Image captioning** off.

## Related guides

- [Preset Editor and Prompt Manager](presets.md)
- [Peek Prompt: See What the AI Received](../chats/peek-prompt.md)
- [Connecting to an AI Provider](../connections/connecting-to-a-provider.md)
