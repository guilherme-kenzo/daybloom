# Daybloom

Daybloom is a local-first desktop planner with a farming RPG running above your tasks. Pip takes care of Starling Farm, visits friends and restores the valley’s night ferry. Your task progress speeds up the adventure.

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

## How the farm works

Starling Valley starts automatically above the list and board. The scene follows Pip around the valley. All gameplay is autonomous, including fishing, meals, travel, gifts, purchases, crafting, sleep and story rewards. The only optional purchases you make are the three farm companions in the journal.

The lower left of the scene shows the current story, activity and speed. Click the season and location in the lower right for a live map. The gold line shows the current trip, the red dot follows Pip and the dotted lines mark the ferry lanes. Open **Farm journal** for the current chapter, backpack, relationships, diary, map, letters and shop. The clock continues while you use the journal, edit tasks, switch views, hide the scene or close the app. On reopening, Daybloom calculates the same actions that would have taken place on screen.

- Each season lasts seven game days. Watered crops grow overnight and yield extra in their favorite season. Pip gathers supplies, feeds the animals, trades surplus goods and replenishes seeds.
- Four neighbors in Bramblewick follow schedules and place orders. Pip builds friendship through visits, deliveries and gifts. Close friends help with supplies, fishing and mining.
- A key at Starling Farm begins an eight-chapter search for Gran’s night post. Each chapter has an encounter or repair that must happen in person. The five mine floors each hold a separate clue. The trail reaches the glassworks, the observatory and the lighthouse before Lantern Night.
- The outdoor valley spans 112 × 72 tiles. After the festival Pip packs orders at the market, rides the ferry and delivers each parcel in person. The goods leave the backpack at packing time. Payment arrives after handoff. A save halfway across the sound keeps the cargo and the crossing.
- Seven connected letters introduce Nell, Iona, Suri and Kit. The first set stays in **Farm journal → Letters**, along with short summaries of completed chapters. Once the last invitation arrives, the families send repeat orders with new stories on the same routes.

![Pip crossing Lantern Sound on the live map](docs/valley.png)


| Event | Effect |
| --- | --- |
| Start a task for the first time | 5 XP, 10 energy and +0.25× speed |
| Finish a task for the first time | 25 XP, 15 coins, 30 energy, 3 seeds and +0.5× speed |
| Reach 100 more XP | Gain a level |
| Go two hours without progress | Weeds grow and speed falls to 0.5× |
| Go a full day without progress | The gate breaks and the farm waits for you |

Speed caps at 4×. Start or complete a fresh task to clear weeds and fix the gate. Reopening a finished task does not earn a second reward.

Use **Pause farm** to freeze progress and wear, including while the app is closed. **Hide farm** keeps the simulation running. Click **Show farm** above the planner to bring it back. In Settings, choose **Valley time** for the day and night cycle or pin the lighting to **Daylight** or **Sunset**. Turning off **Animate the farm** keeps the simulation running with still frames.

## Ask Pip

Daybloom launches the locally installed Codex CLI with your ChatGPT login. Run `codex login status` to check that the CLI is signed in. Use `codex login` if necessary. Daybloom removes the OpenAI and Codex API key environment variables from the child process.

Try “Move unfinished Personal tasks to Saturday and set Saturday's goal to Get the garden ready.” Review the proposed changes, then apply them together or discard them. Task edits go through the same validation and reward logic as manual edits. Closing the dialog ends the conversation.

- **Default mode** runs an ephemeral Codex session with user configuration, plugins, apps and shell tools disabled. Each request sends the workspace's task data including notes, project names, goals and recent dialog messages to Codex.
- **MCP & CLI** loads your existing Codex configuration for that conversation. Configure servers using the Codex CLI and check them with `codex mcp list`. The shell uses the read-only sandbox. Connected servers may have independent permissions and can perform external actions before you review local task changes. Enable this mode only with servers you trust.
- Connected mode uses `gpt-6.2-sol`, the subscription-compatible model tested on this Mac. Set `DAYBLOOM_CODEX_MODEL` in the app's launch environment to change it. The regular mode uses the CLI default.
- The app sends prompts over standard input and reads a structured response from its cache directory. The response file is removed after reading. There is no task server, local listening port or separate database process in the packaged app.

## Storage and radio

On macOS the desktop workspace lives in `~/Library/Application Support/com.daybloom.desktop/workspace.json`. Saves replace the file atomically and retain one previous copy, `workspace.previous.json`. The game saves completed activities with the workspace and reconstructs travel from elapsed time. Version 0.5 opens earlier workspaces and continues the existing farm. A farm that has already celebrated Lantern Night keeps its earnings and shipment count and starts with Nell’s first letter. The first load of an older save replans the unfinished action from the last completed tile. Export a dated backup before making a large change. Treat backups as private plaintext files. A failed load leaves the original untouched and allows you to choose a backup.

Tasks, goals and the simulation work offline. The four radio streams and Codex require connectivity. Radio starts only when you press play. [FluxFM ChillHop](https://www.fluxfm.de/chillhop) is the default and describes its selection as handpicked. Other choices include [I Love Chillhop](https://ilovemusic.de/ilovechillhop), [laut.fm Lofi](https://laut.fm/lofi) and Stream Africa. Broadcasters control availability and track selection. Track provenance is not independently verified.

## Development

The frontend uses React, TypeScript and Vite. Tauri 2 hosts the system webview. Rust handles workspace files, native dialogs and the Codex subprocess. This build was tested on Apple silicon with Node 22.22, Rust 1.94 and the macOS command line tools.

```sh
npm ci
npm run desktop
```

Run `npm run package` to build `src-tauri/target/release/bundle/macos/Daybloom.app`. A local build is intended for your Mac. Distribution to others would require signing and notarization.

For browser development use `npm run dev`. It stores a separate workspace in browser local storage. The Codex bridge requires the desktop host.

### Checks

```sh
npm run build
npm test
npx playwright install chromium webkit
npm run test:ui
cargo clippy --manifest-path src-tauri/Cargo.toml --release --all-targets -- -D warnings
```

Optional live integration tests use your signed-in subscription with sample tasks. One also enables your configured MCP tools and requests a read-only shell command.

```sh
cargo test --manifest-path src-tauri/Cargo.toml --release -- --ignored --test-threads=1
```

The radio cover, indoor scenes and valley sprite sheets are original generated artwork. The outdoor terrain, lighting and animation are drawn in Canvas. The planner sprites and app mark use the pixel patterns in `src/pixels.ts`. See `public/licenses` for bundled font and library notices.
