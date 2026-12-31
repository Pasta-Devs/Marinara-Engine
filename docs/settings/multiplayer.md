# Multiplayer

Share a new Conversation, Roleplay or Game mode session with friends. Everyone runs their own Marinara. Only the host needs an AI connection for replies. You can use an existing chat for the setup, but its messages, notes and memories stay private.

> **Warning:** Play only with people you trust. The host can see your network address, keep what you share and send it to their AI services. Never share login details, API keys or personal information, or install a file, extension or client from a host.

## Turn on multiplayer

1. Set `MULTIPLAYER_ENABLED=true` in each player's Marinara `.env` file. Only the exact value `true` works. To find the file, see [Edit the .env file](../CONFIGURATION.md#edit-the-env-file).
2. Restart each Marinara.
3. Open **Settings → Advanced → Multiplayer**. Read the warning and select **Enable multiplayer**.

Multiplayer is off by default. These steps make the controls available. No one connects until you host or join.

## Prepare the host's HTTPS address

Choose a name your guests' Engines can reach and a separate room port, such as `7861`. Allow your players to reach that port through your firewall. Keep the normal Marinara port private. Marinara does not forward ports for you.

The host needs a certificate for that name from an authority the guests' Engines trust. If your existing `SSL_CERT` and `SSL_KEY` already meet both requirements and `MULTIPLAYER_SSL_CERT` and `MULTIPLAYER_SSL_KEY` are empty, skip to [Host a room](#host-a-room).

