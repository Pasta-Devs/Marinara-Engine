# World Maps: Setup, Authoring, and Travel

World Maps gives your story a map of places that can sit inside each other, such as a coast, a town, a district and an inn. It works in Roleplay and Game chats. Marinara always knows where the party is, and the AI uses that to stay consistent. To try it: install **World Maps** in **Agent organizer**, restart, then follow [Quick start](#quick-start).

Instead of one free-text location, the world is a set of nested places:

```text
The Shattered Coast
└── Brinewatch
    ├── Harbor District
    │   ├── Tideglass Inn
    │   └── Quest Hall
    └── Old Sewers
```

Marinara keeps an authoritative current location in this hierarchy. The current breadcrumb, exact location details, nearby destinations, and eligible linked lore can be used as context for the next response. Maps can also follow explicit movement or discovery established by the latest user message. The visible AI narration can describe the result, but it cannot move the map or invent locations by itself.

Maps can be independent per chat or linked to one account-owned shared world. Templates create independent copies that you can change separately. A shared world instead keeps one canonical hierarchy and artwork set while each linked chat retains its own current location, travel history, snapshots, and Game bindings.

## Feature overview

World Maps gives you:

- nested regions, settlements, places, buildings, floors and rooms, with breadcrumbs and an authoritative current story location;
- list, positioned-map and ordered-layer views, parent/child travel and direct links;
- travel to any connected place, one stop per turn or the whole route in one turn;
- validated movement and discovery established by your latest message;
- account-wide templates and shared worlds you can link across Roleplay and Game chats, with reviewed per-chat drafts;
- AI-assisted map drafts, and AI tools that add places, edit the ones you have and link lore to them;
- public descriptions, private model memory and lore for one place or for everything inside it;
- portable import and export with optional linked lore and artwork;
- reference images and backgrounds for locations, with reviewed batch generation of missing artwork; and
- global prompt libraries for AI map building and the runtime location insert.

Available destinations are in the model's context. With CYOA choices on, the model can offer current children or connected places as the next options. The exact choices are still model-generated.

## Choose the right map relationship

The library contains two reusable account-owned resources, while every chat keeps its own runtime location and history. World Maps tells resources apart by an internal ID, not by name. When a newly saved resource would have the same name as another one, World Maps adds **(copy)** or a number.

| Resource or state             | Owned by                        | Choose it when                                                                    | What later edits affect                       |
| ----------------------------- | ------------------------------- | --------------------------------------------------------------------------------- | --------------------------------------------- |
| **Independent chat map**      | One Roleplay or Game chat       | This story should have its own world                                              | Only that chat                                |
| **Independent template**      | Your account                    | You want a reusable starting point                                                | New copies only; existing chats do not update |
| **Canonical shared world**    | Your account                    | Several chats should use one maintained hierarchy                                 | The shared definition used by linked chats    |
| **Linked-chat draft**         | One linked chat until published | A linked story discovered or edited something that may belong in the shared world | No other chat until you choose **Publish**    |
| **Detached independent copy** | One formerly linked chat        | This story should keep its current map but stop receiving shared-world edits      | Only the detached chat                        |

Copying is not linking. **Use template**, **Add to chat**, and **Independent copy** create separate maps. **Use shared world** during Game setup and **Link to chat** in the library attach the chat to the canonical shared world.

## Quick start

1. Open **Agents**, click **Agent organizer** and install **World Maps**. Restart Marinara when prompted, because the package has server code.
2. Open a Roleplay or Game chat.
3. Open **Agents → World Maps** and enable it for the chat. You can also enable it in **Chat settings → Agents**.
4. Create the map with **Use template**, **Create with AI** or **Build manually**. Existing chats can also import a map file.
5. Review the working hierarchy, choose a starting location, turn on **Enabled** and click **Save**.
6. Open the **Story map** while chatting. Select a place, choose **Step by step** or **Travel now**, and send your next message. You can also state the party's movement in your message so Maps can validate and apply the arrival.
7. Optional: assign Gallery artwork to locations, or use **Location artwork** to review and generate missing images.

Applying a template, AI draft or imported file changes only the editor's working copy. It does not affect replies until the hierarchy is enabled and saved.

If it did not work, see [World Maps is missing from Chat settings](#world-maps-is-missing-from-chat-settings).

## Install and activate the package

The World Maps page shows the installed version and readiness, the account-wide world map library, the chat it targets and that chat's map status. Installing the package makes it available. It does not turn it on in every chat.

### Roleplay

1. Open the Roleplay chat and click **Chat settings**.
2. Turn on **Enable agents**.
3. Under **Tracker agents**, enable **World Maps**.
4. Open **Edit world map** or the **World map library**.

The library behaves the same wherever you open it. Use **Add to chat** for an independent template copy, or **Link to chat** for a durable shared world.

### Game

During Game setup, choose World Maps and then select one of its setup routes:

- **Create with AI** prepares a generated hierarchy for review.
- **Use template** opens the world library before the Game is created.
- **Build manually** starts with an editable blank hierarchy.

After choosing **Use template**, the picker shows **Shared worlds** first and **Independent templates** second:

- **Use shared world** links the new Game to that canonical account-owned world. The Game still keeps its own current location, history, snapshots, bindings, and unpublished discoveries.
- **Use template** creates a Game-owned working copy for review. It never edits the account template.

The selected resource's locations become the hierarchical starting world. A fallback regular Game map is not used instead.

You can also add World Maps to an existing Game later from **Chat settings → Agents**.

## Create and reuse map templates

Open **World Maps → Open world library**. Templates belong to your account, not one chat, so they suit reusable fandom worlds, campaign settings, dungeons and cities.

From the library you can create a template manually or with **Create with AI**, import a `.hierarchical-map.json` file, search, view, edit, export or delete a template, use **Add to chat** in an open Roleplay or Game chat, or choose **Use template** during Game setup.

Each use creates an independent working copy. Later edits to the template do not change chats that already copied it, and chat edits do not change the template.

Templates keep account-wide global gallery artwork references. When you use **Save as template** from a chat, Maps promotes referenced chat artwork to the global gallery and reuses an identical shared image when one exists. Only the artwork is shared. Each applied map is still an independent copy.

## Link chats to one shared world

Use **Shared worlds** in the World map library when several Roleplay or Game chats should read the same hierarchy. Create a blank shared world, import one, promote a template with **Make shared**, or open a saved chat map and choose **Make shared**. The last option promotes its referenced chat artwork to the global gallery, creates the shared world and links the original chat to it.

Choose **Link to chat** to attach the chat named by the library's target-chat status. The current location and any location IDs already used by campaign history must exist in the shared world. Otherwise, use **Independent copy** or first migrate the chat's current map into a new shared world.

Linked chats share only the map definition and global gallery artwork. They do not share messages, current locations, travel snapshots, Game state, Game map bindings, provider connections, or credentials.

Edits and discoveries made inside a linked chat are saved as an unpublished draft for that chat. They do not change the canonical world or other chats until you choose **Publish**. You can instead **Discard** the draft or **Detach and keep copy** to stop sharing while keeping the chat's current version. If the canonical world changes while a draft is pending, Maps reports a conflict and requires a detach or discard instead of silently overwriting either version.

When you publish, clean linked-chat editors cached in this browser tab refresh to the new canonical revision. Editors with unsaved work keep their draft and show a conflict instead of being overwritten. Reopen linked chats in other browser tabs or windows to load the new revision there.

Editing a shared world from the library updates the canonical definition directly. The shared-world editor does not offer permanent location deletion; archive locations so their stable IDs remain available. A linked chat also cannot permanently delete any location until you choose **Detach and keep copy**. A shared world itself cannot be deleted until all linked chats are detached or relinked.

Shared worlds and templates retain global gallery artwork references without copying the image file into every chat. Marinara blocks deletion of a global gallery image while a saved template, shared world, independent chat map, or linked-chat draft still references it. Remove the artwork links first when you intend to delete the asset itself.

## Detach, replace, or start over

Choose the action that matches what you want to do:

- To stop sharing but preserve the linked chat's current hierarchy, save or discard pending editor changes, then choose **Detach and keep copy**. The chat becomes independent and no longer receives canonical updates.
- To keep sharing but use a different canonical world, open the world library for the named target chat and choose **Link to chat** on the replacement. The history-compatibility checks still apply.
- To replace an independent chat map, open its editor and choose **Replace / start over**. You can save a template or export a backup first, then choose **Create with AI**, **Use template or shared world**, **Import map file**, or **Start blank**.
- To give a chat an unrelated map, use the same replacement flow. Removing and re-adding the Agent is not a map reset.

Replacement remains a working copy until **Save**. Saving a replacement clears any queued travel. Once message history refers to location IDs, Maps may reject an unrelated replacement to preserve historical breadcrumbs; in that case, keep an independent copy and expand or archive the existing map.

## Understand the map editor

On desktop, the editor shows three panes. On a narrow screen, switch between the **Hierarchy**, **Local**, and **Details** tabs.

- **Hierarchy** shows the complete tree. Selecting a location edits it. **Enter** changes the part of the hierarchy being viewed; it does not move the story.
- **Local** shows the current location's immediate children as a list, positioned map, or ordered layers. On the map, double-click a place to go inside it. On a phone, the first tap on a place selects it and the second opens its details.
- **Details** edits location text, hierarchy, lore, artwork, links, status, and Game map bindings.

The editor header contains **Build with AI** or **AI tools**, the **More** menu, the Enabled switch, and **Save**. **More** holds **Export**, **Import**, **Tidy links**, **World library** and **Settings**, which opens the World Maps page; going back from there returns you to the map. Unsaved changes are marked **Unsaved**. Leaving with unsaved work asks whether to discard it.

### What a location can contain

Each location can have:

- one parent and any number of children;
- a Region, Settlement, Place, Building, Floor, or Room type;
- a name and icon;
- a public description and private model memory;
- an awareness summary, which is saved with the map but not sent to the model (see [Which location text the model reads](#which-location-text-the-model-reads));
- lorebook links, for that place alone or for everything inside it;
- one-way or two-way direct links to other locations;
- a List, Map, or Layers child presentation;
- a location reference image and optional image-use toggle;
- a separate child-map background when using Map presentation; and
- active or archived status.

For **Map** presentation, drag children into place or enter precise X and Y positions from 0 to 100. The selected parent can also have a Gallery image behind its children. For **Layers**, give every child a distinct layer order.

Direct links can connect any valid places in the hierarchy: a ferry between towns, stairs between selected floors, a portal between worlds, or a secret passage between rooms in different buildings.

A 25-floor tower should normally model the floors as siblings under one tower, not as a 25-deep parent chain. Maps allow up to 5,000 locations and 20 hierarchy levels.

## Draft or expand a map with AI

From an empty map, click **Create with AI** or **Draft with AI**. For an existing map, click **AI tools** and stay on **Add places**. Choose **Inside** to add places within the selected location, or **Next to** to add them beside it. **Next to** the top place of your map, this can add a second world or region.

### Choose what the builder reads

Under **Build from**, choose one of these sources:

- **Game setup** uses the current setup and characters. In Game, this includes the world overview and party characters.
- **Selected lore** uses chosen lorebooks. **Strict canon** creates only lore-backed places. **Canon + expansion** permits fitting additions.

The builder does not read turn history. Add anything missing from setup or lore to **What should this world include?** or **What should be added?**

Choose a size:

| Size       | Approximate result |
| ---------- | ------------------ |
| **Small**  | 8 places           |
| **Medium** | 16 places          |
| **Large**  | 28 places          |

Generation creates a draft, not a saved map. Search or expand the complete preview, select locations, and review their paths, descriptions, private model memory, and lore provenance. Use **Edit prompt**, **Regenerate**, or **Discard draft** before continuing.

If the model returns malformed but complete JSON, World Maps makes one formatting-only repair attempt. The repair request instructs the model to preserve every generated location and value while correcting only JSON syntax. An incomplete response is not sent to repair. Instead, Maps asks you to raise the connection's **Max output tokens** or choose a smaller map size before trying again.

Click **Continue to editor** for a new map or **Add to working map** for an expansion. After campaign history refers to location IDs, Maps protects those references by allowing expansion instead of unrelated wholesale replacement.

## Change existing places with AI

**Edit places** rewrites the text of places you already have, for example after the season changes or a building burns down. It never adds, removes, moves or links a place.

1. In the map editor, click **AI tools**, then **Edit places**.
2. Under **Places**, choose **One place**, **Everything inside** or **Whole map**. One request can take up to 60 places.
3. Under **What should change?**, write your request, such as "It is winter now. Add snow outside."
4. Choose what may change: **Name**, **Public description**, **Private model memory** or **Icon**. Name and icon are off at first. In Game, maps are matched to places by name, so a renamed place can lose its match.
5. Click **Suggest edits**. Every change appears with the old text above it.
6. Untick what you do not want, click **Apply**, then click **Save** on the map.

The model reads the private model memory of the chosen places even when you do not let it change that field.

## Build or edit a map manually

From an empty map, click **Build manually**. Maps creates one broad starting location. Select it in the hierarchy, then use:

- **Add child** for a place inside the selected location;
- **Add sibling** for a place beside it under the same parent;
- **Duplicate** to copy a location subtree and then edit it; and
- **Archive** to retire a place without erasing historical references.

Set the story's initial place with **Set as starting location**. A hierarchy needs an active starting location before it can be enabled. Turn on **Enabled** and click **Save** after resolving any issues shown by the editor.

## Understand what reaches the model

Every generation with an enabled saved map receives one authoritative spatial-context block containing:

- the current breadcrumb path;
- the exact current location ID and public description;
- the exact current location's private model memory, when present;
- destinations currently reachable in one move;
- a bounded index of active known locations and their exact IDs; and
- on a turn that uses queued travel, the route the party took and the stops that remain.

The known-location index lets the response recognize an arrival elsewhere in the saved world. Nearby destinations can also inform ordinary prose or CYOA choices.

Parent names provide orientation, but parent descriptions, parent private memory and parent artwork are not inherited. Lore linked to a parent counts only when its link is set to [**Everywhere inside**](#use-one-link-for-everything-inside-a-place). If the current location is `Tower → Floor 7 → Alchemy Lab`, the model gets the lab's details, but only the names of the tower and floor.

### Which location text the model reads

Besides its name, each location has three description fields in the editor's **Details** pane. Only two of them reach the model during a story.

| Field                    | Sent with Roleplay and Game turns | Also used by                                                            |
| ------------------------ | --------------------------------- | ----------------------------------------------------------------------- |
| **Public description**   | Yes, for the current location     | The story map, AI expansions and the automatic artwork prompt           |
| **Private model memory** | Yes, for the current location     | AI expansions of that location and **Edit places**. Only the model sees it. |
| **Awareness summary**    | No                                | Nothing outside the editor. AI drafts can fill it, and exports keep it. |

If **Public description** is empty, the model is told that no description is set. It does not receive the awareness summary in its place. Put anything the model must know in **Public description** or **Private model memory**.

**Private model memory** is a saved AI-only note, not self-updating memory. Use it for secrets, atmosphere, persistent hazards, local rules, or facts that should be active only at that exact place.

## Move during a story

Maps moves the party in two ways: travel you choose on the map, and arrival that your message describes. Movement is saved with the turn, so the location matches the message history and swipe you select. Restarting Marinara should not reset the current location; switching to a message branch or swipe restores the spatial snapshot saved with that selected history.

### Choose a destination and how to travel

Select a place in the **Story map** or in the **Story location** bar, then choose how the party gets there:

| Button           | What happens when you send your next message                                                                   |
| ---------------- | -------------------------------------------------------------------------------------------------------------- |
| **Step by step** | The party moves one stop along the shortest route. Each later message moves it one more stop until it arrives. |
| **Travel now**   | The party follows the whole route and arrives at the destination in that turn.                                 |

The party does not move until you send a message, which keeps the location and the turn in sync. The reply is told which route the party took and, for step-by-step travel, which stops remain.

A route can use parents, children and available direct links. When the destination is more than one move away, the story map lists its stops under **Shortest route**. When no route connects the two places, it shows **No available route from here**.

While travel is queued, the **Story location** bar shows the destination and the travel mode, plus the **Next stop** for step-by-step travel. Click the X next to it to cancel. Choosing a different destination first asks whether to **Replace move**. If the map or the current location changes before you send, the queued travel shows **Needs review**, and Maps does not guess a new path.

Guided generation, regeneration, and continuation do not create a new user turn, so they do not use queued travel. **Impersonate** does create a user message. A successful impersonated turn therefore moves the party once; a provider failure moves nothing, and a stale move returns to review instead of changing the location.

For example, going from Floor 1 to its sibling Floor 25 with **Step by step** takes two turns: one to leave for the tower and one to enter Floor 25. **Travel now** makes the same trip in one turn. A direct link between the two floors makes it a single stop.

### Follow user-led travel and discover new places

Automatic map changes are based on your latest message:

- Direct present-tense or imperative movement by the focal party establishes arrival. “We go to the Kitchen” and “She moves into the outdoor section; we follow her” can move to matching known locations.
- Explicit arrival at or discovery of a significant named, durable, revisitable place can add it to the world. “We discover a hidden room” can create and enter that location.
- The visible response may narrate the consequence, but the AI's narration alone never moves the party or adds a location.
- Future intentions, failed or unfinished travel, mentions, NPC-only movement, imagined places, temporary camps, hallways, vehicles, and other transient details do not create or move locations.

The model still has to interpret the user's phrasing and emit a hidden Maps directive, which the application validates. Different language models may vary on ambiguous prose. Use **Travel now** for a move that does not depend on the model, or **Set current story location** to correct already-saved state.

Complete Maps movement and discovery directives are removed from streaming text and saved messages. Ordinary bracketed prose and its spacing remain unchanged. If a raw Maps directive appears in a message, update both Marinara Engine and World Maps, restart when prompted, and regenerate or remove the affected message so it is not replayed in later context.

A user-led arrival does not have to be one move away. When your message takes the party to a known place further off, such as a boat to the next town, the map follows the shortest route there in that turn. A known place that no route reaches does not move the party; add a direct link to it in the editor first.

When you send a message with travel queued, the queued travel moves the party, and Maps ignores any other move that turn, including one your message describes. To let your message decide where the party goes, cancel the queued travel before sending. If the location then changes another way while step-by-step travel is still queued, that travel shows **Needs review**. Cancel it or choose the destination again from the new location.

### Starting location versus current story location

The **starting location** is the default when a new story begins. The **current story location** is where this particular chat is now. Changing the starting location does not repair an existing chat's current position.

To correct saved state, select an active location in the editor's **Details** pane and choose **Set current story location**. This is an administrative correction, not narrated travel. It takes effect when you click **Save**, clears any queued travel, and does not rewrite earlier messages.

### Roleplay travel

The **Story location** bar appears above the message box and shows where the story is now.

1. Click the map button at the right end of the bar to open the **Story map**, or click the bar itself to list only the places one move away under **Leave**, **Enter** and **Nearby**.
2. Select a place to read its description. In the story map, use **Explore inside** or double-click a place to look inside it, and the back arrow or the breadcrumb to go back out. Looking around does not move the party.
3. Click **Step by step** or **Travel now**.
4. Send your next message. The party moves as described in [Choose a destination and how to travel](#choose-a-destination-and-how-to-travel).

On a phone, the bar is a map button. Tap it to open the story map, then tap the pin at the top of the map for the list of nearby places.

In a deeply nested map, the bar always shows your current place. It starts with "…" when the places above do not fit. Click the bar and choose what it shows under **Show in bar**: **As much as fits**, **Current place only**, **Current and two above** or **Full path**. The choice is kept on this device, and the full path is always shown under **Full path** in the same panel.

### Game travel

Game mode adds a **Hierarchical world map**. **You are here** marks the current story location. Browsing, centering, and inspecting do not move the party. Select a place, choose **Step by step** or **Travel now**, and then send the next Game turn with **Talk to party** and **Talk to GM** turned off.

When the latest user message establishes the party's arrival, the generated Game response can emit the hidden command that updates the hierarchical location. The GM, party, scene art and eligible storyboard reference then use the current location's details.

## Hierarchical world map versus the regular Game map

Game can contain two map systems:

- **World Maps** is the authoritative story or world location, such as `The Shattered Coast → Brinewatch → Tideglass Inn`.
- A regular Game grid or node map is local or tactical detail inside that story location and also participates in Game time and weather.

When World Maps owns Game startup, its selected template or reviewed draft supplies the starting world. The regular Game map is not sent to the model or used as a fallback hierarchy.

For advanced setups, a hierarchical location can bind to a whole Game map, one grid cell, or one node. Selecting a bound Game position stages the corresponding hierarchical move; unbound positions keep normal tactical behavior. Save the hierarchy before editing bindings. Clearing a binding does not delete either map.

## Add visual identity to locations

Location references and child-map backgrounds are independent even when they reuse the same Gallery image.

| Artwork                      | Purpose                                                                                                                 | Sent to image generation?                                                                                 |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| **Location reference image** | Anchors the visual identity of the exact current place. Choose chat or shared global gallery art, or create with AI.    | Yes, when **Use for Roleplay illustrations and Game storyboards** is enabled and the request is eligible. |
| **Child map background**     | Appears behind movable child locations for a parent using Map presentation. Each map layer can have its own background. | No. It is display-only.                                                                                   |

Character or persona references keep the people in the scene consistent. The location reference keeps the place consistent. When supported by the provider, combining them helps keep both characters and backgrounds consistent across images.

The image pipeline adds this instruction when an eligible location reference is attached:

> Location handling: an attached location reference image is available. Use it to set the scene location.

Providers have their own reference-image limits. Explicit request references and character references can reduce how many automatic references fit.

### Set one location reference

Select a location in the editor and open **Location reference image**.

- **Choose artwork** assigns a reviewed image from the current chat or the shared global gallery. The picker labels each source.
- **Create with AI** opens an editable establishing-image prompt and saves the result to Gallery before you decide whether to use it.
- **Use for Roleplay illustrations and Game storyboards** controls whether the selected image participates in eligible generation.

For a parent using Map presentation, open **Child map background** separately. Choose a Gallery image, then position it behind the child markers. This image is never sent to a provider merely because it is displayed on the map. Use square artwork, for example 1024 × 1024 px, to match the 100 × 100 coordinate grid. The editor and runtime use the same square canvas.

When one Gallery image fills both roles, **Remove reference only** keeps it as the child-map background. Use **Reject both and create replacement** when the image is wrong for both roles. After generation, **Use for both** assigns the new image as the location reference and child-map background in one step.

### Generate missing location artwork in a batch

The editor's **Location artwork** section finds locations missing references or child-map backgrounds.

1. Click **Review requests**.
2. Review the request count before spending provider requests.
3. Confirm the image connection, model, Engine style, campaign-art-style state, saved image instructions, and output size.
4. Edit every positive and negative prompt if needed.
5. Cancel the review, or click **Generate N images** to confirm.
6. Review the generated artwork in the working map and click **Save**.

Each distinct missing image is a separate provider request. Large worlds can be slow or expensive, so the review stays scrollable and keeps the request count visible. Existing artwork is reused without another request when possible. A new image becomes the location reference and also the child-map background when that map needs one.

Missing includes a saved Gallery link whose image no longer exists. If you edit the location while generation is running, Maps applies the result only to the artwork roles that are still missing. A newly selected replacement, reference toggle, background position, archive state, and unrelated draft edits are not overwritten by the completed request.

The exact edited positive and negative prompts shown in review are sent to the provider. Positive prompt material is not copied into the negative prompt.

## Customize the automatic artwork prompt

Open **Settings → Images & video → Prompt overrides** and select **Maps location artwork**. This is the global template used when Maps previews and generates automatic location artwork. Variables use `${variableName}` syntax and can be inserted from the editor.

| Variable                                            | Meaning                                                    |
| --------------------------------------------------- | ---------------------------------------------------------- |
| `${locationName}`                                   | Location name                                              |
| `${locationDescription}`                            | Exact location's public description                        |
| `${locationType}`                                   | Region, Settlement, Place, Building, Floor, or Room        |
| `${locationPrompt}`                                 | Complete fallback establishing prompt prepared by Maps     |
| `${parentLocationName}`                             | Direct parent name, or empty at the root                   |
| `${parentLocationDescription}`                      | Direct parent's public description, or empty               |
| `${locationPath}`                                   | Full root-to-location breadcrumb                           |
| `${genre}` / `${genreLine}`                         | Raw or punctuated Game genre; empty outside Game           |
| `${campaignArtStyle}` / `${campaignArtStyleLine}`   | Campaign style only when **Use campaign art style** is on  |
| `${imageInstructions}` / `${imageInstructionsLine}` | Raw or formatted image instructions saved in Chat settings |

The built-in template uses the exact location prompt plus optional genre, campaign style, and saved image instructions. It intentionally does not include the parent description or full path by default, which avoids forcing a parent landmark such as a tower into every child or floor image.

Common customizations:

- Remove `${genreLine}` if the Game genre should not appear in automatic map artwork.
- Keep `${campaignArtStyleLine}` only if the per-chat **Use campaign art style** toggle should control that material. When the toggle is off, the variable is empty.
- Add `${parentLocationName}`, `${parentLocationDescription}`, or `${locationPath}` only when the provider needs that broader context.
- Use **Reset to default** to restore the built-in template.

The Engine style profile and global positive and negative image settings are applied after this template. They remain part of the shared Illustrator/image workflow rather than Maps-specific settings. If unexpected text remains in the negative prompt, inspect the global negative image setting and the editable review field.

## Link lore to locations

World Maps uses lore in two ways:

1. The AI builder can read selected lorebooks while drafting or expanding.
2. A saved location can activate entries while the story is there.

To attach runtime lore, select the location, open **Linked lore**, search the available entries, attach the desired entries, and save.

Choose **Open** on a linked entry to leave the map workspace and open its lorebook. A clean workspace closes directly. If the map has unsaved changes, save first or explicitly confirm that the draft can be discarded; World Maps never opens the lorebook behind the still-visible map editor.

A link counts for that one place. Lore attached to Brinewatch does not activate at the Tideglass Inn, unless you attach it there too or use **Everywhere inside**.

### Use one link for everything inside a place

An entry about a whole town or building belongs to every place in it. Link it once, to the town or building, and tick **Everywhere inside** below the entry in **Linked lore**. The entry then also activates at every place inside. Those places show it in their own **Linked lore**, with the name of the place it comes from.

If you linked such an entry place by place before, open **More → Tidy links**. It finds entries linked to most of the places inside another place and offers one link instead. It names every place that would newly get the entry, and no place loses one. Untick what you want to keep, apply the rest and click **Save**.

### Let the AI suggest links

1. In the map editor, click **AI tools**, then **Link lore**.
2. Under **Places**, choose **One place**, **Everything inside** or **Whole map**.
3. Tick the lorebooks to read and click **Suggest links**.
4. Review the suggestions, untick what does not fit, then click **Add** or **Apply** and **Save** the map.

The model reads the chosen entries whole. A large lorebook makes a large request, and on a model with a small context window (how much text it can read at once) the longest entries are shortened to fit. One request can read up to 400 entries. If some were left out, the result says how many, and you can choose fewer lorebooks. Existing links are never removed.

Current-location lore does not need a keyword match, but it does not bypass lorebook controls. Disabled or chat-excluded books and entries remain unavailable, and entry conditions, timing, probability, and token budgets still apply. Missing references remain visible in the editor so they can be repaired or detached.

## Advanced Maps prompt settings

The main **Agents → World Maps** page owns two global prompt systems:

- **Generation prompt** is a named Roleplay/Game library for AI map drafts and expansions. Each chat can select an option independently. The resolved preview uses live setup, character, lore, and map context without making a model request.
- **Turn prompt insert** controls the global Roleplay/Game system text that presents the current location during ordinary turns. Marinara keeps its own `<spatial_context>` wrapper and the required variables around it.

The **Connection override** on the same page affects AI map drafts and expansions. Leave it empty to use the current chat connection. These settings do not replace the separate **Maps location artwork** override under global Generation settings.

These controls are intended for advanced customization. Preserve required variables and use the resolved previews before saving.

## Import, export, and archive safely

### Export a portable map

Use **Export** from a chat, template, or shared-world editor to download the working hierarchy as a `.world-map.json` file. Before downloading, choose how much linked lore to include in the file:

| Lore option                  | What the file contains                                                                                                |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| **Map only**                 | The hierarchy and readable location-to-lore provenance, but no lorebook content. Missing entries cannot be recreated. |
| **Map + linked entries**     | Only entries linked by the map and the folder paths needed to organize them. This is the recommended portable option. |
| **Map + complete lorebooks** | Every entry and folder from each linked lorebook, including material unrelated to the map.                            |

Review the listed lorebooks, entry count, estimated size, and expandable location-to-lore mapping before sharing the file. Complete lorebooks may contain private or unrelated notes.

Leave **Include map artwork** enabled to bundle referenced location images and child-map backgrounds in the same file. Disable it when you want a smaller backup. `.hierarchical-map.json` files also import.

### Import a map and restore portable lore

Use **Import** to load a hierarchy into a chat working copy, independent template, or shared world. When the file contains lorebook content, **Restore portable map lore** previews four groups: **Exact IDs**, **Unique content**, **Need a choice**, and **New entries**.

An exact entry ID is authoritative only when it belongs to the destination lorebook. An ID from another source is ambiguous rather than an automatic match; choose the exact destination `Lorebook → Entry (ID)` row or **Import a new copy**. Otherwise, World Maps reuses an entry only when its complete portable content and settings have one unique match. A name alone is never enough.

Choose the overall import strategy after reviewing the expected outcome:

- **Import separate copies** reuses no entries. It creates independent provenance-labelled lorebooks such as `Original Lorebook - Map Name (World Map)`, adding **(copy)** or **(copy N)** to avoid a library name collision.
- **Reuse matches & import the rest** keeps exact and unique matches, applies your choices for ambiguous rows, and creates new lorebooks only for entries that still need importing.

After import, Maps lists the concrete lorebooks it reused and created. Created copies remain in the Lorebooks library if the map is later deleted. The main Lorebooks view refreshes immediately.

Bundled artwork is also restored and its image links are remapped. Chat-owned artwork returns to the destination chat's Gallery. Shared artwork is reused from the global gallery when the same image already exists, or added there once when a template or shared reference needs it.

Review the imported map and click **Save** to make it authoritative. Import does not save immediately. A **Map only** export can preserve readable lore provenance and existing exact-ID links, but it cannot recreate deleted lorebooks or entries because their content is not in the file.

Once campaign history refers to a map, imported changes must retain existing location IDs. Add or update locations instead of replacing the hierarchy with unrelated IDs.

### Archive or permanently delete locations

Archiving preserves old references. Before archiving a location:

- move or archive its active children;
- choose another active starting location if needed; and
- choose an active replacement if it is the current runtime location.

Archived locations can be restored from the Details pane. World Maps also offers **Delete permanently** for an archived location or fully archived branch when it is safe to remove. The editor disables that action when the location is the saved starting or current story location, appears in message history, has a Game map binding, is the destination of queued travel, or belongs to a chat that is still linked to a shared world. The shared-world and template editors do not offer permanent location deletion. Resolve the named dependency first, detach the linked chat when appropriate, or keep the location archived.

Permanent deletion removes the location from the working draft and cleans up its hierarchy and direct-link references when you click **Save**. Closing without saving still discards the deletion. Deleted locations no longer appear in exports; archived locations that remain protected continue to be exported so their stable IDs can support history and linked data. Do not edit exported JSON to bypass these protections.

## Troubleshooting

### World Maps is missing from Chat settings

Install the package and restart Marinara. The chat must be Roleplay or Game. Turn on **Enable agents**, then enable **World Maps** under **Tracker agents**.

### Add to chat or Link to chat is missing from the world library

Open a Roleplay or Game chat before opening the library. It names the target chat and shows **Add to chat** for templates or **Link to chat** for shared worlds. During Game setup the matching actions are **Use template** and **Use shared world**. If **Use shared world** is missing while shared worlds are listed, the browser may still run an older package client. Save or discard the open map editor, close it, save any unrelated work in other tabs, hard-refresh Marinara once and reopen Game setup.

### Game setup used the wrong or fallback locations

Choose **Use template**, then confirm **Use template** for an independent copy or **Use shared world** for a link before you finish setup. Review and save the Game map.

### A linked chat still shows an older shared world

Editors in the tab where you publish refresh on their own. A chat with unsaved or unpublished changes keeps its draft and shows a conflict. Reopen chats in other tabs or windows to load the new revision.

### The map cannot be enabled

Create at least one active location and set an active starting location. Fix every issue shown at the top of the editor, then enable and save again.

### AI map generation is unavailable or fails

- Make sure the chat or the **Connection override** on the World Maps page has a working language-model connection.
- Save or discard editor changes before reopening the AI builder. For an expansion, choose an active target. For lore-grounded generation, select at least one enabled, non-excluded lorebook.
- If Maps says the response ended before complete JSON, raise the connection's **Max output tokens** or choose a smaller map size. Maps does not repair incomplete responses.
- If Maps reports malformed JSON, it already tried one syntax-only repair. Try again. If the model keeps failing, use another connection or model.

### The current location did not follow a message

Automatic movement needs your latest message to directly establish the party's arrival, and the model to produce a valid hidden Maps directive. AI narration alone, intent, discussion, failed travel, NPC-only movement and temporary places do not move the marker. A known place moves the marker only when a route on the map reaches it. Try a direct phrase such as "We go to the Kitchen." To move without relying on the model, select the place in the **Story map**, click **Travel now** and send your message.

### The current location changed after reopening the chat

Check which message branch and swipe are selected. The location follows the snapshot saved with that history. If the history is right but the marker is wrong, open the editor, select the correct active location, choose **Set current story location** and click **Save**.

### Queued travel says Needs review

The map or the current location changed after you queued the travel. Click the X to cancel it, open the story map, check the route and choose **Step by step** or **Travel now** again.

### Step-by-step travel does not advance

Each message you send moves the party one stop, and the **Story location** bar then shows the **Next stop**. Regeneration, continuation and guided generation do not send a new message, so they do not move the party. In Game, a message sent with **Talk to party** or **Talk to GM** turned on does not use queued travel. Turn it off and send again. If a sent message does not advance it, cancel the travel and choose the destination again from the current location. If the saved location is wrong, use **Set current story location** and **Save**, which clears the queued travel.

### This chat should use a completely different map

Open the editor and choose **Replace / start over**. Save a template or export first if needed. If the chat is linked and should keep its hierarchy, use **Detach and keep copy** first. Removing and re-adding World Maps does not erase its map.

### A place shows No available route from here

No path of active parents, children and available direct links connects the current location to that place. Add a direct link in the editor, or restore an archived place on the way. Browsing the map never moves the party.

### Automatic artwork prompts include unwanted material

- Game genre always appears: open **Settings → Images & video → Prompt overrides → Maps location artwork**, remove `${genreLine}` and save.
- Campaign style appears when it should be off: check **Chat settings → Illustrator → Use campaign art style**. When off, `${campaignArtStyle}` and `${campaignArtStyleLine}` are empty.
- A parent landmark appears in every child image: avoid `${parentLocationDescription}` and `${locationPath}` in the template unless needed.
- The negative prompt has unexpected text: edit the negative field before confirming, then check the global negative image setting. The Maps template builds only the positive prompt.

### A location reference is not used in images or storyboards

Check that the Gallery image still exists and **Use for Roleplay illustrations and Game storyboards** is on for the exact current location. A child-map background is display-only and cannot stand in for a reference unless the same image is also set as the location reference.

### The model ignores the map

Check that World Maps is active for the chat, the hierarchy is **Enabled**, your changes are saved and a current location shows in the **Story location** bar. The **Turn prompt insert** resolved preview helps with diagnosis.

### Linked lore does not activate

Check that the entry is attached to the exact current location and that the entry and lorebook are enabled and not excluded from the chat. Lore linked to a parent counts only when **Everywhere inside** is ticked for that link. For an imported map, check the import summary. **Map only** includes no lorebook content, so import a file exported with **Map + linked entries** or **Map + complete lorebooks**, then choose the exact match, ambiguous destination or separate copy.

## Related guides

- [Agents: AI Helpers for Your Chats](agents-overview.md)
- [Downloadable Agents Reference](built-in-agents.md)
- [Lorebooks](../lorebooks/overview.md)
- [Roleplay Mode: Getting Started](../roleplay/getting-started.md)
- [Game Mode: Getting Started](../game/getting-started.md)
- [Game Mode: Map, Time, and Weather](../game/map-time-weather.md)
