# Connecting to an AI Provider

To chat, Marinara Engine needs an AI model. You can add an account for an AI service, paste its API key, and pick a model. An API key is a secret code from the service that lets Marinara use your account there. Treat it like a password. You can also use the [Built-in model](local-model.md), a small model that runs on your computer with no key.

## Adding an account

Before you start, get an API key from a service you want to use. The **Add account** window has a **Where do I find my key?** link for each service. These are the pages it opens for the common services.

- OpenRouter (has free models): `openrouter.ai/keys`
- NanoGPT: `nano-gpt.com/api`
- OpenAI: `platform.openai.com/api-keys`
- Anthropic: `console.anthropic.com/settings/keys`
- Google Gemini: `aistudio.google.com/apikey`

Most services ask you to sign up, and some ask you to add credit, before a key works. For other services, see [Supported AI Providers](providers-reference.md). To use a model on your own computer with no key, see [Built-in Model Setup](local-model.md).

1. Click **Connections** in the top bar. The panel opens in the sidebar. If you have no accounts yet, it asks **Where do your models come from?** and shows a few services. Click a service (not **Built-in model**). The **Add account** window opens on the key step. Go to step 4.
2. Click **Add**. The **Add account** window opens with one list of services.
3. Click the service you want. Type in the box labeled **Search providers** to find it, or click **Text**, **Image**, **Video**, **Voice**, **Decision** or **Music** to show only services that make that type. Each tile lists the types its service offers.
4. Click **API key** and paste your key. Click the eye button to check that you pasted all of it.
5. Click **Connect**. Marinara tests the key. When it works, you see **Connected** with the number of models it found.
6. Under **Found in … — use it for:**, each row is one job, such as **Main** or **Images**. Tick the jobs that should use the model Marinara found. If the service has no model list, type the model ID in the row. Click **Done**, or click **Skip** to keep the account without giving it a job.
7. The window closes. A message names the jobs the account does now, or, after **Skip**, how many models it has. To add more models, click **⋯** on the account and choose **Add model**.

Step 6 looks different when you open Add from one of these places:

- **A new chat:** the window shows the service's models. **Recommended** models are at the top. Click a model to add it, or type a name in **Search or enter model ID…**. If you do not know which to choose, take a **Recommended** one. You can change it later. Keep **Make … my Main model** checked: Main is the job of writing your chat replies. When you already have a Main model, a **Set … as Main** button shows instead. Then click **Start chatting**.
- **A job picker:** the window shows the same list. Add a model and click **Done**. The job uses it from then on. For **Decision** and **Voice**, click **Test decision** or **Test voice** first. **Done** appears only after the test passes.

