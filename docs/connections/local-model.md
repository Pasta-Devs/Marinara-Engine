# Built-in Model Setup

The **Built-in model** is a small AI model that Marinara downloads and runs on your own computer. It needs no API key and no online account, and nothing leaves your computer.

It is small, so it suits background helper work: tracker agents (helpers that keep track of story details), Game mode scene effects, lorebook embeddings, and decision checks. It is too weak for good roleplay or Professor Mari edits. For those, use a stronger account. See [Connecting to an AI Provider](connecting-to-a-provider.md).

You find it on the **Built-in** tab of the **Connections** panel, under **On this device**, together with the other models Marinara can run there: the **Built-in decision model**, the **Built-in model (embeddings)**, a built-in voice and the dictation model. If the **Built-in model** is missing there, you have a "Lite" install, a slimmed-down build without the local runtime.

## Download the built-in model

Before you start, make sure you have free disk space and memory (RAM) for the model. The sizes are in the table below.

1. Click **Connections** in the top bar, then click the **Built-in** tab.
2. Click **Built-in model**. It says **Not downloaded**. Its page opens.
3. Click **Runtime settings**. A window titled **Built-in model** opens.
4. Under **Which model?**, pick a model. **Gemma 4 E2B — Q8 (Best Quality)** is tagged **Recommended**. If your computer has little memory, pick **Q4_K_M**. It needs about 3.4 GB of RAM instead of 5.4 GB.
5. Click the **Download** button at the bottom. It shows the model size, for example **Download 5.0 GB**.
6. Wait. The window shows three steps: **Install runtime**, **Download model**, and **Start and test**. A runtime is the program that runs the model. Marinara installs it first when it is missing.
7. When the window shows the model name with a green dot, click **Test**. A box titled **Local test message** says **Succeeded** and shows how long the reply took.
8. Click **Done**.

The **Built-in model** row now shows its state, such as **Running**, and the jobs it does. When a message asks you to, restart Marinara completely before you use the model.

For a quick download without the window, click **Download** on the **Built-in model** row, or **Download now** on its page. Marinara downloads the smaller preset (Q4_K_M, or 4-bit MLX on Apple Silicon).

If it did not work:

