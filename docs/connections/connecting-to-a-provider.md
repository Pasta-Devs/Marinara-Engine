# Connecting to an AI Provider

To chat, Marinara Engine needs an AI model. You can add a connection for an AI service, paste its API key, and pick a model. An API key is a secret code from the service that lets Marinara use your account there. Treat it like a password. Marinara also offers **Sidecar**, the built-in model that runs on the computer Marinara runs on. It needs no key, but it is made for helper jobs, not for your chats. See [Sidecar Setup](local-model.md).

> **Is it free?** Marinara is free. The AI service usually is not: most services charge for what you use, or ask you to add credit before a key works. To start for free:
>
> - **AI Horde** needs no sign-up. Marinara fills in its anonymous key for you. Volunteers run the models, so replies can wait in a queue. A free AI Horde account waits less.
> - **OpenRouter** has free models (tagged **Free models** in the list). You need a free account and key, and OpenRouter limits how many requests free models take per minute and per day. See [OpenRouter's limits](https://openrouter.ai/docs/api-reference/limits).
> - **Sidecar** costs nothing, but it is too small for good chats or roleplay. It is for helper jobs such as trackers and scene effects.

## Adding a connection

Before you start, get an API key from a service you want to use. After you pick a service, the key step has a **Where do I find my key?** link. These are the pages it opens for the common services.

- AI Horde (free, works without an account): [aihorde.net/register](https://aihorde.net/register)
- OpenRouter (has free models): [openrouter.ai/keys](https://openrouter.ai/keys)
- LinkAPI: [linkapi.ai](https://linkapi.ai/)
- NanoGPT: [nano-gpt.com/api](https://nano-gpt.com/api)
- OpenAI: [platform.openai.com/api-keys](https://platform.openai.com/api-keys)
- Anthropic: [console.anthropic.com/settings/keys](https://console.anthropic.com/settings/keys)
- Google Gemini: [aistudio.google.com/apikey](https://aistudio.google.com/apikey)

Most services ask you to sign up, and some ask you to add credit, before a key works. For other services, see [Supported AI Providers](providers-reference.md). To use a model on your own computer, see [Connecting a Local or Self-Hosted Model](local-self-hosted.md).

1. Open **Library → Connections**. (Click **Library** at the top right, then **Connections**. Or press <kbd>Ctrl</kbd>+<kbd>K</kbd> and type `connections`. On a phone or tablet, tap the title in the top bar to search.)
2. Click **New connection**. At the top, choose where the model runs:
   - **Online service**: a hosted service such as OpenAI, Anthropic, Google or OpenRouter, with its key. This guide follows this choice.
   - **Proxy**: any OpenAI-compatible address (a custom URL), such as a proxy someone shared with you or a service that is not in the list. Your own OpenAI-compatible address goes here even if it is not really a proxy. See [Adding a proxy](#adding-a-proxy).
   - **On this computer**: a server you run, such as Ollama or LM Studio. See [Connecting a Local or Self-Hosted Model](local-self-hosted.md).

   Marinara remembers your choice on this device. The first time, it opens on **Proxy**, or on **Online service** if you have no chat connection yet.
3. Under **Online service**, the list shows **Recommended**, then **Subscriptions** and **Services A–Z**. The tabs under the search box (**Text**, **Image**, **Video**, **Voice**, **Decision** and **Music**) narrow the list. **Text** holds the chat services. Click the service you want, or type in **Search services or paste a key**. You can also paste your key into that box: a key that starts with `sk-ant-` (Anthropic), `sk-or-` (OpenRouter), `sk-proj-` (OpenAI), `AIza` (Google) or `pst-` (NovelAI) opens its service with the key filled in. Marinara reads only the start of the key and sends it nowhere to guess. Other keys, including plain `sk-` keys that many services use, need you to pick the service. Until you have a chat connection, the **Text** tab lists only the **Recommended** services. Click **Show all services** for the rest.
4. Paste your key into **API key**, unless it is already there. Click the eye button to check that you pasted all of it. For **AI Horde**, the anonymous key is already filled in.
5. Click **Connect**. Marinara tests the key and reads the service's models.
6. A card says **… is connected**. Under **Found in … — use it for:**, each row is one job, such as **Main** or **Images**. Main is the job of writing your chat replies. Tick the jobs that should use the model Marinara found. If the service has no model list, type the model ID in the row.
7. Click **Done**. A message says which jobs the connection now runs, with **Undo**. Or click **Skip for now** to keep the connection without giving it a job.

What you see: the Connections page shows the connection's card, and **Main model** at the top shows the model that writes your replies. Start a chat and send a message: a reply means everything works.

Two other places open the same window and end differently:

- **From a new chat**, the window shows the service's models after **Connect**. **Recommended** models are at the top. Click one, or type a name in **Search or enter model ID…**, then click **Start chatting**. The chat uses that model. **Make … my Main model** (or **Set … as Main**) also makes it your Main model.
- **From a job's model list**, the window returns you to that job, with the new model in its list.

If it did not work:

- **The key was not accepted. Check that you copied all of it.** Paste the key again and click **Try again**. The key must come from the service you picked.
- **The service is busy, or your credit is used up.** Add credit on the service's website, or wait and try again.
- **Marinara could not reach** the service. Check your internet connection, then click **Try again**.

### Adding a proxy

A proxy is a server that passes your requests on to a model, such as a reverse proxy a community runs. Most proxies accept the OpenAI request format. Use the **Proxy** tab for any OpenAI-compatible address, too: a gateway, a hosted service that is not in the list, or a custom URL someone gave you.

1. In **Library → Connections**, click **New connection**, then **Proxy**.
2. Type the proxy's address in **Server address**, such as `https://proxy.example.com/v1`.
3. If the proxy gave you a password or key, paste it into **API key (optional)**.
4. Click **Connect**. Marinara reads the proxy's model list. Then pick the jobs it should do, as in step 6 above.

A proxy that only speaks Claude's or Gemini's format is set up under **Online service**: pick **Anthropic** or **Google Gemini**, then type the proxy's address in **More options → Address**.

**Edit connection** names where the connection's model runs (**Online service**, **Proxy** or **On this computer**) before the service's name. This follows the address, not the tab you used: an address on this computer, such as `http://127.0.0.1:5001/v1`, shows **On this computer** even if you added it under **Proxy**.

### Optional connection fields

Leave these empty unless you need them. The name is the window's title on the key step: click it to change it. The rest are under **More options** on the key step.

- **Name (optional)**: the name shown on the Connections page. It is the title at the top of the window; type over it. Empty means the service's name, or for an OpenAI-compatible address under **Proxy**, the address itself (such as `127.0.0.1:5001`). A second connection for the same service gets the last 4 characters of its key, such as `OpenAI · …a1b2`.
- **Address**: where Marinara sends requests. Only a service picked under **Online service** has it under **More options**; under **Proxy** and **On this computer** it is the **Server address** field at the top. Marinara uses the service's own address when it is empty. Fill it in only for a proxy, a gateway, or a server you run. Services that sign in on your computer do not show it. For a service that uses the OpenAI chat format, a full address ending in `/chat/completions` also works. Marinara uses the part before it for every request.
- **Requests per minute**: slows Marinara down on this connection. Empty means no limit. Allowed values are 1 to 600.
- **Parallel requests**: how many requests run at the same time. Empty means no limit, except for an OpenAI-compatible connection on your own computer or home network (or one marked self-hosted), where empty means two at a time. Allowed values are 1 to 16. When requests wait for a slot, they go in task order: agents that run before the reply, then the reply, then agents beside or after it, then everything else. With two or more, the reply always finds a slot free.

Some services use a sign-in on your computer instead of a key. They show a **Sign in** tag and have no key field. See [Claude, ChatGPT, and Grok Subscription Connections](subscription-clis.md). For a server on your own computer, see [Connecting a Local or Self-Hosted Model](local-self-hosted.md). After a failed test, **Continue anyway** appears. It saves the connection without a passing test.

### Adding a Music & Sound Effects connection

A **Music & Sound Effects** connection composes music and sound effects for Game Mode, Roleplay's **Sound Cues** and agents such as Gacha Forge. It is separate from the speech connections that read messages aloud.

1. In **Library → Connections**, click **New connection**, then the **Music** tab. The list shows **ElevenLabs**, **SunoAPI** and **Own music server**.
2. Click your service.
3. Paste its API key. For **Own music server**, type the **Server address** first. Its key is optional.
4. Click **Connect**. Marinara saves the connection without testing the key. Sound effects are on. Music is on for **ElevenLabs** and **Own music server**. SunoAPI music stays off until you add its callback URL in the next step. With **ElevenLabs**, the window closes and the connection is ready.
5. With **SunoAPI** or **Own music server**, the connection's model editor opens. For SunoAPI, enter the **SunoAPI music callback URL** and turn on **Music generation**. For your own server, choose the **Generation API format** and enter the endpoint paths. Then save.

Your first Music & Sound Effects connection becomes the default, which Game setup's **Use the default Music & Sound Effects connection** uses. To check the key, open the connection's model with **Edit model** and click **Generate test music**. Each test track can cost money with your service. For each service's details, see [Music & Sound Effects](providers-reference.md#music--sound-effects).

### Starting a chat with no connection

If you start a chat before you have a model, Marinara opens the **New connection** window first. After **Connect**, click a model, then click **Start chatting**.

## The Connections page

You manage connections on the **Connections** page (**Library → Connections**). The **Connections** entry in the Library list shows how many connections you have. From top to bottom it shows:

- **Import** (load a connection file), the export button, and **New connection**.
- **Main model**: the model that writes your replies. Click it to pick another one. Below it, a sentence says which jobs use Main and which have a model of their own, with **Jobs ›**. **Jobs ›** opens the **Jobs** page (see [Choosing the model for each job](#choosing-the-model-for-each-job)). If a job needs a model, the line says how many **need attention**.
- One card per connection. The card lists the models you starred, with the jobs each one does (such as **Main** or **Agents**). **Browse all … models** at the bottom of the card opens the connection's full list. **Key, address, balance ›** (or **Fix key** when the key is missing) opens the connection's page. A card shows **Needs a key** or **Off** only when something is wrong.
- **On this device**: [Sidecar](local-model.md) and the other parts Marinara can run on its own computer, such as a voice model. Parts you have not set up wait behind **… more on this device**.

More tools appear as your list grows. **Search connections and models** shows once you have about eight models or three connections. **All kinds** (**Chat**, **Images**, **Video** or **Voice**) shows once you have more than one kind of connection. **By connection** / **By folder** shows once you make a folder.

Each connection has a **⋯** button with **Edit connection**, **Replace key** and **Add model**. **Edit connection** also holds **Use this connection** (turn it off without deleting it), the [optional fields](#optional-connection-fields) and, in its **⋯** menu, **Delete connection**. To group models in folders, see [Organizing Connections](organizing-connections.md).

A **connection** is one saved key, sign-in, or address for one service. If you use two keys for the same service, you have two connections. A **model** is one AI model you saved from a connection. Each saved model keeps its own settings.

## Choosing the model for each job

A job is something a model does for you. To see them all, click **Jobs ›** under **Main model** on the Connections page. The **Jobs** page lists every job with what it does:

| Job | What it does |
| --- | --- |
| **Main** | Writes the replies in your chats |
| **Agents** | Runs the agents' background work |
| **Impersonate** | Writes a message as you when you ask |
| **Professor Mari** | Answers you in Professor Mari's chat |
| **Quick answers** | Answers short questions in search |
| **Images**, **Video**, **Voice** | Draws pictures, makes video clips, reads replies aloud |
| **Dictation** | Turns what you say into text |
| **Decision** | Small yes-or-no checks for agents and the Illustrator |
| **Embeddings** | Finds old messages and lore by meaning |
| **Image reading** | Describes pictures you send |

The page sorts them into **Main model**, **Own model** (jobs with a model of their own), **Following another job** (most jobs use Main) and **Off or not set**. A job only needs its own model when it should use something other than Main.

Besides Main, Agents and the media jobs, the page has **Image reading** and **Schedules**. **Schedules** is the model that writes character schedules (see [Schedules](../conversation/schedules.md)); while it has no model it follows the chat's model, then Main.

To change the model for a job, click it on the **Jobs** page. **Model for** that job opens. For **Decision** and **Embeddings**, see also [Decision Models](decision-models.md) and [Supported AI Providers](providers-reference.md#embeddings). **Dictation** opens speech setup.

In **Model for**:

1. Look at the list.
2. Click a model. The list shows it under **Now**, then your **Starred** models, then your saved models by connection. **All models** under a connection opens its full list. Type in **Search all models or paste a model ID** to search every account at once. You do not have to save a model first.

**If it fails** at the top of the window picks a second model that answers when the first one fails. **New connection** at the bottom opens the **New connection** window.

### When a feature needs a model

A feature that cannot work without a kind of model shows a **Needs an image model** label (or video, audio, decision, or chat). You see it on the agent's card on the **Agents** page, in **Chat settings**, in the agent editor, and in the image and video windows. Click **Set up** next to it, then pick a model or click **New connection**. The label goes away once the job has a model.

## Testing a connection

**Connect** already tests the key. To test again later, click **⋯** on the connection and choose **Edit connection**. The key and address are checked again as you type, before you save. Connections that can't be checked that way, such as sign-in and media services, have a **Test connection** button there instead.

## Choosing a model for one chat

A new chat uses your **Main** model. To give one chat a different model, click the model button in the chat input (the chip icon; point at it to see the current model), or use the **Model** field in **Chat settings → Connection**. Both open **Model for this chat**:

- **Now** shows the model the chat uses. **Now · this chat only** means the chat has its own pick. **Now · same as Main** means it uses Main.
- **Recent** and **Starred** list your models by connection.
- **Search all connections or paste a model ID…** searches every connection. **Browse** opens one connection's full list.
- **Same as Main** clears the chat's own pick. **Shuffle** picks a different model each time.

A pick changes only that chat. A model you pick from a connection's full list (**All models**) is not added to your models: the chat just tries it. A note over the message box, on the device you picked it on, says **Trying** and the model, with **Star** (add it to your models), **Tune** (add it and open its settings) and **Undo**. The note goes away after the chat's next reply, or when you close it. After a pick of one of your own models, a message offers **Make it my Main model** and **Undo**. To stop it, turn off **Settings → Chatting → Message info → Show model switch notice**. In Game Mode the field is labeled **Game Master model**.

## Common errors

If a test or a message fails, check these first:

- A wrong or expired key. Click **⋯** on the connection, choose **Replace key**, and paste the key again. A connection without a key shows **Needs a key**.
- A connection that is off. It shows **Off**. Click **⋯**, choose **Edit connection** and turn on **Use this connection**.
- A key from another service. Each service needs its own key.
- A blocked **Address**. Leave the field empty to use the service's own address.

For more fixes, see [Troubleshooting Marinara Engine](../TROUBLESHOOTING.md).

## Related guides

- [Organizing Connections](organizing-connections.md)
- [Supported AI Providers](providers-reference.md)
- [Claude, ChatGPT, and Grok Subscription Connections](subscription-clis.md)
- [Connecting a Local or Self-Hosted Model](local-self-hosted.md)
