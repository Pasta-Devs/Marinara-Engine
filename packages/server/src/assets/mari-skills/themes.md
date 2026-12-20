---
name: Themes and CSS
description: Read before creating, editing, activating or reviewing a custom CSS theme, or explaining what it restyles.
---

# Themes and CSS

Purpose: create, edit or activate a custom CSS theme, and know what its CSS does to the interface. A theme is one document-wide `<style>` for the whole app, stored raw and cleaned only at injection.

Actions: reads `theme.list|active|get`; writes `theme.create|update|setActive` (aliases `theme.set`, `theme.activate`; a `themes.` prefix is normalized). There is no `theme.delete` — never claim you removed a theme; that is the Theme Library trash control. `mari themes` mirrors this in the CLI (`--apply` for writes).

## What the CSS can reach

The active theme is one `<style>` in the document head for the entire app — not scoped to chat, not shadow-DOM, not per-panel: what it matches, it repaints. The server keeps the raw string, so a stored theme is not "already safe".

Kept on purpose, because a theme may repaint the app: `position: fixed`, `:has()`, `content:`, `!important`, global `@keyframes`/`@property` names and theme-token overrides. It can overlay, hide, move or imitate any control, an approval card included — so never hide, move, fake or cover a control (approval cards, dialogs, composers, inputs, placeholders), keep text legible, and never present a theme as a way to change behaviour, permissions or approvals. It changes paint and layout, which is exactly why it can hide a control.

Removed at render, silently, so the theme just looks different with no error:

- `url()` outside the `data:` allowlist becomes `url(about:invalid)`; allowed types are `image/`, `font/`, `application/font*`, `application/x-font*`.
- `@import` and `@namespace` are stripped; `@font-face` survives only with at least one `url()`, all of them font `data:` URIs, and no `local()`.
- `expression(`, `javascript:`, `vbscript:`, `behavior` and `-moz-binding` are removed; `:visited` becomes `:link`; an `image-set()` holding a `var()` or an external URL is rejected whole.
- Escaped keywords are decoded before the checks, comments are stripped, and a literal `</style>` is inert text, not a breakout.

Embed images and fonts as `data:` URIs, and expect no warning when a vector is dropped.

**A theme for the app sets tokens in `:root`** (and in `[data-theme="light"]` / `[data-theme="dark"]` for each scheme): the core colours (`--background`, `--foreground`, `--primary`, `--card`, `--sidebar`, `--border`…) and the theme tokens and part hooks listed in `docs/appearance/theme-author-guide.md` (`--mari-font-*`, `--mari-top-bar-*`, `--mari-app-backdrop`, `--mari-ambient`, `--mari-weather-*`, `[data-mari-part="…"]`). A name that is in neither that guide nor this handbook, such as `--mari-window-accent`, is read by nothing and changes nothing on screen. For how the theme should look and what to check, read `builtin-theme-design` too.

Public hooks: `.mari-window`, `.mari-drawer`, `.mari-window-bubble`, the `--mari-window-*` and `--mari-drawer-*` variables (`--mari-window-font-family` sets lettering; `--mari-window-ornament` replaces or, as `none`, hides the title ornament) and `data-presentation` (`window`, `sheet`, `menu`). Chat surfaces add `.mari-chat-style-surface|conversation|text|control` and `--mari-chat-*`, which override the window variables; conversation bubbles keep their own shape. The three chat-widget colour options are independent and **off by default**: they participate only when `data-chat-widget-apply-colors="true"`, so setting a variable alone does nothing. Dottore and Prof. Mari are chat-widget presets, not theme rows — a theme can repaint them, not activate as one.

Floating panels (Settings, Chats and the editors in their own window) have their own hooks: `.mari-snap-float`, `.mari-snap-float__panel`, `.mari-snap-float__header` and `data-snap-float` (`free`, `left`, `right`, `max`) on `.mari-snap-float`. The `.mari-window` hooks do not reach them. Paint only; never hide or cover a control with them.

## Which token paints which surface

