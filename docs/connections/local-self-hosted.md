# Connecting a Local or Self-Hosted Model

This guide connects Marinara Engine to an AI model that runs on your own computer or server, through a program such as Ollama, LM Studio, KoboldCpp, llama.cpp, TabbyAPI, vLLM or text-generation-webui (oobabooga). For Sidecar, the small built-in model Marinara runs by itself with no separate server, see [Sidecar Setup](local-model.md).

## Set up an OpenAI-compatible connection

In the app, this kind of connection is called **OpenAI-compatible**. It means the server accepts the same request format as the OpenAI chat API. Ollama, LM Studio, KoboldCpp, llama.cpp, TabbyAPI, vLLM and text-generation-webui all do.

Before you start, install a model server, start it, and load a model in it. For example, download Ollama from `ollama.com` and follow its steps to pull a model. Marinara connects to the server and does not start it for you. The server answers requests at a web address on your computer, called an endpoint.

1. Open **Library → Connections**, click **New connection**, then **On this computer** at the top. (On a phone or another computer that reaches Marinara over the network, this means the computer Marinara runs on.) The list opens on the **Text** tab.
2. Servers Marinara found running on its computer come first, with how many models each has. Under **Self-hosted**, click your server: **Ollama**, **LM Studio**, **KoboldCpp**, **llama.cpp**, **TabbyAPI**, **vLLM** or **text-generation-webui**. You can also type its name in **Search services**: `tabby`, `vllm`, `ooba` and `oobabooga` find them too. For any other server, click **Proxy** at the top and type its address.
3. Check **Server address**. For the named servers it is filled in with the usual address. For another server, type its address. See the table below. A full chat address that ends in `/chat/completions` also works. Marinara uses the part before it. Marinara checks the address as you type and says under the field whether the server answers.
4. Most local servers need no key, so leave **API key (optional)** empty. TabbyAPI is different: it makes a key the first time it starts and refuses requests without it, so its **API key** field sits right under the address. Paste the `api_key` from `api_tokens.yml` in TabbyAPI's folder (or turn off its key check with `disable_auth`). **More options** holds **Requests per minute** and **Parallel requests** (see [Requests go in task order](#requests-go-in-task-order)).
5. Click **Connect**. If the check failed, the button reads **Continue anyway** and saves the connection without a passing check.
6. The window now reads "_Your connection_ is connected", then "Found N models in _your connection_. Use them for:" (or "Found in _your connection_ — use it for:"). Tick **Main** to answer your chats with this server. When the server lists more than one model, pick the model in the dropdown under **Main**; otherwise the line under it names the model it will use. Click **Done**. **Skip for now** (or closing the sheet) adds the connection without giving it a job; give it one later in the **Main model** box at the top of **Connections**.

The connection now shows in **Connections** with its models. A named server (Ollama, LM Studio...) keeps its name; one you added by address under **Proxy** is named after that address, such as `192.168.1.20:5001`. To rename it, click its title.

If it did not work:

