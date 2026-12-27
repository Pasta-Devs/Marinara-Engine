# Organizing Connections

This guide covers keeping your accounts and models tidy in the **Connections** panel: collapsing, starring, moving, removing, folders, Shuffle, and export. To add an account, see [Connecting to an AI Provider](connecting-to-a-provider.md).

On a computer, the **Connections** panel can float in its own window. It opens wide enough to show a model's settings, a device or another model list next to the account list. See [Float a panel beside your work](../chats/windows-and-layouts.md#float-a-panel-beside-your-work-computer).

## The account list

The **Accounts** tab of the panel lists your accounts. Each account shows its picture, name, number of models, and address. When an account needs your attention, a label next to its name says why: **Off**, **Needs key**, **Low balance** (less than 1 left in its currency), or **No credit left**. When Marinara can read an account's balance or plan usage, it shows them in **Edit account**, under **Usage and balance**. A model row shows the model's picture, its name, and badges such as the job it does (**Main**, **Agents**, **Images**), **Custom settings**, its price, or **Plan** for models included in a subscription. The models Marinara runs on this device are on the **Built-in** tab. See [Built-in Model Setup](local-model.md).

Click an account's row to fold its models away, and click again to show them. Marinara remembers which accounts you folded.

At the top of the **Accounts** tab, **Add** opens **Add account** and **Import / Export** opens **Import / Export Connections** (see [Export and import](#export-and-import)). The search box, **Search N models**, filters the list as you type. **Sort accounts**, next to it, sorts the accounts: **Manual order** (drag to reorder), **A-Z**, **Z-A**, **Newest**, or **Oldest**. **New Folder** adds a folder (see [Folders](#folders)).

**More actions** (three dots) next to the search box has these items:

| Item | What it does |
| --- | --- |
| **Select models** | Lets you move, export or delete several models at once. |
| **Export all accounts** | See [Export and import](#export-and-import). |
| **Fold all accounts**, **Open all accounts** | Folds or opens every account. |
| **Group by account**, **Group by folder** | Switches how models are grouped. See [Folders](#folders). |
| **Show only Off or Needs key** | Lists only accounts that need attention. The option appears only when an account needs attention. |
| **Show cost badges**, **Prices, plan badges and balances** | Shows each model's price, and the plan badges and balances Marinara reads from your services. |

Some accounts reach models from several makers, such as NanoGPT or a proxy. Their models are grouped under headings such as **via NanoGPT**.

### Account actions

Click **⋯** on an account's row:

| Action                     | What it does                                                                                     |
| -------------------------- | ------------------------------------------------------------------------------------------------ |
| **Edit account**           | Opens its settings, including **Name**, **Address**, **API key**, and **Use this account**.      |
| **Replace key**            | Pastes a new key. If the old key is on other accounts, Marinara asks whether to update them too. |
| **Test**                   | Checks the key and shows the result.                                                             |
| **Add model**              | Opens the account's model list.                                                                  |
| **Select models**          | Lets you move or delete several models at once.                                                  |
| **Duplicate**              | Adds a copy of the account with copies of its models.                                            |
| **Turn off** / **Turn on** | Stops or resumes Marinara using the account.                                                     |
| **Delete account**         | See below.                                                                                       |

To delete an account, click **Delete account**. Marinara asks you to confirm and lists what uses its models, under **Used by**: chats, agents, models, and jobs. Click **Delete with its N models** to remove the account and its models. Those chats and jobs then need another model. If a model cannot be removed, the editor lists it under **This account still has models. Remove these first:**. Open each one and remove it.

In **Edit account**, **Test account** checks the key, **Usage and balance** shows plan usage, and **More options** has **Requests per minute** and **Parallel requests**.

### Provider icons

Each account shows its service's icon. The icons come with Marinara and are never loaded from the internet. A custom address shows the icon of a known server or gateway when its address or name contains one, such as Ollama, LM Studio, KoboldCpp, Bifrost, or LiteLLM. Otherwise it shows the first letter of its name. To choose your own, click an account's picture, then pick a service logo, upload an image, or use letters.

## Starred models

A star marks the models you want to find fast. Starred models are listed under **Starred** near the top of every model picker: the **Model for** windows of the **Jobs** tab, **Model for this chat**, and the model fields in **Chat Settings** and the agent editor.

To star a model, click its star in the account's **Add model** list, or choose **Star** in the model's **⋯** menu. Giving a model a job also saves it.

To unstar a model, click its star again. Marinara removes the model and shows **Undo** for a few seconds. Marinara keeps the model, without its star, if a chat uses the model, the model has a role in **Jobs**, the model has its own settings, or it is the last model of its account. The message names the reason.

To change the order, click **Edit order** beside **Starred** in a model picker, then drag a model by its grip. Models from different accounts can be mixed in any order. With the keyboard, focus a grip and press **Alt + Up** or **Alt + Down**. Click **Done** when you finish. While you edit the order, clicking a model does not pick it. The order is saved with your other settings, so every device shows the same order. An account's own **Starred** list uses the same order. A model you star later is added to the end.

## Model actions

Click **⋯** on a model row:

| Action                                       | What it does                                                                                                                                   |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| **Use for…**                                 | Opens a list of jobs. Click one to give the model that job, the same as picking it on the **Jobs** tab. A tick marks the jobs it already has. |
| **Edit model**                               | Opens its settings. Clicking the model row does the same.                                                                                      |
| **Move to account…**                         | Moves the model to another account. It then uses that account's key.                                                                           |
| **Folder**                                   | Puts the model in a folder.                                                                                                                    |
| **Duplicate**                                | Makes a full copy with the same settings.                                                                                                      |
| **Add to Shuffle** / **Remove from Shuffle** | See [Shuffle](#shuffle).                                                                                                                       |
| **Change picture**                           | Opens the picture choices.                                                                                                                     |
| **Remove**                                   | Deletes the model after you confirm. The confirmation lists what uses it.                                                                      |

When you move a model, its name, picture, jobs, and chats move with it, and service options reset.

On a computer, you can drag a model row onto a chat to use that model in the chat.

### A model's settings window (computer)

On a computer, a model's settings open in a floating window, not over a dimmed screen. The rest of Marinara stays usable while it is open.

- Drag the window by its header and resize it at its edges. Drop it on the left or right edge of the screen to dock it there, or on the top edge to fill the screen. It opens where you left it, for every model.
- Open a model from a floating **Connections** window, and that window moves into the sidebar while the settings are open. The model list stays visible in the sidebar, so you can switch models.
- Click another model in the list to show its settings instead. If you have unsaved changes, Marinara asks first: **Keep editing**, **Discard**, or **Save & close**.
- When the window is wide, the settings sit in two columns, so there is less to scroll.
- **Escape** or the **×** closes it. If the **Connections** window moved into the sidebar, it returns to its floating window in the same position, and the sidebar shows what it showed before. On a phone, a model's settings still open as a sheet.

## Folders

Folders group your accounts and models, for example **RP** and **Work**. Choose **Group by folder** in **More actions** to show them.

To file a whole account, drag its card onto a folder, or click **⋯** on the account and choose **Folder**. The account's models move with it, and models you add to the account later go into the same folder. An account with no models yet can go in a folder too.

A model can also sit in a folder of its own, apart from its account. That folder then shows a second card of the account with just that model, and the chat's model chooser lists it there too. If you move the account later, that model stays in its own folder. To put the model back on the main card, choose the account's folder for it, or drag its card onto that folder.

1. Click **⋯** on a model and choose **Folder**.
2. Pick a folder, or click **New folder…**, type a name, and click **Create**.

A folder can have an icon and a color. To rename or delete a folder, open its **⋯** menu. The same menu has **New subfolder** and **Move folder**: folders can hold folders, see [Folders inside folders](../characters/library-organization.md#folders-inside-folders). Deleting a folder keeps its accounts and models: they move to the folder above it, or under **Not in a folder**.

## Shuffle

Shuffle lets a chat pick a different model each time it writes a reply. Use it to spread requests across several services or models.

1. Click **⋯** on each model you want in the pool and choose **Add to Shuffle**.
2. In a chat, open **Model for this chat** from the chat input, or **Chat Settings → Connection → Model**, and choose **Shuffle**.

Each reply then picks a random model from your Shuffle pool.

### Pick some models more often

Every model in the pool has the same chance unless you give the models weights. Use weights when one model should write most replies and the others should add variety.

1. Open **Settings → Advanced → Features** and turn on **Weighted Shuffle**.
2. In a chat, open **Model for this chat** and choose **Shuffle**.
3. Type a weight in the box next to each model in the pool, then press <kbd>Enter</kbd> or click outside the box.

A model's chance is its weight divided by the total of all the weights. With weights 1, 4 and 2, the three models write on average 1, 4 and 2 of every 7 replies. The percentage next to each box shows that share. A model that is waiting for review, or whose account is off or needs a key, shows **Skipped** instead of a percentage, because Shuffle does not pick it. Point at **Skipped** to see why.

A new model starts at 1. A weight can be any number from 0.001 to 1000. A number outside that range changes to the nearest one, so 0 becomes 0.001. A share under 0.1% shows as `<0.1%`. To take a model out of the pool, untick it. When you turn **Weighted Shuffle** off, the weights are kept but not used, and every model has the same chance again.

If the model a reply picked fails and **Main** has an **If it fails** model, that model writes the reply instead. A notice names the model that failed and a short reason, such as "key rejected", "rate limited", or "not found", with the error code when the service sent one. The reply keeps a small **Fallback** label. Tap it, or point at it, to see the same line again.

A pick in **Model for this chat** changes only that chat. To change the model for new chats, set **Main** on the **Jobs** tab.

## Export and import

You can export accounts to a file to back them up or move them to another install, then import them later.

> **Warning:** Exports never include API keys. After you import, open each account and enter its key again. Never share a key with anyone.

- **Export one model:** open it with **Edit model** and click **Export model**.
- **Export some or all:** click **Import / Export**, then **Export**. Tick the models you want and click **Export (N)**. To export every account at once, open **More actions** and choose **Export all accounts**. Marinara reminds you that the file has no keys. Click **Export**.
- **Export selected models:** choose **Select models** in **More actions**, tick the models, then click **Export** in the bar at the bottom.
- **Import:** click **Import / Export**, then **Import**. Drop one or more files (`.json`, `.jsonl`, or `.zip`) on the window, or click to browse. This includes the `marinara-connections.zip` you exported. Each imported account has an empty key until you fill it in.

One model downloads as a `.connection.json` file. Several download together as `marinara-connections.zip`. Stars are included. The service's model catalog is not included, so it loads again the first time you open the account's models.

## Related guides

- [Connecting to an AI Provider](connecting-to-a-provider.md)
- [Chat Settings Overview](../chats/chat-settings.md)