- **Sidecar runtime install is disabled** (an error message). Installing the runtime is a protected action. See [Allow runtime installs](#allow-runtime-installs).
- **Local runtime failed to start.** See [Troubleshooting](#troubleshooting).
- **Download failed.** The window shows the error. Check your internet connection and free disk space, then click the download button again.

With no accounts yet, the empty **Connections** panel asks **Where do your models come from?**. Its **Built-in model** button opens the same page.

### Curated presets

The window offers two ready-made presets of Gemma 4 E2B, a small Google model. Apple Silicon computers get MLX versions instead of GGUF files. GGUF and MLX are two file formats for local models. The sizes below are what the window shows (in GB, where 1 GB is 1024 × 1024 × 1024 bytes).

| Preset                   | Download | RAM while running |
| ------------------------ | -------- | ----------------- |
| Q8 (Best Quality)        | 5.0 GB   | 5.4 GB            |
| Q4_K_M (Smaller, Faster) | 3.0 GB   | 3.4 GB            |

Apple Silicon shows two MLX presets instead:

| Preset                      | Download | RAM while running |
| --------------------------- | -------- | ----------------- |
| 8-bit MLX (Best Quality)    | 5.5 GB   | 7.0 GB            |
| 4-bit MLX (Smaller, Faster) | 3.4 GB   | 4.5 GB            |

Marinara keeps one built-in model on disk at a time. Choosing another model replaces the first one. To switch later, open the model's page, click **Runtime settings**, and click **Change model** in the **Built-in model** window. On the model's page, the buttons next to **Model** (**Q8** and **Q4**, with their sizes) switch between the presets and ask you to confirm the download size first.

### Use your own model

Under **Your own model** you can use a GGUF model from Hugging Face (a public model-sharing site) or a file on the computer that runs Marinara.

1. Click **Your own model**, then pick a tab: **Hugging Face** or **File on the server**.
2. On **Hugging Face**, type the repository name as `owner/repo`, then click **Find files**. Pick one file from the list.
3. On **File on the server**, type the full path to the `.gguf` file. Marinara uses the file where it is and does not copy it.
4. Click the button at the bottom: **Download**, or **Use this file** for a file on the server.

On Apple Silicon, **Find files** reads **Validate repo**, and the repository must be MLX-native. A GGUF file on the server still works there and uses llama.cpp instead of MLX.

## Use the built-in model for helper jobs

Click **Built-in model** on the **Built-in** tab after it is downloaded. Its page shows its state, memory use, and **Used by**, and has these controls:

| Control                                           | What it does                                                                                         |
| ------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| **Use for tracker agents (roleplay)**             | Runs the model for tracker agents. Off by default.                                                   |
| **Use for game scene analysis**                   | Runs it for Game mode scene effects such as backgrounds, music, and weather. On by default.          |
| **Use the built-in model for all tracker agents** | Points every built-in tracker agent at this model. It does not turn the agents on.                   |

If both switches are off, the model does not start on its own. The model starts when you turn on either switch, or when a chat or job uses it. When nothing has used it for 15 minutes, Marinara unloads it until something needs it again. **When unused** on the page changes that time. See [Memory Recall and Chat Summaries](../agents/memory.md) for enabling agents.

In Game mode setup, **Scene effects model** can use the built-in model. See [Game Mode: Getting Started](../game/getting-started.md).

### Lorebook embeddings

Embeddings are numbers that let a lorebook or memory recall search by meaning. For them, use the separate **Built-in model (embeddings)**. See [Use the built-in embedding model](#use-the-built-in-embedding-model).

The built-in model itself can also make embeddings. In the lorebook's **Semantic search (embeddings)** panel, pick **Built-in model** as the source. Set **Embedding endpoint** to **Mean** in its runtime settings, and turn on **Use for tracker agents (roleplay)** or **Use for game scene analysis** first, or the request fails. This path needs the GGUF runtime, so it does not work on Apple Silicon MLX. See [Semantic Search for Lorebooks](../lorebooks/semantic-search.md).

### Decision model

You can also pick the built-in model as your decision model. See [Use the built-in model](decision-models.md#use-the-built-in-model). For a purpose-built decision model that runs beside it, see [Install the Built-in decision model](#install-the-built-in-decision-model).

### Chat model

To chat with the built-in model:

1. Open a Conversation or Roleplay chat and click the model button in the chat input (the link icon).
2. In **Model for this chat**, pick **Built-in model**. It is at the bottom of the list. If the model is not downloaded yet, picking it opens its setup.
3. Send a message. The model is small, so replies can be slow, short, or low quality.

## Use the built-in embedding model

The **Built-in model (embeddings)** is a separate embedding model that Marinara runs on your own computer, with no account. It powers lorebook semantic search and memory recall. It runs on the llama.cpp program the built-in model installs, so download the built-in model first.

1. Click **Connections** in the top bar, then click the **Built-in** tab.
2. Click **Built-in model**, then scroll to **Built-in model (embeddings)**.
3. Pick a model in **Model**.
4. Click **Download** with the model's name and size, and confirm. The window lists the download size, the memory it uses and its license.
5. Click **Use for Embeddings** to make it the **Embeddings** job.

| Model | Download | Good for |
| --- | --- | --- |
| Qwen3-Embedding-0.6B (**Recommended**) | 0.64 GB | Best text results, long texts |
| EmbeddingGemma-300M | 0.33 GB | Smaller computers, shorter texts |
| Nemotron-3.5-Embed-1B | 2.06 GB | Text and pictures |

Nemotron-3.5-Embed-1B also reads pictures. With it as your **Embeddings** model, [Knowledge Retrieval](../agents/knowledge-sources.md#search-files-by-page) finds PDF pages by what they show, [Match assets by meaning](../game/game-assets.md#match-assets-by-meaning) looks at background pictures, and [background reuse](../media/illustrator-agent.md#check-pictures-with-a-decision-model) looks at your library pictures. It needs more memory (about 3.6 GB while it works) and reads a picture in about 10 to 15 seconds on a processor, faster on a graphics card. Its download also brings the newer llama.cpp program the decision models use, when your computer does not have it yet. It does not cover Polish.

**Runs on** picks **Graphics card** (the default, which falls back to the processor) or **Processor only**. **Remove files** stops the model and deletes its files.

Switching models is safe: Marinara never mixes vectors from two models. Vectorize your lorebooks and memories again after you switch. File pages, asset matching and background pictures are made again on their own. For embedding settings on accounts, see [Embeddings](providers-reference.md#embeddings).

## Install the Built-in decision model

The **Built-in decision model** is a purpose-built decision model that Marinara downloads and runs on your computer, beside the built-in model. Nothing leaves your computer. The decision model needs memory in addition to what your chat model uses. To choose which one to install, see [Which built-in decision model](decision-models.md#which-built-in-decision-model).

1. Click **Connections** in the top bar, then click the **Built-in** tab.
2. Click **Built-in model**, then scroll to **Built-in model (decisions)**. On a Lite install, the decision model has this page to itself.
3. Pick a model in the **Model** list. Under it you see its description, then **Answers** and **Reads** (see [What a model page lists](decision-models.md#what-a-model-page-lists)), its languages and licenses.
4. Click **Download** with the model's name and size. Confirm the size, hardware verdict and licenses. Nothing downloads before that.
5. Click **Use for Decision**, or click **Decision** on the **Jobs** tab and pick **Built-in model (decisions)**.

Before anything downloads, Marinara checks that your computer can run the model: the system, the processor's features, the graphics card and its libraries, and the free memory. A model that cannot run stays in the list, marked **(cannot run here)**, and says why.

Once a model has run, its page also shows **On this computer** with how long it took there: a few turns of chat, a picture, and a clip for models that read them. These times come from your own computer, so they tell you how much slower a statement gets when it asks for a picture.

To switch, pick another model in the list. A model you downloaded before is marked **(downloaded)**, and **Use this model** switches to it without downloading again.

Other controls on the page:

- **Turn off** stops the model and keeps its files. **Turn on** starts it again.
- **Runs on** picks the card on a computer with several NVIDIA cards. When you change the card, the model stops and then starts again on the new card.
- **Starts** is **When an agent first needs it** by default, or **With Marinara**.
- **Install from a repository** takes a decision model on Hugging Face as `owner/model-name`: an Open-Jev checkpoint, a GGUF that declares itself a decision model, or a Valen GGUF package. Add `:Q8_0` after the name to pick one size of a GGUF. Click **Check**. Marinara reads what the files say about themselves and shows the size and licenses. If Marinara cannot verify a repository, it refuses the repository and tells you why. Then click **Download and install this one**.
- **Remove files** deletes the model and its runtime.
- **Reinstall** appears when the installed model cannot start because its files or its runtime are missing or out of date, usually after an update. The model is marked **Needs reinstall**. Reinstalling keeps the files that are already downloaded and whole, so usually only the runtime downloads again.

A model's first answer after it starts is slower, so Marinara asks one warm-up question while it loads. If that fails, the model still starts and the first real question pays the delay. If the model stops right after starting, the page says why, for example that the processor lacks a feature it needs.

## Runtime settings

To open them, click **Runtime settings** on the model's page, or click **Settings** in the **Built-in model** window. They sit in four groups. Dropdowns and switches save at once. The number fields save when you click **Apply settings**. **Physical batch size** and **Custom GPU layers** each have their own **Apply**.

**Speed**

| Setting            | Default      | What it does                                                                                                          |
| ------------------ | ------------ | --------------------------------------------------------------------------------------------------------------------- |
| **Runtime target** | Auto detect  | Which graphics card family Marinara installs for.                                                                     |
| **GPU offload**    | Auto offload | How much work goes to the graphics card. Choose **Auto offload**, **CPU only**, or **Custom GPU layers** (1 to 1024). |

**Memory**

| Setting            | Default | What it does                                                                                                                     |
| ------------------ | ------- | -------------------------------------------------------------------------------------------------------------------------------- |
| **Context window** | 8192    | How much text the model reads at once, in tokens. 512 or more.                                                                   |
| **KV cache type**  | f16     | How the model stores what it has read. Choose f16, q8_0, or q4_0. The last two use less memory and need Flash Attention support. |

**Replies**

| Setting                 | Default | What it does                                       |
| ----------------------- | ------- | -------------------------------------------------- |
| **Max response tokens** | 4096    | The longest reply the model may write. 64 or more. |
| **Temperature**         | 0.3     | How random replies are. 0 to 2.                    |
| **Top P**               | 0.95    | A limit on word choice. Above 0, up to 1.          |
| **Top K**               | 64      | A limit on word choice. 0 to 500.                  |

**Expert**

| Setting                     | Default | What it does                                                                                                   |
| --------------------------- | ------- | -------------------------------------------------------------------------------------------------------------- |
| **Native tool calls**       | On      | Lets the model use tools. Professor Mari and custom agents need it on.                                         |
| **At once**                 | Auto    | How many requests the model works on together. Each request keeps its own copy of the context in memory. **Auto** picks 2 when there is room for both, otherwise 1, and shows its pick, such as **Auto (2 now)**. You can also choose 1, 2, 3, 4, 6 or 8. |
| **Embedding endpoint**      | None    | How the model turns text into numbers for lorebook search. Choose **Mean** for lorebook embeddings.            |
| **Physical batch size**     | 512     | Text per lorebook embedding batch. 128 to 32768. Raise it when long entries fail. Gemma often works with 1024. |

Some settings differ by system:

- **Runtime target** on Windows and Linux (x64) offers Auto detect, NVIDIA GPU, AMD GPU, Intel GPU, Vulkan GPU, CPU only, and System llama-server. Other systems offer fewer choices.
- On Apple Silicon, MLX chooses the accelerator for you. **Runtime target** and **GPU offload** show only a note, and **KV cache type**, **Native tool calls**, **Embedding endpoint**, and **Physical batch size** do not show.
- **Max response tokens** does not limit Game mode scene analysis, which has its own cap.
- **Diagnostics** in **Expert** shows the runtime build, the detected graphics card, and the last launch command.

### Allow runtime installs

Installing or reinstalling the runtime is a protected action. Windows one-click installs allow it for you. On macOS, Linux, and Docker, do one of these, then try again:

- Enter the admin secret in **Settings → Advanced → Server & updates → Admin access**. The admin secret is a second password for risky actions. You make it in **Admin access** on the server's own computer, or set it as `ADMIN_SECRET` in the server's `.env` file. See [Admin access](../REMOTE_ACCESS.md#admin-access-and-privileged-actions).
- Add `SIDECAR_RUNTIME_INSTALL_ENABLED=true` to the server `.env` file, then restart Marinara. The `.env` file is a text file in the Marinara folder. See [Edit the .env file](../CONFIGURATION.md#edit-the-env-file).

Marinara downloads only the llama.cpp, MLX, and uv versions approved for your release, and checks each file's size and SHA-256 checksum before it runs anything.

## Local speech model

The **Local speech model** (**Built-in model (dictation)** on the **Built-in** tab) turns your voice into text on your own computer for Conversation calls. It is a Whisper model, a speech-to-text model. It needs the **Calls** agent package, which you install in **Agents → Agent organizer**.

1. Click **Connections** in the top bar, then click the **Built-in** tab.
2. Click **Built-in model (dictation)**.
3. Pick a model in **Model**.
4. Click **Download** with the model's name and size.
5. Wait for the download to finish. Restart Marinara completely before you use Calls.

| Model                       | Download     | RAM while running |
| --------------------------- | ------------ | ----------------- |
| Whisper Tiny (Multilingual) | about 180 MB | about 350 MB      |
| Whisper Base (Multilingual) | about 320 MB | about 650 MB      |

Tiny is the best first choice for phones and older computers. Base is more accurate for messy speech but slower to start. Click **Remove files** on its page to remove the downloaded model. The same choices are under **Local speech model** in the **Dictation** job's settings on the **Jobs** tab. Uninstalling Calls removes it too.

Your audio stays on your computer. Only the text goes to your chat model. To use it in a call, set the call's audio input to Local Whisper. See [Conversation Audio and Video Calls](../conversation/calls.md). If you enter your own speech-to-text server in the **Dictation** job's settings instead, calls send your speech there. See [Use your own speech-to-text server](../conversation/calls.md#use-your-own-speech-to-text-server).

## Troubleshooting

| Symptom                                                                                                                          | Fix                                                                                                                                                                                                                    |
| -------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Sidecar runtime install is disabled** (an error message).                                                                      | See [Allow runtime installs](#allow-runtime-installs).                                                                                                                                                                 |
| **Local runtime failed to start.** The window shows the error and a log file path. The model's page shows **Local runtime unavailable**. | Click **Retry startup**. If that fails, click **Reinstall runtime**, or pick a different **Runtime target**. **Continue without local AI** turns off the helper switches and keeps Marinara working without the model. |
| The runtime download reports a size or SHA-256 mismatch.                                                                         | Marinara discarded the file. Update Marinara and try again. If it still fails, do not open the file yourself. Report the runtime target and the error.                                                                 |
| Lorebook search says the local model is not enabled.                                                                             | Turn on **Use for tracker agents (roleplay)** or **Use for game scene analysis**, then vectorize again.                                                                                                                |
| A Game mode banner says **Local scene helper failed to start**.                                                                  | Click **Open Built-in model** in the banner to retry, switch models, or turn off local scene analysis.                                                                                                                 |

For more help, see [Troubleshooting Marinara Engine](../TROUBLESHOOTING.md).

## Related guides

- [Connecting to an AI Provider](connecting-to-a-provider.md)
- [Decision Models](decision-models.md)
- [Connecting a Local or Self-Hosted Model](local-self-hosted.md)
- [Memory Recall and Chat Summaries](../agents/memory.md)
- [Conversation Audio and Video Calls](../conversation/calls.md)
- [Game Mode: Getting Started](../game/getting-started.md)
- [Semantic Search for Lorebooks](../lorebooks/semantic-search.md)
