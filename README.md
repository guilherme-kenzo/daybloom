# Daybloom

Daybloom is a local-first desktop and Android planner with a farming RPG running above your tasks. Pip takes care of Starling Farm, visits friends and restores the valley’s night ferry. Finishing a task brings a little help to the garden.

See the [Android guide](android/README.md) for APK builds, touch controls, direct HTTPS sync, reminders, radio and optional Pip pairing.

## Your planner

![The Today view at sunset](docs/today.png)

1. Select the flag to write today's goal. Switch dates to plan several days and save them together. The meter counts tasks finished today against today's total, including overdue work.
2. Press **⌘ N** to add a task. Pick **Today**, **Tomorrow** or **No date**, or choose a date on the calendar. Use **Add time** for a specific deadline.
3. Click a project or priority on a row or card to change it in place. Click the circle to finish a task or open the **…** menu to start, reschedule, duplicate or delete it. In **Board**, drag cards between columns to change status.
4. Open **Farm journal** to review visits and trades, then spend coins on a barn cat, bees or a golden hen.
5. Press play in the sidebar to stream music. Select the station name to switch channels.

![Changing a task’s priority](docs/task.png)

In a dropdown, type the first letters of an option or use the arrow keys, then press **Enter** to choose it. **Esc** closes the menu and keeps the current value. In **Search**, use **↑** and **↓** to highlight a result and **Enter** to edit it.

**All tasks** includes undated tasks. **Upcoming** shows open tasks with future due dates. Filter by project and priority in either list or board view. Active filters stay visible below the heading even after you close the controls. Click **×** on a filter to remove it.

The first launch includes a few editable examples. **Settings → Remove examples** keeps tasks and goals you edited. **Settings** also has lighting options, animation controls, and JSON backup and restore.

| Shortcut | Action |
| --- | --- |
| ⌘ N | New task |
| ⌘ K | Search task titles and notes |
| ⌘ J | Ask Pip |
| ⌘ B | Toggle board and list |
| ⌘ \\ | Toggle the sidebar |
| Esc | Close a dialog or filter |

![Kanban board in daylight](docs/board.png)

## Install and update

