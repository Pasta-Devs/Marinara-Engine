# Connecting a Local or Self-Hosted Model

This guide connects Marinara Engine to an AI model that runs on your own computer or server, through a program such as Ollama, LM Studio, KoboldCpp, or llama.cpp. For the small model Marinara runs by itself, with no separate server, see [Built-in Model Setup](local-model.md).

## Set up a Custom connection

In the app, this kind of account is called **OpenAI-compatible**. It means the server accepts the same request format as the OpenAI chat API. Ollama, LM Studio, KoboldCpp, and llama.cpp all do.

Before you start, install a model server, start it, and load a model in it. For example, download Ollama from `ollama.com` and follow its steps to pull a model. Marinara connects to the server and does not start it for you. The server answers requests at a web address on your computer, called an endpoint.

1. Click **Connections** in the top bar, then click **Add**. The **Add account** window opens.
2. Click your server (type its name in **Search providers** or click the **Text** chip): **Ollama**, **LM Studio**, **KoboldCpp**, or **llama.cpp**. These tiles have the tag **Self-hosted**. For any other server, click **OpenAI-compatible address**.
3. Check **Server address**. For the four named servers it is filled in. For another server, type its address. See the table below. A full chat address that ends in `/chat/completions` also works. Marinara uses the part before it.
4. Leave **API key (optional)** empty. Most local servers need no key. To name the account, type a **Name (optional)**.
5. Click **Connect**. Marinara tests the address. **Connected** means it reached the server.
6. Under **Found in … — use it for:**, tick the jobs your server should do, such as **Main** (writing your chat replies), and click **Done**. Or click **Skip** to keep the account without giving it a job. When you opened Add from a new chat, the window shows the models your server reports instead: pick one, or type a model ID in **Search or enter model ID…**. To add more models, click **⋯** on the account and choose **Add model**.

The panel now shows the account. Test it before you rely on it (see [Test the connection](#test-the-connection)).

If it did not work:

- **Marinara could not reach** the address. Check that the server is running and that the address and port match. **Continue anyway** saves the account without a passing test.
- The address is on another computer. See [Reach a server on another computer](#reach-a-server-on-another-computer).

For a speech server you run, such as Kokoro or AllTalk, see [Your own speech server](../media/tts-setup.md#your-own-speech-server).

## Use whatever model the server has loaded

A local or self-hosted server can answer with the model it has loaded, so its account can hold a **Default** model. Default sends no model name. It always uses the model you have loaded in Ollama, LM Studio, KoboldCpp, or llama.cpp, even after you switch models there.

- A new account for a server on your computer or network starts with a **Default** model.
- To add one later, click **⋯** on the account and choose **Add model**. **Default** is the first row.
- Use **Default** like any other model: give it a job such as **Main** on the **Jobs** tab, or pick it in **Model for this chat**.
- Click **Default** in the panel to give it its own settings, such as its parameters and prompt preset, as you would for a named model.

**Default** is available for a server on your computer or your network, and for the Grok CLI, which has its own default (see [Subscription CLIs](subscription-clis.md)). A hosted API service needs a model name.

## Addresses of common local servers

A port is the numbered channel a server uses on your computer. `localhost` means this same computer, so these addresses work as written when Marinara and the server run on one computer.

| Server | Address |
| --- | --- |
| Ollama | `http://localhost:11434/v1` |
| LM Studio | `http://localhost:1234/v1` |
| KoboldCpp | `http://localhost:5001/v1` |
| llama.cpp | `http://localhost:8080/v1` |

Enter only an address you set up yourself or fully trust. A malicious server could intercept your messages and API keys.

On Windows, a running server can still be blocked. If Marinara does not detect it, Windows Defender Firewall may be blocking it. Open **Windows Security → Firewall & network protection → Allow an app through firewall**, and add Node.js or your server program.

## Test the connection

**Connect** already checked the address. You can test it again, and test the model itself.

1. In the **Connections** panel, click **⋯** on the account and choose **Test**. It checks that the address is reachable and shows how long it took.
2. Click your model in the panel. The model editor opens.
3. In the **Provider tests** card, click **Send test message**. It sends a short message and shows the reply.

If both pass, open a chat and pick the model in **Model for this chat**. See [Choosing a model for one chat](connecting-to-a-provider.md#choosing-a-model-for-one-chat).

If a test fails, check that the server is running with a model loaded, and that the address and port match exactly. For a server on another computer, check the steps below.

## Reach a server on another computer

Addresses such as `localhost` and `127.0.0.1` always work. If your model server is on another computer on your network, Marinara blocks that private address by default. The person who runs the Marinara server can allow it with an environment variable, a setting the server reads when it starts.

1. Open the server's `.env` file. On a normal install it is in the Marinara project folder. For Docker and Podman, see [Server Configuration Reference](../CONFIGURATION.md#edit-the-env-file).
2. Add this line:

```
PROVIDER_LOCAL_URLS_ENABLED=true
```

3. Save the file and restart the Marinara server.
4. Use the other computer's address, such as `http://192.168.1.50:11434/v1`.

On Android, this setting is on by default when you do not set it.

## Use the model for decisions

The same model can answer decision questions, such as agent activation checks, without loading a second copy. Click **⋯** on the model in the panel and choose **Use for…** → **Decision**. The **Decision** choice appears for an OpenAI-compatible model that has a model name. See [Decision Models](decision-models.md#on-a-server-you-already-run).

## Requests go in task order

An **OpenAI-compatible** account for a server on your own computer or home network gets two requests at a time from Marinara, in task order: agents that run before the reply, then the reply, then agents beside or after it, then everything else. One of the two is kept free for the reply, so a tracker or a memory helper never makes the reply wait behind it.

If your server runs a different number of requests at once (for example `OLLAMA_NUM_PARALLEL` in Ollama, or the parallel setting in LM Studio or KoboldCpp), open **Edit account** → **More options** and set **Parallel requests** to the same number. With two or more, trackers and background work leave one free for the reply. With 1, Marinara sends one request at a time, so a reply may have to wait for a running tracker to finish. An account for a named service, such as OpenAI, that goes through a proxy on your computer has no limit until you set one here.

## Treat as local/custom endpoint

In **Edit model**, a toggle named **Treat as local/custom endpoint** sits under **Local / custom endpoint**. It is off by default. The toggle appears only for older models that are not tied to an account. Models you add now never show it.

Turn it on for a proxy or self-hosted server that is not a known service. It makes Marinara always attempt tool calls, and it lets Professor Mari use a backup tool method (a JSON tool protocol) in place of native tool calls only. Turn it on if Professor Mari stops after using a tool, or if your server claims OpenAI compatibility but does not handle tool calls well. If your model works without it, leave it off.

## Related guides

- [Connecting to an AI Provider](connecting-to-a-provider.md)
- [Built-in Model Setup](local-model.md)
- [Decision Models](decision-models.md)
- [Server Configuration Reference](../CONFIGURATION.md)