The panel shows your account. **Connected** in step 5 already means the key works. If the new model is your Main model, start a chat and send a message: a reply means everything works. If you already had a Main model and did not tick **Main** in step 6, new chats still use it. To use the new account, add a model to it (**⋯** → **Add model**), then choose that model for a chat or a job (see [Choosing the model for each job](#choosing-the-model-for-each-job)).

If it did not work:

- **The key was not accepted. Check that you copied all of it.** Paste the key again and click **Try again**. The key must come from the service you picked.
- **The service is busy, or your credit is used up.** Add credit on the service's website, or wait and try again.
- **Marinara could not reach** the service. Check your internet connection, then click **Try again**.

### Optional account fields

The key step also has these fields, most of them under **More options**. Leave them empty unless you need them.

- **Name (optional)**: the name shown in the panel. If you leave it empty, Marinara uses the service's name. A second account for the same service gets the last 4 characters of its key, such as `OpenAI · …a1b2`.
- **Address**: where Marinara sends requests. Marinara uses the service's own address when it is empty. Fill it in only for a proxy, a gateway, or a server you run. Services that sign in on your computer do not show it. For a service that uses the OpenAI chat format, a full address ending in `/chat/completions` also works. Marinara uses the part before it for every request.
- **Requests per minute**: limits how many requests Marinara sends to this account each minute. Leave it empty for no limit. Allowed values are 1 to 600.
- **Parallel jobs**: how many requests run at the same time. If you leave it empty, there is no limit. The exception is a Custom account on your own computer or home network (or one marked self-hosted), which runs two requests at a time. Allowed values are 1 to 16. In **Edit account** the same setting is called **Parallel requests**. When requests wait for a slot, the reply goes ahead of background work. See [Requests go in task order](local-self-hosted.md#requests-go-in-task-order).

Some services use a sign-in on your computer instead of a key. They show a **Sign in** tag and have no key field. See [Claude, ChatGPT, and Grok Subscription Connections](subscription-clis.md). For a server on your own computer, see [Connecting a Local or Self-Hosted Model](local-self-hosted.md). After a failed test, **Continue anyway** appears. It saves the account without a passing test.

### Adding a Music & Sound Effects account

A **Music & Sound Effects** account composes music and sound effects for Game Mode, Roleplay's **Sound Cues** and agents such as Gacha Forge. It is separate from the speech accounts that read messages aloud.

1. In **Add account**, click **Music**. The list shows **ElevenLabs**, **SunoAPI** and **Own music server**.
2. Click your service.
3. Paste its API key. For **Own music server**, type the **Server address** first. Its key is optional.
4. Click **Connect**. Marinara saves the account without testing the key. Sound effects are on. Music is on for **ElevenLabs** and **Own music server**. SunoAPI music stays off until you add its callback URL in the next step. With **ElevenLabs**, the window closes and the account is ready.
5. With **SunoAPI** or **Own music server**, the account's model editor opens. For SunoAPI, enter the **SunoAPI music callback URL** and turn on **Music generation**. For your own server, choose the **Generation API format** and enter the endpoint paths. Then save.

Your first Music & Sound Effects account becomes the default, which Game setup's **Use the default Music & Sound Effects account** uses. To check the key, open the account's model with **Edit model** and click **Generate test music**. Each test track can cost money with your service. For each service's details, see [Music & Sound Effects](providers-reference.md#music--sound-effects).

### Starting a chat with no account

If you start a chat before you have a model, Marinara opens the **Add account** window first. After **Connect**, click a model, then click **Start chatting**.

## The Connections panel

You manage accounts in the **Connections** panel. It has three tabs at the top:

| Tab | What it shows |
| --- | --- |
| **Accounts** | Your accounts, each with its saved models under it. See [Organizing Connections](organizing-connections.md). |
| **Jobs** | Which model does each job. See [Choosing the model for each job](#choosing-the-model-for-each-job). The tab is marked when a job needs attention. |
| **Built-in** | The models Marinara runs on this device, under **On this device**, and model servers it found on your computer. See [Built-in Model Setup](local-model.md). On a phone, the tab shows only when it has something to show. |

The **Accounts** tab has these controls at the top:

- **Add**, which opens **Add account**, and **Import / Export**, which opens **Import / Export Connections**. See [Export and import](organizing-connections.md#export-and-import).
- A search box, **Search N models**, that filters the list as you type.
- **Sort accounts**, next to the search box, and **More actions** (three dots), which has **Select models**, **Export all accounts**, folding, grouping, and badge settings.
- **New Folder**. See [Folders](organizing-connections.md#folders).

An **account** is one saved key, sign-in, or address for one service. If you use two keys for the same service, you have two accounts. A **model** is one AI model you saved from an account. Each saved model keeps its own settings.

## Choosing the model for each job

A job is something a model does for you. **Main** writes replies in your chats, **Agents** runs the helper agents, and other jobs make pictures, speak or answer yes-or-no questions for agents.

To see every job, click the **Jobs** tab in the **Connections** panel. A job that follows Main uses the Main model. A job with a problem, such as a model whose account is off, is listed with its own model and a fix button. The **Jobs** tab lists the jobs in this order:

| Part | What it lists |
| --- | --- |
| **Main** | The Main model, and its **If it fails** model when it has one. |
| **Own model** | Jobs with a model of their own, and jobs with a problem to fix. |
| **Follow Main**, **Follow Agents** | Jobs that use the Main or Agents model, as small buttons. |
| **Off** | Jobs with no model yet, as small buttons. **Pick** means your accounts have models for it. **Add** means they have none, and **Set up** means the job needs something installed first. |

Besides Main, Agents and the media jobs, the page has **Image reading** and **Schedules**. **Schedules** is the model that writes character schedules (see [Schedules](../conversation/schedules.md)); while it has no model it follows the chat's model, then Main. Every job is on the page once. Click the **Accounts** tab to go back to the list.

To change the model for a job, click its row or its button. **Model for** that job opens, except for three rows. **Decision** and **Embeddings** open their own controls (see [Decision Models](decision-models.md) and [Supported AI Providers](providers-reference.md#embeddings)). **Dictation** opens speech setup. **Main**, **Agents**, **Decision**, **Voice**, **Dictation** and **Image reading** also have a sliders icon that opens their settings window. The **Image reading** settings window contains the instructions that Marinara sends to the model (see [Image captioning](../prompts/generation-parameters.md#what-the-reading-model-is-asked)). Picking a **Voice** model turns text to speech on.

In **Model for**:

1. Look at the list.
2. Click a model. The list shows it under **Now**, then your **Starred** models, then your saved models by account. Click an account to see its models. Type in **Search all models or paste a model ID** to search every account at once. You do not have to save a model first.

**If it fails** at the top of the window picks a second model that answers when the first one fails. **More actions** at the bottom has **Add account**, which opens the Add window.

### When a feature needs a model

A feature that cannot work without a kind of model shows a **Needs an image model** label (or video, audio, decision, or chat). You see it on the agent's card in the **Agents** panel, in **Chat Settings**, in the agent editor, and in the image and video windows. Click **Set up** next to it, then pick a model, or open **More actions** at the bottom and click **Add account**. The label goes away once the job has a model.

## Testing an account

**Connect** already tests the key. To test again later, open the account's **⋯** menu in the panel and click **Test**. The account editor (**Edit account**) has **Test account**, which checks the key and address as you typed them, before you save.

## Choosing a model for one chat

A new chat uses your **Main** model. To give one chat a different model, click the model button in the chat input (the link icon, labeled with the current model), or use the **Model** field in **Chat Settings → Connection**. Both open **Model for this chat**:

- **Now** shows the model the chat uses, with its jobs (such as **Main**) beside the whole name and its account under it. **Now** stays visible while an account or **Starred** is open. On a phone, the chooser that **Chat Settings** opens hides **Now** when the screen is short, the text is large or the keyboard is open, so more models fit. The list still marks the current model.
- **Starred** lists your starred models, then **Recent** lists the last models you picked on this device. **Edit order** sets the order of **Starred** (see [Starred models](organizing-connections.md#starred-models)).
- **Search models or paste an ID…** searches every account. With an account open, it searches that account only. Click **Search all accounts** to search the others.
- Click an account to see its models: **Starred** first, then **Saved** (models you saved, with their own settings), then the rest. A long list starts folded behind **Browse all N models**. Click it to show every model.
- The list of accounts follows **Group by account** / **Group by folder**. Grouped by folder, each account is listed under its folder.
- The chooser opens where you left it on this device: **Starred**, an account or a folder.
- In a long list, buttons such as **Claude**, **GPT** and **DeepSeek** show one model family at a time. **All** shows every model again. The search box ignores these buttons.
- The row at the bottom has **Follow Main**, **Shuffle** and **More actions**. **Follow Main** clears the chat's own pick, and it looks pressed while the chat follows Main. **Shuffle** picks a different model each time. **More actions** has **Add account** and the view settings of the Connections panel's **⋯** menu: **Show cost badges**, **Prices, plan badges and balances** and, while the list of accounts is in view, **Group by account** / **Group by folder**. A change there also changes the panel.

A pick changes only that chat. The message after a pick offers **Make it my Main model** and **Undo**. To stop this notice from appearing, open **Connections → Jobs**, click the settings button on **Main** and turn off **Show model switch notice**. In Game Mode the field is labeled **Game Master model**.

## Common errors

If a test or a message fails, check these first:

- A wrong or expired key. Click **⋯** on the account, choose **Replace key**, and paste the key again. An account without a key shows **Needs key**.
- An account that is off. It shows **Off**. Click **Turn on** in its **⋯** menu.
- A key from another service. Each service needs its own key.
- A blocked **Address**. Leave the field empty to use the service's own address.

For more fixes, see [Troubleshooting Marinara Engine](../TROUBLESHOOTING.md).

## Related guides

- [Organizing Connections](organizing-connections.md)
- [Supported AI Providers](providers-reference.md)
- [Claude, ChatGPT, and Grok Subscription Connections](subscription-clis.md)
- [Connecting a Local or Self-Hosted Model](local-self-hosted.md)
