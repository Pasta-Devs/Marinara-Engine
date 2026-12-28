# Optional multiplayer

Track the original room work in [#6790](https://github.com/Pasta-Devs/Marinara-Engine/issues/6790) and party play in [#10984](https://github.com/Pasta-Devs/Marinara-Engine/issues/10984).
This document records the implementation boundary and proof requirements. It is
not a claim that multiplayer is available or that a platform has passed testing.

## Smallest architecture

One host owns a fresh shared chat, the saved game state and its AI connections.
The host chooses the human and AI roster without a fixed participant or card count.
Conversation, Roleplay and Game retain their existing modes. No old private transcript becomes shared through an invitation.

The selected transport is a dedicated HTTPS listener with small JSON actions and
bounded long polling. Fastify, Node HTTPS and Zod are already installed. WebRTC
would add signaling, ICE/TURN configuration and mobile host-tab lifetime concerns;
WebSocket would require another server dependency and streaming parser. Private
shared chats use HTTPS, so neither addition is needed. This is the only room transport.
The listener registers room operations only, never the normal Engine API.
The connection is direct guest-to-host with no central relay. An invitation does
not grant either peer access to the other's files, libraries, settings, credentials
or unrelated chats. Keep the normal Engine administration port private; only the
separate room port belongs in the invitation.

The guest's own trusted Engine connects to the host. TLS must pass certificate
chain and hostname validation; the invitation additionally pins the host's
certificate fingerprint. Verify that binding before sending a password or persona.
Do not follow redirects, fall back to HTTP, disable certificate validation, or
automatically configure router forwarding. The host can set `MULTIPLAYER_SSL_CERT` and `MULTIPLAYER_SSL_KEY` for the room. When both are empty, the listener uses the existing `SSL_CERT` and `SSL_KEY` pair. A partial override blocks hosting. See [HTTPS setup](../settings/multiplayer.md#prepare-the-hosts-https-address).

The guest view is trusted bundled code in an opaque-origin sandbox, with no
network, downloads, navigation, storage, native bridge or administrative hooks.
An authenticated MessageChannel carries only validated room projections and a
small explicit action union. The parent supplies local presentation preferences;
peers cannot supply styles, code, URLs to fetch or arbitrary API calls. A shared scene carries a fixed number of color or audio samples. The receiver draws pixels on a canvas or plays samples through Web Audio on request.
Peer text is rendered as text. Existing rich chat renderers are outside this
boundary. The Android wrapper injects a native bridge into every frame and must
remain unavailable as a guest until a bridge-free context is implemented and
verified on a physical device.

## Trust boundaries

| Boundary                               | Enforcement                                                                                                                      |
| -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Local administrator to room controller | Existing Basic Auth, CSRF, host validation and native local-auth checks remain intact.                                           |
| Guest Engine to peer listener          | HTTPS, fingerprint binding, separate room password, approval, expiring random sessions, bounded requests.                        |
| Peer to trusted guest                  | Strict versioned schemas on both receiving sides, bounded projections, opaque sandbox and restrictive CSP.                      |
| Participant to chat/game state         | Derive identity and ownership from the authenticated session; never accept a peer-selected role, route or generation request.    |
| Room to generation and tools           | Host-owned operation mapping, existing generation lock, explicit room command/tool policies and Game readiness barrier.          |
| Shared state to transcript             | Allowlist visible fields; exclude credentials, debug prompts, reasoning, private notes, unrelated libraries and hidden GM state. |

An authenticated peer remains untrusted. Prompt text stays verbatim; authorization
is enforced in code rather than by escaping prompts or asking a model to be safe.
The host and its configured AI providers can read shared content. This design
also exposes the connecting Engine's IP address to the host, as any direct
connection does. No other guest library or device data is part of the protocol. It
does not promise protection against every browser or operating-system flaw.

## Activation and lifetime

`MULTIPLAYER_ENABLED=true` is a restart-only prerequisite. Missing, false and
invalid values disable multiplayer. A separate Settings activation is required;
neither setting starts networking. Hosting and joining each require an explicit
action. Restart never restores a live room. Stop, Kick and Leave revoke the
appropriate credentials and prevent subsequent actions or late delivery.

While either gate is off, there are no multiplayer session scans, certificate
availability checks, host/guest polls or autonomous room jobs. The server reads
the activation flags, and the client caches one availability read; explicit
Settings actions can refresh it. Direct disabled API requests still fail closed.
Saved-session cleanup is deferred until activation, without resuming networking.

## Proof before enabling the feature

- Prove malicious peer text cannot execute, fetch assets, navigate, download,
  reach local APIs or invoke a native bridge in the supported guest context.
- Prove disabled gates, unauthenticated admission, ownership, private-state
  projection, bounded traffic and revocation fail closed.
- Reuse generation, commands and autonomy through one host coordinator. Publish
  the per-command compatibility matrix with explicit restrictions.
- Prove two Game players produce one round only after both submit or explicitly
  pass; retries, disconnects, cancellation and restart cannot double-apply state.
- Exercise the existing setup, drawer, sidebar and composer on desktop and mobile,
  including clear Leave/Stop and recovery controls. Record physical-device gaps.

Incomplete increments remain disabled. All three modes and their security
boundaries are required before calling #6790 complete.

## Command and feature compatibility

Room actions go through the authenticated host coordinator. This table describes
that boundary, not permission to run arbitrary commands on a peer. A rejected
command is explained in the composer; it is never executed by the guest.

| Feature | Caller and execution | Shared result and round rule |
| --- | --- | --- |
| Human messages, `/send` | Admitted participant; host creates an attributed user message. `/send` suppresses an automatic reply. | Public text. Conversation/Roleplay serialize accepted posts with generation; a busy sender keeps their draft. Game posts only through the round collector. |
| `/roll`, `/r`, `/dice` | Admitted participant; existing bounded Engine dice parser and roller run on the host. | Attributed text result. A Game roll remains that player's submitted action until the round closes. |
| Generate, `/trigger` | Admitted participant; one persisted host generation claim and the existing generation lock. | Filtered committed AI narration. Game rejects independent triggers; readiness is the only turn-resolution trigger. |
| Other slash commands | Not available unless their room authorization has been audited and added explicitly. | No system-role insertion, impersonation, private-chat navigation/editing, gallery work, device action or arbitrary local command execution. |
| Group responses | Host-selected approved AI roster and existing sequential/smart/manual generation behavior. | AI identity stays distinct from human persona snapshots. `{{user}}` uses the reviewed host persona, never the last guest to speak. |
| Conversation schedules and autonomy | Existing server scheduler, candidate/intent logic, cooldown and busy delays; dispatch through the same room claim. | No guest scheduler. Stop/paused rooms and Game cannot generate from timers. With no human view or admitted peer seen for 45 seconds, room autonomy pauses. |
| Conversation `schedule_update`, `memory`, `react` | Existing Engine handlers under the room policy. | Schedule/memory changes remain room-local; reactions must target this chat and carry no custom image asset. No global character-memory or presence updates. |
| Roleplay notes, reminders, rolls, whispers and masks | Existing command parsing and host handler; approved participant IDs resolve recipients. | Private notes stay private. A whisper appears only in the recipient's filtered snapshot; the host still owns the stored data. A mask's truth never leaves the host: guest snapshots hold only its phrase. Room agents never read whispers or a mask's truth, since every participant sees their output. |
| Cross-chat scenes and browser reminders | Restricted because their ordinary flow creates/navigates linked private chats or uses a browser-local timer. | Describe a scene in the shared transcript; use host-coordinated Conversation schedules for autonomous messages. No received command creates a private chat or local reminder. |
| Lorebooks and memories | Host-reviewed attached/room-owned books and room-local conversation memories. | Prompt context only, not library exports. Implicit global books, linked private chats and global card memories are excluded. |
| Engine trackers, dice, state, summaries and variables | Explicit allowlists at the real tool/agent executor, not only in model prompts. | Safe public fields may be projected; raw agent output, hidden reasoning, debug prompts and private GM fields are withheld. Game effects stay behind the round claim. |
| Game actions, choices, checks, inventory and sheets | Host Game setup/start and existing generation mechanics; deterministic post-turn effects commit once. | The host can submit from the Game screen or the room. Guests see their own stats and bag, public quests, discovered places and choices visible to them. Choosing an item, ability, destination or suggestion fills the draft. The server still waits for each required action or pass. |
| Guest character edits | A seated guest can change the text on their own card before they submit or pass, outside combat. | The host checks the round, the card's owner and the version the guest saw. The player can also choose progression and ruleset fields. The host recomputes available options, validates the selection and checks ownership. Player identity and earned XP stay under host control. |
| Guest bag and equipment | The same guest can rename or split a stack, equip, bind or switch gear, and give plain items to another player. | The host checks the bag owner and item version, applies the game's rules and saves a receipt. A retry cannot transfer another item. An equipment offer names one recipient. Only they can accept. The host checks the original stack and applies contact damage to that recipient. A turn submission by either side expires the offer. |
| **Use and submit turn** | A player uses a ruleset item in their own bag. | The host saves the effect, the spent item or charge and the player's move together. The Game Master receives the result when everyone is ready. Other guests see the move without the private results. Removing the player or ending the session keeps the spent move in the chat. |
| Classic, Tactical and ruleset combat | The host runs the fight. Each guest commands the character tied to their seat in the active room fight. | The guest sees the board and legal moves for their character. The host can cover a disconnected player. The server checks the fight, turn and owner on each command. |
| Suggested replies and dice | In Conversation and Roleplay, a guest can select a suggested reply. The dice picker works in all three modes. | Both controls prepare text for the player to review before sending. |
| Party map and timed prompts | Only discovered places and prompts visible to that player go to their screen. | Selecting a destination prepares a draft. Timed prompts and party minigames send player-reported results only when the player chooses to submit. |
| Scene previews | The host can share a preview and decide whether guests can replace it. The sender or host can clear it. | The host keeps one preview in memory. A preview contains one 224 × 126 image, nine 72 × 40 frames or 80,000 mono audio samples. The receiving Engine never opens a peer file. |
| Custom tools, Game Experiences and device integrations | The host resolves installed rulesets and exposes supported choices. | A guest cannot run peer code, access native commands, install packages through an invitation or play another person’s private seat in a Conversation game. |

Player names travel with their messages in model history. The host binds player sheets to participant IDs during setup. If setup produces two unassigned sheets with the same player name, a retry rebuilds the ambiguous entries and keeps assigned sheets. The host applies inventory, party and tracker changes during the claimed turn even when the Game screen is closed.

Version 1 guests that support the extended view send `X-Marinara-Adventure: 1`. The host omits the extended adventure, suggestions, scene, equipment offers, bag controls and new fight fields for guests without this header. Older guests reject unknown fields. The header only selects the response shape. The same visibility and ownership checks apply to both.

## Recovery and limits

Each authenticated participant has a persisted monotonic action sequence and
bounded operation receipts. A retry returns its prior result; a replay remains
stale after its receipt leaves the 128-entry cache. Persona snapshots on messages
never change when a player later changes persona. Human and AI persona names must
be unambiguous for targeted whispers/checks.

Display and persona names are public, so they never prove who owns a seat. A
player who leaves or goes idle gets their old seat back only when their Engine
presents that seat's private rejoin key: the session token from the admission that
first seated them, sent again as the bearer of the new join request. Without it,
a request using the same names gets a name conflict and the seat's sessions stay
untouched. Both Engines keep the key in memory only. After a guest Engine restart,
the host removes the old seat before that player can use the same persona again.

Game persona changes apply at the next round boundary. Existing sheets, live
stats, inventory ownership and tracker privacy keys follow the stable participant
identity; historical messages keep their original attribution. If an NPC takes a
requested name before that boundary, the old persona stays active and the player
sees a name-conflict message. Host passes, removals, pauses and resumes leave
localized events in the same transcript.

Game saves required participants, each submission revision, and a unique
resolution claim in existing chat metadata. Submission collection and attributed
message commits use the existing metadata queue followed by the storage
transaction. Provider work runs outside that transaction. Stop cancels the trusted
operation signal; delayed room writes must still match its live claim. An interrupted turn waits for the host. **Try the round again** reuses the submitted actions when the GM has written no reply. If the GM replied but character changes failed to save, either **Try the round again** or **Resume session** finishes saving those changes without another call to the model. Otherwise, **Resume session** starts the next round. Failed setup stays in the
lobby for explicit inspection/restart.

There is no fixed human or AI roster cap. Protocol version 1 limits each action to
16 KiB except for a scene preview request, which can use up to 112 KiB. Snapshots can carry up to 256 KiB and 100 recent messages. Each text message can contain up to 8,000 characters. Pending approval queues, listener sockets, requests, long polls, sessions,
password derivations and generation work are bounded. One peer poll is active per
session and one connector poll per guest Engine. No compression or redirects are
accepted. Passwords/tokens are never placed in URLs or shared snapshots.

Larger rooms depend on host resources, connection throughput and model context.
Roster entries are never silently removed to fit an update. If a shared update
exceeds the transport budget, the guest keeps its last valid state and can leave;
the host can still manage the room and reduce the shared data so polling recovers.

## Verification record

Automated proof uses disposable storage, a local test CA and mock model providers.
It does not alter a user's certificates, data or configured AI connections.

- `multiplayer-peer-security.regression.ts`: TLS chain/hostname/fingerprint checks before HTTP disclosure, malformed/oversized/redirect responses and cancellation.
- `multiplayer-peer-server-security.regression.ts`: room-only routes, body/header/output/rate/concurrency limits and immediate listener shutdown.
- `multiplayer-seat-key-security.regression.ts`: copied names or a wrong rejoin key never take a seat or its whispers; the key holder returns to the same seat, and the key never reaches other participants or stored chat data.
- `multiplayer-room.regression.ts`: two Engines, admission, ownership, filtered history, revocation/replay, generation serialization and two-player Game rounds/recovery.
- `multiplayer-session-flows.regression.ts`: two Engines over HTTPS with the actual generation and Game runtimes, a mock provider, and complete Conversation, Roleplay and Game rounds.
- `multiplayer-generation-policy.regression.ts` and `generation-output.regression.ts`: executor restrictions, private library exclusion, prompt-local identities, shared generation lock and completion semantics.
- `multiplayer-autonomy-security.regression.ts`: existing scheduler reuse, room activity clock, single authority and Stop races.
- `multiplayer-game-runtime.regression.ts`: Game setup/start/intro, deterministic turn effects, stale writes and interrupted setup.
- `multiplayer-game-persona.regression.ts` and `multiplayer-game-projection.regression.ts`: persona ownership migration, collision recovery, audience filtering and bounded public trackers.
- `e2e/multiplayer-guest-isolation.e2e.ts`: the production guest bundle under hostile text and attempted local/network/native access on desktop Chromium, mobile Chromium and mobile WebKit.
- Focused setup and controls browser cases cover admission warnings, Players, Game lobby, touch layouts, light/dark and draft/retry behavior.

Before merging, rerun `pnpm check`, relevant Node regressions,
`pnpm regression:prompt`, `pnpm smoke:ui` and the focused browser matrix against
the final candidate. Record actual command results/revision in the PR, complete
CodeRabbit and a focused security review, and verify supported physical devices.
Browser emulation is not physical iPhone/iPad Home Screen or Android proof. The
native Android wrapper remains disabled as a guest. Physical-device results are
pending until recorded; do not infer support from a viewport preset.

The guest is built as a classic IIFE because opaque-origin ES-module loading would
otherwise require relaxing CORS. Production and development startup build the
fixed local guest assets; after editing guest source in an already running dev
server, run `node packages/client/scripts/build-multiplayer-guest.mjs` and reload
the guest view. The launcher completeness check includes both isolated assets.

Translated documentation follow-up: [#6854](https://github.com/Pasta-Devs/Marinara-Engine/issues/6854).