The variable table's labels undersell two tokens. Before changing a colour or an opacity, find the surface here:

- `--sidebar` paints the sidebar, a docked panel and every floating panel window (`.mari-snap-float__panel`), always; and the editor pages (`.mari-editor-shell`) in dark mode with the Default visual theme, where they use `--background` otherwise. It is the panel knob.
- `--card` paints cards, the boxes inside editors and the chat controls (it feeds `--marinara-chat-chrome-*`). Chat windows read `--mari-window-bg`, then the chat-widget preset's `--mari-widget-custom-background` / `--mari-widget-bg` (the Mari and Dottore presets set it), and only then `--card`: to repaint them under a preset, set `--mari-window-bg`.
- Menus (`.mari-menu`: right-click menus, lists and pickers, the chat box's menus, yours, pop-ups, hints, help bubbles, and the sheets menus open as on phones) read `--mari-menu-bg`, then `--mari-window-bg`, then `--card` (with Use widget colors in chat on, the chat's own menus read the widget style's background before `--card`); `-text`, `-border`, `-radius`, `-shadow` and `-backdrop-filter` work the same way. Style windows and menus together with `--mari-window-*`, menus alone with `--mari-menu-*`. With Tint menus with the accent color on (Settings → Appearance, off by default), a see-through wash of the accent lies on top; `--mari-menu-tint` gives it another color (one color, no gradient). The hovered row is a faint shade of the menu's text, not `--accent`. `--mari-chat-bg`, `-text` and `-border` set on `:root` do not reach menus; `--mari-chat-font-family` reaches the chat's own menus while Use widget font in chat is on.
- `--popover` paints only a few small buttons; `--background` the page behind everything.
- **Inside Settings** (`.mari-settings-panel-chrome`), `--background` and `--secondary` are set to `--sidebar`, so `--background` changes nothing there, and the section cards are `bg-[var(--background)]/55`: a translucent `--sidebar` compounds (`.65` reads as about `.36` on the cards).

For "more opaque" or "easier to read", raise `--sidebar` first, then `--card`, then the `--mari-window-*` colours, and keep `--background` opaque. When a change moves nothing, look for a scope that remaps the token before blaming the theme, and say which surface each token you changed paints.

## Write contract

- An **applied** theme write returns `readBack` (`verified`, `mismatch`, `unavailable`), `setActive` included; a dry run or a blocked plan returns none. Never tell the user you must re-read after an applied theme write; on `mismatch` read and report the difference, on `unavailable` read before claiming success.
- `theme.create` writes unless you send `apply: false`; `theme.update` and `theme.setActive` need `apply: true`: sent without `apply` they are refused, and `apply: false` returns `mode: "dry-run"` with nothing written.
- **`apply` is top-level only.** It is read from the command arguments, never from `data`, `patch` or `theme`: a create with `data.apply:false` still writes, and an update with `patch.apply:true` still previews. Both fail silently.
- `theme.create` may activate in the same plan: `activate: true` (or `active: true`) clears every other row and inserts this one active; absent, it is inactive. Create inactive unless the user asked you to switch it on, and send them to **Library → Settings → Appearance → CSS Themes** to try it.
- Only `name` and `css` are written; an update keeps the theme package (pictures, fonts, credits, thumbnail, suggested settings). Add a picture with `mari images generate --target theme-image --theme <id> --name <name>` (the prompt is sent as written, without the user's style profiles or prefixes), then `mari images assign --asset <id> --target theme-image --theme <id> --name <name> --apply`; the CSS uses it as `url("theme:name.webp")`. `mari images adjust --source <asset-id>` crops, trims, clears a flat background, resizes, flips, rotates or tints a preview first. `theme.get` lists pictures by name and size, never their data.
- **Starter themes** (ids starting `starter-`) are read-only gallery downloads: an update is refused, and the id prefix is reserved. The user makes an editable copy with **Clone + Edit** in CSS Themes (it keeps the pictures). Copying a starter's CSS into `theme.create` loses its art.
- `id` is top-level only (`id`/`themeId`) and a caller id is used as-is. `data.id`, `isActive`, `createdAt` and `updatedAt` are dropped. Create fields in `data`: `name`, `css` (both required non-empty), `installedAt`, `activate`. Update fields in `patch`, `data` or `theme`: only `name` and `css` are read, and top-level copies override the record.
- `theme.list` returns summaries with `cssLength` (characters, not bytes), never the CSS; read one row with `theme.get` or `theme.active`. `list` takes `active: true` and `limit` (default 50, max 1000).
- Caps: name 200 characters (checked on `app_data` too); CSS 256 KiB (262144 UTF-8 bytes), enforced on the REST path only — `app_data` will store CSS the Theme Library can then never save. Stay far under it.
- **`css` replaces the whole stylesheet.** An update that sends one changed rule deletes every other rule: `theme.get`, change the rule in that text, send all of it back.
- When the output limit is small (your workspace rules say so, or a reply was cut at it), a stylesheet cannot go in parts, because every update replaces all of it: keep it to `:root` token overrides and a few hook rules. When the look needs more than one reply holds, say so and offer a smaller version; never send a cut stylesheet.
- Dropped on their own: blank `css` or `name` on update (so **you cannot clear a theme's CSS** — send replacement CSS), `installedAt` and `activate` on update, unknown keys. An update whose only fields were dropped throws `theme.update needs a patch with name or css`. A taken id blocks a create (`Theme id <id> already exists`); a duplicate name and CSS still inserts and only notices `A theme with the same name and CSS already exists`.
- A zero-change apply (identical CSS, re-activating the active row) writes nothing and returns `readBack` `unavailable` with `no applied changes to read back`.

## Workflow

1. `theme.list` for ids, then `theme.get` for the row you will touch — done when you hold its full `css` text. Skip the list when the id is known.
2. Read `docs_read` on `docs/appearance/custom-css-themes.md` before writing CSS you have not seen there, and reuse its class, variable and `data-` names — done when every selector you write appears there or in the reach section above. Re-read the reach section before any rule that positions, hides or covers something.
3. Write the stylesheet as one string, preferring `:root` token overrides and public hooks; one line is fine, escaped newlines are normalized on read.
4. Create with `activate: true` when the look should apply now, otherwise inactive — done when the write returns `readBack` `verified` and you have named the tokens you changed.

## Activation

"Active" is one row with `isActive` true in the server's `custom_themes` table: one install-wide setting synced to every device, never per-chat or per-character. Per-chat styling is Card CSS, a separate mechanism with a stricter sanitizer; never offer a theme as a per-chat change. `theme.setActive` plans over every row, so the target turns active and all others inactive in one reversible change card. When your switch to a theme is applied, the user's tab puts the previous theme back on the server and asks **Keep this theme?** for 15 seconds, the same as picking it in CSS Themes: Keep makes it active everywhere, no answer goes back. So right after a switch, `theme.active` can still name the previous theme; tell the user to press Keep rather than re-sending the switch. Switching to Default never asks. Deactivate with no id, or with `default`, `none`, `null` or `off` (case-insensitive) — Default Theme, not an error. An unknown id is `Theme not found`. `setActive` never edits CSS or the name.

A theme created with one of those reserved ids (`none`, `default`, `off`, `null`) stores fine but can never be activated: `setActive` reads the id as "deactivate". Pick a real id.

Do not describe activation as admin-gated: on the REST route it is deliberately open while create, update and delete are privileged, and the `theme.*` path does not consult that gate — report what the action returned instead of asserting a permission rule.

The Theme Library activates on save and leaves activation alone when editing. A backup or profile import brings every theme in inactive — `N active custom theme(s) will be imported inactive so profile CSS cannot take effect before review.` — so activate explicitly after a restore.

## Per-chat Card CSS

A card styles its own chat with `<style>` blocks inside its **Creator Notes**, extracted at render as one `#marinara-card-css` element. There is no CSS action: write the note with `character.update` (or `persona.update`), splicing the block into the existing text, `apply:true`.

- **You cannot turn it on.** The switch is **Chat settings → Card Theming** (`cardCssMode`: `disabled`, `exclusive` or `chat`) and only that panel writes it. In Roleplay chats the section is always there (it also holds the inline name-color switch), but the mode buttons appear only when a card carries a `<style>` block. Send the user there, say which mode you wrote for, and ask them to reload before judging.
- The browser sanitizes at render, silently: `position: fixed` becomes `absolute`, `:has()`/`!important` and theme-token declarations are dropped, and `display`, `visibility`, `opacity`, `transform` and `content:` survive. Write paint only — never a rule that covers, hides or imitates a control. There is no byte cap; keep it small, it is parsed on every render.
- Reuse the class, variable and `data-card-css` names from `docs/appearance/card-css-theming.md`; do not invent selectors from the theme variables.

## Errors and fixes

Wording is exact; a `readBack` status is not an error.

| Message                                                                                                                                                    | Fix                                                              |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| `theme css is required (none was sent): send a non-empty "css" top-level, or inside "data".`                                                               | A theme cannot be created empty; send at least one rule.         |
| `theme id is required (none was sent): send a non-empty "id" or "themeId" top-level. If you do not know it, use the matching list or search action first.` | Resolve the row before reading or updating it.                   |
| `theme.update needs a patch with name or css`                                                                                                              | Every field sent was dropped or unknown; send a real change.     |
| `Theme not found`                                                                                                                                          | The `setActive` target does not exist; re-list before switching. |
| `Theme name must be 200 characters or fewer`                                                                                                               | Shorten the name.                                                |
| `Theme id <id> already exists`                                                                                                                             | Choose another id, or update that row.                           |
| `A theme with the same name and CSS already exists`                                                                                                        | A notice only; the row was still created.                        |

## Worked example

One `app_data` call per line, ids pinned: create and activate in one call, check it, then the requested accent change — the whole stylesheet with one value changed — and a return to Default.

```
{"action":"theme.create","id":"mari-aurora","data":{"name":"Aurora Nocturne","css":":root { --background: #0a0a12; --primary: #b388ff; }","activate":true},"reason":"Adds the Aurora palette the user asked for.","apply":true}
{"action":"theme.list","limit":5}
{"action":"theme.get","id":"mari-aurora"}
{"action":"theme.update","id":"mari-aurora","patch":{"css":":root { --background: #0a0a12; --primary: #c4a0ff; }"},"reason":"Brightens the accent the user picked.","apply":true}
{"action":"theme.setActive","id":"none","reason":"Returns to the Default theme.","apply":true}
```

Read the results in order: the create returns `verified` with `mari-aurora` active and no other row active; `theme.list` shows `cssLength` and no `css`; the update returns `verified` and keeps `--background`, because it resent the whole stylesheet; the last line leaves no active row. The same update without `apply` would return `mode: "dry-run"`, write nothing and show the user nothing — never send one as a preview.

## Where the detail lives

For tokens, parts, pictures, backdrops, day/night and the safety rules, read `docs_read docs/appearance/theme-author-guide.md` (start at `Colour tokens`, `Hooks`, `Pictures`, `Day and night`, `Safety`); for weather, `docs/appearance/theme-weather.md`. For a card's own styling read `docs_read docs/appearance/card-css-theming.md` at `How Card Theming works`, `The scoping rule`, `What you can style` and `What you cannot style`. Then `docs_read` in `docs/appearance/custom-css-themes.md`: `What a custom theme is`, `Creating a theme`, `Activating a theme`, `The CSS variable reference`, `Which variable paints which surface`, then `Styling chat windows and drawers` with its `Classes`, `Data attributes` and `Variables` headings, `Styling floating panels`, then `Size and name limits` and `Themes and Card CSS`. In `docs/appearance/appearance-settings.md`: `Chat Buttons & Windows`, `Theme` (Custom Mouse Pointer and `Reset Appearance`, which turns off any active custom theme). `Who can change themes` in custom-css-themes.md: installing needs the admin secret from another device, picking an installed theme does not.
