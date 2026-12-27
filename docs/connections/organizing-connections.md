# Organizing Connections

This guide covers keeping your connections and models tidy on the **Connections** page (**Library → Connections**): starring, sorting, editing, removing, Shuffle, folders and export. To add an account, see [Connecting to an AI Provider](connecting-to-a-provider.md).

## The connection list

Below **Main model**, the page shows one card per connection. A card lists the models you starred, with **Browse all … models** and **Key, address, balance ›** at the bottom. **On this device** holds [Sidecar](local-model.md), the built-in model, and the other parts Marinara runs on its own computer. A model row shows its name and badges such as the job it does (**Main**, **Agents**, **Images**), **tuned** for a model with settings of its own, its price, or **Plan** for models included in a subscription. A local or self-hosted connection can also list **Default**, which reads "Whatever model the server has loaded" and has no star. See [Use whatever model the server has loaded](local-self-hosted.md#use-whatever-model-the-server-has-loaded).

Above the cards, more tools appear as your list grows:

- **Search connections and models** filters the list as you type. It shows once you have about eight models or three connections.
- **All kinds** narrows the list to **Chat**, **Images**, **Video** or **Voice** connections. It shows once you have more than one kind.
- **By connection** / **By folder** shows once you make a folder (see [Folders](#folders)).

Some connections reach models from several makers, such as NanoGPT or a proxy. Their models are grouped under headings such as **via NanoGPT**.

### Connection actions

Click **⋯** on a connection's row:

| Action | What it does |
| --- | --- |
| **Edit connection** | Opens its settings: **Name**, **Address**, **API key**, **Use this connection** (turn it off without deleting it), **Usage and balance**, and **More options** with **Requests per minute** and **Parallel requests**. The key and address are checked as you type. Connections that can't be checked that way, such as sign-in and media services, have a **Test connection** button instead. **Delete connection** is in the editor's **⋯** menu. |
| **Replace key** | Pastes a new key. If the old key is on other connections, Marinara asks whether to update them too. |
| **Add model** | Opens the connection's model list. |

To delete a connection, open **Edit connection**, click **⋯** at the top and choose **Delete connection**. In the classic layout, **Delete connection** is at the bottom of the window. Marinara asks you to confirm and lists what uses its models, under **Used by**: chats, agents, models, and jobs. Click **Delete with its N models** to remove the connection and its models. Those chats and jobs then need another model. If a model cannot be removed, the editor lists it under **This connection still has models. Remove these first:**. Open each one and remove it.

### Provider icons

Each connection shows its service's icon. The icons come with Marinara and are never loaded from the internet. A custom address shows the icon of a known server or gateway when its address or name contains one, such as Ollama, LM Studio, KoboldCpp, Bifrost, or LiteLLM. Otherwise it shows the first letter of its name. In the classic layout you can choose your own: click an account's picture, then pick a service logo, upload an image, or use letters.

## Starred models

A star marks the models you want to find fast. Starred models are listed under **Starred** near the top of every model picker: the **Model for** windows of the **Jobs** page, **Model for this chat**, and the model fields in **Chat settings** and the agent editor.

To star a model, click its star on its row, or in the connection's **Add model** list. Giving a model a job also saves it.

To unstar a model, click its star again. Marinara removes the model and shows **Undo** for a few seconds. The model stays, without its star, when a chat uses it, it has a job on the **Jobs** page, it has its own settings, or it is the last model of its connection. The message names the reason.

## Editing and removing a model

Click a model row to open **Edit model**, with all of its settings. **Export model** saves it to a file (see [Export and import](#export-and-import)). To give a model a job, click that job on the **Jobs** page (**Jobs ›** under **Main model**) and pick it there.

On a computer, you can drag a model row onto a chat to use that model in the chat.

### Model actions

Click **⋯** at the end of a model row, or right-click the row:

| Action | What it does |
| --- | --- |
| **Open** | Opens the model's settings. |
| **Duplicate** | Makes a full copy with the same settings. You stay on the list; the message that confirms it has **Open**. |
| **Move to folder** | Puts the model in a folder (see [Folders](#folders)). When it is in one, the folder's name follows in brackets. |
| **Move to connection…** | Moves the model to another connection. It then uses that connection's key. Its name, picture, jobs, and chats move with it, and service options reset. |
| **Make default for…** | Gives the model a job, the same as picking it on the **Jobs** page. A check mark shows the jobs it already has. |
| **Move to account…** | Moves the model to another account. It then uses that account's key. Its name, picture, jobs, and chats move with it, and service options reset. |
| **Move to folder** | Puts the model in a folder (see [Folders](#folders)). |
| **Duplicate** | Makes a full copy with the same settings and opens it. |
| **Add to Shuffle** / **Remove from Shuffle** | See [Shuffle](#shuffle). A model in the pool shows a **Shuffle** tag on its row. |
| **Export** | Saves the model to a file. |
| **Remove** | Deletes the model after you confirm. The confirmation lists what uses it. |

## Folders

Folders group your models, for example **RP** and **Work**. A model sits in one folder.

1. Click **⋯** on a model and choose **Move to folder**.
2. Pick a folder, or click **New folder…**, type a name, and click **Create**.
3. To see your folders, change **By connection** to **By folder** in the menu next to the sort menu.

In **By folder**, each folder lists its models with their connection's name, and models in no folder are under **Not in a folder**. Click **⋯** on a folder, or right-click it, to rename or delete it. The same menu has **New subfolder** and **Move folder**: folders can hold folders, see [Folders inside folders](../characters/library-organization.md#folders-inside-folders). A folder inside another shows inside it. Deleting a folder keeps its models: they and its subfolders move to the folder above it, or under **Not in a folder**. The classic panel shows the same folders, and also lets you give a folder an icon and a color.

## Shuffle

Shuffle lets a chat pick a different model each time it writes a reply. Use it to spread requests across several services or models.

1. Click **⋯** on each model you want in the pool and choose **Add to Shuffle**.
2. In a chat, open **Model for this chat** from the chat input, or **Chat settings → Connection → Model**, and choose **Shuffle**.

Each reply then picks a random model from your Shuffle pool.

### Pick some models more often

Every model in the pool has the same chance unless you give the models weights. Use weights when one model should write most replies and the others should add variety.

1. Open **Settings → Advanced → Timeouts & retries** and turn on **Weighted Shuffle**. You can also search Settings for `weighted`.
2. In a chat, open **Model for this chat** and choose **Shuffle**.
3. Type a weight in the box next to each model in the pool, then press <kbd>Enter</kbd> or click outside the box.

A model's chance is its weight divided by the total of all the weights. With weights 1, 4 and 2, the three models write on average 1, 4 and 2 of every 7 replies. The percentage next to each box shows that share. A model that is waiting for review, or whose connection is off or needs a key, shows **Skipped** instead of a percentage, because Shuffle does not pick it. Point at **Skipped** to see why.

A new model starts at 1. A weight can be any number from 0.001 to 1000. A number outside that range changes to the nearest one, so 0 becomes 0.001. A share under 0.1% shows as `<0.1%`. To take a model out of the pool, untick it. When you turn **Weighted Shuffle** off, the weights are kept but not used, and every model has the same chance again.

If the model a reply picked fails and **Main** has an **If it fails** model, that model writes the reply instead. A notice names the model that failed and a short reason, such as "key rejected", "rate limited", or "not found", with the error code when the service sent one. The reply keeps a small **Fallback** label. Tap it, or point at it, to see the same line again.

A pick in **Model for this chat** changes only that chat. To change the model for new chats, click **Main model** at the top of the Connections page.

## In the classic layout

The classic Connections panel has a few more tools. Switch to it with **New layout** in **Settings → Appearance → Theme**, and switch back the same way. Both layouts use the same connections.

- **⋯** on a model also has **Change picture**.
- **⋯** on a connection also has **Test**, **Select models** (move or delete several at once), **Duplicate** and **Turn off** / **Turn on**.
- **More actions** (three dots) at the top of the panel has **Fold all connections**, **Open all connections**, **Show only Off or Needs key** and **Show cost badges**.

## Export and import

You can export connections to a file to back them up or move them to another install, then import them later.

> **Warning:** Exports never include API keys. After you import, open each connection and enter its key again. Never share a key with anyone.

- **Export one model:** open it with **Edit model** and click **Export model**.
- **Export everything:** click **Export all connections** (the upload icon next to **Import**) at the top of the Connections page. Marinara reminds you that the file has no keys. Click **Export**.
- **Import:** click **Import** at the top of the Connections page. Drop one or more files (`.json`, `.jsonl`, or `.zip`) on the window, or click to browse. This includes the `marinara-connections.zip` you exported. Each imported connection has an empty key until you fill it in.

One model downloads as a `.connection.json` file. Several download together as `marinara-connections.zip`. Stars are included. The service's model catalog is not included, so it loads again the first time you open the connection's models.

## Related guides

- [Connecting to an AI Provider](connecting-to-a-provider.md)
- [Chat Settings Overview](../chats/chat-settings.md)