- **Marinara could not reach** the address. Check that the server is running and that the address and port match.
- The address is on another computer. See [Reach a server on another computer](#reach-a-server-on-another-computer).

For a speech server you run, such as Kokoro or AllTalk, see [Your own speech server](../media/tts-setup.md#your-own-speech-server).

## Use whatever model the server has loaded

A local or self-hosted server can answer with the model it has loaded, so its connection can hold a **Default** model. In the Connections table it reads "Whatever model the server has loaded" and has no star.

- llama.cpp and KoboldCpp run one model and answer with it whatever the request names, so Default sends no model name.
- Ollama and LM Studio need a name. For them, Default asks the server which model is running (Ollama's `/api/ps`, LM Studio's loaded model) and sends that name. If Ollama runs no model, the reply stops with "Ollama has no model running": start one with `ollama run <model>`, or add a named model. If Ollama at its usual address (port 11434) does not answer that question, the reply stops with "Ollama did not say which model is running" instead of sending no name.
- A new connection for a server on your computer or network can start with a **Default** model, depending on the server. If yours has none, or to add one later, click **⋯** on the connection and choose **Add model**. **Default** is the first row.
- Use **Default** like any other model: make it **Main** in the **Main model** box, or pick it in **Model for this chat**.
- Click **Default** to give it its own settings, such as its parameters and prompt preset, as you would for a named model.

**Default** is available for a server on your computer or your network, and for the Grok CLI, which has its own default (see [Subscription CLIs](subscription-clis.md)). A hosted API service needs a model name.

## Addresses of common local servers

A port is the numbered channel a server uses on your computer. `localhost` means this same computer, so these addresses work as written when Marinara and the server run on one computer (not in Docker, see [Marinara in Docker](#marinara-in-docker)).

| Server                | Address                     | Notes                                                         |
| --------------------- | --------------------------- | ------------------------------------------------------------- |
| Ollama                | `http://localhost:11434/v1` |                                                               |
| LM Studio             | `http://localhost:1234/v1`  |                                                               |
| KoboldCpp             | `http://localhost:5001/v1`  |                                                               |
| llama.cpp             | `http://localhost:8080/v1`  |                                                               |
| TabbyAPI              | `http://localhost:5000/v1`  | Needs its key from `api_tokens.yml` unless you turned it off. |
| vLLM                  | `http://localhost:8000/v1`  | A key only if you started it with `--api-key`.                |
| text-generation-webui | `http://localhost:5000/v1`  | Also called oobabooga. Start it with `--api`.                 |

Each named server has its own tile under **Self-hosted** that fills in this address. TabbyAPI and text-generation-webui share port 5000, so run only one of them on it, or change the port in one of them and in **Server address**.

Names that end in `.local` (such as `http://gpu-box.local:11434/v1`) work without any setting, like `localhost`.

Enter only an address you set up yourself or fully trust. A malicious server could intercept your messages and API keys.

On Windows, a running server can still be blocked. If Marinara does not detect it, Windows Defender Firewall may be blocking it. Open **Windows Security → Firewall & network protection → Allow an app through firewall**, and add Node.js or your server program.

## Test the connection

**Connect** already checked the address. To check that the model answers:

1. In the **Connections** panel, click **⋯** on the account and choose **Test**. It checks that the address is reachable and shows how long it took.
2. Under **Provider tests**, click **Send test message**. It sends a short message and shows the reply, with how many tokens it took and why it ended. **Cut off at the output limit** means **Max output tokens** stopped it.

If it passes, open a chat and pick the model in **Model for this chat**. See [Choosing a model for one chat](connecting-to-a-provider.md#choosing-a-model-for-one-chat).

If the test fails, check that the server is running with a model loaded, and that the address and port match exactly. For a server on another computer, check the steps below.

## Reach a server on another computer

Addresses such as `localhost`, `127.0.0.1` and `.local` names always work. If your model server is on another computer on your network, Marinara blocks that private address by default, and the address check says so. The person who runs the Marinara server can allow it with an environment variable, a setting the server reads when it starts.

1. Open the server's `.env` file. On a normal install it is in the Marinara project folder. For Docker and Podman, see [Server Configuration Reference](../CONFIGURATION.md#edit-the-env-file).
2. Add this line:

```
PROVIDER_LOCAL_URLS_ENABLED=true
```

3. Save the file and restart the Marinara server.
4. Use the other computer's address, such as `http://192.168.1.50:11434/v1`.

On Android, this setting is on by default when you do not set it.

## Use the model for decisions

The same model can answer decision questions, such as agent activation checks, without loading a second copy. Open **Library → Connections**, click **New connection**, open the **Decision** tab, choose **Own decision server** and type the same address. (In the classic layout, **⋯** on the model has a **Use this model for decisions** shortcut that fills it in for you.) See [Decision Models](decision-models.md#on-a-server-you-already-run).

## Requests go in task order

An OpenAI-compatible connection to a server on your own computer or home network gets two requests at a time from Marinara, in task order: agents that run before the reply, then the reply, then agents beside or after it, then everything else. One of the two is kept free for the reply, so a tracker or a memory helper never makes the reply wait behind it.

If your server runs a different number of requests at once (for example `OLLAMA_NUM_PARALLEL` in Ollama, or the parallel setting in LM Studio or KoboldCpp), click **Key, address, balance** on the connection card to open **Edit connection**, open **More options** and set **Parallel requests** to the same number (it shows 2 when empty). With two or more, trackers and background work leave one free for the reply. With 1, Marinara sends one request at a time, so a reply may have to wait for a running tracker to finish. An account for a named service, such as OpenAI, that goes through a proxy on your computer has no limit until you set one here.

## Treat as local/custom endpoint

In **Edit model**, a toggle named **Treat as local/custom endpoint** sits under **Local / custom endpoint**. It is off by default. The toggle appears only for older models that are not tied to a connection. Models you add now never show it.

Turn it on for a proxy or self-hosted server that is not a known service. It makes Marinara always attempt tool calls, and it lets Professor Mari use a backup tool method (a JSON tool protocol) in place of native tool calls only. Turn it on if Professor Mari stops after using a tool, or if your server claims OpenAI compatibility but does not handle tool calls well. If your model works without it, leave it off.

## For local power users

### Chat completion only

Marinara sends every request to the server's chat completions endpoint (`/v1/chat/completions`) as a list of messages. It has no text completion mode and no instruct templates of its own: the server turns the messages into the model's prompt format with its chat template. If replies come out in the wrong format, fix the template on the server, for example with llama.cpp's `--jinja` or `--chat-template <name>`, or the chat template setting in LM Studio, KoboldCpp or TabbyAPI.

### Which samplers reach which server

| Setting in Marinara                               | Request key                             | Notes                                                                        |
| ------------------------------------------------- | --------------------------------------- | ---------------------------------------------------------------------------- |
| **Temperature**, **Top P**, **Max output tokens** | `temperature`, `top_p`, `max_tokens`    | Every server.                                                                |
| **Frequency penalty**, **Presence penalty**       | `frequency_penalty`, `presence_penalty` | Sent when not 0.                                                             |
| **Top K**, **Min P**                              | `top_k`, `min_p`                        | Sent to custom endpoints when not 0.                                         |
| **Verbosity**                                     | `verbosity`                             | Only when the model id is a GPT-5 or GPT-6 model. Other models never get it. |
| **Stop sequences**                                | `stop`                                  | One per line in **Advanced parameters**; write `\n` for a line break.        |
| **Samplers for your own server**                  | see below                               | Each off until you turn on its switch.                                       |
| **Custom parameters**                             | any                                     | Raw JSON, for anything else.                                                 |

**Samplers for your own server** sits in **Advanced parameters** (a chat's, or the model's **Default chat parameters**) for a server of your own, on your computer, your network or the internet (a rented GPU or a tunnel). Known online services such as OpenRouter, DeepSeek or Chutes don't show it. It holds **Repetition penalty** (`repetition_penalty`), **Repetition penalty range** (`repetition_penalty_range`), **DRY multiplier**, **DRY base**, **DRY allowed length** (`dry_multiplier`, `dry_base`, `dry_allowed_length`), **XTC threshold** and **XTC probability** (`xtc_threshold`, `xtc_probability`), **Typical P** (`typical_p`), **Mirostat mode**, **tau** and **eta** (`mirostat`, `mirostat_tau`, `mirostat_eta`) and **Smoothing factor** (`smoothing_factor`). A server ignores the keys it does not know, and servers name some samplers differently: llama.cpp takes `repeat_penalty` and `repeat_last_n`, KoboldCpp `rep_pen` and `rep_pen_range`, TabbyAPI and text-generation-webui `mirostat_mode`. Put those names in **Custom parameters**:

```json
{ "repeat_penalty": 1.1, "repeat_last_n": 256 }
```

DRY's sequence breakers are a list, so they go in **Custom parameters** too:

```json
{ "dry_multiplier": 0.8, "dry_base": 1.75, "dry_allowed_length": 2, "dry_sequence_breakers": ["\n", ":", "\"", "*"] }
```

```json
{ "xtc_threshold": 0.1, "xtc_probability": 0.5 }
```

Ollama's OpenAI endpoint takes only the OpenAI settings (temperature, top P, the penalties, stop, seed). Set its other samplers and its context size in a Modelfile (`PARAMETER num_ctx 16384`) or with `OLLAMA_CONTEXT_LENGTH`.

To see what was sent, open **Peek prompt** on a reply: its header lists every setting in the request under its request key, and **Copy request JSON** copies the request body exactly as it went out.

### What the prompt contains

Peek prompt shows the messages as sent. Two things in them come from the chat mode, not from your preset:

- In a **Conversation** chat, each message starts with its time and speaker, such as `[14:05] Mari: hi`, with a date line for earlier days, and a `<context>` block tells the model the current time, date, who is online and their schedules. The model needs them for time awareness, so there is no setting to turn them off. A Roleplay chat adds neither.
- In Roleplay and Game, tracker values from agents go in a `<context>` block when the preset wraps sections in XML.

### Context size

Marinara sizes the prompt to the model's **Max context window** and drops the oldest messages to fit. Each time the app opens, it asks a server on your computer or network for the context it runs with and fills that in:

| Server                 | Where Marinara reads it                                                             |
| ---------------------- | ----------------------------------------------------------------------------------- |
| llama.cpp              | `/props` (the `-c` it was started with)                                             |
| KoboldCpp              | `/api/extra/true_max_context_length`                                                |
| TabbyAPI               | `/v1/model` (`max_seq_len`)                                                         |
| text-generation-webui  | `/v1/internal/model/info` (`truncation_length`)                                     |
| Ollama                 | `/api/ps` for a running model, otherwise a `num_ctx` set in the model's Modelfile   |
| LM Studio              | `/api/v0/models`, for a loaded model                                                |
| vLLM or another server | `/v1/models` (`max_model_len` or `context_length`), when none of the above answered |

A value you type in **Max context window** is yours: the app never changes it, and the line under the box says "Set by you". A value the server reported says "Reported by your server when the app opened", and one taken from the model list says so too.

When the server reports nothing, the model gets an assumed 32K (32,768 tokens). The Connections page shows it as "32K context (assumed)", and the model editor says so under **Max context window**. Models saved before this change keep the 128K they had (shown as assumed too, since Marinara can't tell it from one you typed). Set it to what the server really runs with. A server with a smaller context cuts the prompt itself, often from the front, so the character card and instructions can be lost without any error.

Professor Mari sends about 15,000 tokens (her instructions and tools) before your question, so she needs a model with at least 16K context, and 32K leaves room for her answers.

### Thinking models

Marinara hides a model's reasoning behind **View model thoughts** when it comes as `reasoning_content` or inside `<think>`, `<thinking>` or `<thought>` tags, or Gemma's channel markers. Add other wrappers under **Thinking tags** in **Advanced parameters**. **Reasoning Effort: Off** sends `reasoning_effort: "none"` and `chat_template_kwargs: {"enable_thinking": false}`, which turns thinking off in Qwen 3 and similar chat templates. Other levels are not sent to a model on your own server, apart from a few families that take one wherever they run (such as Kimi K3 and OpenAI's GPT-5 and later), so **Advanced parameters** shows Reasoning effort as not sent.

### Marinara in Docker

Inside a Docker container, `localhost` is the container itself, not your computer. To reach a model server on the computer that runs Docker:

1. Use `http://host.docker.internal:11434/v1` (with your server's port). On Linux, add `extra_hosts: ["host.docker.internal:host-gateway"]` to the service in `docker-compose.yml` first.
2. `host.docker.internal` is a private address, so set `PROVIDER_LOCAL_URLS_ENABLED=true` as in [Reach a server on another computer](#reach-a-server-on-another-computer).
3. Make the model server listen beyond loopback (for example `OLLAMA_HOST=0.0.0.0`, llama.cpp `--host 0.0.0.0`).

## Related guides

- [Connecting to an AI Provider](connecting-to-a-provider.md)
- [Sidecar Setup](local-model.md)
- [Decision Models](decision-models.md)
- [Server Configuration Reference](../CONFIGURATION.md)
