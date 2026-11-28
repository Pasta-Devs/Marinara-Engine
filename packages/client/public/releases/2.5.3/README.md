# v2.5.3 announcement media

Screenshots and recordings for the in-app What's New. All of them were captured from a production build of `release/v2.5.3` (`pnpm build`), run with `pnpm start` on throwaway local instances. Each capture used its own data folder (`DATA_DIR`/`FILE_STORAGE_DIR`), `MARINARA_GIT_BRANCH=staging`, a local mock text model and a local mock AUTOMATIC1111 image server. A network guard refused every connection that did not go to this machine, so no real or paid model, image or music service was called and no real API key was used. The browser was full Chromium, driven by Playwright, with onboarding, What's New, the intros and Professor Mari's visits turned off beforehand, and the accent color held steady.

- **Stills:** captured at 1440×900 CSS px with device scale factor 2, then downscaled to 1600 px wide as JPEG (quality 85).
- **Recordings:** captured with a Chrome DevTools screencast at 1440×900 and encoded to H.264 MP4 at 1280 px, 30 fps, with no audio. The visible cursor is a page overlay added for the recording.

The capture scripts, the mocks and the seeding script are kept outside the repository in the agent's scratch folder. They are not needed to use these files.

## Demo world and art

Everything shown is original. **Brinewick** is a harbour town on the Glasswater Coast, with the Sorrel Point lighthouse, the Tidewright Guild hall on Ropewalk Quay and the Moonfish Night Market on the old pier. The characters are **Ines Marrow** (lighthouse keeper), **Dov Hartigan** (guild quartermaster) and **Nell Quillon** (night-market cook), and the persona is **Rowan Ashby**, an apprentice cartographer. The four lorebooks are Brinewick Harbour, The Tidewright Guild, Moonfish Night Market and Sorrel Point Lighthouse, and the ruleset is Tides of Brinewick.

The pictures are flat, storybook-style vector illustrations drawn in code for these captures: the portraits, the lorebook covers, the quay background and the harbour at dusk. They contain no text, brands, real people or characters from other works. The edited harbour picture was made by the mock image server, which paints its layer (paper lanterns in the sky) only inside the painted mask, as an inpainting service does.

## Files

| File                   | What it shows                                                                                                                                                                                                                  |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `one-sidebar.mp4`      | The Chats sidebar on the right, then Characters and Lorebooks opening in the same sidebar, then **Desktop sidebar side** set to **Left**: the sidebar moves left and the top bar mirrors. 14 s.                                |
| `one-sidebar.jpg`      | The Characters sidebar docked on the left beside a Roleplay chat, with the mirrored top bar.                                                                                                                                   |
| `picture-edit.mp4`     | A chat picture opened in its lightbox: **Regenerate image**, **Edit image**, a mask painted over the sky, **Inpaint image**, then stepping between Version 1 and Version 2. The success toast is hidden for the capture. 15 s. |
| `picture-versions.jpg` | The edited picture as Version 2 of 2 with the version arrows.                                                                                                                                                                  |
| `mari-float.mp4`       | Professor Mari turned into a floating window with **Float Prof. Mari**, dragged by her header and docked at the right edge, where the chat makes room. 12 s.                                                                   |
| `mari-float.jpg`       | Professor Mari docked at the right edge beside the chat.                                                                                                                                                                       |
| `ui-editor.mp4`        | The **UI Editor**'s **Pick on screen** highlighting parts of the app, then a character's message picked and its background colour and corners changed live. 15 s.                                                              |
| `lorebook-library.jpg` | The Lorebook Library with the four lorebooks' covers and The Tidewright Guild open in the detail pane.                                                                                                                         |
| `lorebook-sets.jpg`    | **Lorebook Sets** in the Lorebooks panel, with the Brinewick Gazetteer set and its four lorebooks.                                                                                                                             |
| `rulesets-builder.jpg` | The **New ruleset…** form filled in with a name, a summary, **Highest d6** dice, three stats and three skills. It was closed with **Cancel**.                                                                                  |
| `rulesets-chat.jpg`    | A Roleplay chat playing by the Tides of Brinewick ruleset, with a Lore Check dice card from a real Engine roll and the Ruleset window listing each member's sheet.                                                             |