For example, if you use Tailscale, connect all the computers running Marinara to the same private Tailscale network. Enable MagicDNS and HTTPS in [Tailscale's DNS settings](https://tailscale.com/docs/how-to/set-up-https-certificates). Issuing a certificate puts the host's full device name in a public log.

1. Open a terminal in a private folder on the host. Replace `host.example.ts.net` with the host's full Tailscale name and run the [certificate command](https://tailscale.com/docs/reference/tailscale-cli#cert).

   ```bash
   tailscale cert --cert-file=room.crt --key-file=room.key host.example.ts.net
   ```

2. Set both paths in the host's `.env` file. Replace the examples with the full paths to your files. Keep the private key on the host.

   ```text
   MULTIPLAYER_SSL_CERT=/path/to/room.crt
   MULTIPLAYER_SSL_KEY=/path/to/room.key
   ```

3. Restart the host's Marinara. Use the same full name in the room address, for example `https://host.example.ts.net:7861`.

These two settings apply only to the room. When both are empty, the room uses `SSL_CERT` and `SSL_KEY`. Setting only one of them blocks hosting. Renew the certificate before it expires. Restart Marinara and send a new invitation when the certificate changes.

## Host a room

1. Select **Create shared session** or **Play together**. Review the setup, your display name and the persona text you share.
2. Enter **Your multiplayer HTTPS address** and a separate room password. Use at least 12 characters. Spaces at the start and end do not count.
3. Select **Start hosting**. This opens the room port.
4. Open **Players** and select **Copy invite code**. Send the code to your guests. Send the password separately.
5. Check each request in **Players**. Review the player's character and select **Approve** to share the room history.

Invitations expire after 30 minutes. **Replace invitation** and **Revoke invitation** stop new guests from using the old code. To disconnect an admitted guest, select **Remove player**. A guest session lasts up to 12 hours.

## Join a room

1. Open **Join session** in your own Marinara. Paste the code into **Invite code** and select **Review invitation**.
2. Check the room name. Compare **Host fingerprint** with the host over a trusted channel. Marinara checks the certificate chain, hostname and fingerprint before sending your password.
3. Enter the room password and review the display name and persona text you share.
4. Select **Request to join**. The room opens when the host approves you.

If the invitation fails, check the [room address and certificate](../TROUBLESHOOTING.md#multiplayer-connection-or-turn-problems). The Termux APK cannot join as a guest, and Marinara on the phone itself has no multiplayer.

## Play Game mode as a party

1. As host, review the party in **Players** and select **Start game**. AI companions are optional.
2. As a guest, open **Game status** to check your character, bag, party quests and discovered places. Select an item, ability, destination or suggested action to add it to your draft. **Roll dice** starts an editable roll in an empty draft.
3. Before you submit, open **Character** to edit your **Character sheet** or manage **Your bag**. See [Manage your character](#manage-your-character).
4. Choose **Submit action** or **Pass**. The host can also play from **Game screen**. Use **Edit action** to change your move while the party is still deciding.

The Game Master resolves the round when everyone is ready. New players and persona changes take effect next round. If someone disconnects, the host can wait, choose **Record pass** for that player or choose **Remove player**.

The host controls automatic replies, **Pause session** and **Resume session**. The default limit is 100 generation turns per hosting session. A group turn or game setup can make several calls to the model.

If a round stops partway, the game waits for the host. **Try the round again** reuses the submitted actions when the Game Master has not replied yet. Otherwise, **Resume session** starts the next round.

Choose **Leave** to disconnect as a guest or **Stop hosting** to end the room for everyone. Turning off multiplayer or restarting your Engine ends its live connection. Marinara never reconnects automatically after a restart.

### Manage your character

As a guest, you can make changes between turns while the party decides what to do. After you submit or pass, wait for the next round. During a fight, use the combat controls.

- In **Character sheet**, change your description, class, abilities, strengths or weaknesses. Select **Save sheet**. This changes the character in this game.
- In **Character progression**, select a field and a value, then select **Apply change**. Your options depend on the ruleset and your character’s level.
- In **Your bag**, choose an item. You can rename it or split a stack. To share a plain item, set **Quantity**, choose a player and select **Give**. To give equipment, take it off and unbind it first. Choose a player and select **Offer**.
- When someone offers you gear, select **Accept gear** or **Decline**. An item that looks harmless can still deal damage when you accept it. The offer expires when either of you submits or passes.
- The game's rules decide which items you can equip, bind or switch on. These changes leave your turn open.
- **Use and submit turn** spends the item or a charge immediately and tells the Game Master what happened. You cannot edit this move afterward. To describe a move first, choose the item in **Game status** instead.

### Move and fight together

- In **Game status**, open the **Party map** and pick a discovered place. This adds a travel proposal to your draft. The Game Master decides where the party goes when the round ends.
- In a fight, wait for your character’s turn. Select an action and follow the prompts to pick a target or a square. If you lose your connection, the host can take over. When you rejoin, check whose turn it is before acting.
- Open **Party minigames** to play **Match the runes** or **Pick the lock**. Everyone gets the same challenge for that round. For a **Quick-time event**, start the timer when you’re ready. Select **Submit result as my action** to send your result to the Game Master. This uses your turn.

## Share a scene

1. Open **Shared scene** in the room. To let players share previews, the host selects **Allow guests to replace the shared scene**.
2. Choose an image or audio file up to 24 MB. The host can also choose a video. Check the preview before sharing. Audio lasts up to 5 seconds and a silent video loop covers the first 3 seconds.
3. Select **Share with everyone**. Anyone in the room, including players who join later, can open the preview. Select **Play** to hear audio or start a loop.
4. To remove the preview, the sender or host selects **Clear for everyone**.

The original file stays on your device. The host’s Engine keeps one preview until someone replaces it, clears it or stops hosting. Marinara leaves previews out of the chat history and AI requests.

## What works in a shared room

Everything runs on the host's Engine. A guest never runs a command or code on their own Engine for the room, and if the room does not allow a command, the command does not run and the message box explains why.

| Feature | In a shared room |
| --- | --- |
| Messages and `/send` | Every player can post. `/send` posts without an automatic reply. In Game mode, posts go into the round. |
| `/roll`, `/r`, `/dice` | Every player can roll. The result shows with their name. In Game mode, a roll counts as that player's action for the round. |
| Generate and `/trigger` | Every player can ask for a reply in Conversation and Roleplay. Game mode has no separate trigger: the round resolves when everyone is ready. |
| Other slash commands | Not available. |
| Group chats | The host picks the AI characters. `{{user}}` means the host's persona, not the last guest who spoke. |
| Conversation schedules | Only the host runs them. They pause when no player has been seen for 45 seconds, and never run in Game mode. |
| Memories, schedule changes, reactions | They stay in this room's chat. They never change a character's memories in other chats. |
| Roleplay notes, whispers and masks | Private notes stay private. A whisper shows only to the player it is for, but the host still stores the whisper. Guests see only the phrase of a mask, never its truth. Agents never read whispers or the truth behind a mask. |
| Cross-chat scenes and browser reminders | Not available. Describe a scene in the chat, or use Conversation schedules instead. |
| Lorebooks | Only the books the host attached to the room. Global lorebooks and memories from other chats are left out. |
| Trackers, summaries and Game state | Players see the public parts only. Hidden reasoning, debug prompts and private Game Master notes stay with the host. |
| Game actions, sheets and bags | Each guest sees their own stats and bag, public quests and discovered places. See [Play Game mode as a party](#play-game-mode-as-a-party). |
| Combat | The host runs the fight. Each guest commands their own character and can act only on their turn. |
| Suggested replies and dice | Selecting a suggested reply (Conversation and Roleplay) or using the dice picker (all modes) fills your draft for you to check before sending. |
| Custom tools, extensions and devices | A guest cannot run another player's code, use device features such as haptics, or install packages through an invitation. |

Each text message can hold up to 8,000 characters. There is no fixed limit on how many people or AI characters join, but a large room depends on the host's computer, network and the model's context window.

## Related guides

- [Settings Overview](settings-overview.md#the-advanced-tab)
- [Server Configuration Reference](../CONFIGURATION.md#optional-multiplayer)
- [Serving over HTTPS](../REMOTE_ACCESS.md#serving-over-https)
- [Troubleshooting: Multiplayer connection or turn problems](../TROUBLESHOOTING.md#multiplayer-connection-or-turn-problems)
