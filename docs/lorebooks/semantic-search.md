# Semantic Search for Lorebooks

Semantic search lets a lorebook entry activate by meaning, not only by exact keywords. An entry keyed to "sword" can then match a message that says "blade". Use it when your writing uses many different words for the same idea.

It works with embeddings, which are lists of numbers that represent the meaning of a text. Marinara stores one embedding, also called a vector, for each entry. Building them is called vectorizing. At chat time Marinara embeds your recent messages and finds the closest entries.

Semantic search adds matches. Your keywords keep working. Keyword and semantic matches have equal priority under the budgets. When not all matches fit, the entry **Order** decides which ones are added.

## Set up semantic search

You need an embedding source first, then the **Vectors** switch, then a vectorize run.

### Step 1: Pick an embedding source

An embedding source is the model that turns text into vectors. There are three kinds:

| Source | Needs | Set it up |
| --- | --- | --- |
| **Built-in model (embeddings)** | A one-time download. Runs on your computer with no API key. | [Use the built-in embedding model](../connections/local-model.md#use-the-built-in-embedding-model) |
| **Built-in model** | The built-in chat model, already downloaded. Hidden on Lite builds. | [Built-in Model Setup](../connections/local-model.md) |
| A model with an embedding model set | A service that offers embeddings. Not every service does; if yours does not, the editor tells you to use a separate service for embeddings. | Option 1 below |

For most people the **Built-in model (embeddings)** is the simplest choice.

Option 1: an embedding model set on one of your models.

1. Open **Connections** and click the model to open **Edit model**.
2. Click **More** and find **Semantic search (embeddings)**.
3. Type an embedding model name, such as `text-embedding-3-small`. If you are not sure of the name, look in your service's documentation, or use the built-in model instead.
4. Save the model.
5. Click **Test embedding** to check. Marinara saves first, embeds a short sample, and shows the vector size, such as "1536 dimensions", or the error the service returned.

To send embedding requests through another account's key and address, pick one of its models under **Embedding provider**. The default is **Same as this provider**. If the chosen model has its own embedding model, Marinara uses it. Otherwise it uses the model name typed here.

Option 2: a built-in model. Download the **Built-in model (embeddings)** in **Connections → Built-in**, then click **Use for Embeddings**. See [Use the built-in embedding model](../connections/local-model.md#use-the-built-in-embedding-model). The built-in chat model can also make embeddings, and shows as **Built-in model** in the picker once it is downloaded.

To make one source the default for every model that sets none, open **Connections** and choose it for **Embeddings** on the **Jobs** tab. A model's own setting still wins. The default entry, **Marinara's own search**, keeps the built-in fallback.

### Step 2: Turn on Vectors

A new lorebook starts with **Vectors** off, unless you turned on **Vectors** in the **Create lorebook** window or **Vectors on for new lorebooks** in **Settings → Advanced → Features**.

1. Open the lorebook and stay on the **Overview** tab.
2. Turn on **Vectors**. With it on, entries can also be found by meaning. With it off, keywords still work and the lorebook is not vectorized.

While **Vectors** is off, the panel says "Semantic search is disabled by the lorebook-level Vectors toggle."

### Step 3: Vectorize the entries

1. In the **Semantic search (embeddings)** panel, pick a source in the dropdown. The first choice is **No semantic search**. The built-in models come next, when they are downloaded (**Built-in model (embeddings)**, then **Built-in model**), then your eligible models.
2. Click **Vectorize N missing**, for example "Vectorize 5 missing".
3. Wait. A chip shows progress, such as "8/12 entries vectorized", and turns green when all are done.

If it did not work: with no embedding model set on any model, the panel says "No connections with an embedding model configured. Set an Embedding Model on a connection first." Finish Step 1 and try again.

## The Semantic search (embeddings) panel

After you turn on **Vectors**, the panel appears on the **Overview** tab with these settings.

| Setting | What it does | Default | Range |
| --- | --- | --- | --- |
| **Query messages** | How many recent user messages to search with. 0 uses all available messages. | 10 | 0 to 100 |
| **Score threshold** | The similarity an entry needs to activate. Higher is stricter. | 0.3 | 0 to 1 |
| **Vector limit** | The most entries this lorebook can add by meaning in one reply. | 10 | 1 to 100 |

**Include character context** also searches recent character replies, separately from your messages, and keeps the stronger match. It embeds extra text and is off by default. **Query messages** then applies to character replies too.

A low **Score threshold** such as 0.2 matches more entries but risks off-topic matches. A high one such as 0.5 matches only close meanings. Start at the default.

**Vector limit** counts only meaning matches. Your normal token budgets still apply.

## Re-vectorize, delete, and skip

- **Re-vectorize N entries** appears when every entry has a vector. It rebuilds all of them after you confirm.
- **Re-vectorize all** appears when some entries have vectors and some do not. It rebuilds everything in one pass.
- **Delete vectors** removes the stored vectors only. Entry text and keywords stay, and keywords keep working.
- **No vector** on an entry skips it. Its help text says bulk vectorization skips the entry and removes any stored embedding. The entry still activates by keyword.

### After you change the embedding model

Stored vectors belong to the model that made them. After you switch models, use **Re-vectorize N entries** or **Re-vectorize all** so every entry uses the same model. A "missing only" run that returns a different vector size is refused with "Embedding dimensions changed. Use Re-vectorize all entries instead of only missing entries before switching embedding models."

At chat time Marinara embeds your messages with the embedding model set on the chat's model, or the one from its **Embedding provider**. If the chat's model sets neither, it uses the **Embeddings** job's source, or the built-in model. Entries vectorized with a different model are skipped in semantic matching. When entries were vectorized with a different model than your **Embeddings** default, the panel warns you with a count and offers **Re-vectorize with** that model. Vectorize with the same source you use in chat, and re-vectorize after any model change.

## Semantic search and the Knowledge Router

When a lorebook is vectorized, the **Knowledge Router** agent also uses meaning matches to build its shortlist. Without vectors it uses keyword matches only. See [Knowledge Sources: Retrieval and Router Agents](../agents/knowledge-sources.md).

## Related guides

- [Lorebooks Overview](overview.md)
- [Connecting to an AI Provider](../connections/connecting-to-a-provider.md)
- [Built-in Model Setup](../connections/local-model.md)
- [Knowledge Sources: Retrieval and Router Agents](../agents/knowledge-sources.md)