Get the [latest release](https://github.com/guilherme-kenzo/daybloom/releases/latest) for Android or Apple silicon. On a Mac, extract the app archive and move Daybloom into your Applications folder. The Mac bundle is signed locally and has no Apple notarization. macOS may ask you to approve it. Keep an existing installation and its data until you have verified an upgrade.

If you use a version older than 0.9.0, install the current release manually once. For Android, install the release APK over the previous signed release. Uninstalling erases local data. A debug APK uses a separate signature and cannot update a release installation.

Starting with 0.9.0, **Settings → App updates** checks the public GitHub Releases feed at startup and daily while open. Turn off **Check automatically** for manual checks only. These requests require no sign-in and send no workspace content. Installation starts when you choose **Download and install**. Daybloom verifies the release before installing it. Restart the desktop app when prompted to finish installing. Android may prompt for permission to install from Daybloom. Return to the app, choose **Continue**, then confirm in the system installer. The updater never needs your sync or Pip credentials.

On Android, open **More → Settings → App updates**. See [Publishing Daybloom](docs/publishing.md) for the release process.

## Using Daybloom on a phone

- In List, swipe a title right to complete or reopen it. Swipe left on an open task due today, overdue or unscheduled to defer it until tomorrow. **Undo** reverses the move. Other scheduled tasks stay on their chosen date.
- Tap **•••** for actions or drag that handle to reorder a task. In Board, swipe between columns or tap the status and count above the cards. The grip moves cards.
- When the unfiltered **Today** list has three or fewer open tasks, **Coming up** previews the next three dates with a goal or open task. Select one to see its plan. Scroll to give the task list more space or hide the farm entirely. This preference stays on the device.
- From a browser or another app, use **Share → Daybloom** with a link or plain text. The first line becomes an editable title. Only **Create task** saves it. If an editor is already open, the shared draft waits.

## Pip dictation

In **Ask Pip**, tap the microphone, choose a language, then **Start**. Portuguese (Brazil) is selected initially. Finish speaking and review the draft before sending it. You can edit the text or cancel. macOS uses Speech and requests microphone and speech recognition permission. Android opens the device speech provider. Where available, the app prefers on-device recognition. Your system may process audio online. Daybloom adds the transcript to your chat draft and keeps no audio recordings. Dictation uses no separate OpenAI API key. On a device without a speech provider, use a voice-enabled keyboard.

## Time away

After five minutes without input, even when left open in front, Daybloom marks the session idle. Backgrounding also marks it idle. The farm uses its usual clock. The renderer uses fewer frames while idle, and the simulation preserves its catch-up limit when the device sleeps.

When you return after at least five minutes, tap **While you were away** to read up to seven highlights. **Farm journal → Diary** keeps the last ten recaps on this device. The list uses actual valley news and log entries, groups repeated actions and leaves out task text. If the farm was paused and nothing happened, there is no recap.

## How the farm works

Starling Valley starts automatically above the list and board. The scene follows Pip around the valley. All gameplay is autonomous, including fishing, meals, travel, gifts, purchases, crafting, sleep and story rewards. The only optional purchases you make are the three farm companions in the journal.

The lower left of the scene shows the current story and activity. Click the season and location in the lower right for a live map. The gold line shows the current trip, the red dot follows Pip and the dotted lines mark the ferry lanes. Open **Farm journal** for the current chapter, backpack, relationships, diary, map, letters and shop. Pip keeps working while you use the journal, edit tasks, switch views or hide the scene. When the app has been closed or asleep, it catches up on up to 90 minutes of activity. Pip rests for the rest of the break.

- Each season lasts seven game days. Watered crops grow overnight and yield extra in their favorite season. Pip gathers supplies, feeds the animals, trades surplus goods and replenishes seeds.
- Four neighbors in Bramblewick follow schedules and place orders. Pip builds friendship through visits, deliveries and gifts. Close friends help with supplies, fishing and mining.
- A key at Starling Farm begins an eight-chapter search for Gran’s night post. Each chapter has an encounter or repair that must happen in person. The five mine floors each hold a separate clue. The trail reaches the glassworks, the observatory and the lighthouse before Lantern Night.
- The outdoor valley spans 112 × 72 tiles. After the festival Pip packs orders at the market, rides the ferry and delivers each parcel in person. The goods leave the backpack at packing time. Payment arrives after handoff. A save halfway across the sound keeps the cargo and the crossing.
- Seven connected letters introduce Nell, Iona, Suri and Kit. The first set stays in **Farm journal → Letters**, along with short summaries of completed chapters. Afterward, the ferry sets out about once a season. The neighbors build a seed library, stage a play, collect ferry stories and go stargazing. Their letters vary with each round. Look above the original seven letters for the latest four replies.
- Between trips, Pip visits a neighbor and takes the sketchbook on a walk. **Farm journal → Diary** keeps the latest sketch of each of 24 seasonal birds.
- Once the wallet has 1,500 coins for supplies and companions, new surplus earnings fund the village garden. Every 12,000 coins pays for a fresh planting along the farm path. Earlier savings stay in the wallet.

![Pip crossing Lantern Sound on the live map](docs/valley.png)

### Living stories

Update the village server and all synced devices to 0.12 or later, then open **Farm journal → Neighbors → Living stories**. Older versions pause sync when the farm gains character state. This optional mode needs a [village server](village-server/README.md) at your workspace’s HTTPS origin. It starts off to avoid unexpected paid calls.

Pip and the other eight residents each own a pack, coins, energy, a goal and a schedule. The camera and map follow whoever is acting. **Farm journal → Overview** shows residents in order of their next decision. Expand a name to see their belongings and any open sale. Scroll to the market to inspect stock and the public noticeboard. Classic chapters, scripted visits and the companion shop pause during Living stories.

Each turn, one resident chooses a function, its arguments, a personal goal, words and the interval until their next decision. They may walk away from ripe crops, change plans, publish an invitation, keep a letter private or decline a sale. The seller sets aside the item until the buyer accepts, declines or the seller withdraws. The market trades from its own stock and till. A shortage can last indefinitely.

Select someone in **Farm journal → Neighbors → Memory book** and expand **Memories recalled** to read the context behind a choice. Each decision uses Inkling 2 Mini through OpenRouter and searches that character’s memories on the server. A listener receives a memory and decides independently how to act on their own turn. The app shows today's request count and reported cost. Planning tasks and Ask Pip conversations stay separate.

A visible idle window continues at the usual pace. While closed or disconnected the farm can finish its current action, then waits for the server. Reopening never queues paid actions for the missed hours. Use **Pause farm** to rest or turn off Living stories to return to classic autoplay. The memory book remains available.

### What happens when you finish a task

![Soft rain on Starling Farm](docs/garden.png)

Pip moves at a steady pace. Finishing a task for the first time gives the garden 20 minutes of care. A little rain or melting frost waters a thirsty bed. In damp soil a seed may sprout a morning early. If the plants are ready, Pip can find a little extra under the leaves at harvest. The first effect can happen after a minute at the next completed activity. Later effects are at least five minutes apart.

Another completion renews the same 20 minutes. Finishing a batch keeps the same strength and duration. Reopening and finishing the same task again leaves the forecast alone. **Undo** restores the previous conditions. The weather badge opens the journal, which explains the current effect.

Pip learns by practicing. Each of the four skills earns one point the first time Pip practices it in a farm day. Pip also gets 2 XP for a night's rest and 3 XP for finishing a chapter. The first level takes 100 XP. Further levels cost 20 XP more each until the cost settles at 400 XP. A farm day usually lasts about an hour and varies with the journey.

A few weeds can appear after two quiet days. After a week the gate can come loose. Pip keeps working and handles repairs by the next farm morning. Starting or finishing a new task also tidies the garden. No crops or progress are lost.

Use **Pause farm** to freeze the farm and the current spell of good weather, including while the app is closed. **Hide farm** keeps the simulation running. Click **Show farm** above the planner to bring it back. In Settings, choose **Valley time** for the day and night cycle or pin the lighting to **Daylight** or **Sunset**. Turning off **Animate the farm** keeps the simulation running with still frames.

## Ask Pip

On Android, connect to a [Pip server on Linux](pip-server/README.md) or [pair a Mac](android/README.md#connect-pip). Linux can serve the phone while the Mac is asleep. A [TCP relay](pip-server/README.md#relay-for-phones-without-a-vpn) lets the phone connect without a VPN and keeps TLS keys on the Linux host. Use **More → Settings → Connect Pip** to scan a single-use QR. The Android app uses the host’s Codex login. Task sync works independently.

Daybloom launches the locally installed Codex CLI with your ChatGPT login. Run `codex login status` to check that the CLI is signed in. Use `codex login` if necessary. Daybloom removes the OpenAI and Codex API key environment variables from the child process.

Open **Ask Pip** with **⌘ J**. Chat about a project, compare options and ask follow-up questions. For example, ask “Give me two ways to prepare for the design review.” Then try “Add the second one for tomorrow.” Press **Enter** to send or **Shift + Enter** for a new line.

**Compact view** gives you a smaller window for quick requests. **Open chats** brings back the history sidebar. Both views share the same conversation and draft. Use **New chat** to start with fresh context. Select a title to return to a conversation. With five or more chats you can filter by title. To remove a chat, use its trash button and confirm. Your tasks stay in the planner.

Ask “Add a high priority task to call the dentist at 3 PM.” Pip creates the task immediately and shows its title and schedule. Keep chatting to correct it. Existing task edits, deletions and daily goal changes still wait for review. In a mixed request, discarding the pending changes keeps the new tasks. Daybloom validates the full response before creating anything. Applying or discarding a proposal keeps the conversation open. You can discuss a pending proposal before applying it. A revised proposal replaces the earlier one. If the underlying task or goal changed, ask Pip for an updated proposal.

Closing the dialog stops an in-flight request. Unanswered prompts stay as drafts. Daybloom saves conversations and drafts in individual JSON files under `pip-chats/` in its app data directory, outside sync and workspace exports. On macOS the folder is `~/Library/Application Support/com.daybloom.desktop/pip-chats/`. Messages can contain private content from your connected accounts. Files use owner-only permissions on macOS and are stored as plain text.

### Pip profile

Open **Ask Pip → Profile** or **Settings → Pip profile → Customize**. MCP starts on. The button beside the prompt shows how many sources are selected and configured. Turn MCP off in one click and turn it back on to resume with the same choices. The read-only shell has an independent switch and starts off. Settings are saved to `pip-profile.json` in Daybloom’s local app data directory and stay out of workspace backups and sync.

Pip can search and read the following sources when you ask. Try “Check my calendar for tomorrow and suggest a time for the dentist.” The switches choose which tools Pip may use. A source still needs to be reachable and signed in when a request runs.

| Source | Connection | Available reads |
| --- | --- | --- |
| Obsidian | Codex stdio server `obsidian` | Notes, directories, tags and search |
| Telegram | Codex stdio server `telegram-fedora` | Chats, contacts and messages |
| Email | Codex stdio server `email-fedora` | Accounts, mailboxes, metadata and message content |
| Google Calendar | Google Calendar connected to your Codex login | Calendars, events and availability |

Daybloom uses a fresh, ephemeral Codex session for each request. It reads the three named server definitions from `$CODEX_HOME/config.toml` (normally `~/.codex/config.toml`) and applies a read-only tool list to each. Server and tool exclusions are respected. Only the listed Calendar reads are enabled among Codex apps. Other MCP servers, plugins, hooks and web search are excluded. Check local server configuration with `codex mcp list`. The app leaves your ordinary Codex profile untouched. Pip uses `gpt-6.1-sol` in both modes. Set `DAYBLOOM_CODEX_MODEL` in the app’s launch environment to change it.

Codex receives task data including notes, project names, goals, recent messages and any results Pip reads. Disabling a source stops new reads. Start a new chat to leave earlier messages out of the next request. Pip receives up to 12 recent completed exchanges from the active conversation, along with any pending proposal. The shell, if enabled, can read files accessible to the Codex sandbox. Only use trusted server definitions.

The app sends prompts over standard input and reads a structured response from its cache directory. The response file is removed after reading. The packaged desktop app itself needs no local listening port or separate database. The optional mobile Pip service runs independently.

## Sync across computers

Daybloom 0.7 adds optional self-hosted sync. Run the [lightweight Rust server](sync-server/README.md) on a trusted box and enter its URL and token in **Settings → Sync across computers → Set up** on each desktop. Start with your main workspace. The server uses embedded SQLite and accepts HTTPS via a reverse proxy or Tailscale Funnel.

Tasks, projects, board order, daily goals and farm progress sync automatically. Lighting, layout and radio remain local. Daybloom merges independent offline edits and keeps recovery copies for overlapping changes. Use **Settings → Manage** to sync immediately, open the recovery folder or disconnect. See the [deployment and recovery guide](sync-server/README.md) for conflict rules, limits and snapshot exports.

## Storage and radio

On macOS the desktop workspace lives in `~/Library/Application Support/com.daybloom.desktop/workspace.json`. Saves replace the file atomically and retain one previous copy, `workspace.previous.json`. The game saves completed activities with the workspace and reconstructs travel from elapsed time. Version 0.6 preserves prior levels, progress within the level, savings, companions and deliveries. The old speed multiplier expires on upgrade. A parcel already on the ferry keeps its original address. Export a dated backup before making a large change. Treat backups as private plaintext files. A failed load leaves the original untouched and allows you to choose a backup.

Click the station name in the sidebar and choose **Add station**. Paste a direct HTTP or HTTPS audio stream URL. The name is optional and defaults to the hostname. Click the pencil beside a custom station to edit its name or URL, or remove it. Custom stations stay on this device and are included in plaintext backup files, so treat private stream links with care.

Tasks, goals and the simulation work offline. Radio and Codex require connectivity. The player supports direct streams in formats your device can play, including MP3. Station homepages and playlist files such as PLS are not direct audio streams. Radio starts only when you press play. Adding a station while listening switches playback to that station. [FluxFM ChillHop](https://www.fluxfm.de/chillhop) is the default and describes its selection as handpicked. Other choices include [I Love Chillhop](https://ilovemusic.de/ilovechillhop), [laut.fm Lofi](https://laut.fm/lofi) and Stream Africa. Broadcasters control availability and track selection. Track provenance is not independently verified.

## Development

The frontend uses React, TypeScript and Vite. Tauri 2 hosts the system webview. Rust handles workspace files, native dialogs and the Codex subprocess. This build was tested on Apple silicon with Node 22.22, Rust 1.94 and the macOS command line tools.

```sh
npm ci
npm run desktop
```

For a local Mac app, run `npm run package -- --config '{"bundle":{"createUpdaterArtifacts":false}}'`. This creates `src-tauri/target/release/bundle/macos/Daybloom.app` without requiring a private updater key. For releases, follow [Publishing Daybloom](docs/publishing.md).

For browser development use `npm run dev`. It stores a separate workspace in browser local storage. The Codex bridge requires the desktop host.

### Checks

```sh
npm run build
npm test
npm run test:sync
cargo test --locked --release --manifest-path sync-server/Cargo.toml
cargo test --locked --release --manifest-path src-tauri/Cargo.toml
cargo test --workspace --locked --manifest-path pip-server/Cargo.toml
npx playwright install chromium webkit
npm run test:ui
npx tsx scripts/soak.ts
cargo clippy --manifest-path src-tauri/Cargo.toml --release --all-targets -- -D warnings
```

The sync tests launch isolated Rust servers on loopback with disposable tokens and databases. They exercise competing writers, independent clients, crashes and lost acknowledgements, rejected uploads, rollbacks, history retention and a 5,000-task transfer. The browser tests also exercise the desktop sync controls using a simulated native file bridge to a real server.

The five-year simulation in `scripts/soak.ts` exercises the production clock across 10,040 hours of sessions, including batches, quiet days, weekends, long breaks, automatic trips and daily save reloads. It uses sample data in memory.

Optional live tests use your signed-in subscription with sample tasks, verify a two-turn conversation, check tool discovery for the four integrations above and run a read-only shell command. Build the matching application first so the test harness can start its stdio entry point.

```sh
cargo build --locked --manifest-path src-tauri/Cargo.toml --release
cargo test --locked --manifest-path src-tauri/Cargo.toml --release -- --ignored --test-threads=1
```

The radio cover, indoor scenes and valley sprite sheets are original generated artwork. The outdoor terrain, lighting and animation are drawn in Canvas. The planner sprites and app mark use the pixel patterns in `src/pixels.ts`. See `public/licenses` for bundled font and library notices.
